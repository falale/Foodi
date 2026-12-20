-- ============================================================================
-- Foodi SaaS — Migration 0010 : Fidélité Clients, Codes Promo & Relance WhatsApp
--   1. Table public.promo_codes + RLS TO authenticated + Realtime
--   2. Colonnes promo_code & discount_fcfa sur public.orders
--   3. Colonnes loyalty_points, loyalty_rewards_claimed, last_relance_at sur customers
--   4. RPC publique validate_public_promo_code (vérification serveur)
--   5. RPC publique create_public_order_with_promo (recalcul serveur + points fidélité)
--   6. RPC get_public_order_tracking enrichie (affiche promoCode & discountFcfa)
--   7. RPC privée redeem_customer_loyalty_reward (récompense fidélité sécurisée)
-- ============================================================================

-- 1. TABLE CODES PROMO PAR RESTAURANT
create table if not exists public.promo_codes (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  code text not null check (code ~ '^[A-Z0-9_-]{3,24}$'),
  label text not null default '',
  discount_type text not null check (discount_type in ('percent', 'fixed_fcfa')),
  discount_value int not null check (discount_value > 0),
  min_order_fcfa int not null default 0 check (min_order_fcfa >= 0),
  max_uses int check (max_uses is null or max_uses > 0),
  uses_count int not null default 0 check (uses_count >= 0),
  is_active boolean not null default true,
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  unique (restaurant_id, code)
);

create index if not exists idx_promo_codes_resto
  on public.promo_codes (restaurant_id, is_active, created_at desc);

alter table public.promo_codes enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'promo_codes' and policyname = 'membres gerent leurs codes promo'
  ) then
    create policy "membres gerent leurs codes promo"
      on public.promo_codes for all
      to authenticated
      using (public.is_restaurant_member(restaurant_id))
      with check (public.is_restaurant_member(restaurant_id));
  end if;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.promo_codes;
exception
  when duplicate_object then null;
end $$;

-- 2. COLONNES PROMO SUR ORDERS
alter table public.orders
  add column if not exists promo_code text,
  add column if not exists discount_fcfa int not null default 0 check (discount_fcfa >= 0);

-- 3. COLONNES FIDÉLITÉ & RELANCE SUR CUSTOMERS
alter table public.customers
  add column if not exists loyalty_points int not null default 0 check (loyalty_points >= 0),
  add column if not exists loyalty_rewards_claimed int not null default 0 check (loyalty_rewards_claimed >= 0),
  add column if not exists last_relance_at timestamptz;

-- Initialise les points fidélité existants (1 point par 500 FCFA déjà dépensés) si encore à 0
update public.customers
set loyalty_points = greatest(1, floor(total_spent_fcfa / 500.0)::int)
where loyalty_points = 0
  and total_spent_fcfa > 0;

