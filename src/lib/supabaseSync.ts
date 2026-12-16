import { supabase } from './supabase';
import { buildStarterCatalog } from './seedData';
import type {
  BillingCycle,
  CalendarEvent,
  CalendarEventType,
  Category,
  Customer,
  DeliveryRider,
  DeliveryZone,
  MenuItem,
  Order,
  OrderItem,
  OrderSource,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  PlanId,
  Restaurant,
  RiderStatus,
  RiderVehicle,
  ServiceMode,
  StarterTemplate,
  Subscription,
  SubscriptionStatus,
  ThemeMode,
  UserAccount
} from '../types/foodi';

export function newUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function isUuid(value: string | undefined | null): boolean {
  if (!value) return false;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

export interface CloudWorkspaceBundle {
  user: UserAccount;
  restaurant: Restaurant;
  subscription: Subscription;
  categories: Category[];
  menuItems: MenuItem[];
  orders: Order[];
  customers: Customer[];
  deliveryZones: DeliveryZone[];
  deliveryRiders: DeliveryRider[];
  calendarEvents: CalendarEvent[];
}

let cloudErrorHandler: ((msg: string) => void) | null = null;

export function setCloudErrorHandler(handler: ((msg: string) => void) | null) {
  cloudErrorHandler = handler;
}

function reportCloudError(context: string, error: { message?: string } | null | undefined) {
  if (!error) return;
  console.error(`[Foodi Supabase:${context}]`, error);
  if (cloudErrorHandler) {
    cloudErrorHandler(`${context} : ${error.message || 'erreur réseau'}`);
  }
}

async function provisionRestaurantFromMetadata(params: {
  restaurantName: string;
  slug: string;
  city: string;
  country: string;
  whatsappPhone: string;
  template: StarterTemplate;
}): Promise<{ ok: boolean; restaurantId?: string; error?: string }> {
  if (!supabase) return { ok: false, error: 'Supabase non configuré.' };

  const { data: rpcData, error: rpcErr } = await supabase.rpc('create_restaurant_with_owner', {
    p_name: params.restaurantName.trim() || 'Mon Restaurant',
    p_slug: params.slug || 'mon-restaurant',
    p_city: params.city.trim() || 'Dakar',
    p_country: params.country.trim() || 'Sénégal',
    p_whatsapp_phone: params.whatsappPhone.trim() || '+221 77 000 00 00'
  });

  if (rpcErr || !rpcData?.restaurant_id) {
    return {
      ok: false,
      error: rpcErr?.message || 'Impossible de créer le restaurant dans Supabase.'
    };
  }

  const restaurantId = rpcData.restaurant_id as string;

  // Insère UNIQUEMENT les catégories + le modèle de menu choisi (0 fausse commande, 0 faux client, 0 faux livreur, 0 fausse réservation)
  const starterCatalog = buildStarterCatalog(restaurantId, params.template);
  const catIdMap = new Map<string, string>();
  const catRows = starterCatalog.categories.map((c) => {
    const uid = newUuid();
    catIdMap.set(c.id, uid);
    return {
      id: uid,
      restaurant_id: restaurantId,
      name: c.name,
      emoji: c.emoji,
      sort_order: c.sortOrder
    };
  });

  if (catRows.length > 0) {
    const { error } = await supabase.from('categories').insert(catRows);
    reportCloudError('Création catégories initiales', error);
  }

  const dishRows = starterCatalog.menuItems.map((m, idx) => ({
    id: newUuid(),
    restaurant_id: restaurantId,
    category_id: catIdMap.get(m.categoryId) || catRows[0]?.id || null,
    name: m.name,
    description: m.description,
    price_fcfa: m.priceFcfa,
    image_url: m.imageUrl,
    options: m.options,
    is_available: m.isAvailable,
    is_popular: m.isPopular,
    sort_order: idx
  }));

  if (dishRows.length > 0) {
    const { error } = await supabase.from('menu_items').insert(dishRows);
    reportCloudError('Création plats initiaux', error);
  }

  // 1 seule zone locale propre basée sur la ville réelle du restaurateur (modifiable)
  const cityLabel = params.city.trim() || 'Centre-ville';
  const { error: zoneErr } = await supabase.from('delivery_zones').insert({
    id: newUuid(),
    restaurant_id: restaurantId,
    name: cityLabel,
    max_distance_km: 2.0,
    eta_minutes: '15–25 min',
    delivery_fee_fcfa: 500,
    center_lat: 14.7167,
    center_lng: -17.4677,
    is_hot_zone: true,
    is_active: true
  });
  reportCloudError('Création zone locale', zoneErr);

  return { ok: true, restaurantId };
}

let pendingWorkspaceFetch: Promise<CloudWorkspaceBundle | null> | null = null;

export function fetchCloudWorkspaceForCurrentSession(): Promise<CloudWorkspaceBundle | null> {
  if (pendingWorkspaceFetch) return pendingWorkspaceFetch;
  pendingWorkspaceFetch = fetchCloudWorkspaceInternal().finally(() => {
    pendingWorkspaceFetch = null;
  });
  return pendingWorkspaceFetch;
}

async function fetchCloudWorkspaceInternal(): Promise<CloudWorkspaceBundle | null> {
  if (!supabase) return null;

  const {
    data: { session },
    error: sessErr
  } = await supabase.auth.getSession();

  if (sessErr || !session?.user) return null;

  const authUser = session.user;

  let { data: memberships, error: memErr } = await supabase
    .from('restaurant_members')
    .select('restaurant_id, role')
    .eq('user_id', authUser.id)
    .order('created_at', { ascending: true })
    .limit(1);

  // Si l'utilisateur vient de confirmer son email (ex. sur un autre navigateur),
  // provisionne automatiquement son restaurant depuis user_metadata !
  if (!memErr && (!memberships || memberships.length === 0)) {
    const meta = (authUser.user_metadata || {}) as Record<string, unknown>;
    if (typeof meta.restaurant_name === 'string' && meta.restaurant_name.trim().length >= 2) {
      const prov = await provisionRestaurantFromMetadata({
        restaurantName: meta.restaurant_name,
        slug: typeof meta.restaurant_slug === 'string' ? meta.restaurant_slug : 'mon-restaurant',
        city: typeof meta.city === 'string' ? meta.city : 'Dakar',
        country: typeof meta.country === 'string' ? meta.country : 'Sénégal',
        whatsappPhone:
          typeof meta.whatsapp_phone === 'string' ? meta.whatsapp_phone : '+221 77 000 00 00',
        template:
          meta.template === 'africain' ||
          meta.template === 'dibiterie' ||
          meta.template === 'fastfood' ||
          meta.template === 'vide'
            ? meta.template
            : 'vide'
      });
      if (prov.ok) {
        const retry = await supabase
          .from('restaurant_members')
          .select('restaurant_id, role')
          .eq('user_id', authUser.id)
          .limit(1);
        memberships = retry.data;
        memErr = retry.error;
      }
    }
  }

  if (memErr || !memberships || memberships.length === 0) return null;

  const restaurantId = memberships[0].restaurant_id as string;
  const role = (memberships[0].role as UserAccount['role']) || 'owner';

  const [
    restoRes,
    subRes,
    catsRes,
    itemsRes,
    ordersRes,
    customersRes,
    zonesRes,
    ridersRes,
    eventsRes
  ] = await Promise.all([
    supabase.from('restaurants').select('*').eq('id', restaurantId).single(),
    supabase.from('subscriptions').select('*').eq('restaurant_id', restaurantId).maybeSingle(),
    supabase.from('categories').select('*').eq('restaurant_id', restaurantId).order('sort_order'),
    supabase.from('menu_items').select('*').eq('restaurant_id', restaurantId).order('created_at', { ascending: false }),
    supabase
      .from('orders')
      .select('*, order_items(*)')
      .eq('restaurant_id', restaurantId)
      .order('created_at', { ascending: false }),
    supabase
      .from('customers')
      .select('*')
      .eq('restaurant_id', restaurantId)
      .order('total_spent_fcfa', { ascending: false }),
    supabase.from('delivery_zones').select('*').eq('restaurant_id', restaurantId),
    supabase.from('delivery_riders').select('*').eq('restaurant_id', restaurantId),
    supabase.from('calendar_events').select('*').eq('restaurant_id', restaurantId).order('event_date')
  ]);

  if (restoRes.error || !restoRes.data) return null;

  const r = restoRes.data;
  const restaurant: Restaurant = {
    id: r.id,
    slug: r.slug,
    name: r.name,
    locality: r.locality || '',
    city: r.city,
    country: r.country,
    whatsappPhone: r.whatsapp_phone,
    waveMerchantPhone: r.wave_merchant_phone || r.whatsapp_phone,
    omMerchantPhone: r.om_merchant_phone || r.whatsapp_phone,
    riderPin: r.rider_pin || '2026',
    themeMode: (r.theme_mode as ThemeMode) || 'foodi',
    isOpen: Boolean(r.is_open),
    createdAt: r.created_at
  };

  const user: UserAccount = {
    id: authUser.id,
    email: authUser.email || '',
    fullName:
      (authUser.user_metadata?.full_name as string) ||
      (authUser.email ? authUser.email.split('@')[0] : 'Gérant'),
    passwordHash: 'supabase_auth',
    restaurantId: restaurant.id,
    role,
    createdAt: authUser.created_at || new Date().toISOString()
  };

  const subRow = subRes.data;
  const plan = ((subRow?.plan as PlanId) || 'performance');
  const subscription: Subscription = {
    id: subRow?.id || newUuid(),
    restaurantId: restaurant.id,
    plan,
    billingCycle: (subRow?.billing_cycle as BillingCycle) || 'monthly',
    status: (subRow?.status as SubscriptionStatus) || 'trialing',
    trialStartsAt: subRow?.trial_starts_at || new Date().toISOString(),
    trialEndsAt: subRow?.trial_ends_at || new Date(Date.now() + 14 * 86400_000).toISOString(),
    monthlyOrderLimit: plan === 'solo' ? 150 : null
  };

  const categories: Category[] = (catsRes.data || []).map((c) => ({
    id: c.id,
    restaurantId: c.restaurant_id,
    name: c.name,
    emoji: c.emoji || '🍲',
    sortOrder: c.sort_order ?? 0
  }));

  const menuItems: MenuItem[] = (itemsRes.data || []).map((m) => ({
    id: m.id,
    restaurantId: m.restaurant_id,
    categoryId: m.category_id || categories[0]?.id || '',
    name: m.name,
    description: m.description || '',
    priceFcfa: m.price_fcfa,
    imageUrl: m.image_url || '/images/app-hero-dish.jpg',
    options: Array.isArray(m.options) ? (m.options as string[]) : [],
    isAvailable: Boolean(m.is_available),
    isPopular: Boolean(m.is_popular),
    rating: '4.9',
    reviewsCount: 'Menu'
  }));

  const deliveryZones: DeliveryZone[] = (zonesRes.data || []).map((z) => ({
    id: z.id,
    restaurantId: z.restaurant_id,
    name: z.name,
    maxDistanceKm: Number(z.max_distance_km ?? 1.8),
    etaMinutes: z.eta_minutes || '15–20 min',
    deliveryFeeFcfa: z.delivery_fee_fcfa ?? 500,
    centerLat: Number(z.center_lat ?? 14.7167),
    centerLng: Number(z.center_lng ?? -17.4677),
    isHotZone: Boolean(z.is_hot_zone),
    isActive: Boolean(z.is_active)
  }));

  const zoneNameById = new Map(deliveryZones.map((z) => [z.id, z.name]));

  const deliveryRiders: DeliveryRider[] = (ridersRes.data || []).map((dr) => ({
    id: dr.id,
    restaurantId: dr.restaurant_id,
    name: dr.name,
    phone: dr.phone,
    zoneId: dr.zone_id || deliveryZones[0]?.id || '',
    zoneName: zoneNameById.get(dr.zone_id) || 'Centre',
    vehicle: (dr.vehicle as RiderVehicle) || 'scooter',
    status: (dr.status as RiderStatus) || 'available',
    deliveriesToday: dr.deliveries_today ?? 0,
    totalDeliveries: dr.total_deliveries ?? 0,
    rating: String(dr.rating ?? '5.0')
  }));

  const riderById = new Map(deliveryRiders.map((dr) => [dr.id, dr]));

  const orders: Order[] = (ordersRes.data || []).map((o) => {
    const rawItems = Array.isArray(o.order_items) ? o.order_items : [];
    const items: OrderItem[] = rawItems.map((oi: Record<string, unknown>) => ({
      id: String(oi.id),
      menuItemId: String(oi.menu_item_id || ''),
      dishName: String(oi.dish_name_snapshot || 'Plat'),
      unitPriceFcfa: Number(oi.unit_price_fcfa || 0),
      quantity: Number(oi.quantity || 1),
      selectedOption: String(oi.selected_option || '')
    }));
    const rider = o.rider_id ? riderById.get(o.rider_id) : undefined;
    return {
      id: o.id,
      restaurantId: o.restaurant_id,
      orderNumber: o.order_number,
      trackingToken: o.tracking_token,
      source: (o.source as OrderSource) || 'counter',
      serviceMode: (o.service_mode as ServiceMode) || 'dine_in',
      tableOrZone: o.table_or_zone || 'Comptoir',
      customerName: o.customer_name || 'Client',
      customerPhone: o.customer_phone || '',
      paymentMethod: (o.payment_method as PaymentMethod) || 'wave',
      paymentStatus: (o.payment_status as PaymentStatus) || 'pending',
      status: (o.status as OrderStatus) || 'pending',
      totalFcfa: o.total_fcfa ?? 0,
      zoneId: o.zone_id || undefined,
      zoneName: o.zone_name || (o.zone_id ? zoneNameById.get(o.zone_id) : undefined),
      riderId: o.rider_id || undefined,
      riderName: rider?.name,
      riderPhone: rider?.phone,
      deliveryFeeFcfa: o.delivery_fee_fcfa ?? 0,
      gpsTracking: o.gps_tracking || undefined,
      notes: o.notes || '',
      items,
      synced: true,
      createdAt: o.created_at,
      updatedAt: o.updated_at
    };
  });

  const customers: Customer[] = (customersRes.data || []).map((c) => ({
    id: c.id,
    restaurantId: c.restaurant_id,
    name: c.name,
    phone: c.phone,
    neighborhood: c.neighborhood || '',
    ordersCount: c.orders_count ?? 1,
    totalSpentFcfa: c.total_spent_fcfa ?? 0,
    preferredPayment: (c.preferred_payment as PaymentMethod) || 'wave',
    lastOrderAt: c.last_order_at
  }));

  const calendarEvents: CalendarEvent[] = (eventsRes.data || []).map((e) => ({
    id: e.id,
    restaurantId: e.restaurant_id,
    date: e.event_date,
    time: e.event_time || '13:00',
    title: e.title,
    type: (e.event_type as CalendarEventType) || 'reservation',
    customerName: e.customer_name || undefined,
    customerPhone: e.customer_phone || undefined,
    guestsCount: e.guests_count ?? undefined,
    notes: e.notes || undefined,
    isDone: Boolean(e.is_done),
    createdAt: e.created_at
  }));

  return {
    user,
    restaurant,
    subscription,
    categories,
    menuItems,
    orders,
    customers,
    deliveryZones,
    deliveryRiders,
    calendarEvents
  };
}

export async function signUpRestaurantCloud(params: {
  fullName: string;
  email: string;
  password: string;
  restaurantName: string;
  slug: string;
  city: string;
  country: string;
  whatsappPhone: string;
  template: StarterTemplate;
}): Promise<{ ok: boolean; bundle?: CloudWorkspaceBundle; needsEmailConfirm?: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: 'Supabase non configuré.' };

  const redirectUrl =
    typeof window !== 'undefined' && window.location.origin
      ? `${window.location.origin}/`
      : undefined;

  const { data: signUpData, error: signUpErr } = await supabase.auth.signUp({
    email: params.email.trim().toLowerCase(),
    password: params.password,
    options: {
      emailRedirectTo: redirectUrl,
      data: {
        full_name: params.fullName.trim(),
        restaurant_name: params.restaurantName.trim(),
        restaurant_slug: params.slug,
        city: params.city.trim() || 'Dakar',
        country: params.country.trim() || 'Sénégal',
        whatsapp_phone: params.whatsappPhone.trim(),
        template: params.template
      }
    }
  });

  if (signUpErr) {
    return { ok: false, error: signUpErr.message };
  }

  if (!signUpData.session) {
    return {
      ok: true,
      needsEmailConfirm: true,
      error:
        'Compte créé ! Cliquez sur le lien de confirmation reçu par email puis connectez-vous : votre restaurant sera initialisé automatiquement.'
    };
  }

  const prov = await provisionRestaurantFromMetadata({
    restaurantName: params.restaurantName,
    slug: params.slug,
    city: params.city,
    country: params.country,
    whatsappPhone: params.whatsappPhone,
    template: params.template
  });

  if (!prov.ok) {
    return {
      ok: false,
      error: prov.error || 'Impossible de créer le restaurant dans Supabase.'
    };
  }

  const bundle = await fetchCloudWorkspaceForCurrentSession();
  if (!bundle) {
    return { ok: false, error: 'Restaurant créé mais chargement impossible. Rechargez la page.' };
  }
  return { ok: true, bundle };
}

