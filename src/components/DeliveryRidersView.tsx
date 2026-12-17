import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Bike,
  CheckCircle2,
  ChevronDown,
  Copy,
  Flame,
  Lock,
  MapPin,
  MessageCircle,
  Navigation,
  Phone,
  Plus,
  Route,
  Star,
  Trophy,
  UserCheck,
  X
} from 'lucide-react';
import { useFoodi } from '../context/FoodiContext';
import { LiveGpsMap, OwnerFleetGpsRadar } from './LiveGpsMap';
import {
  formatShortFcfa,
  getPaymentLabel,
  getStatusMeta,
  sanitizePhone
} from '../lib/format';
import { isSupabaseConfigured } from '../lib/supabase';
import { fetchRiderPortalCloud, riderUpdateProgressCloud } from '../lib/supabaseSync';
import {
  detectCityKey,
  getCityCatalog,
  WEST_AFRICA_CITIES,
  type NeighborhoodPreset,
  type WestAfricaCityKey
} from '../lib/cityNeighborhoods';
import type {
  DeliveryRider,
  DeliveryZone,
  GpsPoint,
  Order,
  Restaurant,
  RiderStatus,
  RiderVehicle
} from '../types/foodi';

interface DeliveryRidersViewProps {
  standaloneRiderMode?: boolean;
  slug?: string;
  onBackToApp?: () => void;
  onOpenTicket?: (order: Order) => void;
}

const VEHICLE_LABELS: Record<RiderVehicle, string> = {
  scooter: '🛵 Scooter',
  moto: '🏍️ Moto',
  velo: '🚲 Vélo'
};

const RIDER_STATUS_META: Record<RiderStatus, { label: string; cls: string }> = {
  available: { label: 'Disponible', cls: 'bg-emerald-100 text-emerald-800' },
  busy: { label: 'En course', cls: 'bg-amber-100 text-amber-800' },
  offline: { label: 'Hors service', cls: 'bg-gray-100 text-gray-600' }
};

