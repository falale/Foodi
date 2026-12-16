-- ============================================================================
-- Foodi SaaS — Schéma PostgreSQL Multi-Tenant & Row Level Security (Supabase)
-- Conforme aux 20 contrôles d'audit-securite-saas.md :
--   - RLS activée sur 100 % des tables public
--   - Isolation stricte par restaurant_id via restaurant_members
--   - Recalcul des prix & validation des quotas côté serveur (RPC)
--   - Protection des champs sensibles (plan, role, trial_ends_at)
-- ============================================================================

create extension if not exists "pgcrypto";

-- 1. RESTAURANTS (Tenants)
create table if not exists public.restaurants (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' and char_length(slug) between 3 and 60),
  name text not null check (char_length(name) between 2 and 80),
  city text not null default 'Dakar',
  country text not null default 'Sénégal',
  whatsapp_phone text not null check (char_length(whatsapp_phone) between 8 and 20),
  wave_merchant_phone text,
  om_merchant_phone text,
  theme_mode text not null default 'foodi' check (theme_mode in ('foodi', 'dribbble')),
  is_open boolean not null default true,
  created_at timestamptz not null default now()
);

-- 2. MEMBRES D'UN RESTAURANT (Table d'autorisation RBAC)
create table if not exists public.restaurant_members (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'owner' check (role in ('owner', 'manager', 'cashier', 'kitchen')),
  created_at timestamptz not null default now(),
  unique (restaurant_id, user_id)
);

-- 3. CATÉGORIES DE MENU
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  emoji text not null default '🍲',
  sort_order int not null default 0
);

-- 4. PLATS DU MENU (avec toggle Rupture 1-clic is_available)
create table if not exists public.menu_items (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  category_id uuid references public.categories(id) on delete set null,
  name text not null check (char_length(name) between 2 and 80),
  description text default '',
  price_fcfa int not null check (price_fcfa >= 100 and price_fcfa <= 500000),
  image_url text default '',
  options jsonb not null default '[]'::jsonb,
  is_available boolean not null default true,
  is_popular boolean not null default false,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);

-- 5. COMMANDES & TICKETS CUISINE (KDS)
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  order_number text not null,
  tracking_token uuid not null default gen_random_uuid() unique,
  source text not null default 'counter' check (source in ('whatsapp', 'qr_table', 'counter', 'web')),
  service_mode text not null default 'dine_in' check (service_mode in ('dine_in', 'takeaway', 'delivery')),
  table_or_zone text not null default 'Comptoir',
  customer_name text not null default 'Client',
  customer_phone text default '',
  payment_method text not null default 'wave' check (payment_method in ('wave', 'orange_money', 'cash')),
  payment_status text not null default 'pending' check (payment_status in ('pending', 'paid')),
  status text not null default 'pending' check (status in ('pending', 'preparing', 'ready', 'on_way', 'delivered', 'cancelled')),
  total_fcfa int not null check (total_fcfa >= 0),
  notes text default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 6. LIGNES DE COMMANDE (Snapshot immuable du prix au moment de l'achat)
create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  menu_item_id uuid references public.menu_items(id) on delete set null,
  dish_name_snapshot text not null,
  unit_price_fcfa int not null check (unit_price_fcfa >= 0),
  quantity int not null check (quantity between 1 and 50),
  selected_option text default ''
);

-- 7. CLIENTS WHATSAPP DU RESTAURANT
create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  name text not null,
  phone text not null,
  neighborhood text default '',
  orders_count int not null default 1,
  total_spent_fcfa int not null default 0,
  preferred_payment text not null default 'wave',
  last_order_at timestamptz not null default now(),
  unique (restaurant_id, phone)
);

