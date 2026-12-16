-- ============================================================================
-- Foodi SaaS — Migration 0003 : Calendrier d'Activité, Sécurité RLS Renforcée
-- & RPCs Multi-Tenant (Onboarding, Menu Public, Suivi Ticket, Commande Publique)
-- ============================================================================

-- 1. COLONNE LOCALITÉ SUR RESTAURANTS (optionnelle)
alter table public.restaurants
  add column if not exists locality text default '';

-- 2. TABLE CALENDRIER (Réservations, Traiteur, Marché/Stock, Promos)
create table if not exists public.calendar_events (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  event_date date not null,
  event_time text not null default '13:00',
  title text not null check (char_length(title) between 2 and 120),
  event_type text not null default 'reservation'
    check (event_type in ('reservation', 'catering', 'supply', 'promo')),
  customer_name text,
  customer_phone text,
  guests_count int check (guests_count is null or (guests_count between 1 and 500)),
  notes text,
  is_done boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_calendar_events_resto_date
  on public.calendar_events(restaurant_id, event_date);

alter table public.calendar_events enable row level security;

create policy "members_manage_calendar_events"
  on public.calendar_events
  for all
  using (public.is_restaurant_member(restaurant_id))
  with check (public.is_restaurant_member(restaurant_id));

-- 3. RENFORCEMENT SÉCURITÉ : SUPPRIMER LA VUE SECURITY DEFINER & RESTREINDRE DELIVERY_ZONES
--    Le menu public passe désormais par une RPC dédiée get_public_menu(p_slug)
drop view if exists public.public_restaurant_menus;
drop policy if exists "public_read_active_delivery_zones" on public.delivery_zones;

-- 4. RPC SÉCURISÉE : CRÉATION ATOMIQUE D'UN RESTAURANT + OWNER + ESSAI 14 JOURS
create or replace function public.create_restaurant_with_owner(
  p_name text,
  p_slug text,
  p_city text,
  p_country text,
  p_whatsapp_phone text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_clean_slug text;
  v_final_slug text;
  v_resto_id uuid;
begin
  if v_uid is null then
    raise exception 'Authentification requise';
  end if;

  v_clean_slug := regexp_replace(lower(trim(coalesce(p_slug, ''))), '[^a-z0-9]+', '-', 'g');
  v_clean_slug := trim(both '-' from v_clean_slug);
  if char_length(v_clean_slug) < 3 then
    v_clean_slug := 'resto-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 6);
  end if;
  v_final_slug := left(v_clean_slug, 52);

  if exists (select 1 from public.restaurants where slug = v_final_slug) then
    v_final_slug := left(v_clean_slug, 48) || '-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 4);
  end if;

  insert into public.restaurants (
    slug, name, city, country, whatsapp_phone, wave_merchant_phone, om_merchant_phone, theme_mode, is_open
  ) values (
    v_final_slug,
    left(trim(p_name), 80),
    left(coalesce(nullif(trim(p_city), ''), 'Dakar'), 60),
    left(coalesce(nullif(trim(p_country), ''), 'Sénégal'), 60),
    left(coalesce(nullif(trim(p_whatsapp_phone), ''), '+221 77 000 00 00'), 20),
    left(coalesce(nullif(trim(p_whatsapp_phone), ''), '+221 77 000 00 00'), 20),
    left(coalesce(nullif(trim(p_whatsapp_phone), ''), '+221 77 000 00 00'), 20),
    'foodi',
    true
  )
  returning id into v_resto_id;

  insert into public.restaurant_members (restaurant_id, user_id, role)
  values (v_resto_id, v_uid, 'owner');

  insert into public.subscriptions (
    restaurant_id, plan, billing_cycle, status, trial_starts_at, trial_ends_at
  ) values (
    v_resto_id, 'performance', 'monthly', 'trialing', now(), now() + interval '14 days'
  );

  return jsonb_build_object(
    'restaurant_id', v_resto_id,
    'slug', v_final_slug
  );
end;
$$;

grant execute on function public.create_restaurant_with_owner(text, text, text, text, text) to authenticated;

-- 5. RPC SÉCURISÉE : LECTURE PUBLIQUE DU MENU PAR SLUG (/m/:slug)
create or replace function public.get_public_menu(p_slug text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_resto public.restaurants%rowtype;
  v_cats jsonb;
  v_items jsonb;
  v_zones jsonb;
begin
  select * into v_resto from public.restaurants where slug = p_slug;
  if not found then
    return null;
  end if;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', c.id,
      'restaurantId', c.restaurant_id,
      'name', c.name,
      'emoji', c.emoji,
      'sortOrder', c.sort_order
    ) order by c.sort_order asc
  ), '[]'::jsonb)
  into v_cats
  from public.categories c
  where c.restaurant_id = v_resto.id;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', m.id,
      'restaurantId', m.restaurant_id,
      'categoryId', m.category_id,
      'name', m.name,
      'description', coalesce(m.description, ''),
      'priceFcfa', m.price_fcfa,
      'imageUrl', coalesce(m.image_url, '/images/app-hero-dish.jpg'),
      'options', coalesce(m.options, '[]'::jsonb),
      'isAvailable', m.is_available,
      'isPopular', m.is_popular,
      'rating', '4.9',
      'reviewsCount', 'Menu'
    ) order by m.sort_order asc, m.created_at desc
  ), '[]'::jsonb)
  into v_items
  from public.menu_items m
  where m.restaurant_id = v_resto.id;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', z.id,
      'restaurantId', z.restaurant_id,
      'name', z.name,
      'maxDistanceKm', z.max_distance_km,
      'etaMinutes', z.eta_minutes,
      'deliveryFeeFcfa', z.delivery_fee_fcfa,
      'centerLat', z.center_lat,
      'centerLng', z.center_lng,
      'isHotZone', z.is_hot_zone,
      'isActive', z.is_active
    )
  ), '[]'::jsonb)
  into v_zones
  from public.delivery_zones z
  where z.restaurant_id = v_resto.id and z.is_active = true;

  return jsonb_build_object(
    'restaurant', jsonb_build_object(
      'id', v_resto.id,
      'slug', v_resto.slug,
      'name', v_resto.name,
      'locality', coalesce(v_resto.locality, ''),
      'city', v_resto.city,
      'country', v_resto.country,
      'whatsappPhone', v_resto.whatsapp_phone,
      'waveMerchantPhone', coalesce(v_resto.wave_merchant_phone, ''),
      'omMerchantPhone', coalesce(v_resto.om_merchant_phone, ''),
      'themeMode', v_resto.theme_mode,
      'isOpen', v_resto.is_open,
      'createdAt', v_resto.created_at
    ),
    'categories', v_cats,
    'menuItems', v_items,
    'deliveryZones', v_zones
  );
