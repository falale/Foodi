import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Bike,
  CheckCircle2,
  Flame,
  MapPin,
  MessageCircle,
  Minus,
  Plus,
  ShoppingBag,
  Tag
} from 'lucide-react';
import { useFoodi } from '../context/FoodiContext';
import { LiveGpsMap } from './LiveGpsMap';
import {
  buildOrderWhatsAppUrl,
  formatFcfa,
  formatShortFcfa,
  getPaymentLabel,
  getStatusMeta,
  sanitizePhone
} from '../lib/format';
import { isSupabaseConfigured } from '../lib/supabase';
import {
  createPublicOrderCloud,
  fetchPublicMenuCloud,
  fetchPublicOrderTrackingCloud,
  isUuid,
  validatePublicPromoCloud
} from '../lib/supabaseSync';
import type {
  Category,
  DeliveryZone,
  MenuItem,
  Order,
  PaymentMethod,
  PromoValidationResult,
  Restaurant,
  ServiceMode
} from '../types/foodi';

interface PublicClientMenuProps {
  slug: string;
  initialTable?: string;
  onBackToApp: () => void;
  onOrderCreatedTracking: (token: string) => void;
}

export const PublicClientMenu: React.FC<PublicClientMenuProps> = ({
  slug,
  initialTable,
  onBackToApp,
  onOrderCreatedTracking
}) => {
  const { getPublicMenuBySlug, createOrder, validatePromoCodeLocal, showToast } = useFoodi();
  const localMenu = getPublicMenuBySlug(slug);

  const [cloudData, setCloudData] = useState<{
    restaurant: Restaurant | null;
    categories: Category[];
    menuItems: MenuItem[];
    deliveryZones: DeliveryZone[];
  } | null>(null);
  const [loadingCloud, setLoadingCloud] = useState<boolean>(
    Boolean(isSupabaseConfigured && !localMenu.restaurant)
  );
  const [submittingOrder, setSubmittingOrder] = useState<boolean>(false);

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    let cancelled = false;
    if (!localMenu.restaurant) setLoadingCloud(true);
    void fetchPublicMenuCloud(slug).then((data) => {
      if (cancelled) return;
      if (data?.restaurant) {
        setCloudData(data);
      }
      setLoadingCloud(false);
    });
    return () => {
      cancelled = true;
    };
  }, [slug]);

  const useCloudMenu = Boolean(cloudData?.restaurant);
  const restaurant = useCloudMenu ? cloudData!.restaurant : localMenu.restaurant;
  const categories = useCloudMenu ? cloudData!.categories : localMenu.categories;
  const menuItems = useCloudMenu ? cloudData!.menuItems : localMenu.menuItems;
  const deliveryZones = useCloudMenu ? cloudData!.deliveryZones : localMenu.deliveryZones;
  const deliveryRiders = useCloudMenu ? [] : localMenu.deliveryRiders;

  const [activeCat, setActiveCat] = useState<string>('all');
  const [cart, setCart] = useState<Record<string, { qty: number; option: string }>>({});
  const [checkoutOpen, setCheckoutOpen] = useState(false);

  const [serviceMode, setServiceMode] = useState<ServiceMode>(initialTable ? 'dine_in' : 'delivery');
  const [selectedZoneId, setSelectedZoneId] = useState<string>(deliveryZones[0]?.id ?? '');
  const [tableOrZone, setTableOrZone] = useState(
    initialTable || deliveryZones[0]?.name || 'Almadies'
  );
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('+221 77 ');
  const [promoDraft, setPromoDraft] = useState('');
  const [appliedPromo, setAppliedPromo] = useState<PromoValidationResult | null>(null);
  const [promoChecking, setPromoChecking] = useState(false);
  const [promoError, setPromoError] = useState<string | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('wave');

  const activeZone =
    deliveryZones.find((z) => z.id === selectedZoneId) ?? deliveryZones[0] ?? null;

  const localRiderForZone = useMemo(() => {
    if (!activeZone) return null;
    const inZone = deliveryRiders.filter((r) => r.zoneId === activeZone.id);
    return (
      inZone.find((r) => r.status === 'available') ??
      inZone.find((r) => r.status !== 'offline') ??
      inZone[0] ??
      null
    );
  }, [activeZone, deliveryRiders]);

  const deliveryFee = serviceMode === 'delivery' && activeZone ? activeZone.deliveryFeeFcfa : 0;

  const cartSummary = useMemo(() => {
    let count = 0;
    let total = 0;
    const items: Array<{ menuItemId: string; quantity: number; selectedOption: string; name: string; price: number }> = [];
    for (const [dishId, entry] of Object.entries(cart)) {
      if (entry.qty <= 0) continue;
      const dish = menuItems.find((m) => m.id === dishId);
      if (!dish) continue;
      count += entry.qty;
      total += dish.priceFcfa * entry.qty;
      items.push({
        menuItemId: dish.id,
        quantity: entry.qty,
        selectedOption: entry.option,
        name: dish.name,
        price: dish.priceFcfa
      });
    }
    return { count, total, items };
  }, [cart, menuItems]);

  if (loadingCloud && !restaurant) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="foodi-card rounded-3xl p-8 max-w-md text-center space-y-3">
          <div className="text-2xl animate-pulse">🍲</div>
          <h1 className="text-base font-extrabold">Chargement du menu Foodi...</h1>
          <p className="text-xs text-[var(--text-secondary)]">
            Connexion au menu en direct depuis Supabase.
          </p>
        </div>
      </div>
    );
  }

  if (!restaurant) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="foodi-card rounded-3xl p-8 max-w-md text-center space-y-4">
          <h1 className="text-lg font-extrabold">Restaurant introuvable</h1>
          <p className="text-xs text-[var(--text-secondary)]">
            Le lien <code>/m/{slug}</code> ne correspond à aucun restaurant actif.
          </p>
          <button type="button" onClick={onBackToApp} className="btn-brand px-5 py-2.5 rounded-full text-xs font-bold">
            ← Retour à Foodi App
          </button>
        </div>
      </div>
    );
  }

  const visibleDishes = menuItems.filter((m) => activeCat === 'all' || m.categoryId === activeCat);

  const setQty = (dishId: string, delta: number, defaultOpt: string) => {
    setCart((prev) => {
      const curr = prev[dishId] ?? { qty: 0, option: defaultOpt };
      const nextQty = Math.max(0, Math.min(20, curr.qty + delta));
      return { ...prev, [dishId]: { ...curr, qty: nextQty } };
    });
  };

  const discountFcfa = appliedPromo?.valid ? appliedPromo.discountFcfa ?? 0 : 0;
  const finalTotalFcfa = Math.max(0, cartSummary.total - discountFcfa) + deliveryFee;

  const handleApplyPublicPromo = async () => {
    if (!restaurant || !promoDraft.trim()) return;
    setPromoError(null);
    setPromoChecking(true);
    try {
      const res = useCloudMenu
        ? await validatePublicPromoCloud(restaurant.slug, promoDraft, cartSummary.total)
        : validatePromoCodeLocal(restaurant.id, promoDraft, cartSummary.total);

      if (!res.valid) {
        setAppliedPromo(null);
        setPromoError(res.error ?? 'Code promo invalide.');
        return;
      }
      setAppliedPromo(res);
      showToast(`🎟️ Code ${res.code} appliqué (-${formatShortFcfa(res.discountFcfa ?? 0)}) !`);
    } finally {
      setPromoChecking(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingOrder) return;

    // Commande réelle 100 % Full-Stack via RPC sécurisée Supabase (prix + code promo recalculés côté serveur)
    if (useCloudMenu) {
      setSubmittingOrder(true);
      try {
        const res = await createPublicOrderCloud({
          slug: restaurant.slug,
          serviceMode,
          zoneId: serviceMode === 'delivery' ? activeZone?.id : undefined,
          tableOrZone:
            serviceMode === 'delivery' && activeZone
              ? activeZone.name
              : tableOrZone,
          customerName: customerName || 'Client Mobile',
          customerPhone,
          paymentMethod,
          promoCode: appliedPromo?.valid ? appliedPromo.code : undefined,
          items: cartSummary.items.map((i) => ({
            menuItemId: i.menuItemId,
            quantity: i.quantity,
            selectedOption: i.selectedOption
          }))
        });

        if (!res.ok || !res.trackingToken) {
          showToast(res.error ?? 'Impossible de valider la commande');
          return;
        }
        setCart({});
        setPromoDraft('');
        setAppliedPromo(null);
        setCheckoutOpen(false);
        showToast(`☁️ Commande ${res.orderNumber ?? ''} envoyée en cuisine !`);
        onOrderCreatedTracking(res.trackingToken);
      } finally {
        setSubmittingOrder(false);
      }
      return;
    }

    const res = createOrder({
      restaurantId: restaurant.id,
      source: initialTable ? 'qr_table' : 'web',
      serviceMode,
      zoneId: serviceMode === 'delivery' ? activeZone?.id : undefined,
      tableOrZone:
        serviceMode === 'delivery' && activeZone
          ? activeZone.name
          : tableOrZone,
      customerName: customerName || 'Client Mobile',
      customerPhone,
      paymentMethod,
      markPaid: false,
      promoCode: appliedPromo?.valid ? appliedPromo.code : undefined,
      items: cartSummary.items.map((i) => ({
        menuItemId: i.menuItemId,
        quantity: i.quantity,
        selectedOption: i.selectedOption
      }))
    });

    if (!res.ok || !res.order) {
      showToast(`⚠️ ${res.error ?? 'Erreur de commande'}`);
      return;
    }

    setCart({});
    setCheckoutOpen(false);
    onOrderCreatedTracking(res.order.trackingToken);
  };

  return (
    <div className="min-h-screen pb-28 max-w-xl mx-auto px-4 pt-4 space-y-4">
      {/* En-tête Client Mobile-First */}
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={onBackToApp}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full foodi-card text-xs font-bold"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Espace Restaurateur</span>
        </button>
        <span
          className={`px-3 py-1 rounded-full text-[11px] font-extrabold ${
            restaurant.isOpen ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-700'
          }`}
        >
          {restaurant.isOpen ? '● Ouvert maintenant' : '✕ Fermé'}
        </span>
      </div>

      <div className="hero-gradient rounded-3xl p-5 border border-[var(--app-border)] space-y-3">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--brand-accent)]">
            Menu Digital Foodi • 0% frais cachés
          </div>
          <h1 className="text-2xl font-extrabold mt-1">{restaurant.name}</h1>
          <p className="text-xs text-[var(--text-secondary)] mt-1">
            {restaurant.locality ? `${restaurant.locality}, ` : ''}
            {restaurant.city}, {restaurant.country}
            {initialTable ? ` • Scanné depuis ${initialTable}` : ' • Livraison locale chaude + suivi GPS'}
          </p>
        </div>

        {/* Sélecteur rapide de localité pour le client virtuel (plat chaud + livreur de la même zone) */}
        {deliveryZones.length > 0 && !initialTable && (
          <div className="rounded-2xl bg-white/85 backdrop-blur-sm border border-[var(--app-border)] p-3 space-y-2">
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span className="font-extrabold text-[var(--brand-primary)] inline-flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-[var(--brand-accent)]" />
                <span>Votre localité (livraison rapide à chaud) :</span>
              </span>
              {activeZone && (
                <span className="px-2 py-0.5 rounded-full bg-orange-100 text-[#B84522] font-extrabold text-[10px]">
                  ≤ {activeZone.maxDistanceKm} km • {activeZone.etaMinutes}
                </span>
              )}
            </div>

            <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              {deliveryZones.map((z) => {
                const isSelected = activeZone?.id === z.id;
                return (
                  <button
                    key={z.id}
                    type="button"
                    onClick={() => {
                      setSelectedZoneId(z.id);
                      setTableOrZone(z.name);
                      setServiceMode('delivery');
                    }}
                    className={`px-3 py-1.5 rounded-xl text-[11px] font-bold whitespace-nowrap border transition ${
                      isSelected
                        ? 'btn-brand border-transparent shadow-sm'
                        : 'bg-white border-[var(--app-border-strong)] text-[var(--text-secondary)]'
                    }`}
                  >
                    📍 {z.name} ({z.etaMinutes})
                  </button>
                );
              })}
            </div>

            {localRiderForZone && activeZone && (
              <div className="flex items-center justify-between gap-2 text-[11px] pt-1 border-t border-[var(--app-border)]">
                <span className="inline-flex items-center gap-1.5 text-emerald-800 font-bold">
                  <Bike className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    Livreur zone {activeZone.name} : <strong>{localRiderForZone.name}</strong>
                  </span>
                </span>
                <span className="text-[10.5px] font-extrabold text-[var(--brand-accent)]">
                  Frais : {formatShortFcfa(activeZone.deliveryFeeFcfa)}
                </span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Catégories */}
      <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
        <button
          type="button"
          onClick={() => setActiveCat('all')}
          className={`px-3.5 py-2 rounded-full text-xs font-bold whitespace-nowrap ${
            activeCat === 'all' ? 'btn-brand' : 'foodi-card'
          }`}
        >
          🍲 Tout le menu
        </button>
        {categories.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => setActiveCat(c.id)}
            className={`px-3.5 py-2 rounded-full text-xs font-bold whitespace-nowrap ${
              activeCat === c.id ? 'btn-brand' : 'foodi-card'
            }`}
          >
            {c.emoji} {c.name}
          </button>
        ))}
      </div>

      {/* Liste des Plats */}
      <div className="space-y-3">
        {visibleDishes.map((dish) => {
          const entry = cart[dish.id];
          const qty = entry?.qty ?? 0;
          const selectedOpt = entry?.option ?? dish.options[0] ?? 'Standard';

          return (
            <div
              key={dish.id}
              className={`foodi-card rounded-2xl p-3 flex gap-3 items-center ${
                !dish.isAvailable ? 'opacity-55' : ''
              }`}
            >
              <img
                src={dish.imageUrl}
                alt={dish.name}
                className="w-20 h-20 rounded-2xl object-cover shrink-0"
              />
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-extrabold truncate">{dish.name}</h2>
                  {!dish.isAvailable && (
                    <span className="px-2 py-0.5 rounded-full bg-red-100 text-red-700 text-[10px] font-extrabold shrink-0">
                      Rupture
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-[var(--text-muted)] line-clamp-2 mt-0.5">
                  {dish.description}
                </p>

                {dish.options.length > 0 && dish.isAvailable && (
                  <div className="flex flex-wrap gap-1 mt-1.5">
                    {dish.options.map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() =>
                          setCart((prev) => ({
                            ...prev,
                            [dish.id]: { qty: prev[dish.id]?.qty ?? 0, option: opt }
                          }))
                        }
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                          selectedOpt === opt
                            ? 'border-[var(--brand-primary)] bg-[var(--brand-primary-soft)] text-[var(--brand-primary)]'
                            : 'border-[var(--app-border)] text-[var(--text-secondary)]'
                        }`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                )}

                <div className="flex items-center justify-between mt-2">
                  <span className="text-sm font-extrabold tabular-nums">
                    {formatShortFcfa(dish.priceFcfa)}
                  </span>

                  {dish.isAvailable && (
                    <div className="flex items-center gap-2">
                      {qty > 0 ? (
                        <>
                          <button
                            type="button"
                            onClick={() => setQty(dish.id, -1, selectedOpt)}
                            className="w-7 h-7 rounded-full foodi-soft border border-[var(--app-border-strong)] flex items-center justify-center"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="text-xs font-extrabold w-4 text-center">{qty}</span>
                          <button
                            type="button"
                            onClick={() => setQty(dish.id, 1, selectedOpt)}
                            className="w-7 h-7 rounded-full btn-brand flex items-center justify-center"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setQty(dish.id, 1, selectedOpt)}
                          className="btn-brand px-3 py-1.5 rounded-full text-xs font-bold"
                        >
                          Ajouter +
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Barre Panier Sticky Bas */}
      {cartSummary.count > 0 && (
        <div className="fixed bottom-4 left-4 right-4 max-w-xl mx-auto z-40">
          <button
            type="button"
            onClick={() => setCheckoutOpen(true)}
            className="w-full py-4 px-5 rounded-full btn-accent shadow-2xl flex items-center justify-between text-sm font-extrabold"
          >
            <span className="inline-flex items-center gap-2">
              <ShoppingBag className="w-4 h-4" />
              <span>Voir ma commande ({cartSummary.count})</span>
            </span>
            <span className="tabular-nums">{formatFcfa(cartSummary.total)} →</span>
          </button>
        </div>
      )}

      {/* Modale Finalisation Client */}
      {checkoutOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setCheckoutOpen(false)}
        >
          <form
            onSubmit={handleSubmit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white rounded-t-3xl sm:rounded-3xl p-5 pb-safe space-y-3.5 shadow-2xl max-h-[92dvh] overflow-y-auto overscroll-contain"
          >
            <h3 className="text-base font-extrabold">Confirmer votre commande</h3>

            <div className="grid grid-cols-3 gap-1.5">
              {[
                { id: 'dine_in', label: '🍽️ Sur place' },
                { id: 'takeaway', label: '🛍️ Emporter' },
                { id: 'delivery', label: '🛵 Livraison' }
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setServiceMode(m.id as ServiceMode)}
                  className={`py-2 rounded-xl text-xs font-bold border ${
                    serviceMode === m.id ? 'btn-brand border-transparent' : 'foodi-soft border-[var(--app-border-strong)]'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            {serviceMode === 'delivery' && deliveryZones.length > 0 ? (
              <div className="space-y-2">
                <label className="block text-[11px] font-bold text-[var(--text-secondary)]">
                  Choisissez votre localité (livreur de la même zone + GPS direct)
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {deliveryZones.map((z) => {
                    const selected = activeZone?.id === z.id;
                    const riderCount = deliveryRiders.filter(
                      (r) => r.zoneId === z.id && r.status !== 'offline'
                    ).length;
                    return (
                      <button
                        key={z.id}
                        type="button"
                        onClick={() => {
                          setSelectedZoneId(z.id);
                          setTableOrZone(z.name);
                        }}
                        className={`p-2.5 rounded-2xl border text-left transition ${
                          selected
                            ? 'border-[var(--brand-primary)] bg-[var(--brand-primary-soft)]'
                            : 'foodi-soft border-[var(--app-border-strong)]'
                        }`}
                      >
                        <div className="text-xs font-extrabold truncate">📍 {z.name}</div>
                        <div className="text-[10px] text-[var(--text-secondary)] mt-0.5">
                          {z.etaMinutes} • {formatShortFcfa(z.deliveryFeeFcfa)}
                        </div>
                        <div className="text-[9.5px] font-bold text-emerald-700 mt-0.5">
                          🛵 {riderCount} livreur(s) local
                        </div>
                      </button>
                    );
                  })}
                </div>
                {localRiderForZone && activeZone && (
                  <div className="px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-[11px] text-emerald-900 flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-bold">
                      <Flame className="w-3.5 h-3.5 text-[#CC5833] shrink-0" />
                      <span>
                        Livreur assigné : <strong>{localRiderForZone.name}</strong> ({activeZone.name})
                      </span>
                    </span>
                    <span className="font-extrabold">GPS ✓</span>
                  </div>
                )}
              </div>
            ) : (
              <input
                required
                value={tableOrZone}
                onChange={(e) => setTableOrZone(e.target.value)}
                placeholder={serviceMode === 'delivery' ? 'Votre quartier / repère' : 'Numéro de table'}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--app-border-strong)] text-sm"
              />
            )}

            <div className="grid grid-cols-2 gap-2">
              <input
                required
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Votre prénom *"
                className="px-3.5 py-2.5 rounded-xl border border-[var(--app-border-strong)] text-sm"
              />
              <input
                required
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="Tél WhatsApp *"
                className="px-3.5 py-2.5 rounded-xl border border-[var(--app-border-strong)] text-sm"
              />
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              {[
                { id: 'wave', label: '🌊 Wave' },
                { id: 'orange_money', label: '🟠 Orange M.' },
                { id: 'cash', label: '💵 Espèces' }
              ].map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setPaymentMethod(p.id as PaymentMethod)}
                  className={`py-2 rounded-xl text-xs font-bold border ${
                    paymentMethod === p.id
                      ? 'border-[var(--brand-primary)] bg-[var(--brand-primary-soft)] text-[var(--brand-primary)]'
                      : 'foodi-soft border-[var(--app-border-strong)]'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>

            {/* Code promo client (vérifié côté serveur) */}
            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5">
                <div className="flex-1 flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[var(--app-border-strong)] bg-white">
                  <Tag className="w-3.5 h-3.5 text-[var(--brand-accent)] shrink-0" />
                  <input
                    value={promoDraft}
                    onChange={(e) => {
                      setPromoDraft(e.target.value.toUpperCase());
                      setPromoError(null);
                    }}
                    placeholder="Code promo ? (ex: BIENVENUE10)"
                    className="w-full bg-transparent text-xs font-mono font-bold uppercase outline-none"
                  />
                </div>
                {appliedPromo?.valid ? (
                  <button
                    type="button"
                    onClick={() => {
                      setAppliedPromo(null);
                      setPromoDraft('');
                      setPromoError(null);
                    }}
                    className="px-3 py-2 rounded-xl bg-red-50 text-red-600 text-xs font-extrabold shrink-0"
                  >
                    Retirer
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={promoChecking || !promoDraft.trim()}
                    onClick={() => void handleApplyPublicPromo()}
                    className="px-3.5 py-2 rounded-xl btn-brand disabled:opacity-40 text-xs font-extrabold shrink-0"
                  >
                    {promoChecking ? '...' : 'Appliquer'}
                  </button>
                )}
              </div>
              {promoError && <p className="text-[11px] font-bold text-red-600">{promoError}</p>}
              {appliedPromo?.valid && discountFcfa > 0 && (
                <div className="flex justify-between text-xs font-extrabold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-1.5">
                  <span>🎟️ Remise {appliedPromo.code}</span>
                  <span className="tabular-nums">-{formatFcfa(discountFcfa)}</span>
                </div>
              )}
            </div>

            {deliveryFee > 0 && (
              <div className="flex justify-between text-xs px-1 text-[var(--text-secondary)]">
                <span>Sous-total plats + livraison locale ({activeZone?.name})</span>
                <span className="font-bold tabular-nums">
                  {formatShortFcfa(Math.max(0, cartSummary.total - discountFcfa))} +{' '}
                  {formatShortFcfa(deliveryFee)}
                </span>
              </div>
            )}

            <button
              type="submit"
              disabled={submittingOrder}
              className="w-full py-3.5 rounded-full btn-accent text-sm font-extrabold flex items-center justify-center gap-2 disabled:opacity-60"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>
                {submittingOrder
                  ? 'Envoi en cuisine...'
                  : `Envoyer en cuisine • ${formatFcfa(finalTotalFcfa)}`}
              </span>
            </button>
          </form>
        </div>
      )}
    </div>
  );
};

/* ÉCRAN PUBLIC DE SUIVI TICKET EN TEMPS RÉEL (/t/:token) */
export const PublicOrderTracking: React.FC<{
  token: string;
  onBackToMenu: (slug: string) => void;
  onBackToApp: () => void;
}> = ({ token, onBackToMenu, onBackToApp }) => {
  const { getOrderByTrackingToken } = useFoodi();
  const localTracking = getOrderByTrackingToken(token);
  const [cloudTracking, setCloudTracking] = useState<{
    order: Order | null;
    restaurant: Restaurant | null;
  } | null>(null);
  const [loadingCloud, setLoadingCloud] = useState<boolean>(
    Boolean(isSupabaseConfigured && isUuid(token) && !localTracking.order)
  );

  useEffect(() => {
    if (!isSupabaseConfigured || !isUuid(token)) return;
    let cancelled = false;
    const load = () => {
      void fetchPublicOrderTrackingCloud(token).then((res) => {
        if (cancelled) return;
        if (res?.order && res?.restaurant) {
          setCloudTracking(res);
        }
        setLoadingCloud(false);
      });
    };
    load();
    // Actualisation live toutes les 4s (statut cuisine + position GPS du livreur)
    const timer = window.setInterval(load, 4000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [token]);

  const order = cloudTracking?.order ?? localTracking.order;
  const restaurant = cloudTracking?.restaurant ?? localTracking.restaurant;

  if (loadingCloud && !order) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="foodi-card rounded-3xl p-8 max-w-md text-center space-y-3">
          <div className="text-2xl animate-pulse">🛵</div>
          <h1 className="text-base font-extrabold">Chargement du suivi en direct...</h1>
        </div>
      </div>
    );
  }

  if (!order || !restaurant) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="foodi-card rounded-3xl p-8 max-w-md text-center space-y-4">
          <h1 className="text-lg font-extrabold">Ticket introuvable</h1>
          <button type="button" onClick={onBackToApp} className="btn-brand px-5 py-2.5 rounded-full text-xs font-bold">
            ← Retour à Foodi App
          </button>
        </div>
      </div>
    );
  }

  const steps: Array<{ key: Order['status']; label: string }> = [
    { key: 'pending', label: 'Reçue' },
    { key: 'preparing', label: 'Cuisine' },
    { key: 'ready', label: 'Prêt' },
    { key: 'on_way', label: 'En route' },
    { key: 'delivered', label: 'Livré' }
  ];
  const currentIdx = Math.max(0, steps.findIndex((s) => s.key === order.status));
  const statusMeta = getStatusMeta(order.status);
  const waUrl = buildOrderWhatsAppUrl(order, restaurant.name, restaurant.whatsappPhone);
  const riderWaUrl = order.riderPhone
    ? `https://wa.me/${sanitizePhone(order.riderPhone)}?text=${encodeURIComponent(
        `Bonjour ${order.riderName ?? ''}, je suis ${order.customerName} pour la commande ${order.orderNumber} (${
          order.zoneName || order.tableOrZone
        }).`
      )}`
    : null;

  return (
    <div className="min-h-screen max-w-md mx-auto px-4 py-6 space-y-4">
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => onBackToMenu(restaurant.slug)}
          className="px-3 py-1.5 rounded-full foodi-card text-xs font-bold"
        >
          ← Menu {restaurant.name}
        </button>
        <button
          type="button"
          onClick={onBackToApp}
          className="px-3 py-1.5 rounded-full foodi-card text-xs font-bold"
        >
          Vue Cuisine KDS →
        </button>
      </div>

      <div className="foodi-card rounded-3xl p-5 sm:p-6 space-y-5 text-center">
        <div className="w-14 h-14 rounded-full bg-emerald-100 text-emerald-700 mx-auto flex items-center justify-center text-2xl">
          {order.serviceMode === 'delivery' ? '🛵' : '🧾'}
        </div>
        <div>
          <div className="text-xs font-bold uppercase text-[var(--text-muted)]">{restaurant.name}</div>
          <h1 className="text-2xl font-extrabold mt-1">
            {order.orderNumber.toLowerCase().startsWith('ticket')
              ? order.orderNumber
              : `Ticket ${order.orderNumber}`}
          </h1>
          <span className={`inline-block mt-2 px-3 py-1 rounded-full text-xs font-extrabold ${statusMeta.pillClass}`}>
            {statusMeta.label}
          </span>
        </div>

        {/* Barre de progression 5 étapes */}
        <div className="grid grid-cols-5 gap-1 pt-1">
          {steps.map((s, idx) => (
            <div key={s.key} className="space-y-1.5">
              <div
                className={`h-2 rounded-full ${
                  idx <= currentIdx ? 'bg-emerald-600' : 'bg-gray-200'
                }`}
              />
              <div
                className={`text-[10px] font-bold ${
                  idx <= currentIdx ? 'text-emerald-700' : 'text-gray-400'
                }`}
              >
                {s.label}
              </div>
            </div>
          ))}
        </div>

        {/* SUIVI GPS EN DIRECT POUR LE CLIENT (commandes en livraison) */}
        {order.serviceMode === 'delivery' && order.gpsTracking && (
          <div className="text-left space-y-3">
            <LiveGpsMap
              order={order}
              restaurantName={restaurant.name}
              mode="client"
            />

            {order.riderName && (
              <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[10.5px] font-extrabold uppercase text-emerald-800">
                    Livreur de votre localité ({order.zoneName || order.tableOrZone})
                  </div>
                  <div className="text-sm font-extrabold text-[#18181B] truncate">
                    🛵 {order.riderName}
                  </div>
                  <div className="text-[11px] text-emerald-800">
                    Trajet local court • Plat garanti chaud 🔥
                  </div>
                </div>
                {riderWaUrl && (
                  <a
                    href={riderWaUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-2 rounded-xl bg-[#25D366] hover:bg-[#1FB858] text-white text-[11px] font-extrabold shrink-0 inline-flex items-center gap-1"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>Contacter</span>
                  </a>
                )}
              </div>
            )}
          </div>
        )}

        <div className="text-left foodi-soft rounded-2xl p-4 space-y-2 text-xs">
          {order.items.map((it) => (
            <div key={it.id} className="flex justify-between font-bold">
              <span>
                {it.quantity}× {it.dishName}
              </span>
              <span className="tabular-nums">{formatShortFcfa(it.unitPriceFcfa * it.quantity)}</span>
            </div>
          ))}
          {order.discountFcfa !== undefined && order.discountFcfa > 0 && (
            <div className="flex justify-between text-emerald-700 font-bold">
              <span>🎟️ Remise {order.promoCode ? `(${order.promoCode})` : ''}</span>
              <span className="tabular-nums">-{formatShortFcfa(order.discountFcfa)}</span>
            </div>
          )}
          {order.deliveryFeeFcfa !== undefined && order.deliveryFeeFcfa > 0 && (
            <div className="flex justify-between text-[var(--text-secondary)]">
              <span>Livraison locale ({order.zoneName || order.tableOrZone})</span>
              <span className="font-bold tabular-nums">{formatShortFcfa(order.deliveryFeeFcfa)}</span>
            </div>
          )}
          <div className="border-t border-[var(--app-border)] pt-2 flex justify-between text-sm font-extrabold">
            <span>Total ({getPaymentLabel(order.paymentMethod)})</span>
            <span>{formatFcfa(order.totalFcfa)}</span>
          </div>
          <div className="border-t border-dashed border-[var(--app-border-strong)] pt-2 text-center text-xs font-bold text-[var(--text-primary)]">
            Merci de votre commande
          </div>
        </div>

        <a
          href={waUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="w-full py-3.5 rounded-full bg-[#16A34A] text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 hover:bg-[#15803D]"
        >
          <MessageCircle className="w-4 h-4" />
          <span>Envoyer mon ticket sur WhatsApp</span>
        </a>
      </div>
    </div>
  );
};
