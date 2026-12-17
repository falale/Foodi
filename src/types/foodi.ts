export type ThemeMode = 'foodi' | 'dribbble';

export type PlanId = 'solo' | 'performance' | 'chaine';
export type BillingCycle = 'monthly' | 'yearly';
export type SubscriptionStatus = 'trialing' | 'active' | 'past_due' | 'canceled';

export type OrderSource = 'whatsapp' | 'qr_table' | 'counter' | 'web';
export type ServiceMode = 'dine_in' | 'takeaway' | 'delivery';
export type PaymentMethod = 'wave' | 'orange_money' | 'cash';
export type PaymentStatus = 'pending' | 'paid';
export type OrderStatus = 'pending' | 'preparing' | 'ready' | 'on_way' | 'delivered' | 'cancelled';

export type StarterTemplate = 'africain' | 'dibiterie' | 'fastfood' | 'vide';
export type RiderVehicle = 'moto' | 'scooter' | 'velo';
export type RiderStatus = 'available' | 'busy' | 'offline';
export type CalendarEventType = 'reservation' | 'catering' | 'supply' | 'promo';

export interface CalendarEvent {
  id: string;
  restaurantId: string;
  date: string; // YYYY-MM-DD (local date)
  time: string; // HH:mm
  title: string;
  type: CalendarEventType;
  customerName?: string;
  customerPhone?: string;
  guestsCount?: number;
  notes?: string;
  isDone: boolean;
  createdAt: string;
}

export interface GpsPoint {
  lat: number;
  lng: number;
}

export interface OrderGpsTracking {
  origin: GpsPoint;
  destination: GpsPoint;
  riderLocation: GpsPoint;
  progressPct: number; // 0 à 100
  distanceRemainingKm: number;
  etaMinutesLeft: number;
  mode: 'simulated' | 'device_gps';
  isLive: boolean;
  updatedAt: string;
}

export interface DeliveryZone {
  id: string;
  restaurantId: string;
  name: string;
  maxDistanceKm: number;
  etaMinutes: string;
  deliveryFeeFcfa: number;
  centerLat: number;
  centerLng: number;
  isHotZone: boolean;
  isActive: boolean;
}

export interface DeliveryRider {
  id: string;
  restaurantId: string;
  name: string;
  phone: string;
  zoneId: string;
  zoneName: string;
  vehicle: RiderVehicle;
  status: RiderStatus;
  deliveriesToday: number;
  totalDeliveries: number;
  rating: string;
}

export interface UserAccount {
  id: string;
  email: string;
  fullName: string;
  passwordHash: string;
  restaurantId: string;
  role: 'owner' | 'manager' | 'cashier' | 'kitchen';
  createdAt: string;
}

export interface Restaurant {
  id: string;
  slug: string;
  name: string;
  locality?: string;
  city: string;
  country: string;
  whatsappPhone: string;
  waveMerchantPhone: string;
  omMerchantPhone: string;
  riderPin?: string;
  nextTicketNumber?: number;
  themeMode: ThemeMode;
  isOpen: boolean;
  createdAt: string;
}

export interface Category {
  id: string;
  restaurantId: string;
  name: string;
  emoji: string;
  sortOrder: number;
}

export interface MenuItem {
  id: string;
  restaurantId: string;
  categoryId: string;
  name: string;
  description: string;
  priceFcfa: number;
  imageUrl: string;
  options: string[];
  isAvailable: boolean;
  isPopular: boolean;
  rating: string;
  reviewsCount: string;
}

export interface OrderItem {
  id: string;
  menuItemId: string;
  dishName: string;
  unitPriceFcfa: number;
  quantity: number;
  selectedOption: string;
}

export interface Order {
  id: string;
  restaurantId: string;
  orderNumber: string;
  trackingToken: string;
  source: OrderSource;
  serviceMode: ServiceMode;
  tableOrZone: string;
  customerName: string;
  customerPhone: string;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  status: OrderStatus;
  totalFcfa: number;
  zoneId?: string;
  zoneName?: string;
  riderId?: string;
  riderName?: string;
  riderPhone?: string;
  estimatedMinutes?: string;
  deliveryFeeFcfa?: number;
  gpsTracking?: OrderGpsTracking;
  notes?: string;
  items: OrderItem[];
  synced: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Customer {
  id: string;
  restaurantId: string;
  name: string;
  phone: string;
  neighborhood: string;
  ordersCount: number;
  totalSpentFcfa: number;
  preferredPayment: PaymentMethod;
  lastOrderAt: string;
}

export interface Subscription {
  id: string;
  restaurantId: string;
  plan: PlanId;
  billingCycle: BillingCycle;
  status: SubscriptionStatus;
  trialStartsAt: string;
  trialEndsAt: string;
  monthlyOrderLimit: number | null;
}

export interface FoodiDatabase {
  users: UserAccount[];
  restaurants: Restaurant[];
  categories: Category[];
  menuItems: MenuItem[];
  orders: Order[];
  customers: Customer[];
  subscriptions: Subscription[];
  deliveryZones: DeliveryZone[];
  deliveryRiders: DeliveryRider[];
  calendarEvents?: CalendarEvent[];
  orderSeq: number;
}

export interface PlanDefinition {
  id: PlanId;
  name: string;
  badge: string;
  tagline: string;
  monthlyFcfa: number;
  monthlyOldFcfa?: number;
  yearlyFcfa: number;
  yearlyOldFcfa?: number;
  orderLimit: number | null;
  featured?: boolean;
  features: string[];
}