export async function signInCloud(
  email: string,
  password: string
): Promise<{ ok: boolean; bundle?: CloudWorkspaceBundle; error?: string }> {
  if (!supabase) return { ok: false, error: 'Supabase non configuré.' };

  const { error } = await supabase.auth.signInWithPassword({
    email: email.trim().toLowerCase(),
    password
  });

  if (error) {
    return { ok: false, error: error.message };
  }

  const bundle = await fetchCloudWorkspaceForCurrentSession();
  if (!bundle) {
    return {
      ok: false,
      error: 'Connexion réussie, mais aucun restaurant n’est encore associé à ce compte.'
    };
  }
  return { ok: true, bundle };
}

export async function signOutCloud(): Promise<void> {
  if (!supabase) return;
  await supabase.auth.signOut();
}

// ============================================================================
// SYNCHRONISATION ASYNCHRONE DES MUTATIONS VERS SUPABASE POSTGRESQL
// ============================================================================

export function syncCategoryInsert(cat: Category) {
  if (!supabase || !isUuid(cat.restaurantId) || !isUuid(cat.id)) return;
  void supabase
    .from('categories')
    .insert({
      id: cat.id,
      restaurant_id: cat.restaurantId,
      name: cat.name,
      emoji: cat.emoji,
      sort_order: cat.sortOrder
    })
    .then(({ error }) => reportCloudError('Ajout catégorie', error));
}

