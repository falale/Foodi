-- ============================================================================
-- Foodi SaaS — Migration 0005 : Full-Stack Supabase
--   1. Code PIN Brigade Livreur sur restaurants + RPCs Portail Livreur Cloud
--   2. RPC create_public_order enrichie (zones, frais, livreur auto, GPS, customers)
--   3. RPC get_public_order_tracking enrichie (nom & téléphone livreur)
--   4. RPC request_plan_change sécurisée (sans modification de status/trial_ends_at)
--   5. Bucket Supabase Storage `dish-images` + RLS multi-tenant par restaurant
--   6. Publication Supabase Realtime sur toutes les tables opérationnelles
-- ============================================================================

-- 1. CODE PIN BRIGADE LIVREUR SUR RESTAURANTS
alter table public.restaurants
  add column if not exists rider_pin text not null default '2026'
    check (char_length(rider_pin) between 4 and 12);

-- 2. RPC CREATE_PUBLIC_ORDER ENRICHIE (RECALCUL SERVEUR + LIVRAISON + CLIENTS)
drop function if exists public.create_public_order(text, text, text, text, text, text, jsonb);

create or replace function public.create_public_order(
  p_slug text,
  p_service_mode text,
  p_table_or_zone text,
  p_customer_name text,
  p_customer_phone text,
  p_payment_method text,
  p_items jsonb,
  p_zone_id uuid default null,
  p_notes text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_resto public.restaurants%rowtype;
  v_sub public.subscriptions%rowtype;
  v_zone public.delivery_zones%rowtype;
  v_rider public.delivery_riders%rowtype;
  v_has_zone boolean := false;
  v_has_rider boolean := false;
  v_month_count int;
  v_order_id uuid;
  v_order_num text;
  v_tracking uuid;
  v_total int := 0;
  v_delivery_fee int := 0;
  v_item jsonb;
  v_dish public.menu_items%rowtype;
  v_qty int;
  v_clean_name text;
  v_clean_phone text;
  v_clean_zone text;
  v_gps jsonb := null;
begin
  select * into v_resto from public.restaurants where slug = p_slug;
  if not found or not v_resto.is_open then
    raise exception 'Restaurant introuvable ou fermé';
  end if;

  if p_service_mode not in ('dine_in', 'takeaway', 'delivery') then
    raise exception 'Mode de service invalide';
  end if;
  if p_payment_method not in ('wave', 'orange_money', 'cash') then
    raise exception 'Mode de paiement invalide';
  end if;

  -- Vérification serveur du quota mensuel (Plan Solo : 150 commandes/mois hors essai)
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

  -- Routage zone & livreur côté serveur pour les livraisons
  if p_service_mode = 'delivery' then
    if p_zone_id is not null then
      select * into v_zone
      from public.delivery_zones
      where id = p_zone_id and restaurant_id = v_resto.id and is_active = true;
      v_has_zone := found;
    end if;
    if not v_has_zone then
      select * into v_zone
      from public.delivery_zones
      where restaurant_id = v_resto.id and is_active = true
      order by created_at asc
      limit 1;
      v_has_zone := found;
    end if;

    if v_has_zone then
      v_delivery_fee := coalesce(v_zone.delivery_fee_fcfa, 0);
      select * into v_rider
      from public.delivery_riders
      where restaurant_id = v_resto.id
        and zone_id = v_zone.id
        and status <> 'offline'
      order by (case when status = 'available' then 0 else 1 end), deliveries_today asc
      limit 1;
      v_has_rider := found;

      v_gps := jsonb_build_object(
        'origin', jsonb_build_object('lat', round((v_zone.center_lat - 0.0075)::numeric, 5), 'lng', round((v_zone.center_lng - 0.0082)::numeric, 5)),
        'destination', jsonb_build_object('lat', round((v_zone.center_lat + 0.0062)::numeric, 5), 'lng', round((v_zone.center_lng + 0.0068)::numeric, 5)),
        'riderLocation', jsonb_build_object('lat', round((v_zone.center_lat - 0.0075)::numeric, 5), 'lng', round((v_zone.center_lng - 0.0082)::numeric, 5)),
        'progressPct', 0,
        'distanceRemainingKm', v_zone.max_distance_km,
        'etaMinutesLeft', 15,
        'mode', 'simulated',
        'isLive', false,
        'updatedAt', now()
      );
    end if;
  end if;

  v_clean_name := left(coalesce(nullif(trim(p_customer_name), ''), 'Client Mobile'), 60);
  v_clean_phone := left(coalesce(trim(p_customer_phone), ''), 20);
  v_clean_zone := left(
    case
      when v_has_zone then v_zone.name
      else coalesce(nullif(trim(p_table_or_zone), ''), 'Web')
    end,
    60
  );
  v_order_num := '#FD-' || lpad(((floor(random() * 8999) + 1000)::int)::text, 4, '0');

  insert into public.orders (
    restaurant_id, order_number, source, service_mode, table_or_zone,
    zone_id, zone_name, rider_id, delivery_fee_fcfa, gps_tracking,
    customer_name, customer_phone, payment_method, payment_status, status, total_fcfa, notes
  ) values (
    v_resto.id,
    v_order_num,
    case when p_service_mode = 'dine_in' then 'qr_table' else 'web' end,
    p_service_mode,
    v_clean_zone,
    case when v_has_zone then v_zone.id else null end,
    case when v_has_zone then v_zone.name else null end,
    case when v_has_rider then v_rider.id else null end,
    v_delivery_fee,
    v_gps,
    v_clean_name,
    v_clean_phone,
    p_payment_method,
    'pending',
    'pending',
    0,
    left(coalesce(trim(p_notes), ''), 240)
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

  v_total := v_total + v_delivery_fee;
  update public.orders set total_fcfa = v_total where id = v_order_id;

  -- Enrichissement automatique du carnet clients côté serveur
  if char_length(v_clean_phone) >= 6 then
    insert into public.customers (
      restaurant_id, name, phone, neighborhood, orders_count, total_spent_fcfa, preferred_payment, last_order_at
    ) values (
      v_resto.id, v_clean_name, v_clean_phone, v_clean_zone, 1, v_total, p_payment_method, now()
    )
    on conflict (restaurant_id, phone) do update set
      name = excluded.name,
      neighborhood = excluded.neighborhood,
      orders_count = public.customers.orders_count + 1,
      total_spent_fcfa = public.customers.total_spent_fcfa + excluded.total_spent_fcfa,
      preferred_payment = excluded.preferred_payment,
      last_order_at = now();
  end if;

  return jsonb_build_object(
    'order_id', v_order_id,
    'order_number', v_order_num,
    'tracking_token', v_tracking,
    'total_fcfa', v_total,
    'delivery_fee_fcfa', v_delivery_fee,
    'zone_name', case when v_has_zone then v_zone.name else null end,
    'rider_name', case when v_has_rider then v_rider.name else null end,
    'rider_phone', case when v_has_rider then v_rider.phone else null end
  );
end;
$$;

grant execute on function public.create_public_order(text, text, text, text, text, text, jsonb, uuid, text) to anon, authenticated;

-- 3. RPC GET_PUBLIC_ORDER_TRACKING ENRICHIE (INCLUT LIVREUR)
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
  v_rider public.delivery_riders%rowtype;
  v_has_rider boolean := false;
  v_items jsonb;
begin
  select * into v_order from public.orders where tracking_token = p_token;
  if not found then
    return null;
  end if;

  select * into v_resto from public.restaurants where id = v_order.restaurant_id;

  if v_order.rider_id is not null then
    select * into v_rider from public.delivery_riders where id = v_order.rider_id;
    v_has_rider := found;
  end if;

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
      'riderName', case when v_has_rider then v_rider.name else null end,
      'riderPhone', case when v_has_rider then v_rider.phone else null end,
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

-- 4. RPCS PORTAIL LIVREUR CLOUD (#/livreur/:slug) PROTÉGÉES PAR CODE PIN
create or replace function public.get_rider_portal_data(p_slug text, p_pin text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_resto public.restaurants%rowtype;
  v_zones jsonb;
  v_riders jsonb;
  v_orders jsonb;
begin
  select * into v_resto from public.restaurants where slug = p_slug;
  if not found then
    return jsonb_build_object('error', 'Restaurant introuvable');
  end if;

  if trim(coalesce(p_pin, '')) <> v_resto.rider_pin then
    return jsonb_build_object('error', 'Code PIN brigade incorrect', 'unauthorized', true);
  end if;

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
  ), '[]'::jsonb) into v_zones
  from public.delivery_zones z
  where z.restaurant_id = v_resto.id;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', dr.id,
      'restaurantId', dr.restaurant_id,
      'name', dr.name,
      'phone', dr.phone,
      'zoneId', dr.zone_id,
      'zoneName', coalesce((select z2.name from public.delivery_zones z2 where z2.id = dr.zone_id), 'Centre'),
      'vehicle', dr.vehicle,
      'status', dr.status,
      'deliveriesToday', dr.deliveries_today,
      'totalDeliveries', dr.total_deliveries,
      'rating', dr.rating::text
    )
  ), '[]'::jsonb) into v_riders
  from public.delivery_riders dr
  where dr.restaurant_id = v_resto.id;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', o.id,
      'restaurantId', o.restaurant_id,
      'orderNumber', o.order_number,
      'trackingToken', o.tracking_token,
      'source', o.source,
      'serviceMode', o.service_mode,
      'tableOrZone', o.table_or_zone,
      'customerName', o.customer_name,
      'customerPhone', coalesce(o.customer_phone, ''),
      'paymentMethod', o.payment_method,
      'paymentStatus', o.payment_status,
      'status', o.status,
      'totalFcfa', o.total_fcfa,
      'zoneId', o.zone_id,
      'zoneName', o.zone_name,
      'riderId', o.rider_id,
      'riderName', (select dr2.name from public.delivery_riders dr2 where dr2.id = o.rider_id),
      'riderPhone', (select dr2.phone from public.delivery_riders dr2 where dr2.id = o.rider_id),
      'deliveryFeeFcfa', o.delivery_fee_fcfa,
      'gpsTracking', o.gps_tracking,
      'notes', coalesce(o.notes, ''),
      'items', coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', oi.id,
          'menuItemId', oi.menu_item_id,
          'dishName', oi.dish_name_snapshot,
          'unitPriceFcfa', oi.unit_price_fcfa,
          'quantity', oi.quantity,
          'selectedOption', coalesce(oi.selected_option, '')
        )) from public.order_items oi where oi.order_id = o.id
      ), '[]'::jsonb),
      'synced', true,
      'createdAt', o.created_at,
      'updatedAt', o.updated_at
    ) order by o.created_at desc
  ), '[]'::jsonb) into v_orders
  from public.orders o
  where o.restaurant_id = v_resto.id
    and o.service_mode = 'delivery'
    and o.created_at >= now() - interval '7 days';

  return jsonb_build_object(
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
    ),
    'zones', v_zones,
    'riders', v_riders,
    'deliveryOrders', v_orders
  );