-- 8. ABONNEMENTS & ESSAI GRATUIT 14 JOURS (Protégé contre l'auto-promotion client)
create table if not exists public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null unique references public.restaurants(id) on delete cascade,
  plan text not null default 'performance' check (plan in ('solo', 'performance', 'chaine')),
  billing_cycle text not null default 'monthly' check (billing_cycle in ('monthly', 'yearly')),
  status text not null default 'trialing' check (status in ('trialing', 'active', 'past_due', 'canceled')),
  trial_starts_at timestamptz not null default now(),
  trial_ends_at timestamptz not null default (now() + interval '14 days'),
  current_period_end timestamptz,
  updated_at timestamptz not null default now()
);

-- Index de performance
create index if not exists idx_members_user on public.restaurant_members(user_id);
create index if not exists idx_menu_items_resto on public.menu_items(restaurant_id, is_available);
create index if not exists idx_orders_resto_created on public.orders(restaurant_id, created_at desc);
create index if not exists idx_customers_resto on public.customers(restaurant_id);

-- ============================================================================
-- FONCTION UTILITAIRE D'ISOLATION MULTI-TENANT
-- ============================================================================
create or replace function public.is_restaurant_member(p_restaurant_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.restaurant_members
    where restaurant_id = p_restaurant_id
      and user_id = auth.uid()
  );
$$;

create or replace function public.is_restaurant_manager(p_restaurant_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.restaurant_members
    where restaurant_id = p_restaurant_id
      and user_id = auth.uid()
      and role in ('owner', 'manager')
  );
$$;

-- ============================================================================
-- ACTIVATION ROW LEVEL SECURITY (100 % DES TABLES)
-- ============================================================================
alter table public.restaurants enable row level security;
alter table public.restaurant_members enable row level security;
alter table public.categories enable row level security;
alter table public.menu_items enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.customers enable row level security;
alter table public.subscriptions enable row level security;

-- POLICIES : restaurants
create policy "membres lisent leur restaurant"
  on public.restaurants for select
  using (public.is_restaurant_member(id));

create policy "managers modifient leur restaurant"
  on public.restaurants for update
  using (public.is_restaurant_manager(id))
  with check (public.is_restaurant_manager(id));

-- POLICIES : restaurant_members (interdit de s'auto-promouvoir owner d'un autre resto)
create policy "membres voient l'équipe de leur restaurant"
  on public.restaurant_members for select
  using (public.is_restaurant_member(restaurant_id));

-- POLICIES : categories
create policy "membres gèrent leurs catégories"
  on public.categories for all
  using (public.is_restaurant_member(restaurant_id))
  with check (public.is_restaurant_member(restaurant_id));

-- POLICIES : menu_items
create policy "membres gèrent leur menu"
  on public.menu_items for all
  using (public.is_restaurant_member(restaurant_id))
  with check (public.is_restaurant_member(restaurant_id));

-- POLICIES : orders & order_items (JAMAIS ouverts au public sans token)
create policy "membres gèrent leurs commandes"
  on public.orders for all
  using (public.is_restaurant_member(restaurant_id))
  with check (public.is_restaurant_member(restaurant_id));

create policy "membres gèrent les lignes de leurs commandes"
  on public.order_items for all
  using (
    exists (
      select 1 from public.orders o
      where o.id = order_items.order_id
        and public.is_restaurant_member(o.restaurant_id)
    )
  )
  with check (
    exists (
      select 1 from public.orders o
      where o.id = order_items.order_id
        and public.is_restaurant_member(o.restaurant_id)
    )
  );

-- POLICIES : customers (données personnelles isolées par restaurant)
create policy "membres gèrent leurs clients"
  on public.customers for all
  using (public.is_restaurant_member(restaurant_id))
  with check (public.is_restaurant_member(restaurant_id));

-- POLICIES : subscriptions (lecture seule côté client ; écriture réservée au backend / webhook)
create policy "membres lisent leur abonnement"
  on public.subscriptions for select
  using (public.is_restaurant_member(restaurant_id));

