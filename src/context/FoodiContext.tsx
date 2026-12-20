import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  buildStarterCalendarEvents,
  buildStarterCatalog,
  buildStarterDeliveryNetwork,
  createInitialDatabase,
  FOODI_PLANS,
  simpleHash
} from '../lib/seedData';
import { sanitizePhone, slugify } from '../lib/format';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import {
  getKitchenSoundEnabled,
  playKitchenOrderBell,
  setKitchenSoundEnabled
} from '../lib/kitchenSound';
import {
  enqueueCloudOutbox,
  fetchCloudWorkspaceForCurrentSession,
  flushCloudOutbox,
  getCloudOutboxCount,
  isUuid,
  joinRestaurantWithInviteCloud,
  newUuid,
  redeemCustomerLoyaltyCloud,
  setCloudErrorHandler,
  signInCloud,
  signOutCloud,
  signUpRestaurantCloud,
  subscribeRestaurantRealtime,
  syncCalendarEventDelete,
  syncCalendarEventInsert,
  syncCalendarEventToggle,
  syncCashClosureInsert,
  syncCategoryDelete,
  syncCategoryInsert,
  syncCustomerDelete,
  syncCustomerRelance,
  syncDeliveryRiderInsert,
  syncDeliveryRiderUpdate,
  syncDeliveryZoneInsert,
  syncDeliveryZoneToggle,
  syncMenuItemDelete,
  syncMenuItemInsert,
  syncMenuItemUpdate,
  syncOrderDelete,
  syncOrderInsert,
  syncOrderUpdate,
  syncPlanChange,
  syncPromoCodeDelete,
  syncPromoCodeInsert,
  syncPromoCodeUpdate,
  syncRestaurantUpdate,
  type CloudWorkspaceBundle
} from '../lib/supabaseSync';
import type {
  BillingCycle,
  CalendarEvent,
  CalendarEventType,
  CashClosure,
  Category,
  Customer,
  DeliveryRider,
  DeliveryZone,
  FoodiDatabase,
  GpsPoint,
  MenuItem,
  Order,
  OrderGpsTracking,
  OrderSource,
  OrderStatus,
  PaymentMethod,
  PlanId,
  PromoCode,
  PromoDiscountType,
  PromoValidationResult,
  Restaurant,
  RiderStatus,
  RiderVehicle,
  ServiceMode,
  StarterTemplate,
  Subscription,
  ThemeMode,
  UserAccount
} from '../types/foodi';

const DB_STORAGE_KEY = 'foodi_saas_db_v1';
const SESSION_STORAGE_KEY = 'foodi_saas_session_user_id_v1';

export interface JoinInvitePayload {
  inviteCode: string;
  fullName: string;
  email: string;
  password: string;
  hasExistingAccount?: boolean;
}

export interface CashClosureInput {
  closureDate: string;
  ordersCount: number;
  cancelledCount: number;
  grossRevenueFcfa: number;
  waveTotalFcfa: number;
  omTotalFcfa: number;
  cashTotalFcfa: number;
  unpaidTotalFcfa: number;
  expectedCashFcfa: number;
  countedCashFcfa: number;
  notes?: string;
}

export interface RegisterPayload {
  fullName: string;
  email: string;
  password: string;
  restaurantName: string;
  city: string;
  country: string;
  whatsappPhone: string;
  template: StarterTemplate;
}

export interface PromoCodeInput {
  code: string;
  label: string;
  discountType: PromoDiscountType;
  discountValue: number;
  minOrderFcfa?: number;
  maxUses?: number | null;
  expiresAt?: string | null;
}

export interface CreateOrderInput {
  restaurantId: string;
  source: OrderSource;
  serviceMode: ServiceMode;
  tableOrZone: string;
  zoneId?: string;
  customerName: string;
  customerPhone: string;
  paymentMethod: PaymentMethod;
  markPaid?: boolean;
  notes?: string;
  promoCode?: string;
  items: Array<{
    menuItemId: string;
    quantity: number;
    selectedOption: string;
  }>;
}

export interface DeliveryZoneInput {
  name: string;
  maxDistanceKm: number;
  etaMinutes: string;
  deliveryFeeFcfa: number;
  centerLat?: number;
  centerLng?: number;
}

export interface DeliveryRiderInput {
  name: string;
  phone: string;
  zoneId: string;
  zoneName?: string;
  vehicle: RiderVehicle;
}

export interface MenuItemInput {
  categoryId: string;
  name: string;
  description: string;
  priceFcfa: number;
  imageUrl: string;
  options: string[];
  isPopular: boolean;
}

export interface CategoryInput {
  name: string;
  emoji: string;
}

export interface CalendarEventInput {
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  title: string;
  type: CalendarEventType;
  customerName?: string;
  customerPhone?: string;
  guestsCount?: number;
  notes?: string;
}

interface FoodiContextValue {
  db: FoodiDatabase;
  currentUser: UserAccount | null;
  currentRestaurant: Restaurant | null;
  currentSubscription: Subscription | null;
  categories: Category[];
  menuItems: MenuItem[];
  orders: Order[];
  customers: Customer[];
  deliveryZones: DeliveryZone[];
  deliveryRiders: DeliveryRider[];
  calendarEvents: CalendarEvent[];
  cashClosures: CashClosure[];
  promoCodes: PromoCode[];
  kitchenSoundEnabled: boolean;
  toggleKitchenSound: () => void;
  testKitchenSound: () => void;
  isOnline: boolean;
  simulatedOffline: boolean;
  pendingSyncCount: number;
  supabaseReady: boolean;
  isCloudSession: boolean;
  toastMessage: string | null;
  showToast: (msg: string) => void;
  login: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  loginDemo: () => void;
  logout: () => void;
  registerRestaurant: (payload: RegisterPayload) => Promise<{ ok: boolean; error?: string }>;
  joinWithInviteCode: (payload: JoinInvitePayload) => Promise<{ ok: boolean; error?: string }>;
  addCashClosure: (input: CashClosureInput) => CashClosure | null;
  addPromoCode: (input: PromoCodeInput) => { ok: boolean; promo?: PromoCode; error?: string };
  togglePromoCode: (promoId: string) => void;
  deletePromoCode: (promoId: string) => void;
  validatePromoCodeLocal: (
    restaurantId: string,
    rawCode: string,
    subtotalFcfa: number
  ) => PromoValidationResult;
  redeemCustomerLoyalty: (
    customerId: string,
    pointsCost?: number
  ) => Promise<{ ok: boolean; error?: string }>;
  markCustomerRelanced: (customerId: string) => void;
  addCategory: (input: CategoryInput) => { ok: boolean; category?: Category; error?: string };
  deleteCategory: (id: string) => { ok: boolean; error?: string };
  addMenuItem: (input: MenuItemInput) => MenuItem | null;
  updateMenuItem: (id: string, input: Partial<MenuItemInput>) => void;
  deleteMenuItem: (id: string) => void;
  toggleItemAvailability: (id: string) => void;
  createOrder: (input: CreateOrderInput) => { ok: boolean; order?: Order; error?: string };
  updateOrderStatus: (orderId: string, status: OrderStatus) => void;
  toggleOrderPaid: (orderId: string) => void;
  deleteOrder: (orderId: string) => void;
  deleteCustomer: (customerId: string) => void;
  addCalendarEvent: (input: CalendarEventInput) => CalendarEvent | null;
  toggleCalendarEventDone: (eventId: string) => void;
  deleteCalendarEvent: (eventId: string) => void;
  addDeliveryZone: (input: DeliveryZoneInput) => DeliveryZone | null;
  toggleDeliveryZone: (zoneId: string) => void;
  addDeliveryRider: (input: DeliveryRiderInput) => DeliveryRider | null;
  updateRiderStatus: (riderId: string, status: RiderStatus) => void;
  assignRiderToOrder: (orderId: string, riderId: string) => void;
  riderAdvanceDelivery: (orderId: string, nextStatus: 'on_way' | 'delivered') => void;
  updateOrderGps: (
    orderId: string,
    patch: {
      progressPct?: number;
      riderLocation?: GpsPoint;
      mode?: 'simulated' | 'device_gps';
      isLive?: boolean;
    }
  ) => void;
  updateRestaurantSettings: (patch: Partial<Restaurant>) => void;
  setThemeMode: (mode: ThemeMode) => void;
  selectPlan: (plan: PlanId, billingCycle: BillingCycle) => void;
  toggleSimulatedOffline: () => void;
  syncOfflineQueue: () => void;
  getRestaurantBySlug: (slug: string) => Restaurant | null;
  getPublicMenuBySlug: (slug: string) => {
    restaurant: Restaurant | null;
    categories: Category[];
    menuItems: MenuItem[];
    deliveryZones: DeliveryZone[];
    deliveryRiders: DeliveryRider[];
  };
  getPublicRiderPortalData: (slug?: string) => {
    restaurant: Restaurant | null;
    zones: DeliveryZone[];
    riders: DeliveryRider[];
    deliveryOrders: Order[];
  };
  getOrderByTrackingToken: (token: string) => { order: Order | null; restaurant: Restaurant | null };
}

const FoodiContext = createContext<FoodiContextValue | null>(null);

function getNextTicketNumberForRestaurant(resto: Restaurant, allOrders: Order[]): number {
  const maxSequential = allOrders
    .filter((o) => o.restaurantId === resto.id)
    .reduce((maxVal, ord) => {
      const m = ord.orderNumber.match(/^Ticket N°\s*(\d+)$/i);
      if (!m) return maxVal;
      const parsed = parseInt(m[1], 10);
      return Number.isFinite(parsed) ? Math.max(maxVal, parsed) : maxVal;
    }, 0);
  const storedNext =
    typeof resto.nextTicketNumber === 'number' && resto.nextTicketNumber >= 1
      ? resto.nextTicketNumber
      : 1;
  return Math.max(storedNext, maxSequential + 1);
}

function formatTicketLabel(orderNumber: string): string {
  return orderNumber.toLowerCase().startsWith('ticket') ? orderNumber : `Ticket ${orderNumber}`;
}