-- 4. RPC PUBLIQUE : VALIDATION D'UN CODE PROMO CÔTÉ SERVEUR (ZÉRO FUITE DES AUTRES CODES)
create or replace function public.validate_public_promo_code(
  p_slug text,
  p_code text,
  p_subtotal_fcfa int default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_resto public.restaurants%rowtype;
  v_promo public.promo_codes%rowtype;
  v_clean_code text := upper(regexp_replace(trim(coalesce(p_code, '')), '\s+', '', 'g'));
  v_subtotal int := greatest(0, coalesce(p_subtotal_fcfa, 0));
  v_discount int := 0;
begin
  if char_length(v_clean_code) < 3 then
    return jsonb_build_object('valid', false, 'error', 'Code promo trop court.');
  end if;

  select * into v_resto from public.restaurants where slug = p_slug;
  if not found or not v_resto.is_open then
    return jsonb_build_object('valid', false, 'error', 'Restaurant introuvable ou fermé.');
  end if;

  select * into v_promo
  from public.promo_codes
  where restaurant_id = v_resto.id
    and code = v_clean_code
  limit 1;

  if not found or not v_promo.is_active then
    return jsonb_build_object('valid', false, 'error', 'Code promo invalide ou inactif.');
  end if;

  if v_promo.expires_at is not null and v_promo.expires_at < now() then
    return jsonb_build_object('valid', false, 'error', 'Ce code promo a expiré.');
  end if;

  if v_promo.max_uses is not null and v_promo.uses_count >= v_promo.max_uses then
    return jsonb_build_object('valid', false, 'error', 'Ce code promo a atteint sa limite d''utilisation.');
  end if;

  if v_subtotal < v_promo.min_order_fcfa then
    return jsonb_build_object(
      'valid', false,
      'error', 'Commande minimum de ' || v_promo.min_order_fcfa || ' FCFA requise pour ce code.'
    );
  end if;

  if v_promo.discount_type = 'percent' then
    v_discount := least(v_subtotal, round(v_subtotal * least(90, v_promo.discount_value) / 100.0)::int);
  else
    v_discount := least(v_subtotal, v_promo.discount_value);
  end if;

  return jsonb_build_object(
    'valid', true,
    'code', v_promo.code,
    'label', v_promo.label,
    'discountType', v_promo.discount_type,
    'discountValue', v_promo.discount_value,
    'discountFcfa', v_discount
  );
end;
$$;

revoke all on function public.validate_public_promo_code(text, text, int) from public;
grant execute on function public.validate_public_promo_code(text, text, int) to anon, authenticated;

-- 5. RPC PUBLIQUE : CRÉATION COMMANDE + CODE PROMO RECALCULÉ SERVEUR + POINTS FIDÉLITÉ
create or replace function public.create_public_order_with_promo(
  p_slug text,
  p_service_mode text,
  p_table_or_zone text,
  p_customer_name text,
  p_customer_phone text,
  p_payment_method text,
  p_items jsonb,
  p_zone_id uuid default null,
  p_notes text default '',
  p_promo_code text default null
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
  v_promo public.promo_codes%rowtype;
  v_has_zone boolean := false;
  v_has_rider boolean := false;
  v_month_count int;
  v_order_id uuid;
  v_ticket_num int;
  v_order_num text;
  v_tracking uuid;
  v_subtotal int := 0;
  v_discount int := 0;
  v_applied_code text := null;
  v_delivery_fee int := 0;
  v_total int := 0;
  v_earned_points int := 0;
  v_item jsonb;
  v_dish public.menu_items%rowtype;
  v_qty int;
  v_clean_name text;
  v_clean_phone text;
  v_clean_zone text;
  v_clean_promo text := upper(regexp_replace(trim(coalesce(p_promo_code, '')), '\s+', '', 'g'));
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

  update public.restaurants
  set next_ticket_number = coalesce(next_ticket_number, 1) + 1
  where id = v_resto.id
  returning next_ticket_number - 1 into v_ticket_num;

  v_order_num := 'Ticket N° ' || v_ticket_num;

  insert into public.orders (
    restaurant_id, order_number, source, service_mode, table_or_zone,
    zone_id, zone_name, rider_id, delivery_fee_fcfa, gps_tracking,
    customer_name, customer_phone, payment_method, payment_status, status,
    total_fcfa, notes, promo_code, discount_fcfa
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
    left(coalesce(trim(p_notes), ''), 240),
    null,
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

    v_subtotal := v_subtotal + (v_dish.price_fcfa * v_qty);

    insert into public.order_items (
      order_id, menu_item_id, dish_name_snapshot, unit_price_fcfa, quantity, selected_option
    ) values (
      v_order_id, v_dish.id, v_dish.name, v_dish.price_fcfa, v_qty, left(coalesce(v_item->>'selected_option', ''), 60)
    );
  end loop;

  -- Recalcul sécurisé du code promo côté serveur (verrouille la ligne pour max_uses)
  if char_length(v_clean_promo) >= 3 then
    select * into v_promo
    from public.promo_codes
    where restaurant_id = v_resto.id
      and code = v_clean_promo
      and is_active = true
    for update;

    if found
       and (v_promo.expires_at is null or v_promo.expires_at >= now())
       and (v_promo.max_uses is null or v_promo.uses_count < v_promo.max_uses)
       and v_subtotal >= v_promo.min_order_fcfa then
      if v_promo.discount_type = 'percent' then
        v_discount := least(v_subtotal, round(v_subtotal * least(90, v_promo.discount_value) / 100.0)::int);
      else
        v_discount := least(v_subtotal, v_promo.discount_value);
      end if;
      v_applied_code := v_promo.code;

      update public.promo_codes
      set uses_count = uses_count + 1
      where id = v_promo.id;
    end if;
  end if;

  v_total := greatest(0, v_subtotal - v_discount) + v_delivery_fee;

  update public.orders
  set total_fcfa = v_total,
      promo_code = v_applied_code,
      discount_fcfa = v_discount
  where id = v_order_id;

  -- Enrichissement automatique du carnet clients + points fidélité (1 pt / 500 FCFA)
  if char_length(v_clean_phone) >= 6 then
    v_earned_points := greatest(1, floor(v_total / 500.0)::int);
    insert into public.customers (
      restaurant_id, name, phone, neighborhood, orders_count, total_spent_fcfa,
      preferred_payment, loyalty_points, last_order_at
    ) values (
      v_resto.id, v_clean_name, v_clean_phone, v_clean_zone, 1, v_total,
      p_payment_method, v_earned_points, now()
    )
    on conflict (restaurant_id, phone) do update set
      name = excluded.name,
      neighborhood = excluded.neighborhood,
      orders_count = public.customers.orders_count + 1,
      total_spent_fcfa = public.customers.total_spent_fcfa + excluded.total_spent_fcfa,
      preferred_payment = excluded.preferred_payment,
      loyalty_points = public.customers.loyalty_points + v_earned_points,
      last_order_at = now();
  end if;

  return jsonb_build_object(
    'order_id', v_order_id,
    'order_number', v_order_num,
    'tracking_token', v_tracking,
    'total_fcfa', v_total,
    'discount_fcfa', v_discount,
    'promo_code', v_applied_code,
    'delivery_fee_fcfa', v_delivery_fee,
    'zone_name', case when v_has_zone then v_zone.name else null end,
    'rider_name', case when v_has_rider then v_rider.name else null end,
    'rider_phone', case when v_has_rider then v_rider.phone else null end
  );
end;
$$;

revoke all on function public.create_public_order_with_promo(text, text, text, text, text, text, jsonb, uuid, text, text) from public;
grant execute on function public.create_public_order_with_promo(text, text, text, text, text, text, jsonb, uuid, text, text) to anon, authenticated;

-- 6. MISE À JOUR DE get_public_order_tracking (inclut promoCode & discountFcfa)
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
      'zoneId', v_order.zone_id,
      'zoneName', v_order.zone_name,
      'riderId', v_order.rider_id,
      'riderName', case when v_has_rider then v_rider.name else null end,
      'riderPhone', case when v_has_rider then v_rider.phone else null end,
      'deliveryFeeFcfa', coalesce(v_order.delivery_fee_fcfa, 0),
      'promoCode', v_order.promo_code,
      'discountFcfa', coalesce(v_order.discount_fcfa, 0),
      'gpsTracking', v_order.gps_tracking,
      'customerName', v_order.customer_name,
      'customerPhone', '',
      'paymentMethod', v_order.payment_method,
      'paymentStatus', v_order.payment_status,
      'status', v_order.status,
      'totalFcfa', v_order.total_fcfa,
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
      'waveMerchantPhone', coalesce(v_resto.wave_merchant_phone, v_resto.whatsapp_phone),
      'omMerchantPhone', coalesce(v_resto.om_merchant_phone, v_resto.whatsapp_phone),
      'themeMode', v_resto.theme_mode,
      'isOpen', v_resto.is_open,
      'createdAt', v_resto.created_at
    )
  );
end;
$$;

grant execute on function public.get_public_order_tracking(uuid) to anon, authenticated;

-- 7. RPC PRIVÉE : UTILISER UNE RÉCOMPENSE FIDÉLITÉ CLIENT (MEMBRES AUTHENTIFIÉS UNIQUEMENT)
create or replace function public.redeem_customer_loyalty_reward(
  p_restaurant_id uuid,
  p_customer_id uuid,
  p_points_cost int default 50
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_cust public.customers%rowtype;
  v_cost int := greatest(10, coalesce(p_points_cost, 50));
begin
  if auth.uid() is null or not public.is_restaurant_member(p_restaurant_id) then
    raise exception 'Accès refusé';
  end if;

  select * into v_cust
  from public.customers
  where id = p_customer_id
    and restaurant_id = p_restaurant_id
  for update;

  if not found then
    raise exception 'Client introuvable';
  end if;

  if v_cust.loyalty_points < v_cost then
    raise exception 'Points fidélité insuffisants (% pts disponibles sur % requis)', v_cust.loyalty_points, v_cost;
  end if;

  update public.customers
  set loyalty_points = loyalty_points - v_cost,
      loyalty_rewards_claimed = loyalty_rewards_claimed + 1
  where id = v_cust.id
  returning * into v_cust;

  return jsonb_build_object(
    'ok', true,
    'loyaltyPoints', v_cust.loyalty_points,
    'loyaltyRewardsClaimed', v_cust.loyalty_rewards_claimed
  );
end;
$$;

revoke execute on function public.redeem_customer_loyalty_reward(uuid, uuid, int) from anon, public;
grant execute on function public.redeem_customer_loyalty_reward(uuid, uuid, int) to authenticated;