export function syncCategoryDelete(restaurantId: string, categoryId: string) {
  if (!supabase || !isUuid(restaurantId) || !isUuid(categoryId)) return;
  void supabase
    .from('categories')
    .delete()
    .eq('id', categoryId)
    .eq('restaurant_id', restaurantId)
    .then(({ error }) => reportCloudError('Suppression catégorie', error));
}

export function syncMenuItemInsert(item: MenuItem) {
  if (!supabase || !isUuid(item.restaurantId) || !isUuid(item.id)) return;
  void supabase
    .from('menu_items')
    .insert({
      id: item.id,
      restaurant_id: item.restaurantId,
      category_id: isUuid(item.categoryId) ? item.categoryId : null,
      name: item.name,
      description: item.description,
      price_fcfa: item.priceFcfa,
      image_url: item.imageUrl,
      options: item.options,
      is_available: item.isAvailable,
      is_popular: item.isPopular
    })
    .then(({ error }) => reportCloudError('Ajout plat', error));
}

export function syncMenuItemUpdate(
  restaurantId: string,
  itemId: string,
  patch: Partial<{
    categoryId: string;
    name: string;
    description: string;
    priceFcfa: number;
    imageUrl: string;
    options: string[];
    isAvailable: boolean;
    isPopular: boolean;
  }>
) {
  if (!supabase || !isUuid(restaurantId) || !isUuid(itemId)) return;
  const row: Record<string, unknown> = {};
  if (patch.categoryId !== undefined) row.category_id = isUuid(patch.categoryId) ? patch.categoryId : null;
  if (patch.name !== undefined) row.name = patch.name;
  if (patch.description !== undefined) row.description = patch.description;
  if (patch.priceFcfa !== undefined) row.price_fcfa = patch.priceFcfa;
  if (patch.imageUrl !== undefined) row.image_url = patch.imageUrl;
  if (patch.options !== undefined) row.options = patch.options;
  if (patch.isAvailable !== undefined) row.is_available = patch.isAvailable;
  if (patch.isPopular !== undefined) row.is_popular = patch.isPopular;
  if (Object.keys(row).length === 0) return;

  void supabase.from('menu_items').update(row).eq('id', itemId).eq('restaurant_id', restaurantId);
}