function buildInitialGpsTracking(zone: DeliveryZone, progressPct = 0, isLive = false): OrderGpsTracking {
  const lat = zone.centerLat || 14.7167;
  const lng = zone.centerLng || -17.4677;
  const origin: GpsPoint = { lat: Number((lat - 0.0075).toFixed(5)), lng: Number((lng - 0.0082).toFixed(5)) };
  const destination: GpsPoint = { lat: Number((lat + 0.0062).toFixed(5)), lng: Number((lng + 0.0068).toFixed(5)) };
  const t = Math.max(0, Math.min(1, progressPct / 100));
  const riderLocation: GpsPoint = {
    lat: Number((origin.lat + (destination.lat - origin.lat) * t).toFixed(5)),
    lng: Number((origin.lng + (destination.lng - origin.lng) * t).toFixed(5))
  };
  const remainingKm = Number((zone.maxDistanceKm * (1 - t)).toFixed(2));
  const etaMinutesLeft = Math.max(1, Math.round(14 * (1 - t)));

  return {
    origin,
    destination,
    riderLocation,
    progressPct,
    distanceRemainingKm: remainingKm,
    etaMinutesLeft: progressPct >= 100 ? 0 : etaMinutesLeft,
    mode: 'simulated',
    isLive,
    updatedAt: new Date().toISOString()
  };
}

function hydrateDatabase(parsed: FoodiDatabase): FoodiDatabase {
  const cloudRestoIds = new Set(
    parsed.restaurants.filter((r) => isUuid(r.id)).map((r) => r.id)
  );

  // Purge toute ancienne donnée fictive non-UUID (ex: Moussa Diallo...) qui aurait été injectée localement sur un vrai restaurant Supabase
  const existingZones = (Array.isArray(parsed.deliveryZones) ? parsed.deliveryZones : [])
    .filter((z) => !cloudRestoIds.has(z.restaurantId) || isUuid(z.id))
    .map((z) => ({
      ...z,
      centerLat: typeof z.centerLat === 'number' ? z.centerLat : 14.7167,
      centerLng: typeof z.centerLng === 'number' ? z.centerLng : -17.4677
    }));
  const existingRiders = (Array.isArray(parsed.deliveryRiders) ? parsed.deliveryRiders : []).filter(
    (r) => !cloudRestoIds.has(r.restaurantId) || isUuid(r.id)
  );
  const hasCalendarField = Array.isArray(parsed.calendarEvents);
  const existingEvents = (hasCalendarField ? parsed.calendarEvents ?? [] : []).filter(
    (e) => !cloudRestoIds.has(e.restaurantId) || isUuid(e.id)
  );

  // Hydrate les données de démo UNIQUEMENT pour le restaurant Démo local (jamais pour un vrai compte Cloud Supabase)
  for (const resto of parsed.restaurants) {
    if (resto.id !== 'resto_palais_thieb') continue;
    const hasZones = existingZones.some((z) => z.restaurantId === resto.id);
    const hasRiders = existingRiders.some((r) => r.restaurantId === resto.id);
    if (!hasZones || !hasRiders) {
      const starter = buildStarterDeliveryNetwork(resto.id, resto.city);
      if (!hasZones) existingZones.push(...starter.deliveryZones);
      if (!hasRiders) existingRiders.push(...starter.deliveryRiders);
    }
    if (!hasCalendarField) {
      existingEvents.push(...buildStarterCalendarEvents(resto.id));
    }
  }

  // Enrichit automatiquement les anciennes commandes de livraison sans livreur / GPS
  const hydratedOrders = (parsed.orders || []).map((ord) => {
    if (ord.serviceMode !== 'delivery') return ord;
    const zonesForResto = existingZones.filter((z) => z.restaurantId === ord.restaurantId);
    const matchedZone =
      zonesForResto.find((z) => z.id === ord.zoneId) ??
      zonesForResto.find((z) => z.name.toLowerCase() === (ord.tableOrZone || '').toLowerCase()) ??
      zonesForResto[0];
    if (!matchedZone) return ord;

    const matchedRider = ord.riderId
      ? existingRiders.find((r) => r.id === ord.riderId)
      : existingRiders.find((r) => r.restaurantId === ord.restaurantId && r.zoneId === matchedZone.id);

    const defaultProgress = ord.status === 'delivered' ? 100 : ord.status === 'on_way' ? 58 : 0;
    return {
      ...ord,
      zoneId: ord.zoneId ?? matchedZone.id,
      zoneName: ord.zoneName ?? matchedZone.name,
      estimatedMinutes: ord.estimatedMinutes ?? matchedZone.etaMinutes,
      deliveryFeeFcfa: ord.deliveryFeeFcfa ?? matchedZone.deliveryFeeFcfa,
      riderId: ord.riderId ?? matchedRider?.id,
      riderName: ord.riderName ?? matchedRider?.name,
      riderPhone: ord.riderPhone ?? matchedRider?.phone,
      gpsTracking:
        ord.gpsTracking ?? buildInitialGpsTracking(matchedZone, defaultProgress, ord.status === 'on_way')
    };
  });

  return {
    ...parsed,
    deliveryZones: existingZones,
    deliveryRiders: existingRiders,
    calendarEvents: existingEvents,
    orders: hydratedOrders
  };
}

function loadDatabase(): FoodiDatabase {
  try {
    const raw = localStorage.getItem(DB_STORAGE_KEY);
    if (!raw) {
      const seed = createInitialDatabase();
      localStorage.setItem(DB_STORAGE_KEY, JSON.stringify(seed));
      return seed;
    }
    const parsed = JSON.parse(raw) as FoodiDatabase;
    if (!parsed || !Array.isArray(parsed.restaurants)) {
      return createInitialDatabase();
    }
    return hydrateDatabase(parsed);
  } catch {
    return createInitialDatabase();
  }
}

