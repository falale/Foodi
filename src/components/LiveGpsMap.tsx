import React, { useEffect, useRef, useState } from 'react';
import {
  Flame,
  LocateFixed,
  MapPin,
  Navigation,
  Play,
  Square,
  Store
} from 'lucide-react';
import type { DeliveryRider, DeliveryZone, Order } from '../types/foodi';

interface LiveGpsMapProps {
  order: Order;
  restaurantName: string;
  mode: 'client' | 'rider';
  onUpdateGps?: (patch: {
    progressPct?: number;
    riderLocation?: { lat: number; lng: number };
    mode?: 'simulated' | 'device_gps';
    isLive?: boolean;
  }) => void;
}

/**
 * Calcule un point (x, y) sur la courbe de Bézier quadratique de la route SVG
 * pour positionner précisément le scooter GPS entre le restaurant et le client.
 */
function pointOnQuadraticCurve(
  t: number,
  p0: { x: number; y: number },
  p1: { x: number; y: number },
  p2: { x: number; y: number }
): { x: number; y: number } {
  const mt = 1 - t;
  return {
    x: mt * mt * p0.x + 2 * mt * t * p1.x + t * t * p2.x,
    y: mt * mt * p0.y + 2 * mt * t * p1.y + t * t * p2.y
  };
}