export function syncMenuItemDelete(restaurantId: string, itemId: string) {
  if (!supabase || !isUuid(restaurantId) || !isUuid(itemId)) return;
  void supabase.from('menu_items').delete().eq('id', itemId).eq('restaurant_id', restaurantId);
}

export function syncOrderInsert(order: Order, customer?: Customer | null) {
  if (!supabase || !isUuid(order.restaurantId) || !isUuid(order.id)) return;
  const client = supabase;
  void (async () => {
    const { error } = await client.from('orders').insert({
      id: order.id,
      restaurant_id: order.restaurantId,
      order_number: order.orderNumber,
      tracking_token: isUuid(order.trackingToken) ? order.trackingToken : newUuid(),
      source: order.source,
      service_mode: order.serviceMode,
      table_or_zone: order.tableOrZone,
      customer_name: order.customerName,
      customer_phone: order.customerPhone,
      payment_method: order.paymentMethod,
      payment_status: order.paymentStatus,
      status: order.status,
      total_fcfa: order.totalFcfa,
      zone_id: isUuid(order.zoneId) ? order.zoneId : null,
      zone_name: order.zoneName || null,
      rider_id: isUuid(order.riderId) ? order.riderId : null,
      delivery_fee_fcfa: order.deliveryFeeFcfa ?? 0,
      gps_tracking: order.gpsTracking ?? null,
      notes: order.notes || ''
    });

    if (error) {
      reportCloudError('Création commande', error);
      return;
    }

    if (order.items.length > 0) {
      const { error: itemsErr } = await client.from('order_items').insert(
        order.items.map((oi) => ({
          id: isUuid(oi.id) ? oi.id : newUuid(),
          order_id: order.id,
          menu_item_id: isUuid(oi.menuItemId) ? oi.menuItemId : null,
          dish_name_snapshot: oi.dishName,
          unit_price_fcfa: oi.unitPriceFcfa,
          quantity: oi.quantity,
          selected_option: oi.selectedOption
        }))
      );
      reportCloudError('Lignes commande', itemsErr);
    }

    if (customer && customer.phone) {
      const { error: custErr } = await client.from('customers').upsert(
        {
          id: isUuid(customer.id) ? customer.id : newUuid(),
          restaurant_id: order.restaurantId,
          name: customer.name,
          phone: customer.phone,
          neighborhood: customer.neighborhood,
          orders_count: customer.ordersCount,
          total_spent_fcfa: customer.totalSpentFcfa,
          preferred_payment: customer.preferredPayment,
          last_order_at: customer.lastOrderAt
        },
        { onConflict: 'restaurant_id,phone' }
      );
      reportCloudError('Enregistrement client', custErr);
    }
  })();
}

