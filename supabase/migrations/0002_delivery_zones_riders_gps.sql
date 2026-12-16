-- ============================================================================
-- Foodi SaaS — Migration 0002 : Livraison par Localité, Brigade Livreurs & GPS
-- Strictement isolé par restaurant_id (RLS activée sur 100 % des tables)
-- ============================================================================

-- 1. LOCALITÉS / ZONES DE LIVRAISON CHAUDES
create table if not exists public.delivery_zones (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  name text not null check (char_length(name) between 2 and 60),
  max_distance_km numeric(4,2) not null default 1.8 check (max_distance_km > 0 and max_distance_km <= 25),
  eta_minutes text not null default '15–20 min',
  delivery_fee_fcfa int not null default 500 check (delivery_fee_fcfa >= 0 and delivery_fee_fcfa <= 25000),
  center_lat double precision not null default 14.7167,
  center_lng double precision not null default -17.4677,
  is_hot_zone boolean not null default true,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- 2. LIVREURS LOCAUX PAR ZONE (avec compteur de livraisons)
create table if not exists public.delivery_riders (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  zone_id uuid references public.delivery_zones(id) on delete set null,
  name text not null check (char_length(name) between 2 and 80),
  phone text not null check (char_length(phone) between 8 and 20),
  vehicle text not null default 'scooter' check (vehicle in ('scooter', 'moto', 'velo')),
  status text not null default 'available' check (status in ('available', 'busy', 'offline')),
  deliveries_today int not null default 0 check (deliveries_today >= 0),
  total_deliveries int not null default 0 check (total_deliveries >= 0),
  rating numeric(2,1) not null default 5.0,
  created_at timestamptz not null default now()
);

-- 3. COLONNES ROUTAGE LOCAL & SUIVI GPS LIVE SUR ORDERS
alter table public.orders
  add column if not exists zone_id uuid references public.delivery_zones(id) on delete set null,
  add column if not exists zone_name text,
  add column if not exists rider_id uuid references public.delivery_riders(id) on delete set null,
  add column if not exists delivery_fee_fcfa int not null default 0,
  add column if not exists gps_tracking jsonb;

create index if not exists idx_delivery_zones_resto on public.delivery_zones(restaurant_id);
create index if not exists idx_delivery_riders_resto_zone on public.delivery_riders(restaurant_id, zone_id);
create index if not exists idx_orders_rider on public.orders(rider_id);

-- 4. ROW LEVEL SECURITY (RLS)
alter table public.delivery_zones enable row level security;
alter table public.delivery_riders enable row level security;

-- Lecture publique des zones actives (pour que le client choisisse sa localité sur /m/:slug)
create policy "public_read_active_delivery_zones"
  on public.delivery_zones
  for select
  using (is_active = true);

-- Gestion complète réservée aux membres du restaurant
create policy "members_manage_delivery_zones"
  on public.delivery_zones
  for all
  using (
    exists (
      select 1 from public.restaurant_members rm
      where rm.restaurant_id = delivery_zones.restaurant_id
        and rm.user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.restaurant_members rm
      where rm.restaurant_id = delivery_zones.restaurant_id
        and rm.user_id = auth.uid()
    )
  );

create policy "members_manage_delivery_riders"
  on public.delivery_riders
  for all
  using (
    exists (
      select 1 from public.restaurant_members rm
      where rm.restaurant_id = delivery_riders.restaurant_id
        and rm.user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.restaurant_members rm
      where rm.restaurant_id = delivery_riders.restaurant_id
        and rm.user_id = auth.uid()
    )
  );