export const LiveGpsMap: React.FC<LiveGpsMapProps> = ({
  order,
  restaurantName,
  mode,
  onUpdateGps
}) => {
  const gps = order.gpsTracking;
  const [simRunning, setSimRunning] = useState(false);
  const [deviceGpsActive, setDeviceGpsActive] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const watchIdRef = useRef<number | null>(null);
  const progressRef = useRef<number>(gps?.progressPct ?? 0);

  useEffect(() => {
    progressRef.current = gps?.progressPct ?? 0;
  }, [gps?.progressPct]);

  // Simulation fluide du trajet GPS (idéal pour tester PC <-> Téléphone ou en intérieur)
  useEffect(() => {
    if (!simRunning || !onUpdateGps) return;
    if (order.status === 'delivered') {
      setSimRunning(false);
      return;
    }

    const timer = setInterval(() => {
      const next = Math.min(98, progressRef.current + 7);
      progressRef.current = next;
      onUpdateGps({ progressPct: next, mode: 'simulated', isLive: true });
      if (next >= 98) {
        setSimRunning(false);
      }
    }, 1600);

    return () => clearInterval(timer);
  }, [simRunning, onUpdateGps, order.status]);

  // Nettoyage du GPS réel navigateur au démontage
  useEffect(() => {
    return () => {
      if (watchIdRef.current !== null && typeof navigator !== 'undefined' && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
    };
  }, []);

  const toggleRealDeviceGps = () => {
    setGpsError(null);
    if (deviceGpsActive) {
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
      setDeviceGpsActive(false);
      onUpdateGps?.({ isLive: false });
      return;
    }

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsError('GPS non supporté sur cet appareil — utilisez la simulation GPS.');
      return;
    }

    setSimRunning(false);
    setDeviceGpsActive(true);
    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const nextPct = Math.min(96, Math.max(progressRef.current + 6, 22));
        progressRef.current = nextPct;
        onUpdateGps?.({
          riderLocation: {
            lat: Number(pos.coords.latitude.toFixed(5)),
            lng: Number(pos.coords.longitude.toFixed(5))
          },
          progressPct: nextPct,
          mode: 'device_gps',
          isLive: true
        });
      },
      () => {
        setGpsError(
          'Autorisation GPS refusée ou signal indisponible (HTTPS requis sur certains téléphones). Mode simulation disponible.'
        );
        setDeviceGpsActive(false);
      },
      { enableHighAccuracy: true, maximumAge: 3000, timeout: 10000 }
    );
  };

  if (!gps) return null;

  const progressPct = order.status === 'delivered' ? 100 : gps.progressPct;
  const t = Math.max(0, Math.min(1, progressPct / 100));

  const p0 = { x: 48, y: 122 };
  const p1 = { x: 176, y: 24 };
  const p2 = { x: 312, y: 92 };
  const riderPos = pointOnQuadraticCurve(t, p0, p1, p2);

  const googleMapsUrl = `https://www.google.com/maps/dir/?api=1&origin=${gps.origin.lat},${gps.origin.lng}&destination=${gps.destination.lat},${gps.destination.lng}&travelmode=driving`;

  const distanceDisplay =
    gps.distanceRemainingKm <= 0
      ? 'Arrivé'
      : gps.distanceRemainingKm < 1
        ? `${Math.round(gps.distanceRemainingKm * 1000)} m`
        : `${gps.distanceRemainingKm.toFixed(2)} km`;

  return (
    <div className="rounded-2xl overflow-hidden border border-[#2E4036]/15 bg-[#15201A] text-white shadow-md">
      {/* Barre supérieure statut GPS */}
      <div className="px-3.5 py-2.5 bg-[#1C2822] border-b border-white/10 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span
            className={`w-2 h-2 rounded-full ${
              order.status === 'delivered'
                ? 'bg-emerald-400'
                : gps.isLive || order.status === 'on_way'
                  ? 'bg-emerald-400 animate-ping'
                  : 'bg-amber-400'
            }`}
          />
          <span className="text-[11px] font-extrabold tracking-wide uppercase text-emerald-300">
            {order.status === 'delivered'
              ? 'GPS • Livré à destination'
              : gps.mode === 'device_gps' && gps.isLive
                ? 'GPS Smartphone Réel • En direct'
                : order.status === 'on_way' || gps.isLive
                  ? 'Suivi GPS En Direct'
                  : 'GPS prêt • En attente départ cuisine'}
          </span>
        </div>

        <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#CC5833]/25 border border-[#CC5833]/40 text-[10.5px] font-bold text-[#FFD5C5]">
          <Flame className="w-3 h-3 text-[#F08355]" />
          <span>
            {order.zoneName || order.tableOrZone} •{' '}
            {order.status === 'delivered' ? 'Livré chaud' : `~${gps.etaMinutesLeft} min`}
          </span>
        </div>
      </div>

      {/* Carte vectorielle interactive 2G/Hors-ligne compatible */}
      <div className="relative">
        <svg
          viewBox="0 0 360 156"
          className="w-full h-40 sm:h-44 block"
          role="img"
          aria-label="Carte GPS de suivi de livraison en direct"
        >
          <defs>
            <linearGradient id={`mapBg_${order.id}`} x1="0" y1="0" x2="360" y2="156" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#1B2A22" />
              <stop offset="100%" stopColor="#121C17" />
            </linearGradient>
            <linearGradient id={`routeGlow_${order.id}`} x1="48" y1="122" x2="312" y2="92" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#34D399" />
              <stop offset="55%" stopColor="#F59E0B" />
              <stop offset="100%" stopColor="#E97547" />
            </linearGradient>
          </defs>

          <rect width="360" height="156" fill={`url(#mapBg_${order.id})`} />

          {/* Quadrillage de quartier & avenues locales */}
          <g stroke="#FFFFFF" strokeOpacity="0.06" strokeWidth="1">
            <line x1="0" y1="32" x2="360" y2="32" />
            <line x1="0" y1="74" x2="360" y2="74" />
            <line x1="0" y1="118" x2="360" y2="118" />
            <line x1="65" y1="0" x2="65" y2="156" />
            <line x1="150" y1="0" x2="150" y2="156" />
            <line x1="235" y1="0" x2="235" y2="156" />
            <line x1="315" y1="0" x2="315" y2="156" />
          </g>

          {/* Zone locale circulaire (cercle court = plat chaud garanti) */}
          <circle
            cx="180"
            cy="84"
            r="128"
            fill="#34D399"
            fillOpacity="0.035"
            stroke="#34D399"
            strokeOpacity="0.14"
            strokeDasharray="4 4"
          />

          {/* Tracé complet (pointillé restant) */}
          <path
            d={`M ${p0.x} ${p0.y} Q ${p1.x} ${p1.y} ${p2.x} ${p2.y}`}
            fill="none"
            stroke="#FFFFFF"
            strokeOpacity="0.22"
            strokeWidth="4"
            strokeLinecap="round"
            strokeDasharray="6 6"
          />

          {/* Tracé parcouru lumineux */}
          <path
            d={`M ${p0.x} ${p0.y} Q ${p1.x} ${p1.y} ${p2.x} ${p2.y}`}
            fill="none"
            stroke={`url(#routeGlow_${order.id})`}
            strokeWidth="4.5"
            strokeLinecap="round"
            pathLength={100}
            strokeDasharray={`${progressPct} 100`}
          />

          {/* Point Départ : Restaurant */}
          <g transform={`translate(${p0.x}, ${p0.y})`}>
            <circle r="13" fill="#2E4036" stroke="#A7F3D0" strokeWidth="2" />
            <circle r="4" fill="#34D399" />
            <text
              x="0"
              y="24"
              textAnchor="middle"
              fill="#D1FAE5"
              fontSize="9"
              fontWeight="700"
            >
              Cuisine
            </text>
          </g>

          {/* Point Arrivée : Client */}
          <g transform={`translate(${p2.x}, ${p2.y})`}>
            <circle r="16" fill="#E97547" fillOpacity="0.2" className="anim-ping-ring" />
            <circle r="12" fill="#CC5833" stroke="#FFFFFF" strokeWidth="2" />
            <circle r="3.5" fill="#FFFFFF" />
            <text
              x="0"
              y="24"
              textAnchor="middle"
              fill="#FFE4D6"
              fontSize="9"
              fontWeight="700"
            >
              {order.zoneName || 'Client'}
            </text>
          </g>

          {/* Marqueur mobile en direct du Livreur */}
          <g
            transform={`translate(${riderPos.x}, ${riderPos.y})`}
            style={{ transition: 'transform 0.9s cubic-bezier(0.22, 1, 0.36, 1)' }}
          >
            <circle r="18" fill="#F59E0B" fillOpacity="0.25" className="anim-ping-ring" />
            <circle r="13" fill="#F59E0B" stroke="#FFFFFF" strokeWidth="2.2" />
            <text x="0" y="4" textAnchor="middle" fontSize="12">
              🛵
            </text>
          </g>
        </svg>

        {/* Étiquette coordonnées GPS discrète */}
        <div className="absolute top-2.5 left-3 px-2 py-0.5 rounded-lg bg-black/50 backdrop-blur-sm text-[9.5px] font-mono text-white/80">
          GPS {gps.riderLocation.lat.toFixed(4)}°, {gps.riderLocation.lng.toFixed(4)}°
        </div>
        <div className="absolute top-2.5 right-3 px-2 py-0.5 rounded-lg bg-black/50 backdrop-blur-sm text-[10px] font-extrabold text-amber-300 tabular-nums">
          {progressPct}% • {distanceDisplay}
        </div>
      </div>

      {/* Infos trajet & Contrôles GPS */}
      <div className="p-3 bg-[#1A2620] space-y-2.5">
        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-xl bg-white/[0.05] px-2 py-1.5">
            <div className="text-[9.5px] text-white/60 uppercase font-bold">Distance</div>
            <div className="text-xs font-extrabold text-white tabular-nums mt-0.5">
              {distanceDisplay}
            </div>
          </div>
          <div className="rounded-xl bg-white/[0.05] px-2 py-1.5">
            <div className="text-[9.5px] text-white/60 uppercase font-bold">Arrivée</div>
            <div className="text-xs font-extrabold text-emerald-300 tabular-nums mt-0.5">
              {order.status === 'delivered' ? 'Arrivé ✓' : `${gps.etaMinutesLeft} min`}
            </div>
          </div>
          <div className="rounded-xl bg-white/[0.05] px-2 py-1.5">
            <div className="text-[9.5px] text-white/60 uppercase font-bold">Livreur zone</div>
            <div className="text-xs font-extrabold text-amber-300 truncate mt-0.5">
              {order.riderName?.split(' ')[0] || 'Local'}
            </div>
          </div>
        </div>

        {/* Repères départ -> arrivée */}
        <div className="flex items-center justify-between gap-2 text-[10.5px] text-white/75 px-1">
          <span className="inline-flex items-center gap-1 truncate">
            <Store className="w-3 h-3 text-emerald-400 shrink-0" />
            <span className="truncate">{restaurantName}</span>
          </span>
          <span className="text-white/35">→</span>
          <span className="inline-flex items-center gap-1 truncate">
            <MapPin className="w-3 h-3 text-[#F08355] shrink-0" />
            <span className="truncate">
              {order.customerName} ({order.zoneName || order.tableOrZone})
            </span>
          </span>
        </div>

        {/* Contrôles dédiés côté Livreur */}
        {mode === 'rider' && order.status !== 'delivered' && (
          <div className="pt-1 space-y-2">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <button
                type="button"
                onClick={toggleRealDeviceGps}
                className={`py-2 px-3 rounded-xl text-[11px] font-extrabold inline-flex items-center justify-center gap-1.5 transition ${
                  deviceGpsActive
                    ? 'bg-emerald-500 text-white shadow'
                    : 'bg-white/10 hover:bg-white/15 text-white border border-white/15'
                }`}
              >
                <LocateFixed className="w-3.5 h-3.5 shrink-0" />
                <span>{deviceGpsActive ? 'GPS Réel actif' : 'Activer GPS réel'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setDeviceGpsActive(false);
                  setSimRunning((v) => !v);
                }}
                className={`py-2 px-3 rounded-xl text-[11px] font-extrabold inline-flex items-center justify-center gap-1.5 transition ${
                  simRunning
                    ? 'bg-amber-500 text-[#18181B]'
                    : 'bg-white/10 hover:bg-white/15 text-white border border-white/15'
                }`}
              >
                {simRunning ? (
                  <>
                    <Square className="w-3 h-3 shrink-0" />
                    <span>Stop trajet démo</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3 h-3 shrink-0" />
                    <span>Simuler trajet GPS</span>
                  </>
                )}
              </button>

              <a
                href={googleMapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="py-2 px-3 rounded-xl bg-[#CC5833] hover:bg-[#B54926] text-white text-[11px] font-extrabold inline-flex items-center justify-center gap-1.5 transition"
              >
                <Navigation className="w-3.5 h-3.5 shrink-0" />
                <span>Google Maps</span>
              </a>
            </div>

            {gpsError && (
              <p className="text-[10.5px] text-amber-300 bg-amber-500/15 border border-amber-400/30 rounded-xl px-2.5 py-1.5">
                {gpsError}
              </p>
            )}
          </div>
        )}

        {/* Bouton Google Maps discret côté Client */}
        {mode === 'client' && order.status !== 'delivered' && (
          <a
            href={googleMapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full py-2 px-3 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 text-white text-[11px] font-bold inline-flex items-center justify-center gap-1.5 transition"
          >
            <Navigation className="w-3.5 h-3.5 text-emerald-300" />
            <span>Voir le trajet sur Google Maps</span>
          </a>
        )}
      </div>
    </div>
  );
};