export function syncOrderUpdate(
  restaurantId: string,
  orderId: string,
  patch: Partial<{
    status: OrderStatus;
    paymentStatus: PaymentStatus;
    riderId: string | null;
    gpsTracking: Order['gpsTracking'];
  }>
) {
  if (!supabase || !isUuid(restaurantId) || !isUuid(orderId)) return;
  const row: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (patch.status !== undefined) row.status = patch.status;
  if (patch.paymentStatus !== undefined) row.payment_status = patch.paymentStatus;
  if (patch.riderId !== undefined) row.rider_id = isUuid(patch.riderId) ? patch.riderId : null;
  if (patch.gpsTracking !== undefined) row.gps_tracking = patch.gpsTracking ?? null;

  void supabase.from('orders').update(row).eq('id', orderId).eq('restaurant_id', restaurantId);
}

export function syncOrderDelete(restaurantId: string, orderId: string) {
  if (!supabase || !isUuid(restaurantId) || !isUuid(orderId)) return;
  void supabase.from('orders').delete().eq('id', orderId).eq('restaurant_id', restaurantId);
}

export function syncCustomerDelete(restaurantId: string, customerId: string) {
  if (!supabase || !isUuid(restaurantId) || !isUuid(customerId)) return;
  void supabase.from('customers').delete().eq('id', customerId).eq('restaurant_id', restaurantId);
}