end;
$$;

grant execute on function public.get_public_menu(text) to anon, authenticated;

-- 6. RPC SÉCURISÉE : SUIVI PUBLIC D'UN TICKET PAR TOKEN UUID (/t/:token)
create or replace function public.get_public_order_tracking(p_token uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_order public.orders%rowtype;
  v_resto public.restaurants%rowtype;
  v_items jsonb;
begin
  select * into v_order from public.orders where tracking_token = p_token;
  if not found then
    return null;
  end if;

  select * into v_resto from public.restaurants where id = v_order.restaurant_id;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', oi.id,
      'menuItemId', oi.menu_item_id,
      'dishName', oi.dish_name_snapshot,
      'unitPriceFcfa', oi.unit_price_fcfa,
      'quantity', oi.quantity,
      'selectedOption', coalesce(oi.selected_option, '')
    )
  ), '[]'::jsonb)
  into v_items
  from public.order_items oi
  where oi.order_id = v_order.id;

  return jsonb_build_object(
    'order', jsonb_build_object(
      'id', v_order.id,
      'restaurantId', v_order.restaurant_id,
      'orderNumber', v_order.order_number,
      'trackingToken', v_order.tracking_token,
      'source', v_order.source,
      'serviceMode', v_order.service_mode,
      'tableOrZone', v_order.table_or_zone,
      'customerName', v_order.customer_name,
      'customerPhone', coalesce(v_order.customer_phone, ''),
      'paymentMethod', v_order.payment_method,
      'paymentStatus', v_order.payment_status,
      'status', v_order.status,
      'totalFcfa', v_order.total_fcfa,
      'zoneId', v_order.zone_id,
      'zoneName', v_order.zone_name,
      'riderId', v_order.rider_id,
      'deliveryFeeFcfa', v_order.delivery_fee_fcfa,
      'gpsTracking', v_order.gps_tracking,
      'notes', coalesce(v_order.notes, ''),
      'items', v_items,
      'synced', true,
      'createdAt', v_order.created_at,
      'updatedAt', v_order.updated_at
    ),
    'restaurant', jsonb_build_object(
      'id', v_resto.id,
      'slug', v_resto.slug,
      'name', v_resto.name,
      'city', v_resto.city,
      'country', v_resto.country,
      'whatsappPhone', v_resto.whatsapp_phone,
      'themeMode', v_resto.theme_mode,
      'isOpen', v_resto.is_open,
      'createdAt', v_resto.created_at
    )
  );
end;
$$;

grant execute on function public.get_public_order_tracking(uuid) to anon, authenticated;

-- 7. INDEX DE PERFORMANCE SUR LES CLÉS ÉTRANGÈRES (BONNE PRATIQUE POSTGRES)
create index if not exists idx_categories_resto on public.categories(restaurant_id);
create index if not exists idx_menu_items_category on public.menu_items(category_id);
create index if not exists idx_order_items_order on public.order_items(order_id);
create index if not exists idx_orders_zone on public.orders(zone_id);