export const FoodiProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [db, setDb] = useState<FoodiDatabase>(loadDatabase);
  const [sessionUserId, setSessionUserId] = useState<string | null>(() => {
    try {
      return localStorage.getItem(SESSION_STORAGE_KEY);
    } catch {
      return null;
    }
  });
  const [browserOnline, setBrowserOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [simulatedOffline, setSimulatedOffline] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const devSyncVersionRef = useRef<number>(0);
  const devSyncHydratedRef = useRef<boolean>(false);
  const applyingRemoteSyncRef = useRef<boolean>(false);

  const isOnline = browserOnline && !simulatedOffline;

  const showToast = (msg: string) => {
    setToastMessage(msg);
  };

  useEffect(() => {
    if (!toastMessage) return;
    const t = setTimeout(() => setToastMessage(null), 3200);
    return () => clearTimeout(t);
  }, [toastMessage]);

  // Persistance locale sécurisée + synchronisation Wi-Fi dev (PC <-> Smartphone QR)
  useEffect(() => {
    try {
      localStorage.setItem(DB_STORAGE_KEY, JSON.stringify(db));
    } catch {
      // Ignore quota errors
    }

    if (!import.meta.env.DEV || isSupabaseConfigured || !isOnline || !devSyncHydratedRef.current) return;
    if (applyingRemoteSyncRef.current) {
      applyingRemoteSyncRef.current = false;
      return;
    }

    fetch('/__foodi_dev_sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ db })
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { version?: number } | null) => {
        if (data && typeof data.version === 'number') {
          devSyncVersionRef.current = Math.max(devSyncVersionRef.current, data.version);
        }
      })
      .catch(() => {
        // Ignorer hors-ligne
      });
  }, [db, isOnline]);

  // Synchronisation temps réel Wi-Fi en mode dev (uniquement hors mode Supabase)
  useEffect(() => {
    if (!import.meta.env.DEV || isSupabaseConfigured) return;
    let active = true;

    const pullRemote = async (isInitial: boolean) => {
      if (!active || !navigator.onLine) return;
      try {
        const res = await fetch(`/__foodi_dev_sync?since=${devSyncVersionRef.current}`, {
          cache: 'no-store'
        });
        if (!res.ok) return;
        const data = (await res.json()) as {
          version?: number;
          unchanged?: boolean;
          db?: FoodiDatabase;
        };

        if (data.db && Array.isArray(data.db.restaurants)) {
          devSyncVersionRef.current = data.version ?? devSyncVersionRef.current;
          applyingRemoteSyncRef.current = true;
          setDb(hydrateDatabase(data.db));
        } else if (isInitial && (data.version ?? 0) === 0) {
          // Serveur dev fraîchement lancé : on pousse notre base locale
          const pushRes = await fetch('/__foodi_dev_sync', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ db: loadDatabase() })
          });
          if (pushRes.ok) {
            const pushed = (await pushRes.json()) as { version?: number };
            if (typeof pushed.version === 'number') {
              devSyncVersionRef.current = pushed.version;
            }
          }
        }
      } catch {
        // Ignorer erreur réseau temporaire
      } finally {
        if (isInitial) devSyncHydratedRef.current = true;
      }
    };

    void pullRemote(true);
    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') {
        void pullRemote(false);
      }
    }, 2000);

    return () => {
      active = false;
      clearInterval(interval);
    };
  }, []);

  // Synchronisation temps réel entre onglets (ex: Menu Client /m/:slug -> Écran Cuisine KDS)
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === DB_STORAGE_KEY && e.newValue) {
        try {
          setDb(hydrateDatabase(JSON.parse(e.newValue) as FoodiDatabase));
        } catch {
          // ignore
        }
      }
      if (e.key === SESSION_STORAGE_KEY) {
        setSessionUserId(e.newValue);
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  // Écouteur réseau natif PWA
  useEffect(() => {
    const onOnline = () => setBrowserOnline(true);
    const onOffline = () => setBrowserOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // Synchronisation automatique de la file hors-ligne dès retour réseau
  useEffect(() => {
    if (!isOnline) return;
    const unsynced = db.orders.filter((o) => !o.synced);
    if (unsynced.length > 0) {
      setDb((prev) => ({
        ...prev,
        orders: prev.orders.map((o) => (o.synced ? o : { ...o, synced: true }))
      }));
      showToast(`✓ ${unsynced.length} commande(s) hors-ligne synchronisée(s) avec succès`);
    }
    if (isSupabaseConfigured && getCloudOutboxCount() > 0) {
      void flushCloudOutbox().then((n) => {
        if (n > 0) {
          showToast(`☁️ ${n} opération(s) hors-ligne envoyée(s) vers Supabase`);
        }
      });
    }
  }, [isOnline]);

  const currentUser = useMemo(
    () => db.users.find((u) => u.id === sessionUserId) ?? null,
    [db.users, sessionUserId]
  );

  const currentRestaurant = useMemo(
    () =>
      currentUser
        ? db.restaurants.find((r) => r.id === currentUser.restaurantId) ?? null
        : null,
    [db.restaurants, currentUser]
  );

  const currentSubscription = useMemo(
    () =>
      currentRestaurant
        ? db.subscriptions.find((s) => s.restaurantId === currentRestaurant.id) ?? null
        : null,
    [db.subscriptions, currentRestaurant]
  );

  // Applique le thème sur <body>
  useEffect(() => {
    const mode: ThemeMode = currentRestaurant?.themeMode ?? 'foodi';
    document.body.setAttribute('data-theme', mode);
  }, [currentRestaurant?.themeMode]);

  // Données STRICTEMENT isolées au restaurant courant (multi-tenant)
  const categories = useMemo(
    () =>
      currentRestaurant
        ? db.categories
            .filter((c) => c.restaurantId === currentRestaurant.id)
            .sort((a, b) => a.sortOrder - b.sortOrder)
        : [],
    [db.categories, currentRestaurant]
  );

  const menuItems = useMemo(
    () =>
      currentRestaurant
        ? db.menuItems.filter((m) => m.restaurantId === currentRestaurant.id)
        : [],
    [db.menuItems, currentRestaurant]
  );

  const orders = useMemo(
    () =>
      currentRestaurant
        ? db.orders
            .filter((o) => o.restaurantId === currentRestaurant.id)
            .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
        : [],
    [db.orders, currentRestaurant]
  );

  const customers = useMemo(
    () =>
      currentRestaurant
        ? db.customers
            .filter((c) => c.restaurantId === currentRestaurant.id)
            .sort((a, b) => b.totalSpentFcfa - a.totalSpentFcfa)
        : [],
    [db.customers, currentRestaurant]
  );

  const deliveryZones = useMemo(
    () =>
      currentRestaurant
        ? (db.deliveryZones ?? []).filter((z) => z.restaurantId === currentRestaurant.id)
        : [],
    [db.deliveryZones, currentRestaurant]
  );

  const deliveryRiders = useMemo(
    () =>
      currentRestaurant
        ? (db.deliveryRiders ?? []).filter((r) => r.restaurantId === currentRestaurant.id)
        : [],
    [db.deliveryRiders, currentRestaurant]
  );

  const calendarEvents = useMemo(
    () =>
      currentRestaurant
        ? (db.calendarEvents ?? [])
            .filter((e) => e.restaurantId === currentRestaurant.id)
            .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`))
        : [],
    [db.calendarEvents, currentRestaurant]
  );

  const cashClosures = useMemo(
    () =>
      currentRestaurant
        ? (db.cashClosures ?? [])
            .filter((c) => c.restaurantId === currentRestaurant.id)
            .sort(
              (a, b) =>
                b.closureDate.localeCompare(a.closureDate) ||
                new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
            )
        : [],
    [db.cashClosures, currentRestaurant]
  );

  const promoCodes = useMemo(
    () =>
      currentRestaurant
        ? (db.promoCodes ?? [])
            .filter((p) => p.restaurantId === currentRestaurant.id)
            .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
        : [],
    [db.promoCodes, currentRestaurant]
  );

  const [kitchenSoundEnabled, setKitchenSoundState] = useState<boolean>(() =>
    getKitchenSoundEnabled()
  );
  const seenPendingOrderIdsRef = useRef<Set<string> | null>(null);
  const seenRestoIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!currentRestaurant) return;
    setKitchenSoundState(getKitchenSoundEnabled(currentRestaurant.id));
  }, [currentRestaurant?.id]);

  // Alerte sonore automatique dès l'arrivée d'une nouvelle commande en attente (QR / WhatsApp / POS)
  useEffect(() => {
    if (!currentRestaurant) {
      seenPendingOrderIdsRef.current = null;
      seenRestoIdRef.current = null;
      return;
    }

    const currentPendingIds = new Set(
      orders.filter((o) => o.status === 'pending').map((o) => o.id)
    );

    // Premier chargement ou changement de restaurant : on mémorise sans sonner
    if (seenRestoIdRef.current !== currentRestaurant.id || !seenPendingOrderIdsRef.current) {
      seenRestoIdRef.current = currentRestaurant.id;
      seenPendingOrderIdsRef.current = currentPendingIds;
      return;
    }

    let hasNewPending = false;
    let latestNewOrder: Order | null = null;
    for (const ord of orders) {
      if (ord.status === 'pending' && !seenPendingOrderIdsRef.current.has(ord.id)) {
        hasNewPending = true;
        if (!latestNewOrder) latestNewOrder = ord;
      }
    }

    seenPendingOrderIdsRef.current = currentPendingIds;

    if (hasNewPending && kitchenSoundEnabled) {
      playKitchenOrderBell(latestNewOrder?.source !== 'counter');
      if (latestNewOrder && latestNewOrder.source !== 'counter') {
        showToast(
          `🔔 Nouvelle commande ${latestNewOrder.orderNumber} (${latestNewOrder.tableOrZone}) !`
        );
      }
    }
  }, [orders, currentRestaurant?.id, kitchenSoundEnabled]);

  const toggleKitchenSound = () => {
    const next = !kitchenSoundEnabled;
    setKitchenSoundState(next);
    setKitchenSoundEnabled(next, currentRestaurant?.id);
    if (next) {
      playKitchenOrderBell(false);
      showToast('🔊 Sonnette Cuisine KDS activée');
    } else {
      showToast('🔇 Sonnette Cuisine KDS en sourdine');
    }
  };

  const testKitchenSound = () => {
    const ok = playKitchenOrderBell(true);
    showToast(
      ok
        ? '🔔 Sonnette Cuisine KDS testée avec succès !'
        : '⚠️ Audio bloqué par le navigateur — vérifiez le volume.'
    );
  };

  const pendingSyncCount = useMemo(
    () => orders.filter((o) => !o.synced).length,
    [orders]
  );

  const persistSession = (userId: string | null) => {
    setSessionUserId(userId);
    try {
      if (userId) localStorage.setItem(SESSION_STORAGE_KEY, userId);
      else localStorage.removeItem(SESSION_STORAGE_KEY);
    } catch {
      // ignore
    }
  };

  const mergeCloudBundle = (bundle: CloudWorkspaceBundle) => {
    const rid = bundle.restaurant.id;

    setDb((prev) => ({
      ...prev,
      users: [bundle.user, ...prev.users.filter((u) => u.id !== bundle.user.id)],
      restaurants: [bundle.restaurant, ...prev.restaurants.filter((r) => r.id !== rid)],
      subscriptions: [
        bundle.subscription,
        ...prev.subscriptions.filter((s) => s.restaurantId !== rid)
      ],
      categories: [...prev.categories.filter((c) => c.restaurantId !== rid), ...bundle.categories],
      menuItems: [...prev.menuItems.filter((m) => m.restaurantId !== rid), ...bundle.menuItems],
      orders: [...bundle.orders, ...prev.orders.filter((o) => o.restaurantId !== rid)],
      customers: [...bundle.customers, ...prev.customers.filter((c) => c.restaurantId !== rid)],
      deliveryZones: [
        ...(prev.deliveryZones ?? []).filter((z) => z.restaurantId !== rid),
        ...bundle.deliveryZones
      ],
      deliveryRiders: [
        ...(prev.deliveryRiders ?? []).filter((r) => r.restaurantId !== rid),
        ...bundle.deliveryRiders
      ],
      calendarEvents: [
        ...(prev.calendarEvents ?? []).filter((e) => e.restaurantId !== rid),
        ...bundle.calendarEvents
      ],
      cashClosures: [
        ...(prev.cashClosures ?? []).filter((c) => c.restaurantId !== rid),
        ...bundle.cashClosures
      ],
      promoCodes: [
        ...(prev.promoCodes ?? []).filter((p) => p.restaurantId !== rid),
        ...bundle.promoCodes
      ]
    }));
  };

  // Remonte les erreurs réelles de synchronisation Supabase à l'utilisateur
  useEffect(() => {
    setCloudErrorHandler((msg) => showToast(`⚠️ Synchro Supabase (${msg})`));
    return () => setCloudErrorHandler(null);
  }, []);

  // Restaure automatiquement une session Supabase active (et gère le retour d'email de confirmation)
  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) return;
    let cancelled = false;

    const hydrateFromCloud = async () => {
      const bundle = await fetchCloudWorkspaceForCurrentSession();
      if (cancelled || !bundle) return;
      mergeCloudBundle(bundle);
      persistSession(bundle.user.id);
      if (window.location.hash.includes('access_token=')) {
        window.history.replaceState(null, '', '#/app');
      }
    };

    void hydrateFromCloud();

    const { data: authListener } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'INITIAL_SESSION') {
        void hydrateFromCloud();
      }
    });

    return () => {
      cancelled = true;
      authListener.subscription.unsubscribe();
    };
  }, []);

  const isCloudSession = Boolean(
    isSupabaseConfigured && currentRestaurant && isUuid(currentRestaurant.id)
  );

  // Abonnement Supabase Realtime : synchronise en direct Cuisine KDS, Commandes QR, Livreurs & Calendrier
  useEffect(() => {
    if (!isCloudSession || !currentRestaurant) return;
    let debounceTimer: number | null = null;
    const unsubscribe = subscribeRestaurantRealtime(
      currentRestaurant.id,
      (table, eventType) => {
        if (table === 'orders' && eventType === 'INSERT') {
          showToast('🔔 Nouvelle commande reçue en direct via Supabase !');
        }
        if (debounceTimer) window.clearTimeout(debounceTimer);
        debounceTimer = window.setTimeout(() => {
          void fetchCloudWorkspaceForCurrentSession().then((bundle) => {
            if (bundle) mergeCloudBundle(bundle);
          });
        }, 350);
      }
    );
    return () => {
      if (debounceTimer) window.clearTimeout(debounceTimer);
      unsubscribe();
    };
  }, [isCloudSession, currentRestaurant?.id]);

  const login = async (
    email: string,
    password: string
  ): Promise<{ ok: boolean; error?: string }> => {
    const normalized = email.trim().toLowerCase();

    // Compte démo local instantané
    if (normalized === 'demo@foodi.sn') {
      const demoUser = db.users.find((u) => u.email.toLowerCase() === normalized);
      if (!demoUser || demoUser.passwordHash !== simpleHash(password)) {
        return { ok: false, error: 'Identifiants démo incorrects.' };
      }
      persistSession(demoUser.id);
      showToast(`Bon retour ${demoUser.fullName} !`);
      return { ok: true };
    }

    // Connexion Cloud Supabase en priorité
    if (isSupabaseConfigured) {
      const cloudRes = await signInCloud(normalized, password);
      if (cloudRes.ok && cloudRes.bundle) {
        mergeCloudBundle(cloudRes.bundle);
        persistSession(cloudRes.bundle.user.id);
        showToast(`☁️ Connecté à Supabase • ${cloudRes.bundle.restaurant.name}`);
        return { ok: true };
      }
      // Fallback éventuel sur un ancien compte local
      const localUser = db.users.find((u) => u.email.toLowerCase() === normalized);
      if (localUser && localUser.passwordHash === simpleHash(password)) {
        persistSession(localUser.id);
        showToast(`Bon retour ${localUser.fullName} !`);
        return { ok: true };
      }
      return {
        ok: false,
        error: cloudRes.error || 'Identifiants incorrects. Vérifiez votre email et mot de passe.'
      };
    }

    const user = db.users.find((u) => u.email.toLowerCase() === normalized);
    if (!user || user.passwordHash !== simpleHash(password)) {
      return { ok: false, error: 'Identifiants incorrects. Vérifiez votre email et mot de passe.' };
    }
    persistSession(user.id);
    showToast(`Bon retour ${user.fullName} !`);
    return { ok: true };
  };

  const loginDemo = () => {
    const demoUser = db.users.find((u) => u.email === 'demo@foodi.sn') ?? db.users[0];
    if (demoUser) {
      persistSession(demoUser.id);
      showToast('Connecté au restaurant démo • Le Palais du Thiéboudienne');
    }
  };

  const logout = () => {
    void signOutCloud();
    persistSession(null);
    showToast('Vous êtes déconnecté.');
  };

  const registerRestaurant = async (
    payload: RegisterPayload
  ): Promise<{ ok: boolean; error?: string }> => {
    const emailNorm = payload.email.trim().toLowerCase();
    if (!emailNorm || !emailNorm.includes('@')) {
      return { ok: false, error: 'Veuillez renseigner une adresse email valide.' };
    }
    if (payload.password.length < 6) {
      return { ok: false, error: 'Le mot de passe doit contenir au moins 6 caractères.' };
    }
    if (payload.restaurantName.trim().length < 2) {
      return { ok: false, error: 'Veuillez saisir le nom de votre restaurant.' };
    }

    // Inscription réelle sur Supabase (Auth + PostgreSQL multi-tenant + RLS)
    if (isSupabaseConfigured) {
      const cloudRes = await signUpRestaurantCloud({
        fullName: payload.fullName.trim() || 'Gérant',
        email: emailNorm,
        password: payload.password,
        restaurantName: payload.restaurantName.trim(),
        slug: slugify(payload.restaurantName),
        city: payload.city.trim() || 'Dakar',
        country: payload.country.trim() || 'Sénégal',
        whatsappPhone: payload.whatsappPhone.trim(),
        template: payload.template
      });

      if (cloudRes.needsEmailConfirm) {
        return {
          ok: false,
          error:
            cloudRes.error ||
            'Compte créé ! Vérifiez votre boîte mail pour confirmer votre adresse, puis connectez-vous.'
        };
      }

      if (!cloudRes.ok || !cloudRes.bundle) {
        return {
          ok: false,
          error: cloudRes.error || "Impossible de créer l'espace restaurant sur Supabase."
        };
      }

      mergeCloudBundle(cloudRes.bundle);
      persistSession(cloudRes.bundle.user.id);
      showToast(
        `☁️ ${cloudRes.bundle.restaurant.name} créé sur Supabase ! Essai gratuit 14 jours activé.`
      );
      return { ok: true };
    }

    if (db.users.some((u) => u.email.toLowerCase() === emailNorm)) {
      return { ok: false, error: 'Un compte existe déjà avec cette adresse email.' };
    }

    const now = Date.now();
    const restoId = `resto_${now}`;
    const userId = `user_${now}`;
    const baseSlug = slugify(payload.restaurantName);
    let finalSlug = baseSlug;
    let suffix = 2;
    while (db.restaurants.some((r) => r.slug === finalSlug)) {
      finalSlug = `${baseSlug}-${suffix++}`;
    }

    const newResto: Restaurant = {
      id: restoId,
      slug: finalSlug,
      name: payload.restaurantName.trim(),
      city: payload.city.trim() || 'Dakar',
      country: payload.country.trim() || 'Sénégal',
      whatsappPhone: sanitizePhone(payload.whatsappPhone),
      waveMerchantPhone: payload.whatsappPhone.trim(),
      omMerchantPhone: payload.whatsappPhone.trim(),
      themeMode: 'foodi',
      isOpen: true,
      createdAt: new Date(now).toISOString()
    };

    const newUser: UserAccount = {
      id: userId,
      email: emailNorm,
      fullName: payload.fullName.trim() || 'Gérant',
      passwordHash: simpleHash(payload.password),
      restaurantId: restoId,
      role: 'owner',
      createdAt: newResto.createdAt
    };

    const newSub: Subscription = {
      id: `sub_${now}`,
      restaurantId: restoId,
      plan: 'performance',
      billingCycle: 'monthly',
      status: 'trialing',
      trialStartsAt: new Date(now).toISOString(),
      trialEndsAt: new Date(now + 14 * 86400_000).toISOString(),
      monthlyOrderLimit: null
    };

    const starter = buildStarterCatalog(restoId, payload.template);
    const deliveryStarter = buildStarterDeliveryNetwork(restoId, newResto.city);

    setDb((prev) => ({
      ...prev,
      users: [...prev.users, newUser],
      restaurants: [...prev.restaurants, newResto],
      subscriptions: [...prev.subscriptions, newSub],
      categories: [...prev.categories, ...starter.categories],
      menuItems: [...prev.menuItems, ...starter.menuItems],
      deliveryZones: [...prev.deliveryZones, ...deliveryStarter.deliveryZones],
      deliveryRiders: prev.deliveryRiders
    }));

    persistSession(userId);
    showToast(`Bienvenue ${newResto.name} ! Essai gratuit Performance 14 jours activé.`);
    return { ok: true };
  };

  const addCategory = (
    input: CategoryInput
  ): { ok: boolean; category?: Category; error?: string } => {
    if (!currentRestaurant) return { ok: false, error: 'Aucun restaurant actif.' };
    const cleanName = input.name.trim();
    if (cleanName.length < 2) {
      return { ok: false, error: 'Le nom de la catégorie doit contenir au moins 2 caractères.' };
    }
    const duplicate = categories.some(
      (c) => c.name.toLowerCase() === cleanName.toLowerCase()
    );
    if (duplicate) {
      return { ok: false, error: 'Cette catégorie existe déjà.' };
    }
    const maxSort = categories.reduce((m, c) => Math.max(m, c.sortOrder), 0);
    const category: Category = {
      id: newUuid(),
      restaurantId: currentRestaurant.id,
      name: cleanName,
      emoji: input.emoji.trim() || '🍽️',
      sortOrder: maxSort + 1
    };
    setDb((prev) => ({
      ...prev,
      categories: [...prev.categories, category]
    }));
    syncCategoryInsert(category);
    showToast(`Catégorie « ${category.emoji} ${category.name} » ajoutée au menu`);
    return { ok: true, category };
  };

  const deleteCategory = (id: string): { ok: boolean; error?: string } => {
    if (!currentRestaurant) return { ok: false, error: 'Aucun restaurant actif.' };
    if (categories.length <= 1) {
      const msg = 'Impossible de supprimer la dernière catégorie du menu.';
      showToast(msg);
      return { ok: false, error: msg };
    }
    const target = categories.find((c) => c.id === id);
    if (!target) return { ok: false, error: 'Catégorie introuvable.' };

    const dishesCount = menuItems.filter((m) => m.categoryId === id).length;
    if (dishesCount > 0) {
      const msg = `Déplacez ou supprimez d'abord les ${dishesCount} plat(s) de « ${target.name} ».`;
      showToast(msg);
      return { ok: false, error: msg };
    }

    setDb((prev) => ({
      ...prev,
      categories: prev.categories.filter(
        (c) => !(c.id === id && c.restaurantId === currentRestaurant.id)
      )
    }));
    syncCategoryDelete(currentRestaurant.id, id);
    showToast(`Catégorie « ${target.name} » supprimée`);
    return { ok: true };
  };

  const addMenuItem = (input: MenuItemInput): MenuItem | null => {
    if (!currentRestaurant) return null;
    const item: MenuItem = {
      id: newUuid(),
      restaurantId: currentRestaurant.id,
      categoryId: input.categoryId,
      name: input.name.trim(),
      description: input.description.trim(),
      priceFcfa: Math.max(100, Math.round(input.priceFcfa)),
      imageUrl: input.imageUrl || '',
      options: input.options.filter(Boolean),
      isAvailable: true,
      isPopular: input.isPopular,
      rating: '5.0',
      reviewsCount: 'Nouveau'
    };
    setDb((prev) => ({ ...prev, menuItems: [item, ...prev.menuItems] }));
    syncMenuItemInsert(item);
    showToast(`Plat « ${item.name} » ajouté au menu`);
    return item;
  };

  const updateMenuItem = (id: string, input: Partial<MenuItemInput>) => {
    if (!currentRestaurant) return;
    const normalizedPrice =
      input.priceFcfa !== undefined ? Math.max(100, Math.round(input.priceFcfa)) : undefined;
    setDb((prev) => ({
      ...prev,
      menuItems: prev.menuItems.map((m) =>
        m.id === id && m.restaurantId === currentRestaurant.id
          ? {
              ...m,
              ...input,
              priceFcfa: normalizedPrice !== undefined ? normalizedPrice : m.priceFcfa
            }
          : m
      )
    }));
    syncMenuItemUpdate(currentRestaurant.id, id, {
      ...input,
      priceFcfa: normalizedPrice
    });
    showToast('Plat mis à jour');
  };

  const deleteMenuItem = (id: string) => {
    if (!currentRestaurant) return;
    setDb((prev) => ({
      ...prev,
      menuItems: prev.menuItems.filter(
        (m) => !(m.id === id && m.restaurantId === currentRestaurant.id)
      )
    }));
    syncMenuItemDelete(currentRestaurant.id, id);
    showToast('Plat retiré du menu');
  };

  const toggleItemAvailability = (id: string) => {
    if (!currentRestaurant) return;
    const existing = menuItems.find((m) => m.id === id);
    const nextState = existing ? !existing.isAvailable : true;
    setDb((prev) => ({
      ...prev,
      menuItems: prev.menuItems.map((m) => {
        if (m.id === id && m.restaurantId === currentRestaurant.id) {
          return { ...m, isAvailable: nextState };
        }
        return m;
      })
    }));
    syncMenuItemUpdate(currentRestaurant.id, id, { isAvailable: nextState });
    showToast(nextState ? '✓ Plat remis en stock sur le menu' : '⚠️ Plat passé en RUPTURE DE STOCK');
  };

  const createOrder = (input: CreateOrderInput): { ok: boolean; order?: Order; error?: string } => {
    const resto = db.restaurants.find((r) => r.id === input.restaurantId);
    if (!resto) return { ok: false, error: 'Restaurant introuvable.' };
    if (!resto.isOpen && input.source !== 'counter') {
      return { ok: false, error: 'Ce restaurant est actuellement fermé aux commandes.' };
    }
    if (input.items.length === 0) {
      return { ok: false, error: 'Ajoutez au moins un plat à la commande.' };
    }

    // Vérification du quota mensuel du plan Solo (150 commandes/mois hors essai)
    const sub = db.subscriptions.find((s) => s.restaurantId === resto.id);
    if (sub && sub.plan === 'solo' && sub.status !== 'trialing') {
      const startOfMonth = new Date();
      startOfMonth.setDate(1);
      startOfMonth.setHours(0, 0, 0, 0);
      const countThisMonth = db.orders.filter(
        (o) => o.restaurantId === resto.id && new Date(o.createdAt) >= startOfMonth
      ).length;
      if (countThisMonth >= 150) {
        return {
          ok: false,
          error: 'Quota de 150 commandes/mois (Plan Solo) atteint. Passez au plan Performance illimité.'
        };
      }
    }

    // Recalcul sécurisé des prix depuis le catalogue officiel du restaurant
    const resolvedItems = [];
    let totalFcfa = 0;

    for (const reqItem of input.items) {
      const dish = db.menuItems.find(
        (m) => m.id === reqItem.menuItemId && m.restaurantId === resto.id
      );
      if (!dish || !dish.isAvailable) {
        return {
          ok: false,
          error: `Le plat demandé est indisponible ou en rupture de stock.`
        };
      }
      const qty = Math.max(1, Math.min(50, Math.round(reqItem.quantity)));
      totalFcfa += dish.priceFcfa * qty;
      resolvedItems.push({
        id: newUuid(),
        menuItemId: dish.id,
        dishName: dish.name,
        unitPriceFcfa: dish.priceFcfa,
        quantity: qty,
        selectedOption: reqItem.selectedOption || dish.options[0] || 'Standard'
      });
    }

    // Validation éventuelle d'un code promo sur le sous-total plats
    let appliedPromo: PromoCode | null = null;
    let discountFcfa = 0;
    const rawPromo = (input.promoCode || '').trim().toUpperCase().replace(/\s+/g, '');
    if (rawPromo.length >= 3) {
      const foundPromo = (db.promoCodes ?? []).find(
        (p) => p.restaurantId === resto.id && p.code === rawPromo && p.isActive
      );
      if (
        foundPromo &&
        (!foundPromo.expiresAt || new Date(foundPromo.expiresAt) >= new Date()) &&
        (foundPromo.maxUses == null || foundPromo.usesCount < foundPromo.maxUses) &&
        totalFcfa >= foundPromo.minOrderFcfa
      ) {
        appliedPromo = foundPromo;
        discountFcfa =
          foundPromo.discountType === 'percent'
            ? Math.min(totalFcfa, Math.round((totalFcfa * Math.min(90, foundPromo.discountValue)) / 100))
            : Math.min(totalFcfa, foundPromo.discountValue);
        totalFcfa = Math.max(0, totalFcfa - discountFcfa);
      }
    }

    // Routage intelligent par localité : même zone = livreur de la localité + plat chaud rapide
    let matchedZone: DeliveryZone | undefined;
    let matchedRider: DeliveryRider | undefined;
    let deliveryFeeFcfa = 0;

    if (input.serviceMode === 'delivery') {
      const restoZones = (db.deliveryZones ?? []).filter(
        (z) => z.restaurantId === resto.id && z.isActive
      );
      matchedZone =
        (input.zoneId ? restoZones.find((z) => z.id === input.zoneId) : undefined) ??
        restoZones.find(
          (z) => z.name.toLowerCase() === input.tableOrZone.trim().toLowerCase()
        ) ??
        restoZones[0];

      if (matchedZone) {
        deliveryFeeFcfa = matchedZone.deliveryFeeFcfa;
        totalFcfa += deliveryFeeFcfa;

        const zoneRiders = (db.deliveryRiders ?? []).filter(
          (r) => r.restaurantId === resto.id && r.zoneId === matchedZone!.id
        );
        const availableZoneRiders = zoneRiders
          .filter((r) => r.status === 'available')
          .sort((a, b) => a.deliveriesToday - b.deliveriesToday);
        const fallbackZoneRiders = zoneRiders
          .filter((r) => r.status !== 'offline')
          .sort((a, b) => a.deliveriesToday - b.deliveriesToday);

        matchedRider = availableZoneRiders[0] ?? fallbackZoneRiders[0];
      }
    }

    const nextTicketNum = getNextTicketNumberForRestaurant(resto, db.orders);
    const nextTicketAfter = nextTicketNum + 1;
    const nowIso = new Date().toISOString();
    const order: Order = {
      id: newUuid(),
      restaurantId: resto.id,
      orderNumber: `Ticket N° ${nextTicketNum}`,
      trackingToken: newUuid(),
      source: input.source,
      serviceMode: input.serviceMode,
      tableOrZone:
        matchedZone?.name ||
        input.tableOrZone.trim() ||
        (input.serviceMode === 'dine_in' ? 'Table 01' : 'Comptoir'),
      zoneId: matchedZone?.id,
      zoneName: matchedZone?.name,
      riderId: matchedRider?.id,
      riderName: matchedRider?.name,
      riderPhone: matchedRider?.phone,
      estimatedMinutes: matchedZone?.etaMinutes,
      deliveryFeeFcfa: input.serviceMode === 'delivery' ? deliveryFeeFcfa : undefined,
      gpsTracking: matchedZone ? buildInitialGpsTracking(matchedZone, 0, false) : undefined,
      customerName: input.customerName.trim() || 'Client',
      customerPhone: input.customerPhone.trim(),
      paymentMethod: input.paymentMethod,
      paymentStatus: input.markPaid ? 'paid' : 'pending',
      status: 'pending',
      totalFcfa,
      promoCode: appliedPromo?.code,
      discountFcfa: discountFcfa > 0 ? discountFcfa : undefined,
      notes: input.notes?.trim() || '',
      items: resolvedItems,
      synced: isOnline,
      createdAt: nowIso,
      updatedAt: nowIso
    };

    let syncedCustomer: Customer | null = null;
    if (order.customerPhone) {
      const earnedPoints = Math.max(1, Math.floor(order.totalFcfa / 500));
      const existing = db.customers.find(
        (c) => c.restaurantId === resto.id && c.phone === order.customerPhone
      );
      syncedCustomer = existing
        ? {
            ...existing,
            name: order.customerName || existing.name,
            neighborhood: order.tableOrZone || existing.neighborhood,
            ordersCount: existing.ordersCount + 1,
            totalSpentFcfa: existing.totalSpentFcfa + order.totalFcfa,
            preferredPayment: order.paymentMethod,
            loyaltyPoints:
              (existing.loyaltyPoints ?? Math.floor(existing.totalSpentFcfa / 500)) + earnedPoints,
            loyaltyRewardsClaimed: existing.loyaltyRewardsClaimed ?? 0,
            lastOrderAt: nowIso
          }
        : {
            id: newUuid(),
            restaurantId: resto.id,
            name: order.customerName,
            phone: order.customerPhone,
            neighborhood: order.tableOrZone,
            ordersCount: 1,
            totalSpentFcfa: order.totalFcfa,
            preferredPayment: order.paymentMethod,
            loyaltyPoints: earnedPoints,
            loyaltyRewardsClaimed: 0,
            lastOrderAt: nowIso
          };
    }

    setDb((prev) => {
      // Mise à jour automatique du carnet client WhatsApp
      const nextCustomers = [...prev.customers];
      if (syncedCustomer) {
        const idx = nextCustomers.findIndex(
          (c) => c.restaurantId === resto.id && c.phone === syncedCustomer!.phone
        );
        if (idx >= 0) nextCustomers[idx] = syncedCustomer;
        else nextCustomers.unshift(syncedCustomer);
      }

      const nextPromos = appliedPromo
        ? (prev.promoCodes ?? []).map((p) =>
            p.id === appliedPromo!.id ? { ...p, usesCount: p.usesCount + 1 } : p
          )
        : prev.promoCodes ?? [];

      return {
        ...prev,
        orderSeq: Math.max(prev.orderSeq, nextTicketNum),
        restaurants: prev.restaurants.map((r) =>
          r.id === resto.id ? { ...r, nextTicketNumber: nextTicketAfter } : r
        ),
        orders: [order, ...prev.orders],
        customers: nextCustomers,
        promoCodes: nextPromos
      };
    });

    if (isOnline) {
      syncOrderInsert(order, syncedCustomer);
      syncRestaurantUpdate(resto.id, { nextTicketNumber: nextTicketAfter });
      if (appliedPromo) {
        syncPromoCodeUpdate(resto.id, appliedPromo.id, {
          usesCount: appliedPromo.usesCount + 1
        });
      }
    } else if (isUuid(order.restaurantId)) {
      enqueueCloudOutbox('order_insert', { order, customer: syncedCustomer });
    }

    showToast(
      isOnline
        ? `${formatTicketLabel(order.orderNumber)} envoyé en cuisine !`
        : `📡 Hors-ligne : ${formatTicketLabel(order.orderNumber)} sauvegardé en file locale`
    );
    return { ok: true, order };
  };

  const applyDeliveryTransition = (
    prev: FoodiDatabase,
    orderId: string,
    status: OrderStatus,
    restaurantGuardId?: string
  ): FoodiDatabase => {
    const target = prev.orders.find(
      (o) => o.id === orderId && (!restaurantGuardId || o.restaurantId === restaurantGuardId)
    );
    if (!target) return prev;

    const wasAlreadyDelivered = target.status === 'delivered';
    const nowIso = new Date().toISOString();

    const nextOrders = prev.orders.map((o) => {
      if (o.id !== target.id) return o;
      let nextGps = o.gpsTracking;
      if (o.serviceMode === 'delivery') {
        const zone = prev.deliveryZones.find((z) => z.id === o.zoneId);
        if (!nextGps && zone) {
          nextGps = buildInitialGpsTracking(zone, 0, false);
        }
        if (nextGps) {
          if (status === 'on_way') {
            const pct = nextGps.progressPct < 15 ? 18 : nextGps.progressPct;
            const t = pct / 100;
            nextGps = {
              ...nextGps,
              progressPct: pct,
              riderLocation: {
                lat: Number(
                  (nextGps.origin.lat + (nextGps.destination.lat - nextGps.origin.lat) * t).toFixed(5)
                ),
                lng: Number(
                  (nextGps.origin.lng + (nextGps.destination.lng - nextGps.origin.lng) * t).toFixed(5)
                )
              },
              distanceRemainingKm: Number(((zone?.maxDistanceKm ?? 1.8) * (1 - t)).toFixed(2)),
              etaMinutesLeft: Math.max(1, Math.round(14 * (1 - t))),
              isLive: true,
              updatedAt: nowIso
            };
          } else if (status === 'delivered') {
            nextGps = {
              ...nextGps,
              progressPct: 100,
              riderLocation: nextGps.destination,
              distanceRemainingKm: 0,
              etaMinutesLeft: 0,
              isLive: false,
              updatedAt: nowIso
            };
          }
        }
      }
      return {
        ...o,
        status,
        paymentStatus: status === 'delivered' ? ('paid' as const) : o.paymentStatus,
        gpsTracking: nextGps,
        updatedAt: nowIso
      };
    });

    let nextRiders = prev.deliveryRiders;
    if (target.serviceMode === 'delivery' && target.riderId) {
      if (status === 'on_way') {
        nextRiders = prev.deliveryRiders.map((r) =>
          r.id === target.riderId ? { ...r, status: 'busy' as const } : r
        );
      } else if (status === 'delivered' && !wasAlreadyDelivered) {
        const hasOtherActive = nextOrders.some(
          (o) => o.id !== target.id && o.riderId === target.riderId && o.status === 'on_way'
        );
        nextRiders = prev.deliveryRiders.map((r) =>
          r.id === target.riderId
            ? {
                ...r,
                deliveriesToday: r.deliveriesToday + 1,
                totalDeliveries: r.totalDeliveries + 1,
                status: hasOtherActive ? ('busy' as const) : ('available' as const)
              }
            : r
        );
      }
    }

    return { ...prev, orders: nextOrders, deliveryRiders: nextRiders };
  };

  const updateOrderStatus = (orderId: string, status: OrderStatus) => {
    if (!currentRestaurant) return;
    setDb((prev) => {
      const next = applyDeliveryTransition(prev, orderId, status, currentRestaurant.id);
      const updatedOrd = next.orders.find((o) => o.id === orderId);
      if (updatedOrd) {
        syncOrderUpdate(currentRestaurant.id, orderId, {
          status: updatedOrd.status,
          paymentStatus: updatedOrd.paymentStatus,
          gpsTracking: updatedOrd.gpsTracking
        });
        if (updatedOrd.riderId) {
          const updatedRider = next.deliveryRiders.find((r) => r.id === updatedOrd.riderId);
          if (updatedRider) {
            syncDeliveryRiderUpdate(currentRestaurant.id, updatedRider.id, {
              status: updatedRider.status,
              deliveriesToday: updatedRider.deliveriesToday,
              totalDeliveries: updatedRider.totalDeliveries
            });
          }
        }
      }
      return next;
    });
  };

  const riderAdvanceDelivery = (orderId: string, nextStatus: 'on_way' | 'delivered') => {
    setDb((prev) => {
      const next = applyDeliveryTransition(prev, orderId, nextStatus);
      const updatedOrd = next.orders.find((o) => o.id === orderId);
      if (updatedOrd) {
        syncOrderUpdate(updatedOrd.restaurantId, orderId, {
          status: updatedOrd.status,
          paymentStatus: updatedOrd.paymentStatus,
          gpsTracking: updatedOrd.gpsTracking
        });
        if (updatedOrd.riderId) {
          const updatedRider = next.deliveryRiders.find((r) => r.id === updatedOrd.riderId);
          if (updatedRider) {
            syncDeliveryRiderUpdate(updatedOrd.restaurantId, updatedRider.id, {
              status: updatedRider.status,
              deliveriesToday: updatedRider.deliveriesToday,
              totalDeliveries: updatedRider.totalDeliveries
            });
          }
        }
      }
      return next;
    });
    showToast(
      nextStatus === 'on_way'
        ? '🛵 GPS activé : le client suit votre arrivée en direct !'
        : '✅ Livraison confirmée ! Compteur du livreur +1.'
    );
  };

  const updateOrderGps = (
    orderId: string,
    patch: {
      progressPct?: number;
      riderLocation?: GpsPoint;
      mode?: 'simulated' | 'device_gps';
      isLive?: boolean;
    }
  ) => {
    setDb((prev) => ({
      ...prev,
      orders: prev.orders.map((o) => {
        if (o.id !== orderId) return o;
        const zone = prev.deliveryZones.find((z) => z.id === o.zoneId);
        const base =
          o.gpsTracking ??
          buildInitialGpsTracking(
            zone ?? {
              id: 'z_fallback',
              restaurantId: o.restaurantId,
              name: o.tableOrZone || 'Localité',
              maxDistanceKm: 1.8,
              etaMinutes: '15–20 min',
              deliveryFeeFcfa: 500,
              centerLat: 14.7167,
              centerLng: -17.4677,
              isHotZone: true,
              isActive: true
            },
            0,
            true
          );

        const nextPct =
          patch.progressPct !== undefined
            ? Math.max(0, Math.min(100, Math.round(patch.progressPct)))
            : base.progressPct;
        const t = nextPct / 100;
        const interpolatedLoc: GpsPoint = {
          lat: Number((base.origin.lat + (base.destination.lat - base.origin.lat) * t).toFixed(5)),
          lng: Number((base.origin.lng + (base.destination.lng - base.origin.lng) * t).toFixed(5))
        };
        const maxKm = zone?.maxDistanceKm ?? 1.8;
        const nextGps = {
          ...base,
          progressPct: nextPct,
          riderLocation: patch.riderLocation ?? interpolatedLoc,
          distanceRemainingKm: Number((maxKm * (1 - t)).toFixed(2)),
          etaMinutesLeft: nextPct >= 100 ? 0 : Math.max(1, Math.round(14 * (1 - t))),
          mode: patch.mode ?? base.mode,
          isLive: patch.isLive ?? base.isLive,
          updatedAt: new Date().toISOString()
        };

        syncOrderUpdate(o.restaurantId, o.id, { gpsTracking: nextGps });

        return {
          ...o,
          gpsTracking: nextGps
        };
      })
    }));
  };

  const addDeliveryZone = (input: DeliveryZoneInput): DeliveryZone | null => {
    if (!currentRestaurant) return null;
    const baseLat = deliveryZones[0]?.centerLat ?? 14.7167;
    const baseLng = deliveryZones[0]?.centerLng ?? -17.4677;
    const jitter = (deliveryZones.length + 1) * 0.011;
    const zone: DeliveryZone = {
      id: newUuid(),
      restaurantId: currentRestaurant.id,
      name: input.name.trim(),
      maxDistanceKm: Math.max(0.5, Number(input.maxDistanceKm) || 1.8),
      etaMinutes: input.etaMinutes.trim() || '15–20 min',
      deliveryFeeFcfa: Math.max(0, Math.round(input.deliveryFeeFcfa)),
      centerLat:
        typeof input.centerLat === 'number'
          ? Number(input.centerLat.toFixed(5))
          : Number((baseLat + jitter * 0.4).toFixed(5)),
      centerLng:
        typeof input.centerLng === 'number'
          ? Number(input.centerLng.toFixed(5))
          : Number((baseLng + jitter * 0.3).toFixed(5)),
      isHotZone: true,
      isActive: true
    };
    setDb((prev) => ({ ...prev, deliveryZones: [...prev.deliveryZones, zone] }));
    void syncDeliveryZoneInsert(zone);
    showToast(`📍 Zone « ${zone.name} » ajoutée à votre secteur chaud`);
    return zone;
  };

  const toggleDeliveryZone = (zoneId: string) => {
    if (!currentRestaurant) return;
    const existing = deliveryZones.find((z) => z.id === zoneId);
    const nextActive = existing ? !existing.isActive : true;
    setDb((prev) => ({
      ...prev,
      deliveryZones: prev.deliveryZones.map((z) =>
        z.id === zoneId && z.restaurantId === currentRestaurant.id
          ? { ...z, isActive: nextActive }
          : z
      )
    }));
    syncDeliveryZoneToggle(currentRestaurant.id, zoneId, nextActive);
  };

  const addDeliveryRider = (input: DeliveryRiderInput): DeliveryRider | null => {
    if (!currentRestaurant) return null;
    const zone = deliveryZones.find((z) => z.id === input.zoneId);
    const resolvedZoneName = zone?.name || input.zoneName?.trim();
    if (!input.zoneId || !resolvedZoneName) return null;
    const rider: DeliveryRider = {
      id: newUuid(),
      restaurantId: currentRestaurant.id,
      name: input.name.trim(),
      phone: input.phone.trim(),
      zoneId: input.zoneId,
      zoneName: resolvedZoneName,
      vehicle: input.vehicle,
      status: 'available',
      deliveriesToday: 0,
      totalDeliveries: 0,
      rating: '5.0'
    };
    setDb((prev) => ({ ...prev, deliveryRiders: [rider, ...prev.deliveryRiders] }));
    // Si la zone vient juste d'être créée à l'instant, laisse le temps à l'insert zone avant l'insert FK livreur
    if (!zone) {
      window.setTimeout(() => syncDeliveryRiderInsert(rider), 450);
    } else {
      syncDeliveryRiderInsert(rider);
    }
    showToast(`🛵 Livreur ${rider.name} affecté à la zone ${resolvedZoneName}`);
    return rider;
  };

  const updateRiderStatus = (riderId: string, status: RiderStatus) => {
    const target = db.deliveryRiders.find((r) => r.id === riderId);
    setDb((prev) => ({
      ...prev,
      deliveryRiders: prev.deliveryRiders.map((r) =>
        r.id === riderId ? { ...r, status } : r
      )
    }));
    if (target) {
      syncDeliveryRiderUpdate(target.restaurantId, riderId, { status });
    }
  };

  const assignRiderToOrder = (orderId: string, riderId: string) => {
    const rider = db.deliveryRiders.find((r) => r.id === riderId);
    if (!rider) return;
    setDb((prev) => ({
      ...prev,
      orders: prev.orders.map((o) =>
        o.id === orderId
          ? {
              ...o,
              riderId: rider.id,
              riderName: rider.name,
              riderPhone: rider.phone,
              zoneId: o.zoneId ?? rider.zoneId,
              zoneName: o.zoneName ?? rider.zoneName,
              updatedAt: new Date().toISOString()
            }
          : o
      )
    }));
    syncOrderUpdate(rider.restaurantId, orderId, { riderId: rider.id });
    showToast(`🛵 ${rider.name} (${rider.zoneName}) assigné à la livraison`);
  };

  const toggleOrderPaid = (orderId: string) => {
    if (!currentRestaurant) return;
    const existing = orders.find((o) => o.id === orderId);
    const nextPaymentStatus = existing?.paymentStatus === 'paid' ? 'pending' : 'paid';
    setDb((prev) => ({
      ...prev,
      orders: prev.orders.map((o) =>
        o.id === orderId && o.restaurantId === currentRestaurant.id
          ? {
              ...o,
              paymentStatus: nextPaymentStatus,
              updatedAt: new Date().toISOString()
            }
          : o
      )
    }));
    syncOrderUpdate(currentRestaurant.id, orderId, { paymentStatus: nextPaymentStatus });
  };

  const deleteOrder = (orderId: string) => {
    if (!currentRestaurant) return;
    const target = db.orders.find(
      (o) => o.id === orderId && o.restaurantId === currentRestaurant.id
    );
    if (!target) return;

    setDb((prev) => {
      const nextOrders = prev.orders.filter(
        (o) => !(o.id === orderId && o.restaurantId === currentRestaurant.id)
      );
      const nextRiders = target.riderId
        ? prev.deliveryRiders.map((r) => {
            if (r.id !== target.riderId) return r;
            const stillBusy = nextOrders.some(
              (o) =>
                o.riderId === r.id &&
                o.status !== 'delivered' &&
                o.status !== 'cancelled'
            );
            return stillBusy || r.status === 'offline' ? r : { ...r, status: 'available' as RiderStatus };
          })
        : prev.deliveryRiders;

      return {
        ...prev,
        orders: nextOrders,
        deliveryRiders: nextRiders
      };
    });
    syncOrderDelete(currentRestaurant.id, orderId);
    showToast(`${formatTicketLabel(target.orderNumber)} supprimé du journal`);
  };

  const deleteCustomer = (customerId: string) => {
    if (!currentRestaurant) return;
    const target = db.customers.find(
      (c) => c.id === customerId && c.restaurantId === currentRestaurant.id
    );
    if (!target) return;

    setDb((prev) => ({
      ...prev,
      customers: prev.customers.filter(
        (c) => !(c.id === customerId && c.restaurantId === currentRestaurant.id)
      )
    }));
    syncCustomerDelete(currentRestaurant.id, customerId);
    showToast(`Fiche client « ${target.name} » supprimée`);
  };

  const addCalendarEvent = (input: CalendarEventInput): CalendarEvent | null => {
    if (!currentRestaurant) return null;
    const title = input.title.trim();
    if (!title || !input.date) return null;

    const event: CalendarEvent = {
      id: newUuid(),
      restaurantId: currentRestaurant.id,
      date: input.date,
      time: input.time || '12:30',
      title,
      type: input.type,
      customerName: input.customerName?.trim() || undefined,
      customerPhone: input.customerPhone?.trim() || undefined,
      guestsCount:
        typeof input.guestsCount === 'number' && input.guestsCount > 0
          ? input.guestsCount
          : undefined,
      notes: input.notes?.trim() || undefined,
      isDone: false,
      createdAt: new Date().toISOString()
    };

    setDb((prev) => ({
      ...prev,
      calendarEvents: [...(prev.calendarEvents ?? []), event]
    }));
    syncCalendarEventInsert(event);
    showToast(`📅 « ${event.title} » ajouté au calendrier`);
    return event;
  };

  const toggleCalendarEventDone = (eventId: string) => {
    if (!currentRestaurant) return;
    const existing = calendarEvents.find((e) => e.id === eventId);
    const nextDone = existing ? !existing.isDone : true;
    setDb((prev) => ({
      ...prev,
      calendarEvents: (prev.calendarEvents ?? []).map((e) =>
        e.id === eventId && e.restaurantId === currentRestaurant.id
          ? { ...e, isDone: nextDone }
          : e
      )
    }));
    syncCalendarEventToggle(currentRestaurant.id, eventId, nextDone);
  };

  const deleteCalendarEvent = (eventId: string) => {
    if (!currentRestaurant) return;
    setDb((prev) => ({
      ...prev,
      calendarEvents: (prev.calendarEvents ?? []).filter(
        (e) => !(e.id === eventId && e.restaurantId === currentRestaurant.id)
      )
    }));
    syncCalendarEventDelete(currentRestaurant.id, eventId);
    showToast('Événement supprimé du calendrier');
  };

  const updateRestaurantSettings = (patch: Partial<Restaurant>) => {
    if (!currentRestaurant) return;
    setDb((prev) => ({
      ...prev,
      restaurants: prev.restaurants.map((r) =>
        r.id === currentRestaurant.id ? { ...r, ...patch } : r
      )
    }));
    syncRestaurantUpdate(currentRestaurant.id, patch);
    showToast('Paramètres du restaurant enregistrés');
  };

  const setThemeMode = (mode: ThemeMode) => {
    if (!currentRestaurant) return;
    setDb((prev) => ({
      ...prev,
      restaurants: prev.restaurants.map((r) =>
        r.id === currentRestaurant.id ? { ...r, themeMode: mode } : r
      )
    }));
    syncRestaurantUpdate(currentRestaurant.id, { themeMode: mode });
    showToast(
      mode === 'foodi'
        ? '🌿 Palette Foodi (Mousse & Argile) activée'
        : '🎨 Palette Dribbble (Vert & Crème) activée'
    );
  };

  const selectPlan = (plan: PlanId, billingCycle: BillingCycle) => {
    if (!currentRestaurant) return;
    const def = FOODI_PLANS.find((p) => p.id === plan);
    setDb((prev) => ({
      ...prev,
      subscriptions: prev.subscriptions.map((s) =>
        s.restaurantId === currentRestaurant.id
          ? {
              ...s,
              plan,
              billingCycle,
              monthlyOrderLimit: def?.orderLimit ?? null
            }
          : s
      )
    }));
    void syncPlanChange(currentRestaurant.id, plan, billingCycle);
    showToast(`Formule ${def?.name ?? plan} sélectionnée (${billingCycle === 'yearly' ? 'Annuel -20%' : 'Mensuel'})`);
  };

  const toggleSimulatedOffline = () => {
    setSimulatedOffline((prev) => {
      const next = !prev;
      showToast(
        next
          ? '📡 Mode Hors-Ligne 2G simulé — vos commandes restent enregistrées en local'
          : '✓ Connexion rétablie'
      );
      return next;
    });
  };

  const syncOfflineQueue = () => {
    if (!isOnline) {
      showToast('Toujours hors-ligne : rétablissez la connexion pour synchroniser.');
      return;
    }
    setDb((prev) => ({
      ...prev,
      orders: prev.orders.map((o) => ({ ...o, synced: true }))
    }));
    void flushCloudOutbox();
    showToast('✓ File hors-ligne synchronisée avec Supabase');
  };

  const getRestaurantBySlug = (slug: string): Restaurant | null =>
    db.restaurants.find((r) => r.slug === slug) ?? null;

  const getPublicMenuBySlug = (slug: string) => {
    const restaurant = getRestaurantBySlug(slug);
    if (!restaurant) {
      return { restaurant: null, categories: [], menuItems: [], deliveryZones: [], deliveryRiders: [] };
    }
    return {
      restaurant,
      categories: db.categories
        .filter((c) => c.restaurantId === restaurant.id)
        .sort((a, b) => a.sortOrder - b.sortOrder),
      menuItems: db.menuItems.filter((m) => m.restaurantId === restaurant.id),
      deliveryZones: (db.deliveryZones ?? []).filter(
        (z) => z.restaurantId === restaurant.id && z.isActive
      ),
      deliveryRiders: (db.deliveryRiders ?? []).filter((r) => r.restaurantId === restaurant.id)
    };
  };

  const getPublicRiderPortalData = (slug?: string) => {
    const restaurant =
      (slug ? getRestaurantBySlug(slug) : null) ??
      currentRestaurant ??
      db.restaurants[0] ??
      null;
    if (!restaurant) {
      return { restaurant: null, zones: [], riders: [], deliveryOrders: [] };
    }
    return {
      restaurant,
      zones: (db.deliveryZones ?? []).filter((z) => z.restaurantId === restaurant.id),
      riders: (db.deliveryRiders ?? []).filter((r) => r.restaurantId === restaurant.id),
      deliveryOrders: (db.orders ?? [])
        .filter((o) => o.restaurantId === restaurant.id && o.serviceMode === 'delivery')
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    };
  };

  const joinWithInviteCode = async (
    payload: JoinInvitePayload
  ): Promise<{ ok: boolean; error?: string }> => {
    if (!isSupabaseConfigured) {
      return {
        ok: false,
        error: "Les invitations d'équipe nécessitent la connexion Cloud Supabase."
      };
    }
    const res = await joinRestaurantWithInviteCloud(payload);
    if (!res.ok || !res.bundle) {
      return { ok: false, error: res.error ?? "Impossible de rejoindre l'équipe." };
    }
    mergeCloudBundle(res.bundle);
    persistSession(res.bundle.user.id);
    showToast(`✓ Bienvenue dans l'équipe de ${res.bundle.restaurant.name} !`);
    return { ok: true };
  };

  const addCashClosure = (input: CashClosureInput): CashClosure | null => {
    if (!currentRestaurant || !currentUser) return null;
    const expectedCash = Math.max(0, Math.round(input.expectedCashFcfa));
    const countedCash = Math.max(0, Math.round(input.countedCashFcfa));
    const closure: CashClosure = {
      id: newUuid(),
      restaurantId: currentRestaurant.id,
      closureDate: input.closureDate,
      closedByName: currentUser.fullName || 'Gérant',
      ordersCount: Math.max(0, Math.round(input.ordersCount)),
      cancelledCount: Math.max(0, Math.round(input.cancelledCount)),
      grossRevenueFcfa: Math.max(0, Math.round(input.grossRevenueFcfa)),
      waveTotalFcfa: Math.max(0, Math.round(input.waveTotalFcfa)),
      omTotalFcfa: Math.max(0, Math.round(input.omTotalFcfa)),
      cashTotalFcfa: Math.max(0, Math.round(input.cashTotalFcfa)),
      unpaidTotalFcfa: Math.max(0, Math.round(input.unpaidTotalFcfa)),
      expectedCashFcfa: expectedCash,
      countedCashFcfa: countedCash,
      cashDifferenceFcfa: countedCash - expectedCash,
      notes: (input.notes || '').trim(),
      createdAt: new Date().toISOString()
    };

    setDb((prev) => ({
      ...prev,
      cashClosures: [closure, ...(prev.cashClosures ?? [])]
    }));

    syncCashClosureInsert(closure);
    showToast(`✓ Clôture de caisse (Rapport Z) du ${closure.closureDate} enregistrée !`);
    return closure;
  };

  const validatePromoCodeLocal = (
    restaurantId: string,
    rawCode: string,
    subtotalFcfa: number
  ): PromoValidationResult => {
    const clean = rawCode.trim().toUpperCase().replace(/\s+/g, '');
    if (clean.length < 3) {
      return { valid: false, error: 'Code promo trop court (3 caractères min.).' };
    }
    const promo = (db.promoCodes ?? []).find(
      (p) => p.restaurantId === restaurantId && p.code === clean
    );
    if (!promo || !promo.isActive) {
      return { valid: false, error: 'Code promo introuvable ou inactif.' };
    }
    if (promo.expiresAt && new Date(promo.expiresAt) < new Date()) {
      return { valid: false, error: 'Ce code promo a expiré.' };
    }
    if (promo.maxUses != null && promo.usesCount >= promo.maxUses) {
      return { valid: false, error: "Ce code promo a atteint sa limite d'utilisations." };
    }
    if (subtotalFcfa < promo.minOrderFcfa) {
      return {
        valid: false,
        error: `Commande minimum de ${promo.minOrderFcfa.toLocaleString('fr-FR')} FCFA requise.`
      };
    }
    const discountFcfa =
      promo.discountType === 'percent'
        ? Math.min(subtotalFcfa, Math.round((subtotalFcfa * Math.min(90, promo.discountValue)) / 100))
        : Math.min(subtotalFcfa, promo.discountValue);

    return {
      valid: true,
      code: promo.code,
      label: promo.label,
      discountType: promo.discountType,
      discountValue: promo.discountValue,
      discountFcfa
    };
  };

  const addPromoCode = (
    input: PromoCodeInput
  ): { ok: boolean; promo?: PromoCode; error?: string } => {
    if (!currentRestaurant) return { ok: false, error: 'Aucun restaurant actif.' };
    const cleanCode = input.code
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9_-]/g, '')
      .slice(0, 24);
    if (cleanCode.length < 3) {
      return { ok: false, error: 'Le code doit contenir au moins 3 caractères (lettres/chiffres).' };
    }
    const duplicate = promoCodes.some((p) => p.code === cleanCode);
    if (duplicate) {
      return { ok: false, error: `Le code « ${cleanCode} » existe déjà.` };
    }
    const rawVal = Math.max(1, Math.round(input.discountValue));
    const discountValue =
      input.discountType === 'percent' ? Math.min(90, rawVal) : Math.min(200000, rawVal);

    const promo: PromoCode = {
      id: newUuid(),
      restaurantId: currentRestaurant.id,
      code: cleanCode,
      label: input.label.trim() || `Offre ${cleanCode}`,
      discountType: input.discountType,
      discountValue,
      minOrderFcfa: Math.max(0, Math.round(input.minOrderFcfa ?? 0)),
      maxUses: input.maxUses && input.maxUses > 0 ? Math.round(input.maxUses) : null,
      usesCount: 0,
      isActive: true,
      expiresAt: input.expiresAt ? new Date(`${input.expiresAt}T23:59:59`).toISOString() : null,
      createdAt: new Date().toISOString()
    };

    setDb((prev) => ({
      ...prev,
      promoCodes: [promo, ...(prev.promoCodes ?? [])]
    }));
    syncPromoCodeInsert(promo);
    showToast(`🎟️ Code promo « ${promo.code} » créé !`);
    return { ok: true, promo };
  };

  const togglePromoCode = (promoId: string) => {
    if (!currentRestaurant) return;
    const target = promoCodes.find((p) => p.id === promoId);
    if (!target) return;
    const nextActive = !target.isActive;
    setDb((prev) => ({
      ...prev,
      promoCodes: (prev.promoCodes ?? []).map((p) =>
        p.id === promoId && p.restaurantId === currentRestaurant.id
          ? { ...p, isActive: nextActive }
          : p
      )
    }));
    syncPromoCodeUpdate(currentRestaurant.id, promoId, { isActive: nextActive });
    showToast(nextActive ? `✓ Code ${target.code} réactivé` : `⏸️ Code ${target.code} mis en pause`);
  };

  const deletePromoCode = (promoId: string) => {
    if (!currentRestaurant) return;
    const target = promoCodes.find((p) => p.id === promoId);
    setDb((prev) => ({
      ...prev,
      promoCodes: (prev.promoCodes ?? []).filter(
        (p) => !(p.id === promoId && p.restaurantId === currentRestaurant.id)
      )
    }));
    syncPromoCodeDelete(currentRestaurant.id, promoId);
    if (target) showToast(`Code promo « ${target.code} » supprimé`);
  };

  const redeemCustomerLoyalty = async (
    customerId: string,
    pointsCost = 50
  ): Promise<{ ok: boolean; error?: string }> => {
    if (!currentRestaurant) return { ok: false, error: 'Aucun restaurant actif.' };
    const cust = customers.find((c) => c.id === customerId);
    if (!cust) return { ok: false, error: 'Client introuvable.' };
    const currentPoints = cust.loyaltyPoints ?? Math.floor(cust.totalSpentFcfa / 500);
    if (currentPoints < pointsCost) {
      return {
        ok: false,
        error: `Points insuffisants (${currentPoints}/${pointsCost} pts).`
      };
    }

    if (isCloudSession && isUuid(currentRestaurant.id) && isUuid(customerId)) {
      const res = await redeemCustomerLoyaltyCloud(currentRestaurant.id, customerId, pointsCost);
      if (!res.ok) {
        showToast(`⚠️ ${res.error ?? 'Impossible de valider la récompense'}`);
        return { ok: false, error: res.error };
      }
      setDb((prev) => ({
        ...prev,
        customers: prev.customers.map((c) =>
          c.id === customerId
            ? {
                ...c,
                loyaltyPoints: res.loyaltyPoints ?? currentPoints - pointsCost,
                loyaltyRewardsClaimed:
                  res.loyaltyRewardsClaimed ?? (c.loyaltyRewardsClaimed ?? 0) + 1
              }
            : c
        )
      }));
    } else {
      setDb((prev) => ({
        ...prev,
        customers: prev.customers.map((c) =>
          c.id === customerId
            ? {
                ...c,
                loyaltyPoints: currentPoints - pointsCost,
                loyaltyRewardsClaimed: (c.loyaltyRewardsClaimed ?? 0) + 1
              }
            : c
        )
      }));
    }

    showToast(`🎁 Récompense fidélité validée pour ${cust.name} (-${pointsCost} pts) !`);
    return { ok: true };
  };

  const markCustomerRelanced = (customerId: string) => {
    if (!currentRestaurant) return;
    const nowIso = new Date().toISOString();
    setDb((prev) => ({
      ...prev,
      customers: prev.customers.map((c) =>
        c.id === customerId && c.restaurantId === currentRestaurant.id
          ? { ...c, lastRelanceAt: nowIso }
          : c
      )
    }));
    syncCustomerRelance(currentRestaurant.id, customerId, nowIso);
  };

  const getOrderByTrackingToken = (token: string) => {
    const order = db.orders.find((o) => o.trackingToken === token) ?? null;
    const restaurant = order
      ? db.restaurants.find((r) => r.id === order.restaurantId) ?? null
      : null;
    return { order, restaurant };
  };

  return (
    <FoodiContext.Provider
      value={{
        db,
        currentUser,
        currentRestaurant,
        currentSubscription,
        categories,
        menuItems,
        orders,
        customers,
        deliveryZones,
        deliveryRiders,
        calendarEvents,
        cashClosures,
        promoCodes,
        kitchenSoundEnabled,
        toggleKitchenSound,
        testKitchenSound,
        isOnline,
        simulatedOffline,
        pendingSyncCount,
        supabaseReady: isSupabaseConfigured,
        isCloudSession,
        toastMessage,
        showToast,
        login,
        loginDemo,
        logout,
        registerRestaurant,
        joinWithInviteCode,
        addCashClosure,
        addPromoCode,
        togglePromoCode,
        deletePromoCode,
        validatePromoCodeLocal,
        redeemCustomerLoyalty,
        markCustomerRelanced,
        addCategory,
        deleteCategory,
        addMenuItem,
        updateMenuItem,
        deleteMenuItem,
        toggleItemAvailability,
        createOrder,
        updateOrderStatus,
        toggleOrderPaid,
        deleteOrder,
        deleteCustomer,
        addCalendarEvent,
        toggleCalendarEventDone,
        deleteCalendarEvent,
        addDeliveryZone,
        toggleDeliveryZone,
        addDeliveryRider,
        updateRiderStatus,
        assignRiderToOrder,
        riderAdvanceDelivery,
        updateOrderGps,
        updateRestaurantSettings,
        setThemeMode,
        selectPlan,
        toggleSimulatedOffline,
        syncOfflineQueue,
        getRestaurantBySlug,
        getPublicMenuBySlug,
        getPublicRiderPortalData,
        getOrderByTrackingToken
      }}
    >
      {children}
    </FoodiContext.Provider>
  );
};

export function useFoodi(): FoodiContextValue {
  const ctx = useContext(FoodiContext);
  if (!ctx) throw new Error('useFoodi doit être utilisé dans FoodiProvider');
  return ctx;
}