export function syncDeliveryZoneInsert(zone: DeliveryZone) {
  if (!supabase || !isUuid(zone.restaurantId) || !isUuid(zone.id)) return;
  void supabase.from('delivery_zones').insert({
    id: zone.id,
    restaurant_id: zone.restaurantId,
    name: zone.name,
    max_distance_km: zone.maxDistanceKm,
    eta_minutes: zone.etaMinutes,
    delivery_fee_fcfa: zone.deliveryFeeFcfa,
    center_lat: zone.centerLat,
    center_lng: zone.centerLng,
    is_hot_zone: zone.isHotZone,
    is_active: zone.isActive
  });
}

export function syncDeliveryZoneToggle(restaurantId: string, zoneId: string, isActive: boolean) {
  if (!supabase || !isUuid(restaurantId) || !isUuid(zoneId)) return;
  void supabase
    .from('delivery_zones')
    .update({ is_active: isActive })
    .eq('id', zoneId)
    .eq('restaurant_id', restaurantId);
}

export function syncDeliveryRiderInsert(rider: DeliveryRider) {
  if (!supabase || !isUuid(rider.restaurantId) || !isUuid(rider.id)) return;
  void supabase.from('delivery_riders').insert({
    id: rider.id,
    restaurant_id: rider.restaurantId,
    zone_id: isUuid(rider.zoneId) ? rider.zoneId : null,
    name: rider.name,
    phone: rider.phone,
    vehicle: rider.vehicle,
    status: rider.status,
    deliveries_today: rider.deliveriesToday,
    total_deliveries: rider.totalDeliveries,
    rating: Number(rider.rating) || 5.0
  });
}

export function syncDeliveryRiderUpdate(
  restaurantId: string,
  riderId: string,
  patch: Partial<{ status: RiderStatus; deliveriesToday: number; totalDeliveries: number }>
) {
  if (!supabase || !isUuid(restaurantId) || !isUuid(riderId)) return;
  const row: Record<string, unknown> = {};
  if (patch.status !== undefined) row.status = patch.status;
  if (patch.deliveriesToday !== undefined) row.deliveries_today = patch.deliveriesToday;
  if (patch.totalDeliveries !== undefined) row.total_deliveries = patch.totalDeliveries;
  if (Object.keys(row).length === 0) return;

  void supabase
    .from('delivery_riders')
    .update(row)
    .eq('id', riderId)
    .eq('restaurant_id', restaurantId);
}

export function syncCalendarEventInsert(evt: CalendarEvent) {
  if (!supabase || !isUuid(evt.restaurantId) || !isUuid(evt.id)) return;
  void supabase.from('calendar_events').insert({
    id: evt.id,
    restaurant_id: evt.restaurantId,
    event_date: evt.date,
    event_time: evt.time,
    title: evt.title,
    event_type: evt.type,
    customer_name: evt.customerName || null,
    customer_phone: evt.customerPhone || null,
    guests_count: evt.guestsCount ?? null,
    notes: evt.notes || null,
    is_done: evt.isDone
  });
}

export function syncCalendarEventToggle(restaurantId: string, eventId: string, isDone: boolean) {
  if (!supabase || !isUuid(restaurantId) || !isUuid(eventId)) return;
  void supabase
    .from('calendar_events')
    .update({ is_done: isDone })
    .eq('id', eventId)
    .eq('restaurant_id', restaurantId);
}

export function syncCalendarEventDelete(restaurantId: string, eventId: string) {
  if (!supabase || !isUuid(restaurantId) || !isUuid(eventId)) return;
  void supabase
    .from('calendar_events')
    .delete()
    .eq('id', eventId)
    .eq('restaurant_id', restaurantId);
}

export function syncRestaurantUpdate(restaurantId: string, patch: Partial<Restaurant>) {
  if (!supabase || !isUuid(restaurantId)) return;
  const row: Record<string, unknown> = {};
  if (patch.name !== undefined) row.name = patch.name;
  if (patch.locality !== undefined) row.locality = patch.locality;
  if (patch.city !== undefined) row.city = patch.city;
  if (patch.country !== undefined) row.country = patch.country;
  if (patch.whatsappPhone !== undefined) row.whatsapp_phone = patch.whatsappPhone;
  if (patch.waveMerchantPhone !== undefined) row.wave_merchant_phone = patch.waveMerchantPhone;
  if (patch.omMerchantPhone !== undefined) row.om_merchant_phone = patch.omMerchantPhone;
  if (patch.riderPin !== undefined) row.rider_pin = patch.riderPin;
  if (patch.themeMode !== undefined) row.theme_mode = patch.themeMode;
  if (patch.isOpen !== undefined) row.is_open = patch.isOpen;
  if (Object.keys(row).length === 0) return;

  void supabase.from('restaurants').update(row).eq('id', restaurantId);
}

