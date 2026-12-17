-- ============================================================================
-- Foodi SaaS — Migration 0007 : Numérotation séquentielle par restaurant
--   Chaque restaurant démarre à Ticket N° 1 et incrémente (+1) à chaque
--   nouvelle commande (POS, QR Table, WhatsApp ou Menu Public Cloud).
-- ============================================================================

-- 1. Compteur séquentiel propre à chaque restaurant (démarre toujours à 1)
alter table public.restaurants
  add column if not exists next_ticket_number int not null default 1
    check (next_ticket_number >= 1);

-- 2. Trigger de synchronisation : si une commande POS insère 'Ticket N° X',
--    garantit que next_ticket_number est toujours >= X + 1 côté base
create or replace function public.sync_restaurant_ticket_counter()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_match text[];
  v_num int;
begin
  v_match := regexp_match(coalesce(new.order_number, ''), '^Ticket N°\s*([0-9]+)$');
  if v_match is not null then
    v_num := v_match[1]::int;
    update public.restaurants
    set next_ticket_number = greatest(coalesce(next_ticket_number, 1), v_num + 1)
    where id = new.restaurant_id;
  end if;
  return new;
end;
$$;

do $$
begin
  if not exists (
    select 1 from pg_trigger
    where tgname = 'trg_orders_sync_ticket_counter'
      and tgrelid = 'public.orders'::regclass
  ) then
    create trigger trg_orders_sync_ticket_counter
      after insert on public.orders
      for each row
      execute function public.sync_restaurant_ticket_counter();
  end if;
end $$;

-- 3. Mise à jour de create_public_order (signature identique à 0005)
--    Incrémentation atomique par restaurant : Ticket N° 1, Ticket N° 2, ...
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
  v_ticket_num int;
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

  -- Attribution atomique du numéro de ticket croissant propre à ce restaurant
  update public.restaurants
  set next_ticket_number = coalesce(next_ticket_number, 1) + 1
  where id = v_resto.id
  returning next_ticket_number - 1 into v_ticket_num;

  v_order_num := 'Ticket N° ' || v_ticket_num;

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
