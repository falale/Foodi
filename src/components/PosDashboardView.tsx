import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Heart,
  Minus,
  Plus,
  QrCode,
  ShoppingBag,
  Sparkles,
  Tag,
  X
} from 'lucide-react';
import { useFoodi } from '../context/FoodiContext';
import { CATEGORY_EMOJI_CHOICES } from '../lib/imageUtils';
import {
  formatCompactFcfa,
  formatFcfa,
  formatRelativeTime,
  formatShortFcfa,
  getStatusMeta,
  getTrialDaysLeft
} from '../lib/format';
import type {
  MenuItem,
  Order,
  PaymentMethod,
  PromoValidationResult,
  ServiceMode
} from '../types/foodi';

interface CartEntry {
  menuItemId: string;
  quantity: number;
  selectedOption: string;
}

interface PosDashboardViewProps {
  searchQuery: string;
  onNavigate: (tab: string) => void;
  onOpenTicket: (order: Order) => void;
  onOpenPublicMenu: () => void;
  cartOpen: boolean;
  setCartOpen: (open: boolean) => void;
  onCartCountChange: (count: number) => void;
}

export const PosDashboardView: React.FC<PosDashboardViewProps> = ({
  searchQuery,
  onNavigate,
  onOpenTicket,
  onOpenPublicMenu,
  cartOpen,
  setCartOpen,
  onCartCountChange
}) => {
  const {
    currentRestaurant,
    currentSubscription,
    categories,
    menuItems,
    orders,
    customers,
    deliveryZones,
    addCategory,
    createOrder,
    validatePromoCodeLocal,
    showToast
  } = useFoodi();

  const [activeCategory, setActiveCategory] = useState<string>('all');
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [newCatEmoji, setNewCatEmoji] = useState('🍲');
  const [newCatError, setNewCatError] = useState<string | null>(null);
  const [favorites, setFavorites] = useState<Set<string>>(() => new Set());
  const [cart, setCart] = useState<CartEntry[]>([]);
  const [optionDish, setOptionDish] = useState<MenuItem | null>(null);
  const [pickedOption, setPickedOption] = useState<string>('');

  // Formulaire encaissement rapide comptoir
  const [serviceMode, setServiceMode] = useState<ServiceMode>('dine_in');
  const [tableOrZone, setTableOrZone] = useState<string>('Table 04');
  const [customerName, setCustomerName] = useState<string>('');
  const [customerPhone, setCustomerPhone] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('wave');
  const [markPaid, setMarkPaid] = useState<boolean>(true);
  const [notes, setNotes] = useState<string>('');
  const [promoDraft, setPromoDraft] = useState<string>('');
  const [appliedPromo, setAppliedPromo] = useState<PromoValidationResult | null>(null);
  const [promoErr, setPromoErr] = useState<string | null>(null);

  const updateCart = (next: CartEntry[]) => {
    setCart(next);
    onCartCountChange(next.reduce((s, e) => s + e.quantity, 0));
  };

  const addDishToCart = (dish: MenuItem, option?: string) => {
    if (!dish.isAvailable) {
      showToast(`⚠️ « ${dish.name} » est en rupture de stock`);
      return;
    }
    const chosenOpt = option ?? dish.options[0] ?? 'Standard';
    const existingIdx = cart.findIndex(
      (c) => c.menuItemId === dish.id && c.selectedOption === chosenOpt
    );
    const next = [...cart];
    if (existingIdx >= 0) {
      next[existingIdx] = { ...next[existingIdx], quantity: next[existingIdx].quantity + 1 };
    } else {
      next.push({ menuItemId: dish.id, quantity: 1, selectedOption: chosenOpt });
    }
    updateCart(next);
    showToast(`+1 ${dish.name} ajouté`);
  };

  const handleQuickAddClick = (dish: MenuItem) => {
    if (!dish.isAvailable) {
      showToast(`⚠️ « ${dish.name} » est en rupture de stock`);
      return;
    }
    if (dish.options.length > 1) {
      setOptionDish(dish);
      setPickedOption(dish.options[0]);
    } else {
      addDishToCart(dish);
    }
  };

  const changeCartQty = (idx: number, delta: number) => {
    const next = [...cart];
    const target = next[idx];
    if (!target) return;
    if (target.quantity + delta <= 0) {
      next.splice(idx, 1);
    } else {
      next[idx] = { ...target, quantity: target.quantity + delta };
    }
    updateCart(next);
  };

  const cartResolved = useMemo(() => {
    let total = 0;
    const rows = cart
      .map((entry, index) => {
        const dish = menuItems.find((m) => m.id === entry.menuItemId);
        if (!dish) return null;
        const lineTotal = dish.priceFcfa * entry.quantity;
        total += lineTotal;
        return { ...entry, index, dish, lineTotal };
      })
      .filter((r): r is NonNullable<typeof r> => r !== null);
    return { rows, total };
  }, [cart, menuItems]);

  const filteredDishes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return menuItems.filter((d) => {
      const catOk = activeCategory === 'all' || d.categoryId === activeCategory;
      const qOk = !q || d.name.toLowerCase().includes(q) || d.description.toLowerCase().includes(q);
      return catOk && qOk;
    });
  }, [menuItems, activeCategory, searchQuery]);

  // Métriques 100 % réelles calculées en direct depuis les vraies commandes du restaurant (date locale)
  const stats = useMemo(() => {
    const toLocalKey = (d: Date) =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const now = new Date();
    const todayKey = toLocalKey(now);

    const activeOrders = orders.filter((o) => o.status !== 'cancelled');
    const todayOrders = activeOrders.filter((o) => {
      const dt = new Date(o.createdAt);
      return !Number.isNaN(dt.getTime()) && toLocalKey(dt) === todayKey;
    });
    const todayRevenue = todayOrders.reduce((s, o) => s + o.totalFcfa, 0);
    const totalRevenue = activeOrders.reduce((s, o) => s + o.totalFcfa, 0);
    const savedCommission = Math.round(totalRevenue * 0.25);
    const activeKitchen = orders.filter(
      (o) => o.status === 'pending' || o.status === 'preparing' || o.status === 'ready'
    ).length;

    // Courbe réelle des 7 derniers jours (de J-6 à Aujourd'hui)
    const last7Days: Array<{ key: string; revenue: number }> = [];
    for (let offset = 6; offset >= 0; offset--) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - offset);
      const key = toLocalKey(d);
      const rev = activeOrders
        .filter((o) => {
          const dt = new Date(o.createdAt);
          return !Number.isNaN(dt.getTime()) && toLocalKey(dt) === key;
        })
        .reduce((s, o) => s + o.totalFcfa, 0);
      last7Days.push({ key, revenue: rev });
    }

    const maxRev = Math.max(...last7Days.map((d) => d.revenue), 0);
    const points = last7Days.map((d, idx) => {
      const x = Math.round(6 + (idx * 268) / 6);
      const y = maxRev > 0 ? Math.round(58 - (d.revenue / maxRev) * 44) : 56;
      return { x, y, revenue: d.revenue };
    });
    const sparkPath = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x} ${p.y}`).join(' ');

    return {
      todayOrdersCount: todayOrders.length,
      todayRevenue,
      totalRevenue,
      savedCommission,
      activeKitchen,
      sparkPoints: points,
      sparkPath,
      hasSales7d: maxRev > 0
    };
  }, [orders]);

  const trialDaysLeft = getTrialDaysLeft(currentSubscription);

  const activeDiscountFcfa = useMemo(() => {
    if (!appliedPromo?.valid || !appliedPromo.code || !currentRestaurant) return 0;
    const recheck = validatePromoCodeLocal(
      currentRestaurant.id,
      appliedPromo.code,
      cartResolved.total
    );
    return recheck.valid ? recheck.discountFcfa ?? 0 : 0;
  }, [appliedPromo, cartResolved.total, currentRestaurant?.id]);

  const netCheckoutTotal = Math.max(0, cartResolved.total - activeDiscountFcfa);

  const handleApplyPosPromo = () => {
    if (!currentRestaurant) return;
    setPromoErr(null);
    const res = validatePromoCodeLocal(currentRestaurant.id, promoDraft, cartResolved.total);
    if (!res.valid) {
      setAppliedPromo(null);
      setPromoErr(res.error ?? 'Code promo invalide.');
      return;
    }
    setAppliedPromo(res);
    showToast(`🎟️ Code ${res.code} appliqué (-${formatShortFcfa(res.discountFcfa ?? 0)})`);
  };

  const handleCheckout = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentRestaurant || cart.length === 0) return;

    const res = createOrder({
      restaurantId: currentRestaurant.id,
      source: serviceMode === 'dine_in' ? 'counter' : 'whatsapp',
      serviceMode,
      tableOrZone,
      customerName: customerName || (serviceMode === 'dine_in' ? `Client ${tableOrZone}` : 'Client Comptoir'),
      customerPhone,
      paymentMethod,
      markPaid,
      notes,
      promoCode: appliedPromo?.valid ? appliedPromo.code : undefined,
      items: cart
    });

    if (!res.ok) {
      showToast(`⚠️ ${res.error}`);
      return;
    }

    updateCart([]);
    setCustomerName('');
    setCustomerPhone('');
    setNotes('');
    setPromoDraft('');
    setAppliedPromo(null);
    setPromoErr(null);
    setCartOpen(false);
    if (res.order) onOpenTicket(res.order);
  };

  if (!currentRestaurant) return null;

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* COLONNE CENTRE-GAUCHE (8 cols sur desktop) */}
        <div className="xl:col-span-8 space-y-5 min-w-0">
          {/* 1. HERO BANNER DRIBBBLE ADAPTÉ FOODI */}
          <div className="hero-gradient rounded-[22px] sm:rounded-[24px] p-4 sm:p-7 border border-[var(--app-border)] grid grid-cols-1 md:grid-cols-12 gap-4 items-center overflow-hidden">
            <div className="md:col-span-7 space-y-2.5 sm:space-y-3">
              {currentSubscription?.status === 'trialing' && (
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/80 border border-[var(--app-border)] text-[10.5px] sm:text-[11px] font-bold text-[var(--brand-primary)]">
                  <Sparkles className="w-3.5 h-3.5 text-[var(--brand-accent)] shrink-0" />
                  <span>Essai gratuit Performance : {trialDaysLeft} jour(s) restant(s)</span>
                </div>
              )}

              <h1 className="text-xl sm:text-3xl font-extrabold tracking-tight leading-tight">
                Caisse Rapide,{' '}
                <span style={{ color: 'var(--brand-primary)' }}>Zéro Commission !</span>
              </h1>
              <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
                Encaissez un client en 10 secondes ou recevez vos commandes QR Table &amp; WhatsApp en direct dans{' '}
                <strong>{currentRestaurant.name}</strong>.
              </p>

              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={onOpenPublicMenu}
                  className="flex-1 sm:flex-none min-h-[42px] btn-brand px-4 py-2.5 rounded-full text-xs font-bold inline-flex items-center justify-center gap-1.5 shadow-md"
                >
                  <QrCode className="w-3.5 h-3.5 shrink-0" />
                  <span>Menu Client</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('kds')}
                  className="flex-1 sm:flex-none min-h-[42px] px-4 py-2.5 rounded-full bg-white border border-[var(--app-border-strong)] text-xs font-bold hover:border-[var(--brand-primary)] inline-flex items-center justify-center transition"
                >
                  🔥 Cuisine ({stats.activeKitchen})
                </button>
              </div>
            </div>

            <div className="md:col-span-5 flex justify-center md:justify-end">
              {(() => {
                const featuredImg =
                  menuItems.find((m) => m.isPopular && m.imageUrl)?.imageUrl ||
                  menuItems.find((m) => Boolean(m.imageUrl))?.imageUrl;
                if (featuredImg) {
                  return (
                    <img
                      src={featuredImg}
                      alt={currentRestaurant.name}
                      className="w-full max-w-[260px] h-40 sm:h-44 object-cover rounded-2xl shadow-lg"
                    />
                  );
                }
                return (
                  <button
                    type="button"
                    onClick={() => onNavigate('menu')}
                    className="w-full max-w-[260px] h-40 sm:h-44 rounded-2xl bg-white/85 border-2 border-dashed border-[var(--app-border-strong)] hover:border-[var(--brand-accent)] p-4 flex flex-col items-center justify-center text-center gap-2 transition shadow-sm"
                  >
                    <span className="text-3xl">🍽️</span>
                    <span className="text-xs font-extrabold text-[var(--text-primary)]">
                      Votre carte est vierge
                    </span>
                    <span className="text-[11px] font-bold text-[var(--brand-accent)]">
                      + Ajouter votre 1er plat &amp; photo →
                    </span>
                  </button>
                );
              })()}
            </div>
          </div>

          {/* 2. CATÉGORIES FILTRABLES (carrousel tactile horizontal sur mobile, grille sur tablette/desktop) */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h2 className="text-base font-extrabold">Catégories du Menu</h2>
              <div className="flex items-center gap-2 sm:gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setNewCatError(null);
                    setNewCatName('');
                    setCatModalOpen((v) => !v);
                  }}
                  className="text-xs font-extrabold inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[var(--brand-accent-soft)] text-[var(--brand-accent)] hover:opacity-90 transition"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Nouvelle catégorie</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('menu')}
                  className="text-xs font-bold"
                  style={{ color: 'var(--brand-primary)' }}
                >
                  Gérer le menu →
                </button>
              </div>
            </div>

            {catModalOpen && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setNewCatError(null);
                  const res = addCategory({ name: newCatName, emoji: newCatEmoji });
                  if (!res.ok) {
                    setNewCatError(res.error ?? 'Nom invalide');
                    return;
                  }
                  setNewCatName('');
                  setCatModalOpen(false);
                  if (res.category) setActiveCategory(res.category.id);
                }}
                className="foodi-card rounded-2xl p-3.5 mb-3 space-y-2.5"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="w-10 h-10 rounded-xl foodi-soft border border-[var(--app-border)] flex items-center justify-center text-xl shrink-0">
                    {newCatEmoji}
                  </span>
                  <input
                    required
                    value={newCatName}
                    onChange={(e) => setNewCatName(e.target.value)}
                    placeholder="Ex: Poissons braisés, Salades, Burgers, Petit-déjeuner..."
                    className="flex-1 min-w-[180px] px-3 py-2 rounded-xl border border-[var(--app-border-strong)] bg-white text-xs font-semibold outline-none focus:border-[var(--brand-accent)]"
                  />
                  <button
                    type="submit"
                    className="btn-brand px-4 py-2 rounded-xl text-xs font-extrabold"
                  >
                    Ajouter
                  </button>
                  <button
                    type="button"
                    onClick={() => setCatModalOpen(false)}
                    className="w-8 h-8 rounded-full foodi-soft flex items-center justify-center"
                    aria-label="Fermer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="flex flex-wrap gap-1">
                  {CATEGORY_EMOJI_CHOICES.map((em) => (
                    <button
                      key={em}
                      type="button"
                      onClick={() => setNewCatEmoji(em)}
                      className={`w-8 h-8 rounded-lg text-base flex items-center justify-center transition ${
                        newCatEmoji === em
                          ? 'bg-[var(--brand-primary)]'
                          : 'foodi-soft border border-[var(--app-border)]'
                      }`}
                    >
                      {em}
                    </button>
                  ))}
                </div>
                {newCatError && (
                  <p className="text-[11px] font-bold text-red-600">{newCatError}</p>
                )}
              </form>
            )}

            <div className="flex overflow-x-auto no-scrollbar snap-x gap-2 pb-1 sm:grid sm:grid-cols-6 sm:overflow-visible sm:gap-2.5 sm:pb-0">
              <button
                type="button"
                onClick={() => setActiveCategory('all')}
                className={`shrink-0 min-w-[82px] sm:min-w-0 snap-start rounded-2xl p-2.5 sm:p-3 flex flex-col items-center gap-1 sm:gap-1.5 border transition ${
                  activeCategory === 'all'
                    ? 'btn-brand border-transparent shadow-md'
                    : 'foodi-card hover:border-[var(--brand-primary)]'
                }`}
              >
                <span className="text-xl">🍲</span>
                <span className="text-[11px] font-bold">Tous</span>
              </button>
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setActiveCategory(cat.id)}
                  className={`shrink-0 min-w-[88px] sm:min-w-0 snap-start rounded-2xl p-2.5 sm:p-3 flex flex-col items-center gap-1 sm:gap-1.5 border transition ${
                    activeCategory === cat.id
                      ? 'btn-brand border-transparent shadow-md'
                      : 'foodi-card hover:border-[var(--brand-primary)]'
                  }`}
                >
                  <span className="text-xl">{cat.emoji}</span>
                  <span className="text-[11px] font-bold truncate max-w-[78px] sm:max-w-full">{cat.name}</span>
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  setNewCatError(null);
                  setNewCatName('');
                  setCatModalOpen(true);
                }}
                className="shrink-0 min-w-[82px] sm:min-w-0 snap-start rounded-2xl p-2.5 sm:p-3 flex flex-col items-center justify-center gap-1 sm:gap-1.5 border-2 border-dashed border-[var(--app-border-strong)] hover:border-[var(--brand-accent)] text-[var(--text-secondary)] hover:text-[var(--brand-accent)] transition"
                title="Ajouter une nouvelle catégorie"
              >
                <Plus className="w-5 h-5" />
                <span className="text-[11px] font-extrabold">Ajouter</span>
              </button>
            </div>
          </div>

          {/* 3. GRILLE DE PLATS (PRISE DE COMMANDE 1-CLIC) */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-base font-extrabold">🔥 Plats &amp; Caisse Rapide</h2>
              <span className="text-xs text-[var(--text-muted)] font-semibold">
                {filteredDishes.length} plat(s)
              </span>
            </div>

            {filteredDishes.length === 0 ? (
              <div className="foodi-card rounded-2xl p-8 text-center space-y-3">
                <p className="text-sm text-[var(--text-secondary)]">
                  Aucun plat dans cette catégorie pour le moment.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('menu')}
                  className="btn-brand px-4 py-2 rounded-full text-xs font-bold"
                >
                  + Ajouter un plat au menu
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-3.5">
                {filteredDishes.map((dish) => {
                  const isFav = favorites.has(dish.id);
                  return (
                    <article
                      key={dish.id}
                      className={`foodi-card rounded-[18px] sm:rounded-[20px] p-2 sm:p-2.5 flex flex-col justify-between transition hover:-translate-y-0.5 ${
                        !dish.isAvailable ? 'opacity-65' : ''
                      }`}
                    >
                      <div>
                        <div className="relative rounded-xl sm:rounded-2xl overflow-hidden aspect-[4/3] mb-2 sm:mb-2.5 bg-[var(--app-surface-soft)]">
                          {dish.imageUrl ? (
                            <img
                              src={dish.imageUrl}
                              alt={dish.name}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div className="w-full h-full flex flex-col items-center justify-center gap-1 text-[var(--text-muted)]">
                              <span className="text-3xl">🍲</span>
                              <span className="text-[10px] font-bold">Sans photo</span>
                            </div>
                          )}
                          {!dish.isAvailable && (
                            <div className="absolute inset-0 bg-black/50 flex items-center justify-center">
                              <span className="px-3 py-1 rounded-full bg-red-600 text-white text-[11px] font-extrabold uppercase">
                                Rupture
                              </span>
                            </div>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              const next = new Set(favorites);
                              if (isFav) next.delete(dish.id);
                              else next.add(dish.id);
                              setFavorites(next);
                            }}
                            className="absolute top-2 right-2 w-7 h-7 rounded-full bg-white/90 flex items-center justify-center shadow"
                            aria-label={`Favori ${dish.name}`}
                          >
                            <Heart
                              className={`w-3.5 h-3.5 ${
                                isFav ? 'fill-red-500 text-red-500' : 'text-gray-500'
                              }`}
                            />
                          </button>
                        </div>

                        <div className="px-1">
                          <h3 className="text-sm font-extrabold truncate">{dish.name}</h3>
                          <p className="text-[11px] text-[var(--text-muted)] truncate mt-0.5">
                            {dish.description || 'Préparé minute'}
                          </p>
                          <div className="text-[10.5px] font-bold mt-1.5 flex items-center gap-1.5 flex-wrap">
                            {(() => {
                              const cat = categories.find((c) => c.id === dish.categoryId);
                              return cat ? (
                                <span className="px-2 py-0.5 rounded-full foodi-soft text-[var(--text-secondary)]">
                                  {cat.emoji} {cat.name}
                                </span>
                              ) : null;
                            })()}
                            {dish.isPopular && (
                              <span className="text-amber-600 font-extrabold">★ Populaire</span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-1.5 sm:gap-2 px-0.5 sm:px-1 pt-2.5 sm:pt-3 mt-2 border-t border-[var(--app-border)]">
                        <span className="text-xs sm:text-sm font-extrabold tabular-nums truncate">
                          {formatShortFcfa(dish.priceFcfa)}
                        </span>
                        <button
                          type="button"
                          disabled={!dish.isAvailable}
                          onClick={() => handleQuickAddClick(dish)}
                          className="btn-brand disabled:opacity-40 min-h-[34px] px-2.5 sm:px-3 py-1.5 rounded-full text-[11px] sm:text-xs font-bold inline-flex items-center gap-1 shrink-0"
                        >
                          <span className="hidden sm:inline">Ajouter</span>
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* COLONNE DROITE (4 cols : Aperçu du jour + Commandes récentes) */}
        <div className="xl:col-span-4 space-y-5 min-w-0">
          {/* APERÇU DU JOUR */}
          <div className="foodi-card rounded-[22px] p-4 sm:p-5">
            <div className="flex items-center justify-between mb-3.5">
              <h3 className="text-sm font-extrabold">Aperçu du jour</h3>
              <span className="px-2.5 py-1 rounded-full foodi-soft text-[11px] font-bold text-[var(--text-secondary)]">
                Aujourd'hui
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2 mb-4">
              <div className="foodi-soft rounded-2xl p-2.5 text-center">
                <div className="text-base mb-1">🍽️</div>
                <div className="text-sm font-extrabold tabular-nums">{stats.todayOrdersCount}</div>
                <div className="text-[10px] text-[var(--text-muted)]">Commandes</div>
              </div>
              <div className="foodi-soft rounded-2xl p-2.5 text-center">
                <div className="text-base mb-1">💰</div>
                <div className="text-sm font-extrabold tabular-nums">
                  {formatCompactFcfa(stats.todayRevenue)}
                </div>
                <div className="text-[10px] text-[var(--text-muted)]">Caisse 0%</div>
              </div>
              <div className="foodi-soft rounded-2xl p-2.5 text-center">
                <div className="text-base mb-1">👥</div>
                <div className="text-sm font-extrabold tabular-nums">{customers.length}</div>
                <div className="text-[10px] text-[var(--text-muted)]">Clients</div>
              </div>
            </div>

            <div className="relative pt-2">
              <div className="flex items-center justify-between mb-1">
                <span className="text-[10px] font-bold text-[var(--text-muted)]">
                  Courbe réelle (7 derniers jours)
                </span>
                <span
                  className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold text-white"
                  style={{ backgroundColor: 'var(--brand-primary)' }}
                >
                  0% commission
                </span>
              </div>
              <svg viewBox="0 0 280 68" className="w-full h-16" fill="none" aria-label="Évolution réelle des ventes sur 7 jours">
                <path
                  d={stats.sparkPath}
                  stroke="var(--brand-primary)"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                {stats.sparkPoints.map((pt, idx) => (
                  <circle
                    key={idx}
                    cx={pt.x}
                    cy={pt.y}
                    r={idx === stats.sparkPoints.length - 1 ? 4 : 3}
                    fill={idx === stats.sparkPoints.length - 1 ? 'var(--brand-accent)' : '#fff'}
                    stroke={idx === stats.sparkPoints.length - 1 ? 'var(--brand-accent)' : 'var(--brand-primary)'}
                    strokeWidth="2"
                  />
                ))}
              </svg>
              {!stats.hasSales7d && (
                <p className="text-[10.5px] text-center text-[var(--text-muted)] -mt-1">
                  La courbe se mettra à jour dès votre 1er ticket encaissé.
                </p>
              )}
            </div>
          </div>

          {/* COMMANDES RÉCENTES */}
          <div className="foodi-card rounded-[22px] p-4 sm:p-5">
            <div className="flex items-center justify-between mb-3.5">
              <h3 className="text-sm font-extrabold">Commandes récentes</h3>
              <button
                type="button"
                onClick={() => onNavigate('kds')}
                className="text-xs font-bold"
                style={{ color: 'var(--brand-primary)' }}
              >
                Tout voir →
              </button>
            </div>

            {orders.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)] text-center py-6">
                Aucune commande pour l'instant. Ajoutez un plat à gauche !
              </p>
            ) : (
              <div className="space-y-2.5">
                {orders.slice(0, 5).map((ord) => {
                  const meta = getStatusMeta(ord.status);
                  return (
                    <button
                      key={ord.id}
                      type="button"
                      onClick={() => onOpenTicket(ord)}
                      className="w-full text-left flex items-center justify-between gap-2 p-2.5 rounded-2xl foodi-soft hover:bg-white border border-transparent hover:border-[var(--app-border-strong)] transition"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-extrabold flex items-center gap-1.5">
                          <span>{ord.orderNumber}</span>
                          {!ord.synced && <span title="En file hors-ligne">📡</span>}
                        </div>
                        <div className="text-[11px] text-[var(--text-muted)] truncate">
                          {ord.tableOrZone} • {formatRelativeTime(ord.createdAt)}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${meta.pillClass}`}>
                          {meta.shortLabel}
                        </span>
                        <span className="text-xs font-extrabold tabular-nums">
                          {formatShortFcfa(ord.totalFcfa)}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* BANDEAU KPI BAS (4 CARTES) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3.5">
        <div className="foodi-card rounded-2xl p-3 sm:p-4 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[10.5px] sm:text-[11px] font-semibold text-[var(--text-muted)] truncate">
              Total commandes
            </div>
            <div className="text-base sm:text-lg font-extrabold tabular-nums mt-0.5">{orders.length}</div>
          </div>
          <span className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center text-base sm:text-lg shrink-0">
            🛒
          </span>
        </div>

        <div className="foodi-card rounded-2xl p-3 sm:p-4 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[10.5px] sm:text-[11px] font-semibold text-[var(--text-muted)] truncate">
              Revenus nets 0%
            </div>
            <div className="text-base sm:text-lg font-extrabold tabular-nums mt-0.5">
              {formatCompactFcfa(stats.totalRevenue)}
            </div>
          </div>
          <span className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center text-base sm:text-lg shrink-0">
            🌊
          </span>
        </div>

        <div className="foodi-card rounded-2xl p-3 sm:p-4 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[10.5px] sm:text-[11px] font-semibold text-[var(--text-muted)] truncate">
              Commissions sauvées
            </div>
            <div className="text-base sm:text-lg font-extrabold tabular-nums mt-0.5 text-emerald-700">
              +{formatCompactFcfa(stats.savedCommission)}
            </div>
          </div>
          <span className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-purple-100 text-purple-700 flex items-center justify-center text-base sm:text-lg shrink-0">
            💎
          </span>
        </div>

        <div className="foodi-card rounded-2xl p-3 sm:p-4 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[10.5px] sm:text-[11px] font-semibold text-[var(--text-muted)] truncate">
              En cuisine KDS
            </div>
            <div className="text-base sm:text-lg font-extrabold tabular-nums mt-0.5">
              {stats.activeKitchen}
            </div>
          </div>
          <span className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center text-base sm:text-lg shrink-0">
            🔥
          </span>
        </div>
      </div>

      {/* BARRE FLOTTANTE PANIER MOBILE (1 TAP POUR ENCAISSER DEPUIS UN SMARTPHONE) */}
      {cartResolved.rows.length > 0 && !cartOpen && (
        <div className="lg:hidden fixed bottom-[calc(4.4rem+env(safe-area-inset-bottom))] inset-x-3 z-30">
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="w-full min-h-[50px] px-4 py-3 rounded-full btn-accent shadow-2xl flex items-center justify-between gap-3 text-xs sm:text-sm font-extrabold"
          >
            <span className="inline-flex items-center gap-2">
              <ShoppingBag className="w-4 h-4 shrink-0" />
              <span>
                Caisse ({cart.reduce((s, e) => s + e.quantity, 0)} art.)
              </span>
            </span>
            <span className="tabular-nums">{formatFcfa(cartResolved.total)} • Encaisser →</span>
          </button>
        </div>
      )}

      {/* MODALE SÉLECTION D'OPTION PLAT */}
      {optionDish && (
        <div
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setOptionDish(null)}
        >
          <div
            className="w-full max-w-sm bg-white rounded-3xl p-5 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-extrabold">{optionDish.name}</h3>
                <p className="text-xs text-[var(--text-secondary)]">
                  {formatFcfa(optionDish.priceFcfa)} • Choisissez une option
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOptionDish(null)}
                className="w-8 h-8 rounded-full foodi-soft flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-wrap gap-2">
              {optionDish.options.map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => setPickedOption(opt)}
                  className={`px-3.5 py-2 rounded-full text-xs font-bold border transition ${
                    pickedOption === opt
                      ? 'btn-brand border-transparent'
                      : 'foodi-soft border-[var(--app-border-strong)]'
                  }`}
                >
                  {opt}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => {
                addDishToCart(optionDish, pickedOption);
                setOptionDish(null);
              }}
              className="w-full py-3 rounded-full btn-accent text-xs font-extrabold"
            >
              Ajouter au panier • {formatShortFcfa(optionDish.priceFcfa)}
            </button>
          </div>
        </div>
      )}

      {/* TIROIR PANIER & ENCAISSEMENT COMPTOIR */}
      {cartOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex justify-end"
          onClick={() => setCartOpen(false)}
        >
          <aside
            className="w-full max-w-md bg-white h-[100dvh] p-4 sm:p-5 pb-safe flex flex-col justify-between shadow-2xl overflow-y-auto overscroll-contain"
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <div className="flex items-center justify-between pb-3 border-b border-[var(--app-border)]">
                <div className="flex items-center gap-2">
                  <ShoppingBag className="w-5 h-5" style={{ color: 'var(--brand-primary)' }} />
                  <h3 className="text-base font-extrabold">Encaissement Rapide (POS)</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setCartOpen(false)}
                  className="w-8 h-8 rounded-full foodi-soft flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {cartResolved.rows.length === 0 ? (
                <div className="py-12 text-center text-xs text-[var(--text-muted)]">
                  Panier vide. Cliquez sur <strong>Ajouter +</strong> sur un plat.
                </div>
              ) : (
                <div className="space-y-2.5 my-4">
                  {cartResolved.rows.map((row) => (
                    <div
                      key={`${row.menuItemId}_${row.selectedOption}`}
                      className="foodi-soft rounded-2xl p-3 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-extrabold truncate">{row.dish.name}</div>
                        <div className="text-[11px] text-[var(--text-muted)]">
                          {row.selectedOption} • {formatShortFcfa(row.lineTotal)}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => changeCartQty(row.index, -1)}
                          className="w-8 h-8 rounded-full bg-white border border-[var(--app-border-strong)] flex items-center justify-center active:scale-95"
                          aria-label="Retirer 1"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="text-xs font-extrabold w-5 text-center">{row.quantity}</span>
                        <button
                          type="button"
                          onClick={() => changeCartQty(row.index, 1)}
                          className="w-8 h-8 rounded-full bg-white border border-[var(--app-border-strong)] flex items-center justify-center active:scale-95"
                          aria-label="Ajouter 1"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <form onSubmit={handleCheckout} className="space-y-3 pt-4 border-t border-[var(--app-border)]">
              <div className="grid grid-cols-3 gap-1.5">
                {[
                  { id: 'dine_in', label: '🍽️ Sur place' },
                  { id: 'takeaway', label: '🛍️ Emporter' },
                  { id: 'delivery', label: '🛵 Livraison' }
                ].map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      setServiceMode(m.id as ServiceMode);
                      if (m.id === 'dine_in') setTableOrZone('Table 01');
                      else if (m.id === 'takeaway') setTableOrZone('Comptoir');
                      else setTableOrZone(deliveryZones[0]?.name || currentRestaurant.city || 'Livraison');
                    }}
                    className={`py-2 px-2 rounded-xl text-[11px] font-bold border ${
                      serviceMode === m.id
                        ? 'btn-brand border-transparent'
                        : 'foodi-soft border-[var(--app-border-strong)]'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  value={tableOrZone}
                  onChange={(e) => setTableOrZone(e.target.value)}
                  placeholder={serviceMode === 'delivery' ? 'Quartier / Zone' : 'N° Table'}
                  className="w-full px-3 py-2.5 rounded-xl border border-[var(--app-border-strong)] text-xs outline-none focus:border-[var(--brand-primary)]"
                />
                <input
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Nom client (optionnel)"
                  className="w-full px-3 py-2.5 rounded-xl border border-[var(--app-border-strong)] text-xs outline-none focus:border-[var(--brand-primary)]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="tel"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="Tél WhatsApp client"
                  className="w-full px-3 py-2.5 rounded-xl border border-[var(--app-border-strong)] text-xs outline-none focus:border-[var(--brand-primary)]"
                />
                <input
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Note cuisine..."
                  className="w-full px-3 py-2.5 rounded-xl border border-[var(--app-border-strong)] text-xs outline-none focus:border-[var(--brand-primary)]"
                />
              </div>

              <div>
                <div className="text-[11px] font-bold text-[var(--text-secondary)] mb-1.5">
                  Paiement (0 % de commission)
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
                      className={`py-2 px-2 rounded-xl text-[11px] font-bold border ${
                        paymentMethod === p.id
                          ? 'border-[var(--brand-primary)] bg-[var(--brand-primary-soft)] text-[var(--brand-primary)]'
                          : 'foodi-soft border-[var(--app-border-strong)]'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Code promo optionnel en Caisse POS */}
              <div className="space-y-1">
                <div className="flex items-center gap-1.5">
                  <div className="flex-1 flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[var(--app-border-strong)] bg-white">
                    <Tag className="w-3.5 h-3.5 text-[var(--brand-accent)] shrink-0" />
                    <input
                      value={promoDraft}
                      onChange={(e) => {
                        setPromoDraft(e.target.value.toUpperCase());
                        setPromoErr(null);
                      }}
                      placeholder="Code promo (optionnel)"
                      className="w-full bg-transparent text-xs font-mono font-bold uppercase outline-none"
                    />
                  </div>
                  {appliedPromo?.valid ? (
                    <button
                      type="button"
                      onClick={() => {
                        setAppliedPromo(null);
                        setPromoDraft('');
                        setPromoErr(null);
                      }}
                      className="px-3 py-2 rounded-xl bg-red-50 text-red-600 text-[11px] font-extrabold shrink-0"
                    >
                      Retirer
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={!promoDraft.trim() || cartResolved.rows.length === 0}
                      onClick={handleApplyPosPromo}
                      className="px-3 py-2 rounded-xl btn-brand disabled:opacity-40 text-[11px] font-extrabold shrink-0"
                    >
                      Appliquer
                    </button>
                  )}
                </div>
                {promoErr && <div className="text-[11px] font-bold text-red-600">{promoErr}</div>}
                {appliedPromo?.valid && activeDiscountFcfa > 0 && (
                  <div className="flex items-center justify-between text-[11px] font-extrabold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl px-2.5 py-1.5">
                    <span>🎟️ Remise {appliedPromo.code}</span>
                    <span className="tabular-nums">-{formatFcfa(activeDiscountFcfa)}</span>
                  </div>
                )}
              </div>

              <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={markPaid}
                  onChange={(e) => setMarkPaid(e.target.checked)}
                  className="rounded"
                />
                <span>Encaissé immédiatement (Payé ✓)</span>
              </label>

              <div className="flex items-center justify-between pt-1">
                <span className="text-xs font-bold text-[var(--text-secondary)]">Total Net</span>
                <span className="text-xl font-extrabold tabular-nums">
                  {formatFcfa(netCheckoutTotal)}
                </span>
              </div>

              <button
                type="submit"
                disabled={cartResolved.rows.length === 0}
                className="w-full py-3.5 rounded-full btn-accent disabled:opacity-40 text-sm font-extrabold flex items-center justify-center gap-2 shadow-lg"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Valider &amp; Générer Ticket Cuisine</span>
              </button>
            </form>
          </aside>
        </div>
      )}
    </div>
  );
};