// ============================================================================
// FILE D'ATTENTE HORS-LIGNE (OUTBOX) + REALTIME + STORAGE + RPCS PUBLIQUES
// ============================================================================

const CLOUD_OUTBOX_KEY = 'foodi_cloud_outbox_v1';

interface OutboxAction {
  id: string;
  kind: 'order_insert' | 'order_update';
  payload: unknown;
  createdAt: string;
}

export function getCloudOutboxCount(): number {
  try {
    const raw = localStorage.getItem(CLOUD_OUTBOX_KEY);
    if (!raw) return 0;
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr.length : 0;
  } catch {
    return 0;
  }
}

export function enqueueCloudOutbox(kind: OutboxAction['kind'], payload: unknown): void {
  try {
    const raw = localStorage.getItem(CLOUD_OUTBOX_KEY);
    const list: OutboxAction[] = raw ? JSON.parse(raw) : [];
    list.push({ id: newUuid(), kind, payload, createdAt: new Date().toISOString() });
    localStorage.setItem(CLOUD_OUTBOX_KEY, JSON.stringify(list.slice(-50)));
  } catch {
    // ignore storage limits
  }
}

export async function flushCloudOutbox(): Promise<number> {
  if (!supabase) return 0;
  let list: OutboxAction[] = [];
  try {
    const raw = localStorage.getItem(CLOUD_OUTBOX_KEY);
    if (!raw) return 0;
    list = JSON.parse(raw);
  } catch {
    return 0;
  }
  if (!Array.isArray(list) || list.length === 0) return 0;

  let flushed = 0;
  const remaining: OutboxAction[] = [];
  for (const item of list) {
    try {
      if (item.kind === 'order_insert') {
        const { order, customer } = item.payload as { order: Order; customer?: Customer | null };
        syncOrderInsert(order, customer);
        flushed += 1;
      } else if (item.kind === 'order_update') {
        const { restaurantId, orderId, patch } = item.payload as {
          restaurantId: string;
          orderId: string;
          patch: Parameters<typeof syncOrderUpdate>[2];
        };
        syncOrderUpdate(restaurantId, orderId, patch);
        flushed += 1;
      }
    } catch {
      remaining.push(item);
    }
  }

  try {
    if (remaining.length === 0) localStorage.removeItem(CLOUD_OUTBOX_KEY);
    else localStorage.setItem(CLOUD_OUTBOX_KEY, JSON.stringify(remaining));
  } catch {
    // ignore
  }
  return flushed;
}

export async function syncPlanChange(
  restaurantId: string,
  plan: PlanId,
  billingCycle: BillingCycle
): Promise<boolean> {
  if (!supabase || !isUuid(restaurantId)) return false;
  const { error } = await supabase.rpc('request_plan_change', {
    p_restaurant_id: restaurantId,
    p_plan: plan,
    p_billing_cycle: billingCycle
  });
  return !error;
}

export async function uploadDishImageToStorage(
  restaurantId: string,
  blob: Blob
): Promise<{ ok: boolean; publicUrl?: string; error?: string }> {
  if (!supabase || !isUuid(restaurantId)) {
    return { ok: false, error: 'Mode local actif' };
  }
  const filePath = `${restaurantId}/${newUuid()}.jpg`;
  const { error } = await supabase.storage.from('dish-images').upload(filePath, blob, {
    contentType: blob.type || 'image/jpeg',
    cacheControl: '31536000',
    upsert: false
  });
  if (error) {
    return { ok: false, error: error.message };
  }
  const { data } = supabase.storage.from('dish-images').getPublicUrl(filePath);
  return { ok: true, publicUrl: data.publicUrl };
}

export function subscribeRestaurantRealtime(
  restaurantId: string,
  onRemoteChange: (table: string, eventType: string) => void
): () => void {
  if (!supabase || !isUuid(restaurantId)) return () => {};
  const client = supabase;
  const tables = [
    'orders',
    'menu_items',
    'categories',
    'customers',
    'delivery_zones',
    'delivery_riders',
    'calendar_events'
  ];

  let channel = client.channel(`foodi-rt-${restaurantId}`);
  for (const tbl of tables) {
    channel = channel.on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: tbl,
        filter: `restaurant_id=eq.${restaurantId}`
      },
      (payload) => {
        onRemoteChange(tbl, payload.eventType);
      }
    );
  }
  channel.subscribe();

  return () => {
    void client.removeChannel(channel);
  };
}