-- ============================================================================
-- VUE PUBLIQUE ÉPURÉE POUR LE MENU CLIENT (/m/:slug) — Contrôle n°17
-- ============================================================================
create or replace view public.public_restaurant_menus as
select
  r.id as restaurant_id,
  r.slug,
  r.name as restaurant_name,
  r.city,
  r.country,
  r.whatsapp_phone,
  r.theme_mode,
  r.is_open
from public.restaurants r;

grant select on public.public_restaurant_menus to anon, authenticated;

-- ============================================================================
-- RPC SÉCURISÉE : CRÉATION DE COMMANDE CLIENT PUBLIQUE (PRIX RECALCULÉS SERVEUR)
-- ============================================================================
create or replace function public.create_public_order(
  p_slug text,
  p_service_mode text,
  p_table_or_zone text,
  p_customer_name text,
  p_customer_phone text,
  p_payment_method text,
  p_items jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_resto public.restaurants%rowtype;
  v_sub public.subscriptions%rowtype;
  v_month_count int;
  v_order_id uuid;
  v_order_num text;
  v_tracking uuid;
  v_total int := 0;
  v_item jsonb;
  v_dish public.menu_items%rowtype;
  v_qty int;
begin
  select * into v_resto from public.restaurants where slug = p_slug;
  if not found or not v_resto.is_open then
    raise exception 'Restaurant introuvable ou fermé';
  end if;

  -- Vérification serveur du quota mensuel (Plan Solo : 150 commandes/mois)
  select * into v_sub from public.subscriptions where restaurant_id = v_resto.id;
  if found and v_sub.plan = 'solo' and v_sub.status <> 'trialing' then
    select count(*) into v_month_count
    from public.orders
    where restaurant_id = v_resto.id
      and created_at >= date_trunc('month', now());
    if v_month_count >= 150 then
      raise exception 'Quota mensuel du plan Solo atteint (150 commandes)';
    end if;
  end if;

  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Panier vide';
  end if;

  v_order_num := '#FD-' || lpad(((floor(random() * 8999) + 1000)::int)::text, 4, '0');

  insert into public.orders (
    restaurant_id, order_number, source, service_mode, table_or_zone,
    customer_name, customer_phone, payment_method, payment_status, status, total_fcfa
  ) values (
    v_resto.id,
    v_order_num,
    case when p_service_mode = 'dine_in' then 'qr_table' else 'web' end,
    p_service_mode,
    left(coalesce(nullif(trim(p_table_or_zone), ''), 'Web'), 60),
    left(coalesce(nullif(trim(p_customer_name), ''), 'Client'), 60),
    left(coalesce(trim(p_customer_phone), ''), 20),
    p_payment_method,
    'pending',
    'pending',
    0
  )
  returning id, tracking_token into v_order_id, v_tracking;

  for v_item in select * from jsonb_array_elements(p_items) loop
    v_qty := greatest(1, least(50, (v_item->>'quantity')::int));
    select * into v_dish
    from public.menu_items
    where id = (v_item->>'menu_item_id')::uuid
      and restaurant_id = v_resto.id
      and is_available = true;

    if not found then
      raise exception 'Plat indisponible ou en rupture de stock';
    end if;

    v_total := v_total + (v_dish.price_fcfa * v_qty);

    insert into public.order_items (
      order_id, menu_item_id, dish_name_snapshot, unit_price_fcfa, quantity, selected_option
    ) values (
      v_order_id, v_dish.id, v_dish.name, v_dish.price_fcfa, v_qty, left(coalesce(v_item->>'selected_option', ''), 60)
    );
  end loop;

  update public.orders set total_fcfa = v_total where id = v_order_id;

  return jsonb_build_object(
    'order_id', v_order_id,
    'order_number', v_order_num,
    'tracking_token', v_tracking,
    'total_fcfa', v_total
  );
end;
$$;

grant execute on function public.create_public_order(text, text, text, text, text, text, jsonb) to anon, authenticated;