end;
$$;

grant execute on function public.get_rider_portal_data(text, text) to anon, authenticated;

create or replace function public.rider_update_order_progress(
  p_slug text,
  p_pin text,
  p_order_id uuid default null,
  p_next_status text default null,
  p_gps_tracking jsonb default null,
  p_rider_id uuid default null,
  p_rider_status text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_resto public.restaurants%rowtype;
  v_order public.orders%rowtype;
begin
  select * into v_resto from public.restaurants where slug = p_slug;
  if not found or trim(coalesce(p_pin, '')) <> v_resto.rider_pin then
    raise exception 'Code PIN brigade invalide';
  end if;

  if p_rider_id is not null and p_rider_status in ('available', 'busy', 'offline') then
    update public.delivery_riders
    set status = p_rider_status
    where id = p_rider_id and restaurant_id = v_resto.id;
  end if;

  if p_order_id is not null then
    select * into v_order
    from public.orders
    where id = p_order_id and restaurant_id = v_resto.id;

    if found then
      if p_next_status in ('on_way', 'delivered') then
        update public.orders
        set
          status = p_next_status,
          payment_status = case when p_next_status = 'delivered' then 'paid' else payment_status end,
          gps_tracking = coalesce(p_gps_tracking, gps_tracking),
          updated_at = now()
        where id = v_order.id;

        if v_order.rider_id is not null then
          if p_next_status = 'on_way' then
            update public.delivery_riders set status = 'busy' where id = v_order.rider_id;
          elsif p_next_status = 'delivered' and v_order.status <> 'delivered' then
            update public.delivery_riders
            set
              deliveries_today = deliveries_today + 1,
              total_deliveries = total_deliveries + 1,
              status = 'available'
            where id = v_order.rider_id;
          end if;
        end if;
      elsif p_gps_tracking is not null then
        update public.orders
        set gps_tracking = p_gps_tracking, updated_at = now()
        where id = v_order.id;
      end if;
    end if;
  end if;

  return jsonb_build_object('ok', true);
end;
$$;

grant execute on function public.rider_update_order_progress(text, text, uuid, text, jsonb, uuid, text) to anon, authenticated;

-- 5. RPC SÉCURISÉE : CHANGEMENT DE FORMULE (SANS POUVOIR PROLONGER L'ESSAI NI FORGER ACTIVE)
create or replace function public.request_plan_change(
  p_restaurant_id uuid,
  p_plan text,
  p_billing_cycle text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_restaurant_manager(p_restaurant_id) then
    raise exception 'Accès refusé';
  end if;
  if p_plan not in ('solo', 'performance', 'chaine') then
    raise exception 'Formule invalide';
  end if;
  if p_billing_cycle not in ('monthly', 'yearly') then
    raise exception 'Cycle de facturation invalide';
  end if;

  update public.subscriptions
  set
    plan = p_plan,
    billing_cycle = p_billing_cycle,
    updated_at = now()
  where restaurant_id = p_restaurant_id;

  return jsonb_build_object('ok', true, 'plan', p_plan, 'billing_cycle', p_billing_cycle);
end;
$$;

revoke execute on function public.request_plan_change(uuid, text, text) from public, anon;
grant execute on function public.request_plan_change(uuid, text, text) to authenticated;

-- 6. SUPABASE STORAGE : BUCKET `dish-images` + ISOLATION MULTI-TENANT PAR DOSSIER RESTAURANT
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'dish-images',
  'dish-images',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "public_read_dish_images" on storage.objects;
create policy "public_read_dish_images"
  on storage.objects for select
  using (bucket_id = 'dish-images');

drop policy if exists "members_upload_dish_images" on storage.objects;
create policy "members_upload_dish_images"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'dish-images'
    and (storage.foldername(name))[1] ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    and public.is_restaurant_member(((storage.foldername(name))[1])::uuid)
  );

drop policy if exists "members_delete_dish_images" on storage.objects;
create policy "members_delete_dish_images"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'dish-images'
    and (storage.foldername(name))[1] ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    and public.is_restaurant_member(((storage.foldername(name))[1])::uuid)
  );

-- 7. ACTIVATION SUPABASE REALTIME SUR LES TABLES OPÉRATIONNELLES
do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'orders',
    'menu_items',
    'categories',
    'customers',
    'delivery_zones',
    'delivery_riders',
    'calendar_events'
  ] loop
    if not exists (
      select 1
      from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = tbl
    ) then
      execute format('alter publication supabase_realtime add table public.%I', tbl);
    end if;
  end loop;
end $$;