export async function fetchPublicMenuCloud(slug: string): Promise<{
  restaurant: Restaurant | null;
  categories: Category[];
  menuItems: MenuItem[];
  deliveryZones: DeliveryZone[];
} | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.rpc('get_public_menu', { p_slug: slug });
  if (error || !data) return null;
  const parsed = data as {
    restaurant?: Restaurant | null;
    categories?: Category[];
    menuItems?: MenuItem[];
    deliveryZones?: DeliveryZone[];
  };
  if (!parsed.restaurant) return null;
  return {
    restaurant: parsed.restaurant,
    categories: Array.isArray(parsed.categories) ? parsed.categories : [],
    menuItems: Array.isArray(parsed.menuItems) ? parsed.menuItems : [],
    deliveryZones: Array.isArray(parsed.deliveryZones) ? parsed.deliveryZones : []
  };
}

export async function createPublicOrderCloud(params: {
  slug: string;
  serviceMode: ServiceMode;
  tableOrZone: string;
  zoneId?: string;
  customerName: string;
  customerPhone: string;
  paymentMethod: PaymentMethod;
  notes?: string;
  items: Array<{ menuItemId: string; quantity: number; selectedOption: string }>;
}): Promise<{
  ok: boolean;
  trackingToken?: string;
  orderNumber?: string;
  totalFcfa?: number;
  error?: string;
}> {
  if (!supabase) return { ok: false, error: 'Supabase non configuré' };

  const { data, error } = await supabase.rpc('create_public_order', {
    p_slug: params.slug,
    p_service_mode: params.serviceMode,
    p_table_or_zone: params.tableOrZone,
    p_customer_name: params.customerName,
    p_customer_phone: params.customerPhone,
    p_payment_method: params.paymentMethod,
    p_items: params.items.map((i) => ({
      menu_item_id: i.menuItemId,
      quantity: i.quantity,
      selected_option: i.selectedOption
    })),
    p_zone_id: isUuid(params.zoneId) ? params.zoneId : null,
    p_notes: params.notes || ''
  });

  if (error || !data) {
    return { ok: false, error: error?.message || "Impossible d'envoyer la commande." };
  }

  const res = data as {
    tracking_token?: string;
    order_number?: string;
    total_fcfa?: number;
  };
  return {
    ok: true,
    trackingToken: res.tracking_token,
    orderNumber: res.order_number,
    totalFcfa: res.total_fcfa
  };
}

export async function fetchPublicOrderTrackingCloud(
  token: string
): Promise<{ order: Order | null; restaurant: Restaurant | null } | null> {
  if (!supabase || !isUuid(token)) return null;
  const { data, error } = await supabase.rpc('get_public_order_tracking', { p_token: token });
  if (error || !data) return null;
  const parsed = data as { order?: Order | null; restaurant?: Restaurant | null };
  if (!parsed.order || !parsed.restaurant) return null;
  return { order: parsed.order, restaurant: parsed.restaurant };
}

export async function fetchRiderPortalCloud(
  slug: string,
  pin: string
): Promise<{
  ok: boolean;
  unauthorized?: boolean;
  error?: string;
  restaurant?: Restaurant;
  zones?: DeliveryZone[];
  riders?: DeliveryRider[];
  deliveryOrders?: Order[];
}> {
  if (!supabase) return { ok: false, error: 'Supabase non configuré' };
  const { data, error } = await supabase.rpc('get_rider_portal_data', {
    p_slug: slug,
    p_pin: pin
  });
  if (error || !data) {
    return { ok: false, error: error?.message || 'Erreur de connexion au portail livreur' };
  }
  const parsed = data as {
    error?: string;
    unauthorized?: boolean;
    restaurant?: Restaurant;
    zones?: DeliveryZone[];
    riders?: DeliveryRider[];
    deliveryOrders?: Order[];
  };
  if (parsed.error || !parsed.restaurant) {
    return {
      ok: false,
      unauthorized: Boolean(parsed.unauthorized),
      error: parsed.error || 'Restaurant introuvable'
    };
  }
  return {
    ok: true,
    restaurant: parsed.restaurant,
    zones: parsed.zones ?? [],
    riders: parsed.riders ?? [],
    deliveryOrders: parsed.deliveryOrders ?? []
  };
}

export async function riderUpdateProgressCloud(params: {
  slug: string;
  pin: string;
  orderId?: string;
  nextStatus?: 'on_way' | 'delivered';
  gpsTracking?: Order['gpsTracking'];
  riderId?: string;
  riderStatus?: RiderStatus;
}): Promise<boolean> {
  if (!supabase) return false;
  const { error } = await supabase.rpc('rider_update_order_progress', {
    p_slug: params.slug,
    p_pin: params.pin,
    p_order_id: isUuid(params.orderId) ? params.orderId : null,
    p_next_status: params.nextStatus ?? null,
    p_gps_tracking: params.gpsTracking ?? null,
    p_rider_id: isUuid(params.riderId) ? params.riderId : null,
    p_rider_status: params.riderStatus ?? null
  });
  return !error;
}