export const DeliveryRidersView: React.FC<DeliveryRidersViewProps> = ({
  standaloneRiderMode = false,
  slug,
  onBackToApp,
  onOpenTicket
}) => {
  const {
    currentRestaurant,
    deliveryZones,
    deliveryRiders,
    orders,
    addDeliveryZone,
    toggleDeliveryZone,
    addDeliveryRider,
    updateRiderStatus,
    assignRiderToOrder,
    riderAdvanceDelivery,
    updateOrderGps,
    getPublicRiderPortalData,
    showToast
  } = useFoodi();

  const publicData = standaloneRiderMode ? getPublicRiderPortalData(slug) : null;
  const shouldUseCloudRiderPortal = Boolean(
    standaloneRiderMode &&
      isSupabaseConfigured &&
      slug &&
      slug !== 'palais-du-thieb'
  );

  const pinStorageKey = `foodi_rider_pin_${slug || 'default'}`;
  const [riderPinInput, setRiderPinInput] = useState<string>(() => {
    try {
      return sessionStorage.getItem(pinStorageKey) || '';
    } catch {
      return '';
    }
  });
  const [activeCloudPin, setActiveCloudPin] = useState<string>(() => {
    try {
      return sessionStorage.getItem(pinStorageKey) || '';
    } catch {
      return '';
    }
  });
  const [cloudPortalError, setCloudPortalError] = useState<string | null>(null);
  const [cloudPortalLoading, setCloudPortalLoading] = useState<boolean>(false);
  const [cloudPortalData, setCloudPortalData] = useState<{
    restaurant: Restaurant;
    zones: DeliveryZone[];
    riders: DeliveryRider[];
    deliveryOrders: Order[];
  } | null>(null);

  const loadCloudPortal = async (pinToUse: string, silent = false) => {
    if (!slug || !pinToUse) return;
    if (!silent) setCloudPortalLoading(true);
    setCloudPortalError(null);
    const res = await fetchRiderPortalCloud(slug, pinToUse);
    if (!silent) setCloudPortalLoading(false);
    if (!res.ok || !res.restaurant) {
      setCloudPortalError(res.error || 'Code PIN incorrect');
      if (res.unauthorized) {
        setActiveCloudPin('');
        setCloudPortalData(null);
        try {
          sessionStorage.removeItem(pinStorageKey);
        } catch {
          // ignore
        }
      }
      return;
    }
    setActiveCloudPin(pinToUse);
    setCloudPortalData({
      restaurant: res.restaurant,
      zones: res.zones ?? [],
      riders: res.riders ?? [],
      deliveryOrders: res.deliveryOrders ?? []
    });
    try {
      sessionStorage.setItem(pinStorageKey, pinToUse);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (!shouldUseCloudRiderPortal || !activeCloudPin) return;
    void loadCloudPortal(activeCloudPin, true);
    const timer = window.setInterval(() => {
      void loadCloudPortal(activeCloudPin, true);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [shouldUseCloudRiderPortal, slug, activeCloudPin]);

  const restaurant = shouldUseCloudRiderPortal
    ? cloudPortalData?.restaurant ?? null
    : standaloneRiderMode
      ? publicData?.restaurant ?? null
      : currentRestaurant;
  const zones = shouldUseCloudRiderPortal
    ? cloudPortalData?.zones ?? []
    : standaloneRiderMode
      ? publicData?.zones ?? []
      : deliveryZones;
  const riders = shouldUseCloudRiderPortal
    ? cloudPortalData?.riders ?? []
    : standaloneRiderMode
      ? publicData?.riders ?? []
      : deliveryRiders;
  const deliveryOrders = useMemo(
    () =>
      shouldUseCloudRiderPortal
        ? cloudPortalData?.deliveryOrders ?? []
        : standaloneRiderMode
          ? publicData?.deliveryOrders ?? []
          : orders.filter((o) => o.serviceMode === 'delivery'),
    [shouldUseCloudRiderPortal, cloudPortalData, standaloneRiderMode, publicData, orders]
  );

  const handleRiderStatusAction = (riderId: string, status: RiderStatus) => {
    if (shouldUseCloudRiderPortal && slug && activeCloudPin) {
      setCloudPortalData((prev) =>
        prev
          ? {
              ...prev,
              riders: prev.riders.map((r) => (r.id === riderId ? { ...r, status } : r))
            }
          : prev
      );
      void riderUpdateProgressCloud({ slug, pin: activeCloudPin, riderId, riderStatus: status });
      return;
    }
    updateRiderStatus(riderId, status);
  };

  const handleRiderAdvanceAction = (orderId: string, nextStatus: 'on_way' | 'delivered') => {
    if (shouldUseCloudRiderPortal && slug && activeCloudPin) {
      const target = deliveryOrders.find((o) => o.id === orderId);
      const nextGps = target?.gpsTracking
        ? {
            ...target.gpsTracking,
            progressPct: nextStatus === 'delivered' ? 100 : Math.max(18, target.gpsTracking.progressPct),
            isLive: nextStatus === 'on_way',
            updatedAt: new Date().toISOString()
          }
        : undefined;
      void riderUpdateProgressCloud({
        slug,
        pin: activeCloudPin,
        orderId,
        nextStatus,
        gpsTracking: nextGps
      }).then(() => loadCloudPortal(activeCloudPin, true));
      showToast(
        nextStatus === 'on_way'
          ? '☁️ GPS activé en direct sur Supabase !'
          : '✅ Livraison confirmée sur Supabase ! Compteur +1.'
      );
      return;
    }
    riderAdvanceDelivery(orderId, nextStatus);
  };

  const handleRiderGpsAction = (
    orderId: string,
    patch: {
      progressPct?: number;
      riderLocation?: GpsPoint;
      mode?: 'simulated' | 'device_gps';
      isLive?: boolean;
    }
  ) => {
    if (shouldUseCloudRiderPortal && slug && activeCloudPin) {
      const target = deliveryOrders.find((o) => o.id === orderId);
      if (!target) return;
      const base = target.gpsTracking ?? {
        origin: { lat: 14.7092, lng: -17.4759 },
        destination: { lat: 14.7229, lng: -17.4609 },
        riderLocation: { lat: 14.7092, lng: -17.4759 },
        progressPct: 0,
        distanceRemainingKm: 1.8,
        etaMinutesLeft: 14,
        mode: 'simulated' as const,
        isLive: true,
        updatedAt: new Date().toISOString()
      };
      const nextPct =
        patch.progressPct !== undefined
          ? Math.max(0, Math.min(100, Math.round(patch.progressPct)))
          : base.progressPct;
      const t = nextPct / 100;
      const nextGps = {
        ...base,
        progressPct: nextPct,
        riderLocation: patch.riderLocation ?? {
          lat: Number((base.origin.lat + (base.destination.lat - base.origin.lat) * t).toFixed(5)),
          lng: Number((base.origin.lng + (base.destination.lng - base.origin.lng) * t).toFixed(5))
        },
        distanceRemainingKm: Number((1.8 * (1 - t)).toFixed(2)),
        etaMinutesLeft: nextPct >= 100 ? 0 : Math.max(1, Math.round(14 * (1 - t))),
        mode: patch.mode ?? base.mode,
        isLive: patch.isLive ?? base.isLive,
        updatedAt: new Date().toISOString()
      };
      setCloudPortalData((prev) =>
        prev
          ? {
              ...prev,
              deliveryOrders: prev.deliveryOrders.map((o) =>
                o.id === orderId ? { ...o, gpsTracking: nextGps } : o
              )
            }
          : prev
      );
      void riderUpdateProgressCloud({ slug, pin: activeCloudPin, orderId, gpsTracking: nextGps });
      return;
    }
    updateOrderGps(orderId, patch);
  };

  const [subView, setSubView] = useState<'dispatch' | 'rider'>(
    standaloneRiderMode ? 'rider' : 'dispatch'
  );
  const [selectedRiderId, setSelectedRiderId] = useState<string>('');
  const [focusedGpsOrderId, setFocusedGpsOrderId] = useState<string | null>(null);
  const [zoneFilter, setZoneFilter] = useState<string>('all');

  // Modale ajout livreur (avec villes Dakar / Abidjan / Conakry + quartiers GPS précis)
  const [riderModalOpen, setRiderModalOpen] = useState(false);
  const [riderName, setRiderName] = useState('');
  const [riderCityKey, setRiderCityKey] = useState<WestAfricaCityKey>(() =>
    detectCityKey(restaurant?.city)
  );
  const [riderPhone, setRiderPhone] = useState(() =>
    getCityCatalog(detectCityKey(restaurant?.city)).phonePrefix
  );
  const [riderZoneId, setRiderZoneId] = useState('');
  const [riderPresetName, setRiderPresetName] = useState('');
  const [riderVehicle, setRiderVehicle] = useState<RiderVehicle>('scooter');

  // Modale ajout localité / zone (avec quartiers GPS par ville)
  const [zoneModalOpen, setZoneModalOpen] = useState(false);
  const [zoneCityKey, setZoneCityKey] = useState<WestAfricaCityKey>(() =>
    detectCityKey(restaurant?.city)
  );
  const [zoneName, setZoneName] = useState('');
  const [zoneKm, setZoneKm] = useState('1.8');
  const [zoneEta, setZoneEta] = useState('15–20 min');
  const [zoneFee, setZoneFee] = useState('500');
  const [zoneCoords, setZoneCoords] = useState<{ lat: number; lng: number } | null>(null);

  const riderCityCatalog = getCityCatalog(riderCityKey);
  const zoneCityCatalog = getCityCatalog(zoneCityKey);

  const handleSelectRiderCity = (cityKey: WestAfricaCityKey) => {
    setRiderCityKey(cityKey);
    const cat = getCityCatalog(cityKey);
    // Met à jour l'indicatif si l'utilisateur n'a pas encore saisi de numéro complet
    if (riderPhone.replace(/\D/g, '').length <= 6) {
      setRiderPhone(cat.phonePrefix);
    }
    // Pré-sélectionne le 1er quartier de la ville choisie
    const firstPreset = cat.neighborhoods[0];
    if (firstPreset) {
      setRiderPresetName(firstPreset.name);
      setRiderZoneId(`preset:${cityKey}:${firstPreset.name}`);
    }
  };

  const openRiderModal = () => {
    const cityKey = detectCityKey(restaurant?.city);
    const cat = getCityCatalog(cityKey);
    const firstQ = cat.neighborhoods[0];
    setRiderCityKey(cityKey);
    setRiderPhone(cat.phonePrefix);
    setRiderPresetName(firstQ.name);
    setRiderZoneId(`preset:${cityKey}:${firstQ.name}`);
    setRiderModalOpen(true);
  };

  const applyZonePreset = (preset: NeighborhoodPreset, cityLabel: string) => {
    setZoneName(`${preset.name} (${cityLabel})`);
    setZoneKm(String(preset.defaultKm));
    setZoneEta(preset.defaultEta);
    setZoneFee(String(preset.defaultFeeFcfa));
    setZoneCoords({ lat: preset.centerLat, lng: preset.centerLng });
  };

  const activeRider =
    riders.find((r) => r.id === selectedRiderId) ?? riders[0] ?? null;

  if (shouldUseCloudRiderPortal && !cloudPortalData) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 bg-[var(--app-bg)]">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void loadCloudPortal(riderPinInput.trim());
          }}
          className="foodi-card rounded-3xl p-6 sm:p-7 w-full max-w-sm space-y-4 text-center"
        >
          <div className="w-14 h-14 mx-auto rounded-2xl bg-[#2E4036] text-white flex items-center justify-center shadow-md">
            <Lock className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-base font-extrabold">Portail Brigade Livreur (Cloud)</h1>
            <p className="text-xs text-[var(--text-secondary)] mt-1">
              Saisissez le code PIN livreur fourni par le gérant du restaurant{' '}
              <strong>/{slug}</strong>.
            </p>
          </div>
          <input
            type="password"
            inputMode="numeric"
            required
            value={riderPinInput}
            onChange={(e) => setRiderPinInput(e.target.value)}
            placeholder="Code PIN (ex: 2026)"
            className="w-full px-4 py-3 rounded-2xl border border-[var(--app-border-strong)] text-center text-base font-extrabold tracking-[0.25em] outline-none focus:border-[var(--brand-accent)]"
          />
          {cloudPortalError && (
            <p className="text-xs font-bold text-red-600">{cloudPortalError}</p>
          )}
          <button
            type="submit"
            disabled={cloudPortalLoading}
            className="w-full py-3 rounded-full btn-accent text-xs font-extrabold disabled:opacity-60"
          >
            {cloudPortalLoading ? 'Connexion Supabase...' : 'Accéder à mes livraisons →'}
          </button>
          {onBackToApp && (
            <button
              type="button"
              onClick={onBackToApp}
              className="text-xs font-bold text-[var(--text-secondary)] hover:underline"
            >
              ← Retour à Foodi App
            </button>
          )}
        </form>
      </div>
    );
  }

  if (!restaurant) {
    return (
      <div className="foodi-card rounded-3xl p-8 text-center space-y-3">
        <p className="text-sm font-bold">Aucun restaurant actif pour l&apos;espace livraison.</p>
        {onBackToApp && (
          <button
            type="button"
            onClick={onBackToApp}
            className="btn-brand px-5 py-2.5 rounded-full text-xs font-extrabold"
          >
            ← Retour à Foodi App
          </button>
        )}
      </div>
    );
  }

  const totalDeliveriesTodayAllRiders = riders.reduce((s, r) => s + r.deliveriesToday, 0);
  const activeOnWayCount = deliveryOrders.filter((o) => o.status === 'on_way').length;
  const availableRidersCount = riders.filter((r) => r.status === 'available').length;

  const filteredDispatchOrders = deliveryOrders.filter((o) => {
    if (zoneFilter === 'all') return true;
    return o.zoneId === zoneFilter || (o.zoneName || o.tableOrZone).toLowerCase() === zoneFilter.toLowerCase();
  });

  // Courses du livreur sélectionné (ses commandes assignées + celles de sa localité sans livreur)
  const myActiveDeliveries = activeRider
    ? deliveryOrders.filter(
        (o) =>
          o.status !== 'delivered' &&
          o.status !== 'cancelled' &&
          (o.riderId === activeRider.id || (!o.riderId && o.zoneId === activeRider.zoneId))
      )
    : [];

  const myCompletedDeliveries = activeRider
    ? deliveryOrders.filter((o) => o.status === 'delivered' && o.riderId === activeRider.id)
    : [];

  const handleAddRider = (e: React.FormEvent) => {
    e.preventDefault();
    let finalZoneId = riderZoneId;
    let finalZoneName: string | undefined;

    // Si l'utilisateur a choisi un quartier GPS (Dakar / Abidjan / Conakry)
    if (riderZoneId.startsWith('preset:')) {
      const [, cityKeyRaw, presetName] = riderZoneId.split(':');
      const cityCat = getCityCatalog((cityKeyRaw as WestAfricaCityKey) || riderCityKey);
      const preset =
        cityCat.neighborhoods.find((n) => n.name === presetName) ?? cityCat.neighborhoods[0];
      if (preset) {
        const expectedLabel = `${preset.name} (${cityCat.label})`;
        const existingZone = zones.find(
          (z) =>
            z.name.toLowerCase() === expectedLabel.toLowerCase() ||
            z.name.toLowerCase() === preset.name.toLowerCase()
        );
        if (existingZone) {
          finalZoneId = existingZone.id;
          finalZoneName = existingZone.name;
        } else {
          const created = addDeliveryZone({
            name: expectedLabel,
            maxDistanceKm: preset.defaultKm,
            etaMinutes: preset.defaultEta,
            deliveryFeeFcfa: preset.defaultFeeFcfa,
            centerLat: preset.centerLat,
            centerLng: preset.centerLng
          });
          if (!created) return;
          finalZoneId = created.id;
          finalZoneName = created.name;
        }
      }
    } else if (!finalZoneId) {
      const fallbackPreset = riderCityCatalog.neighborhoods[0];
      const existingFirst = zones[0];
      if (existingFirst) {
        finalZoneId = existingFirst.id;
        finalZoneName = existingFirst.name;
      } else if (fallbackPreset) {
        const created = addDeliveryZone({
          name: `${fallbackPreset.name} (${riderCityCatalog.label})`,
          maxDistanceKm: fallbackPreset.defaultKm,
          etaMinutes: fallbackPreset.defaultEta,
          deliveryFeeFcfa: fallbackPreset.defaultFeeFcfa,
          centerLat: fallbackPreset.centerLat,
          centerLng: fallbackPreset.centerLng
        });
        if (!created) return;
        finalZoneId = created.id;
        finalZoneName = created.name;
      }
    }

    if (!finalZoneId) return;
    addDeliveryRider({
      name: riderName,
      phone: riderPhone,
      zoneId: finalZoneId,
      zoneName: finalZoneName,
      vehicle: riderVehicle
    });
    setRiderName('');
    setRiderPhone(riderCityCatalog.phonePrefix);
    setRiderModalOpen(false);
  };

  const handleAddZone = (e: React.FormEvent) => {
    e.preventDefault();
    addDeliveryZone({
      name: zoneName,
      maxDistanceKm: parseFloat(zoneKm) || 1.8,
      etaMinutes: zoneEta,
      deliveryFeeFcfa: parseInt(zoneFee, 10) || 500,
      centerLat: zoneCoords?.lat,
      centerLng: zoneCoords?.lng
    });
    setZoneName('');
    setZoneCoords(null);
    setZoneModalOpen(false);
  };

  const buildClientWhatsappUrl = (order: Order, riderNameLabel: string) => {
    const clean = sanitizePhone(order.customerPhone);
    const msg = `Bonjour ${order.customerName}, je suis ${riderNameLabel}, votre livreur Foodi de la zone ${
      order.zoneName || order.tableOrZone
    }. Je suis en route avec votre commande ${order.orderNumber} bien chaude ! 🛵🔥`;
    return `https://wa.me/${clean || restaurant.whatsappPhone}?text=${encodeURIComponent(msg)}`;
  };

  const copyRiderMobileLink = async () => {
    const base =
      typeof window !== 'undefined'
        ? window.location.hostname === 'localhost' &&
          typeof __FOODI_LAN_ORIGIN__ !== 'undefined' &&
          __FOODI_LAN_ORIGIN__
          ? __FOODI_LAN_ORIGIN__
          : window.location.origin
        : '';
    const link = `${base}/#/livreur/${encodeURIComponent(restaurant.slug)}`;
    try {
      await navigator.clipboard.writeText(link);
      showToast('✓ Lien mobile Espace Livreur copié ! Envoyez-le à vos livreurs sur WhatsApp.');
    } catch {
      showToast(link);
    }
  };

  const effectiveView = standaloneRiderMode ? 'rider' : subView;

  return (
    <div className={standaloneRiderMode ? 'min-h-screen max-w-2xl mx-auto p-4 pb-16 space-y-5' : 'space-y-5'}>
      {/* En-tête */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          {standaloneRiderMode && onBackToApp && (
            <button
              type="button"
              onClick={onBackToApp}
              className="text-xs font-bold text-[var(--text-secondary)] inline-flex items-center gap-1 mb-2 hover:text-[var(--brand-primary)]"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Retour à Foodi App</span>
            </button>
          )}
          <h2 className="text-lg sm:text-xl font-extrabold flex items-center gap-2">
            <span>🛵 Livraison par Localité &amp; Suivi GPS</span>
          </h2>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            Chaque client virtuel est livré par un livreur de <strong>sa propre localité</strong> —
            trajet court, plat toujours chaud &amp; suivi GPS en direct.
          </p>
        </div>

        {!standaloneRiderMode && (
          <div className="w-full sm:w-auto flex flex-wrap items-center gap-2">
            <div className="grid grid-cols-2 sm:inline-flex w-full sm:w-auto p-1 rounded-2xl sm:rounded-full bg-white border border-[var(--app-border)] shadow-sm gap-1">
              <button
                type="button"
                onClick={() => setSubView('dispatch')}
                className={`min-h-[38px] px-3 sm:px-3.5 py-1.5 rounded-xl sm:rounded-full text-xs font-extrabold transition text-center ${
                  effectiveView === 'dispatch' ? 'btn-brand' : 'text-[var(--text-secondary)]'
                }`}
              >
                Dispatch &amp; Zones
              </button>
              <button
                type="button"
                onClick={() => setSubView('rider')}
                className={`min-h-[38px] px-3 sm:px-3.5 py-1.5 rounded-xl sm:rounded-full text-xs font-extrabold transition text-center ${
                  effectiveView === 'rider' ? 'btn-accent' : 'text-[var(--text-secondary)]'
                }`}
              >
                Espace Livreur (GPS)
              </button>
            </div>

            <button
              type="button"
              onClick={copyRiderMobileLink}
              className="w-full sm:w-auto min-h-[40px] px-3.5 py-2 rounded-full foodi-card text-[11px] font-bold inline-flex items-center justify-center gap-1.5 hover:bg-white"
              title="Lien direct pour le smartphone du livreur"
            >
              <Copy className="w-3.5 h-3.5 text-[var(--brand-accent)] shrink-0" />
              <span>Lien mobile livreur</span>
            </button>
          </div>
        )}
      </div>

      {/* ====================================================================
          VUE 1 : DISPATCH RESTAURATEUR & BRIGADE PAR LOCALITÉ
         ==================================================================== */}
      {effectiveView === 'dispatch' && (
        <>
          {/* KPI Flotte Locale */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
            <div className="foodi-card rounded-2xl p-3 sm:p-4">
              <div className="text-[10.5px] sm:text-[11px] font-bold text-[var(--text-muted)]">
                Localités couvertes
              </div>
              <div className="text-xl sm:text-2xl font-extrabold text-[var(--brand-primary)] mt-1 tabular-nums">
                {zones.filter((z) => z.isActive).length} zones
              </div>
              <div className="text-[10px] sm:text-[10.5px] text-emerald-700 font-semibold mt-0.5">
                Rayon court • Plat chaud 🔥
              </div>
            </div>

            <div className="foodi-card rounded-2xl p-3 sm:p-4">
              <div className="text-[10.5px] sm:text-[11px] font-bold text-[var(--text-muted)]">
                Livreurs disponibles
              </div>
              <div className="text-xl sm:text-2xl font-extrabold text-emerald-700 mt-1 tabular-nums">
                {availableRidersCount} / {riders.length}
              </div>
              <div className="text-[10px] sm:text-[10.5px] text-[var(--text-secondary)] mt-0.5">
                Positionnés par quartier
              </div>
            </div>

            <div className="foodi-card rounded-2xl p-3 sm:p-4">
              <div className="text-[10.5px] sm:text-[11px] font-bold text-[var(--text-muted)]">
                Courses GPS en route
              </div>
              <div className="text-xl sm:text-2xl font-extrabold text-[var(--brand-accent)] mt-1 tabular-nums">
                {activeOnWayCount}
              </div>
              <div className="text-[10px] sm:text-[10.5px] text-[var(--text-secondary)] mt-0.5">
                Suivies en direct par client
              </div>
            </div>

            <div className="foodi-card rounded-2xl p-3 sm:p-4">
              <div className="text-[10.5px] sm:text-[11px] font-bold text-[var(--text-muted)]">
                Livraisons aujourd&apos;hui
              </div>
              <div className="text-xl sm:text-2xl font-extrabold text-[var(--text-primary)] mt-1 tabular-nums">
                {totalDeliveriesTodayAllRiders}
              </div>
              <div className="text-[10px] sm:text-[10.5px] text-emerald-700 font-semibold mt-0.5">
                0 % commission plateforme
              </div>
            </div>
          </div>

          {/* TOUR DE CONTRÔLE GPS PROPRIÉTAIRE (VISUEL TRAJET LIVREURS EN DIRECT) */}
          <OwnerFleetGpsRadar
            restaurantName={restaurant.name}
            zones={zones}
            riders={riders}
            deliveryOrders={deliveryOrders}
            selectedOrderId={focusedGpsOrderId}
            onSelectOrder={(id) => setFocusedGpsOrderId(id)}
          />

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
            {/* GAUCHE : Commandes en livraison + Assignation par zone + GPS Live */}
            <div className="xl:col-span-7 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-extrabold">
                  Commandes Livraison ({filteredDispatchOrders.length})
                </h3>
                <div className="w-full sm:w-auto flex overflow-x-auto no-scrollbar sm:flex-wrap gap-1.5 pb-1 sm:pb-0">
                  <button
                    type="button"
                    onClick={() => setZoneFilter('all')}
                    className={`shrink-0 whitespace-nowrap min-h-[34px] px-3 py-1 rounded-full text-[11px] font-bold border ${
                      zoneFilter === 'all'
                        ? 'btn-brand border-transparent'
                        : 'bg-white border-[var(--app-border)] text-[var(--text-secondary)]'
                    }`}
                  >
                    Toutes zones
                  </button>
                  {zones.map((z) => (
                    <button
                      key={z.id}
                      type="button"
                      onClick={() => setZoneFilter(z.id)}
                      className={`shrink-0 whitespace-nowrap min-h-[34px] px-3 py-1 rounded-full text-[11px] font-bold border ${
                        zoneFilter === z.id
                          ? 'btn-brand border-transparent'
                          : 'bg-white border-[var(--app-border)] text-[var(--text-secondary)]'
                      }`}
                    >
                      📍 {z.name}
                    </button>
                  ))}
                </div>
              </div>

              {filteredDispatchOrders.length === 0 ? (
                <div className="foodi-card rounded-3xl p-8 text-center text-xs text-[var(--text-muted)]">
                  Aucune commande en livraison pour cette localité.
                </div>
              ) : (
                <div className="space-y-3.5">
                  {filteredDispatchOrders.map((ord) => {
                    const meta = getStatusMeta(ord.status);
                    const zoneRiders = riders.filter((r) => r.zoneId === ord.zoneId);
                    const selectableRiders = zoneRiders.length > 0 ? zoneRiders : riders;

                    return (
                      <div key={ord.id} className="foodi-card rounded-3xl p-4 space-y-3">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-extrabold">{ord.orderNumber}</span>
                              <span className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-extrabold ${meta.pillClass}`}>
                                {meta.label}
                              </span>
                              <span className="px-2.5 py-0.5 rounded-full bg-orange-50 text-[#CC5833] border border-[#CC5833]/20 text-[10.5px] font-extrabold inline-flex items-center gap-1">
                                <MapPin className="w-3 h-3" />
                                {ord.zoneName || ord.tableOrZone}
                              </span>
                            </div>
                            <div className="text-xs text-[var(--text-secondary)] mt-1">
                              Client : <strong>{ord.customerName}</strong> • {ord.customerPhone || 'WhatsApp'} •{' '}
                              <strong className="text-[var(--text-primary)]">
                                {formatShortFcfa(ord.totalFcfa)}
                              </strong>{' '}
                              ({getPaymentLabel(ord.paymentMethod)})
                            </div>
                          </div>

                          {onOpenTicket && (
                            <button
                              type="button"
                              onClick={() => onOpenTicket(ord)}
                              className="px-3 py-1.5 rounded-xl foodi-soft text-[11px] font-bold hover:bg-white border border-[var(--app-border)]"
                            >
                              Ticket
                            </button>
                          )}
                        </div>

                        {/* Sélecteur de livreur de la MÊME localité */}
                        <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-2xl foodi-soft border border-[var(--app-border)]">
                          <div className="flex items-center gap-2 text-xs">
                            <Bike className="w-4 h-4 text-[var(--brand-primary)] shrink-0" />
                            <span className="font-bold text-[var(--text-secondary)]">
                              Livreur local ({ord.zoneName || ord.tableOrZone}) :
                            </span>
                          </div>
                          <select
                            value={ord.riderId || ''}
                            onChange={(e) => assignRiderToOrder(ord.id, e.target.value)}
                            className="px-3 py-1.5 rounded-xl border border-[var(--app-border-strong)] bg-white text-xs font-bold"
                          >
                            <option value="" disabled>
                              Choisir un livreur...
                            </option>
                            {selectableRiders.map((r) => (
                              <option key={r.id} value={r.id}>
                                {r.name} • {r.zoneName} ({r.deliveriesToday} livr. ajd)
                              </option>
                            ))}
                          </select>
                        </div>

                        {/* Aperçu GPS en direct pour le propriétaire */}
                        {ord.gpsTracking && ord.status !== 'delivered' && ord.status !== 'cancelled' && (
                          <LiveGpsMap
                            order={ord}
                            restaurantName={restaurant.name}
                            mode="client"
                          />
                        )}

                        {/* Actions rapides */}
                        {ord.status !== 'delivered' && ord.status !== 'cancelled' && (
                          <div className="flex flex-wrap gap-2">
                            {ord.status !== 'on_way' ? (
                              <button
                                type="button"
                                onClick={() => riderAdvanceDelivery(ord.id, 'on_way')}
                                className="flex-1 py-2.5 px-4 rounded-xl btn-brand text-xs font-extrabold inline-flex items-center justify-center gap-1.5"
                              >
                                <Navigation className="w-3.5 h-3.5" />
                                <span>Lancer livraison GPS (En route)</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => riderAdvanceDelivery(ord.id, 'delivered')}
                                className="flex-1 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Confirmer Livraison ✓ (+1 compteur)</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                if (ord.riderId) setSelectedRiderId(ord.riderId);
                                setSubView('rider');
                              }}
                              className="py-2.5 px-3.5 rounded-xl foodi-soft border border-[var(--app-border-strong)] text-xs font-bold"
                            >
                              Vue Livreur →
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* DROITE : Localités couvertes & Brigade de Livreurs */}
            <div className="xl:col-span-5 space-y-5">
              {/* Secteurs chauds */}
              <div className="foodi-card rounded-3xl p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-extrabold">Localités &amp; Zones Chaudes</h3>
                    <p className="text-[11px] text-[var(--text-secondary)]">
                      Distances courtes pour livrer toujours chaud.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setZoneModalOpen(true)}
                    className="px-3 py-1.5 rounded-full btn-brand text-[11px] font-extrabold inline-flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Zone</span>
                  </button>
                </div>

                <div className="space-y-2">
                  {zones.map((z) => {
                    const countRiders = riders.filter((r) => r.zoneId === z.id).length;
                    return (
                      <div
                        key={z.id}
                        className="p-3 rounded-2xl foodi-soft border border-[var(--app-border)] flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-extrabold flex items-center gap-1.5">
                            <span>📍 {z.name}</span>
                            <span className="px-2 py-0.5 rounded-full bg-orange-100 text-[#B84522] text-[10px] font-extrabold">
                              ≤ {z.maxDistanceKm} km
                            </span>
                          </div>
                          <div className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                            {z.etaMinutes} • Frais : <strong>{formatShortFcfa(z.deliveryFeeFcfa)}</strong> •{' '}
                            {countRiders} livreur(s)
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => toggleDeliveryZone(z.id)}
                          className={`px-2.5 py-1 rounded-full text-[10.5px] font-extrabold ${
                            z.isActive
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-gray-200 text-gray-600'
                          }`}
                        >
                          {z.isActive ? 'Active' : 'Pause'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Brigade de Livreurs */}
              <div className="foodi-card rounded-3xl p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-extrabold">Brigade de Livreurs Locaux</h3>
                    <p className="text-[11px] text-[var(--text-secondary)]">
                      Suivi des compteurs de livraisons par livreur.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={openRiderModal}
                    className="px-3 py-1.5 rounded-full btn-accent text-[11px] font-extrabold inline-flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Livreur</span>
                  </button>
                </div>

                <div className="space-y-2.5">
                  {riders.length === 0 && (
                    <div className="text-center py-6 space-y-2">
                      <div className="text-xs text-[var(--text-muted)]">
                        Aucun livreur enregistré pour votre restaurant.
                      </div>
                      <button
                        type="button"
                        onClick={openRiderModal}
                        className="btn-accent px-4 py-2 rounded-full text-xs font-extrabold inline-flex items-center gap-1"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Ajouter votre 1er livreur</span>
                      </button>
                    </div>
                  )}
                  {riders.map((r) => {
                    const st = RIDER_STATUS_META[r.status];
                    return (
                      <div
                        key={r.id}
                        className="p-3 rounded-2xl bg-white border border-[var(--app-border)] flex flex-wrap items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-extrabold flex items-center gap-1.5">
                            <span>{r.name}</span>
                            <span className={`px-2 py-0.5 rounded-full text-[9.5px] font-extrabold ${st.cls}`}>
                              {st.label}
                            </span>
                          </div>
                          <div className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                            📍 <strong>{r.zoneName}</strong> • {VEHICLE_LABELS[r.vehicle]} • ⭐ {r.rating}
                          </div>
                          <div className="text-[10.5px] text-emerald-800 font-bold mt-1">
                            🏆 {r.deliveriesToday} livraisons aujourd&apos;hui • {r.totalDeliveries} au total
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            setSelectedRiderId(r.id);
                            setSubView('rider');
                          }}
                          className="px-3 py-1.5 rounded-xl foodi-soft border border-[var(--app-border-strong)] text-[11px] font-extrabold hover:bg-[var(--brand-primary)] hover:text-white transition"
                        >
                          Ouvrir sa vue →
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </>
      )}

      {/* ====================================================================
          VUE 2 : ESPACE LIVREUR (COMPTEUR LIVRAISONS + COURSES + GPS LIVE)
         ==================================================================== */}
      {effectiveView === 'rider' && !activeRider && (
        <div className="foodi-card rounded-3xl p-8 text-center space-y-3">
          <div className="text-3xl">🛵</div>
          <h3 className="text-base font-extrabold">Aucun livreur enregistré</h3>
          <p className="text-xs text-[var(--text-secondary)] max-w-md mx-auto">
            Ajoutez d&apos;abord un livreur à votre brigade dans la vue Dispatch pour activer l&apos;Espace Livreur et le suivi GPS en direct.
          </p>
          {!standaloneRiderMode && (
            <button
              type="button"
              onClick={openRiderModal}
              className="btn-accent px-5 py-2.5 rounded-full text-xs font-extrabold inline-flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>Ajouter mon 1er livreur</span>
            </button>
          )}
        </div>
      )}

      {effectiveView === 'rider' && activeRider && (
        <div className="space-y-5">
          {/* Sélecteur de profil Livreur */}
          <div className="foodi-card rounded-3xl p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 overflow-hidden">
            <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
              <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-[#2E4036] text-white flex items-center justify-center text-base sm:text-lg shadow-sm shrink-0">
                🛵
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[10px] sm:text-[10.5px] font-bold uppercase tracking-wider text-[var(--text-muted)] leading-snug break-words">
                  Espace Livreur • {restaurant.name}
                </div>
                <div className="relative mt-0.5 inline-flex items-center gap-1.5 max-w-full rounded-xl pr-1 group">
                  <span className="text-[13px] sm:text-sm font-extrabold leading-snug text-[var(--text-primary)] break-words">
                    {activeRider.name} — Zone {activeRider.zoneName} ({VEHICLE_LABELS[activeRider.vehicle]})
                  </span>
                  <ChevronDown className="w-4 h-4 text-[var(--text-muted)] group-hover:text-[var(--brand-primary)] shrink-0 transition" />
                  <select
                    aria-label="Choisir le profil livreur"
                    value={activeRider.id}
                    onChange={(e) => setSelectedRiderId(e.target.value)}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                  >
                    {riders.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name} — Zone {r.zoneName} ({VEHICLE_LABELS[r.vehicle]})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 shrink-0">
              {(['available', 'busy', 'offline'] as RiderStatus[]).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => handleRiderStatusAction(activeRider.id, st)}
                  className={`px-3 py-1.5 rounded-full text-[11px] font-extrabold border transition ${
                    activeRider.status === st
                      ? 'btn-brand border-transparent'
                      : 'bg-white border-[var(--app-border)] text-[var(--text-secondary)]'
                  }`}
                >
                  {RIDER_STATUS_META[st].label}
                </button>
              ))}
            </div>
          </div>

          {/* COMPTEUR DE LIVRAISONS DU LIVREUR (bien visible en haut de sa partie livraison) */}
          <div
            className="rounded-3xl p-5 text-white shadow-lg"
            style={{ background: 'linear-gradient(135deg, #2E4036 0%, #1C2822 70%, #2B241E 100%)' }}
          >
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div className="flex items-center gap-2">
                <Trophy className="w-5 h-5 text-amber-300" />
                <span className="text-sm font-extrabold">
                  Tableau de bord de {activeRider.name}
                </span>
              </div>
              <span className="px-3 py-1 rounded-full bg-white/15 text-[11px] font-extrabold inline-flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-[#F08355]" />
                <span>Secteur exclusif : {activeRider.zoneName}</span>
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-2xl bg-white/10 border border-white/10 p-3.5">
                <div className="text-[10.5px] text-white/70 font-bold uppercase">
                  Livraisons aujourd&apos;hui
                </div>
                <div className="text-3xl font-black text-amber-300 mt-1 tabular-nums">
                  {activeRider.deliveriesToday}
                </div>
                <div className="text-[10px] text-emerald-300 font-semibold mt-0.5">
                  +1 à chaque livraison ✓
                </div>
              </div>

              <div className="rounded-2xl bg-white/10 border border-white/10 p-3.5">
                <div className="text-[10.5px] text-white/70 font-bold uppercase">
                  Total livraisons
                </div>
                <div className="text-3xl font-black text-white mt-1 tabular-nums">
                  {activeRider.totalDeliveries}
                </div>
                <div className="text-[10px] text-white/65 mt-0.5">Historique cumulé</div>
              </div>

              <div className="rounded-2xl bg-white/10 border border-white/10 p-3.5">
                <div className="text-[10.5px] text-white/70 font-bold uppercase">
                  Courses à faire
                </div>
                <div className="text-3xl font-black text-[#F08355] mt-1 tabular-nums">
                  {myActiveDeliveries.length}
                </div>
                <div className="text-[10px] text-white/65 mt-0.5">Zone {activeRider.zoneName}</div>
              </div>

              <div className="rounded-2xl bg-white/10 border border-white/10 p-3.5">
                <div className="text-[10.5px] text-white/70 font-bold uppercase">
                  Note &amp; Qualité
                </div>
                <div className="text-3xl font-black text-emerald-300 mt-1 inline-flex items-center gap-1 tabular-nums">
                  <span>{activeRider.rating}</span>
                  <Star className="w-5 h-5 fill-amber-300 text-amber-300" />
                </div>
                <div className="text-[10px] text-white/65 mt-0.5">Plats livrés chauds</div>
              </div>
            </div>
          </div>

          {/* MES COURSES EN COURS AVEC GPS LIVE */}
          <div className="space-y-3">
            <h3 className="text-sm font-extrabold flex items-center gap-2">
              <Route className="w-4 h-4 text-[var(--brand-accent)]" />
              <span>
                Mes courses actives — Localité {activeRider.zoneName} ({myActiveDeliveries.length})
              </span>
            </h3>

            {myActiveDeliveries.length === 0 ? (
              <div className="foodi-card rounded-3xl p-8 text-center space-y-2">
                <UserCheck className="w-8 h-8 mx-auto text-emerald-600" />
                <div className="text-sm font-extrabold">Aucune course en attente sur {activeRider.zoneName}</div>
                <p className="text-xs text-[var(--text-secondary)]">
                  Dès qu&apos;un client de la zone <strong>{activeRider.zoneName}</strong> commande
                  en livraison, la course apparaît ici automatiquement.
                </p>
              </div>
            ) : (
              myActiveDeliveries.map((ord) => {
                const meta = getStatusMeta(ord.status);
                return (
                  <div key={ord.id} className="foodi-card rounded-3xl p-4 sm:p-5 space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-base font-extrabold">{ord.orderNumber}</span>
                          <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-extrabold ${meta.pillClass}`}>
                            {meta.label}
                          </span>
                          <span className="px-2.5 py-0.5 rounded-full bg-orange-50 text-[#CC5833] text-[11px] font-extrabold inline-flex items-center gap-1">
                            <Flame className="w-3 h-3" />
                            <span>{ord.zoneName || ord.tableOrZone}</span>
                          </span>
                        </div>
                        <div className="text-xs text-[var(--text-secondary)] mt-1">
                          Client : <strong className="text-[var(--text-primary)]">{ord.customerName}</strong> •{' '}
                          {ord.customerPhone || 'WhatsApp'}
                        </div>
                      </div>

                      <div className="text-right">
                        <div className="text-sm font-extrabold tabular-nums">
                          {formatShortFcfa(ord.totalFcfa)}
                        </div>
                        <div
                          className={`text-[10.5px] font-extrabold ${
                            ord.paymentStatus === 'paid' ? 'text-emerald-700' : 'text-amber-700'
                          }`}
                        >
                          {ord.paymentStatus === 'paid'
                            ? `✓ Déjà payé (${getPaymentLabel(ord.paymentMethod)})`
                            : `À encaisser (${getPaymentLabel(ord.paymentMethod)})`}
                        </div>
                      </div>
                    </div>

                    {/* Détail des plats */}
                    <div className="p-3 rounded-2xl foodi-soft border border-[var(--app-border)] space-y-1">
                      {ord.items.map((it) => (
                        <div key={it.id} className="flex justify-between text-xs">
                          <span>
                            <strong>{it.quantity}×</strong> {it.dishName}{' '}
                            <span className="text-[var(--text-muted)]">({it.selectedOption})</span>
                          </span>
                          <span className="font-bold tabular-nums">
                            {formatShortFcfa(it.unitPriceFcfa * it.quantity)}
                          </span>
                        </div>
                      ))}
                    </div>

                    {/* CARTE GPS LIVE POUR LE LIVREUR */}
                    <LiveGpsMap
                      order={ord}
                      restaurantName={restaurant.name}
                      mode="rider"
                      onUpdateGps={(patch) => handleRiderGpsAction(ord.id, patch)}
                    />

                    {/* Boutons 1-tap Livreur */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      {ord.status !== 'on_way' ? (
                        <button
                          type="button"
                          onClick={() => handleRiderAdvanceAction(ord.id, 'on_way')}
                          className="sm:col-span-2 py-3 px-4 rounded-2xl btn-accent text-xs font-extrabold inline-flex items-center justify-center gap-2 shadow-md"
                        >
                          <Navigation className="w-4 h-4" />
                          <span>Prendre en charge &amp; Démarrer GPS 🛵</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleRiderAdvanceAction(ord.id, 'delivered')}
                          className="sm:col-span-2 py-3 px-4 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 shadow-md"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          <span>Confirmer Livraison au client ✓ (+1 compteur)</span>
                        </button>
                      )}

                      <a
                        href={buildClientWhatsappUrl(ord, activeRider.name)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="py-3 px-4 rounded-2xl bg-[#25D366] hover:bg-[#1FB858] text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5"
                      >
                        <MessageCircle className="w-4 h-4" />
                        <span>WhatsApp Client</span>
                      </a>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Historique des livraisons terminées de la session */}
          {myCompletedDeliveries.length > 0 && (
            <div className="foodi-card rounded-3xl p-4 space-y-2.5">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-[var(--text-muted)]">
                Livraisons récemment complétées ({myCompletedDeliveries.length})
              </h4>
              {myCompletedDeliveries.map((ord) => (
                <div
                  key={ord.id}
                  className="flex items-center justify-between text-xs py-2 border-b last:border-b-0 border-[var(--app-border)]"
                >
                  <div>
                    <strong>{ord.orderNumber}</strong> • {ord.customerName} ({ord.zoneName || ord.tableOrZone})
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10.5px] font-extrabold">
                    ✓ Livré • {formatShortFcfa(ord.totalFcfa)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* MODALE AJOUT LIVREUR (100% RESPONSIVE + QUARTIERS GPS DAKAR / ABIDJAN / CONAKRY) */}
      {riderModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
          onClick={() => setRiderModalOpen(false)}
        >
          <form
            onSubmit={handleAddRider}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-white rounded-3xl p-4 sm:p-6 shadow-2xl space-y-4 max-h-[92vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-base font-extrabold">Ajouter un livreur local</h3>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Choisissez la ville et le quartier précis pour le guidage GPS.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRiderModalOpen(false)}
                className="w-8 h-8 rounded-full foodi-soft flex items-center justify-center shrink-0"
                aria-label="Fermer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3.5">
              {/* Sélecteur rapide de ville (Dakar / Abidjan / Conakry) */}
              <div>
                <label className="block text-[11px] font-bold text-[var(--text-secondary)] mb-1.5">
                  Ville d&apos;intervention (GPS précis)
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {WEST_AFRICA_CITIES.map((city) => {
                    const active = riderCityKey === city.key;
                    return (
                      <button
                        key={city.key}
                        type="button"
                        onClick={() => handleSelectRiderCity(city.key)}
                        className={`py-2 px-2 rounded-2xl text-xs font-extrabold border inline-flex items-center justify-center gap-1.5 transition ${
                          active
                            ? 'bg-[var(--brand-primary)] text-white border-[var(--brand-primary)] shadow-sm'
                            : 'foodi-soft border-[var(--app-border)] text-[var(--text-primary)] hover:border-[var(--brand-primary)]'
                        }`}
                      >
                        <span>{city.flag}</span>
                        <span className="truncate">{city.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[var(--text-secondary)] mb-1">
                  Nom complet du livreur *
                </label>
                <input
                  required
                  value={riderName}
                  onChange={(e) => setRiderName(e.target.value)}
                  placeholder="Ex: Ousmane Diop"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--app-border-strong)] text-sm outline-none focus:border-[var(--brand-accent)]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[var(--text-secondary)] mb-1">
                  Téléphone / WhatsApp *
                </label>
                <div className="flex items-center gap-2">
                  <Phone className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
                  <input
                    required
                    value={riderPhone}
                    onChange={(e) => setRiderPhone(e.target.value)}
                    placeholder={riderCityCatalog.phonePrefix + '123 45 67'}
                    className="flex-1 min-w-0 px-3.5 py-2.5 rounded-xl border border-[var(--app-border-strong)] text-sm outline-none focus:border-[var(--brand-accent)]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="min-w-0">
                  <label className="block text-[11px] font-bold text-[var(--text-secondary)] mb-1">
                    Quartier / Localité affectée *
                  </label>
                  <select
                    value={
                      riderZoneId ||
                      `preset:${riderCityKey}:${riderCityCatalog.neighborhoods[0].name}`
                    }
                    onChange={(e) => {
                      const val = e.target.value;
                      setRiderZoneId(val);
                      if (val.startsWith('preset:')) {
                        setRiderPresetName(val.split(':')[2] || '');
                      } else {
                        setRiderPresetName('');
                      }
                    }}
                    className="w-full px-3 py-2.5 rounded-xl border border-[var(--app-border-strong)] text-sm bg-white outline-none focus:border-[var(--brand-accent)]"
                  >
                    <optgroup label={`${riderCityCatalog.flag} Quartiers de ${riderCityCatalog.label} (GPS précis)`}>
                      {riderCityCatalog.neighborhoods.map((q) => (
                        <option key={`${riderCityKey}_${q.name}`} value={`preset:${riderCityKey}:${q.name}`}>
                          {q.name} — {q.sector}
                        </option>
                      ))}
                    </optgroup>
                    {zones.length > 0 && (
                      <optgroup label="Mes zones déjà créées">
                        {zones.map((z) => (
                          <option key={z.id} value={z.id}>
                            {z.name}
                          </option>
                        ))}
                      </optgroup>
                    )}
                  </select>
                </div>

                <div className="min-w-0">
                  <label className="block text-[11px] font-bold text-[var(--text-secondary)] mb-1">
                    Véhicule
                  </label>
                  <select
                    value={riderVehicle}
                    onChange={(e) => setRiderVehicle(e.target.value as RiderVehicle)}
                    className="w-full px-3 py-2.5 rounded-xl border border-[var(--app-border-strong)] text-sm bg-white outline-none focus:border-[var(--brand-accent)]"
                  >
                    <option value="scooter">🛵 Scooter</option>
                    <option value="moto">🏍️ Moto</option>
                    <option value="velo">🚲 Vélo</option>
                  </select>
                </div>
              </div>

              {/* Sélection rapide en 1 clic des quartiers de la ville choisie */}
              <div className="rounded-2xl foodi-soft border border-[var(--app-border)] p-3 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <span className="text-[10.5px] font-extrabold text-[var(--brand-primary)] inline-flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-[var(--brand-accent)]" />
                    <span>
                      Quartiers {riderCityCatalog.label} ({riderCityCatalog.neighborhoods.length} zones GPS)
                    </span>
                  </span>
                  {(() => {
                    const activePreset = riderCityCatalog.neighborhoods.find(
                      (q) =>
                        riderZoneId === `preset:${riderCityKey}:${q.name}` ||
                        (!riderZoneId && q.name === riderCityCatalog.neighborhoods[0].name)
                    );
                    if (!activePreset) return null;
                    return (
                      <span className="text-[10px] font-mono text-[var(--text-muted)]">
                        GPS {activePreset.centerLat.toFixed(4)}, {activePreset.centerLng.toFixed(4)}
                      </span>
                    );
                  })()}
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {riderCityCatalog.neighborhoods.map((q) => {
                    const presetVal = `preset:${riderCityKey}:${q.name}`;
                    const selected =
                      riderZoneId === presetVal ||
                      (riderPresetName === q.name && riderZoneId.startsWith(`preset:${riderCityKey}:`));
                    return (
                      <button
                        key={q.name}
                        type="button"
                        onClick={() => {
                          setRiderZoneId(presetVal);
                          setRiderPresetName(q.name);
                        }}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition ${
                          selected
                            ? 'bg-[var(--brand-accent)] text-white border-[var(--brand-accent)] shadow-sm'
                            : 'bg-white border-[var(--app-border)] text-[var(--text-secondary)] hover:border-[var(--brand-primary)]'
                        }`}
                      >
                        {q.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <button type="submit" className="w-full py-3 rounded-full btn-accent text-sm font-extrabold">
              Enregistrer le livreur dans sa zone
            </button>
          </form>
        </div>
      )}

      {/* MODALE AJOUT LOCALITÉ / ZONE (100% RESPONSIVE + QUARTIERS GPS DAKAR / ABIDJAN / CONAKRY) */}
      {zoneModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
          onClick={() => setZoneModalOpen(false)}
        >
          <form
            onSubmit={handleAddZone}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-white rounded-3xl p-4 sm:p-6 shadow-2xl space-y-4 max-h-[92vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-base font-extrabold">Ajouter une localité de livraison</h3>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Sélectionnez un quartier pré-géolocalisé ou saisissez un quartier personnalisé.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setZoneModalOpen(false)}
                className="w-8 h-8 rounded-full foodi-soft flex items-center justify-center shrink-0"
                aria-label="Fermer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3.5">
              {/* Choix ville Dakar / Abidjan / Conakry */}
              <div className="grid grid-cols-3 gap-2">
                {WEST_AFRICA_CITIES.map((city) => {
                  const active = zoneCityKey === city.key;
                  return (
                    <button
                      key={city.key}
                      type="button"
                      onClick={() => setZoneCityKey(city.key)}
                      className={`py-2 px-2 rounded-2xl text-xs font-extrabold border inline-flex items-center justify-center gap-1.5 transition ${
                        active
                          ? 'bg-[var(--brand-primary)] text-white border-[var(--brand-primary)] shadow-sm'
                          : 'foodi-soft border-[var(--app-border)] text-[var(--text-primary)]'
                      }`}
                    >
                      <span>{city.flag}</span>
                      <span className="truncate">{city.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Quartiers rapides avec coordonnées GPS réelles */}
              <div className="rounded-2xl foodi-soft border border-[var(--app-border)] p-3 space-y-2">
                <div className="text-[10.5px] font-extrabold text-[var(--brand-primary)]">
                  📍 Quartiers {zoneCityCatalog.label} (remplissage GPS 1 clic)
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {zoneCityCatalog.neighborhoods.map((q) => {
                    const isPicked = zoneName === `${q.name} (${zoneCityCatalog.label})`;
                    return (
                      <button
                        key={q.name}
                        type="button"
                        onClick={() => applyZonePreset(q, zoneCityCatalog.label)}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition ${
                          isPicked
                            ? 'bg-[var(--brand-accent)] text-white border-[var(--brand-accent)]'
                            : 'bg-white border-[var(--app-border)] text-[var(--text-secondary)] hover:border-[var(--brand-primary)]'
                        }`}
                      >
                        {q.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[var(--text-secondary)] mb-1">
                  Nom du quartier / localité *
                </label>
                <input
                  required
                  value={zoneName}
                  onChange={(e) => setZoneName(e.target.value)}
                  placeholder="Ex: Almadies (Dakar), Cocody (Abidjan), Kipé (Conakry)..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--app-border-strong)] text-sm outline-none focus:border-[var(--brand-accent)]"
                />
                {zoneCoords && (
                  <p className="text-[10.5px] text-emerald-700 font-semibold mt-1">
                    ✓ Coordonnées GPS calibrées : {zoneCoords.lat.toFixed(4)}, {zoneCoords.lng.toFixed(4)}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-[var(--text-secondary)] mb-1">
                    Rayon (km)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min="0.5"
                    max="15"
                    value={zoneKm}
                    onChange={(e) => setZoneKm(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[var(--app-border-strong)] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[var(--text-secondary)] mb-1">
                    Délai chaud
                  </label>
                  <input
                    value={zoneEta}
                    onChange={(e) => setZoneEta(e.target.value)}
                    placeholder="15–20 min"
                    className="w-full px-3 py-2 rounded-xl border border-[var(--app-border-strong)] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[var(--text-secondary)] mb-1">
                    Frais (F)
                  </label>
                  <input
                    type="number"
                    step="50"
                    min="0"
                    value={zoneFee}
                    onChange={(e) => setZoneFee(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[var(--app-border-strong)] text-sm"
                  />
                </div>
              </div>
            </div>

            <button type="submit" className="w-full py-3 rounded-full btn-brand text-sm font-extrabold">
              Activer cette localité
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