/* ============================================================================
   TOUR DE CONTRÔLE GPS PROPRIÉTAIRE (Vue Restaurateur : tous les livreurs en direct)
   ============================================================================ */
interface OwnerFleetGpsRadarProps {
  restaurantName: string;
  zones: DeliveryZone[];
  riders: DeliveryRider[];
  deliveryOrders: Order[];
  selectedOrderId: string | null;
  onSelectOrder: (orderId: string) => void;
}

export const OwnerFleetGpsRadar: React.FC<OwnerFleetGpsRadarProps> = ({
  restaurantName,
  zones,
  riders,
  deliveryOrders,
  selectedOrderId,
  onSelectOrder
}) => {
  const activeDeliveries = deliveryOrders.filter(
    (o) => o.status !== 'delivered' && o.status !== 'cancelled'
  );
  const focusedOrder =
    activeDeliveries.find((o) => o.id === selectedOrderId) ?? activeDeliveries[0] ?? null;

  // Positions géométriques propres des localités autour du restaurant central (180, 105)
  const center = { x: 180, y: 108 };
  const zoneAnchors = zones.map((z, idx) => {
    const angle = (-145 + idx * (360 / Math.max(zones.length, 4))) * (Math.PI / 180);
    const radiusX = 122;
    const radiusY = 66;
    return {
      zone: z,
      x: Math.round(center.x + Math.cos(angle) * radiusX),
      y: Math.round(center.y + Math.sin(angle) * radiusY)
    };
  });

  return (
    <div className="foodi-card rounded-[26px] p-4 sm:p-5 space-y-4 border border-[#2E4036]/15">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="inline-flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
            <h3 className="text-sm sm:text-base font-extrabold">
              Tour de Contrôle GPS Propriétaire — Trajets Livreurs en Direct
            </h3>
          </div>
          <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">
            Visualisez en temps réel la position GPS et la progression de chaque livreur depuis votre cuisine vers vos clients.
          </p>
        </div>

        <span className="px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-extrabold">
          📡 {activeDeliveries.filter((o) => o.status === 'on_way').length} en route •{' '}
          {activeDeliveries.length} course(s) suivie(s)
        </span>
      </div>

      {/* Sélecteur rapide de course à inspecter */}
      {activeDeliveries.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {activeDeliveries.map((ord) => {
            const isSelected = focusedOrder?.id === ord.id;
            const pct = ord.gpsTracking?.progressPct ?? 0;
            return (
              <button
                key={ord.id}
                type="button"
                onClick={() => onSelectOrder(ord.id)}
                className={`px-3 py-1.5 rounded-2xl text-xs font-bold border inline-flex items-center gap-2 transition ${
                  isSelected
                    ? 'btn-brand border-transparent shadow-sm'
                    : 'bg-white border-[var(--app-border-strong)] text-[var(--text-secondary)] hover:border-[var(--brand-primary)]'
                }`}
              >
                <span>🛵 {ord.orderNumber}</span>
                <span className="opacity-80">• {ord.riderName?.split(' ')[0] || 'Livreur'}</span>
                <span className="px-1.5 py-0.5 rounded-full bg-black/15 text-[10px] tabular-nums">
                  {ord.zoneName || ord.tableOrZone} ({pct}%)
                </span>
              </button>
            );
          })}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* CARTE RADAR MULTI-LIVREURS */}
        <div className="lg:col-span-7 rounded-2xl overflow-hidden bg-[#131E18] border border-[#2E4036]/25 flex flex-col justify-between">
          <div className="px-3.5 py-2 bg-[#1A2820] border-b border-white/10 flex items-center justify-between text-[11px] text-white/85">
            <span className="font-extrabold inline-flex items-center gap-1.5">
              <LocateFixed className="w-3.5 h-3.5 text-emerald-400" />
              <span>Radar Localités — {restaurantName}</span>
            </span>
            <span className="text-[10px] text-emerald-300 font-bold">
              {riders.filter((r) => r.status !== 'offline').length} livreurs connectés
            </span>
          </div>

          <svg
            viewBox="0 0 360 216"
            className="w-full h-56 sm:h-64 block"
            role="img"
            aria-label="Radar GPS de tous les livreurs du restaurant"
          >
            <defs>
              <radialGradient id="ownerRadarBg" cx="50%" cy="50%" r="65%">
                <stop offset="0%" stopColor="#1E3328" />
                <stop offset="100%" stopColor="#0F1813" />
              </radialGradient>
            </defs>

            <rect width="360" height="216" fill="url(#ownerRadarBg)" />

            {/* Cercles concentriques de distance chaude (1km, 2km, 3km) */}
            <circle cx={center.x} cy={center.y} r="44" fill="none" stroke="#34D399" strokeOpacity="0.16" strokeDasharray="3 4" />
            <circle cx={center.x} cy={center.y} r="88" fill="none" stroke="#34D399" strokeOpacity="0.14" strokeDasharray="3 4" />
            <circle cx={center.x} cy={center.y} r="134" fill="none" stroke="#F59E0B" strokeOpacity="0.14" strokeDasharray="4 5" />

            <text x={center.x + 47} y={center.y - 3} fill="#6EE7B7" fillOpacity="0.55" fontSize="8" fontWeight="700">1 km</text>
            <text x={center.x + 91} y={center.y - 3} fill="#6EE7B7" fillOpacity="0.55" fontSize="8" fontWeight="700">2 km</text>

            {/* Localités + trajets actifs */}
            {zoneAnchors.map(({ zone, x, y }) => {
              const ordInZone = activeDeliveries.find((o) => o.zoneId === zone.id);
              const isSelected = focusedOrder && ordInZone?.id === focusedOrder.id;
              const pct = ordInZone?.gpsTracking?.progressPct ?? 0;
              const t = Math.max(0.12, Math.min(0.95, pct / 100));
              const rx = Math.round(center.x + (x - center.x) * t);
              const ry = Math.round(center.y + (y - center.y) * t);

              return (
                <g key={zone.id}>
                  {/* Ligne de secteur */}
                  <line
                    x1={center.x}
                    y1={center.y}
                    x2={x}
                    y2={y}
                    stroke={ordInZone ? (isSelected ? '#F08355' : '#34D399') : '#FFFFFF'}
                    strokeOpacity={ordInZone ? (isSelected ? 0.9 : 0.45) : 0.12}
                    strokeWidth={isSelected ? 3 : 1.8}
                    strokeDasharray={ordInZone ? '5 4' : '2 4'}
                  />

                  {/* Pin Localité */}
                  <g transform={`translate(${x}, ${y})`}>
                    <circle
                      r={isSelected ? 8 : 6}
                      fill={ordInZone ? '#CC5833' : '#2E4036'}
                      stroke="#FFFFFF"
                      strokeWidth="1.5"
                    />
                    <text
                      x="0"
                      y={y < center.y ? -12 : 18}
                      textAnchor="middle"
                      fill="#F4F2EB"
                      fontSize="9.5"
                      fontWeight="700"
                    >
                      {zone.name}
                    </text>
                  </g>

                  {/* Pin Scooter GPS en mouvement pour chaque livraison active */}
                  {ordInZone && (
                    <g
                      transform={`translate(${rx}, ${ry})`}
                      className="cursor-pointer"
                      style={{ transition: 'transform 0.9s cubic-bezier(0.22, 1, 0.36, 1)' }}
                      onClick={() => onSelectOrder(ordInZone.id)}
                    >
                      <circle
                        r={isSelected ? 17 : 13}
                        fill={isSelected ? '#F59E0B' : '#34D399'}
                        fillOpacity="0.25"
                        className="anim-ping-ring"
                      />
                      <circle
                        r={isSelected ? 12 : 10}
                        fill={isSelected ? '#F59E0B' : '#10B981'}
                        stroke="#FFFFFF"
                        strokeWidth="2"
                      />
                      <text x="0" y="3.5" textAnchor="middle" fontSize="10.5">
                        🛵
                      </text>
                      <text
                        x="0"
                        y="-15"
                        textAnchor="middle"
                        fill="#FDE68A"
                        fontSize="8.5"
                        fontWeight="800"
                      >
                        {ordInZone.riderName?.split(' ')[0]} ({pct}%)
                      </text>
                    </g>
                  )}
                </g>
              );
            })}

            {/* Point Central : Restaurant / Cuisine QG */}
            <g transform={`translate(${center.x}, ${center.y})`}>
              <circle r="18" fill="#2E4036" stroke="#A7F3D0" strokeWidth="2.4" />
              <text x="0" y="4" textAnchor="middle" fontSize="13">
                🍲
              </text>
              <text x="0" y="29" textAnchor="middle" fill="#D1FAE5" fontSize="9" fontWeight="800">
                Votre Cuisine
              </text>
            </g>
          </svg>

          <div className="px-3.5 py-2 bg-[#1A2820] border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-[10.5px] text-white/75">
            <span>🟢 Cercle court ≤ 3 km = plats garantis chauds</span>
            <span>Cliquez sur un 🛵 pour inspecter son trajet GPS</span>
          </div>
        </div>

        {/* DÉTAIL GPS EN DIRECT DU LIVREUR SÉLECTIONNÉ */}
        <div className="lg:col-span-5 flex flex-col justify-center">
          {focusedOrder && focusedOrder.gpsTracking ? (
            <LiveGpsMap
              order={focusedOrder}
              restaurantName={restaurantName}
              mode="client"
            />
          ) : (
            <div className="rounded-2xl p-6 foodi-soft border border-[var(--app-border)] text-center space-y-2 h-full flex flex-col items-center justify-center">
              <div className="text-2xl">📡</div>
              <div className="text-xs font-extrabold">Aucune livraison active en cours</div>
              <p className="text-[11px] text-[var(--text-secondary)]">
                Dès qu&apos;une commande livraison démarre, son trajet GPS en direct s&apos;affiche ici
                pour le propriétaire et le client.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
