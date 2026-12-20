import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  Bike,
  CalendarDays,
  Flame,
  HelpCircle,
  LayoutDashboard,
  LogOut,
  Menu,
  QrCode,
  Search,
  Settings,
  ShoppingBag,
  Users,
  Wifi,
  WifiOff,
  X
} from 'lucide-react';
import { FoodiLogo } from './components/FoodiLogo';
import { FoodiProvider, useFoodi } from './context/FoodiContext';
import { AuthScreen } from './components/AuthScreen';
import { PosDashboardView } from './components/PosDashboardView';
import { KdsKitchenView } from './components/KdsKitchenView';
import { DeliveryRidersView } from './components/DeliveryRidersView';
import { MenuQrView } from './components/MenuQrView';
import { CashRegisterView } from './components/CashRegisterView';
import { CalendarView } from './components/CalendarView';
import { CustomersView } from './components/CustomersView';
import { HelpFaqView } from './components/HelpFaqView';
import { SettingsBillingView } from './components/SettingsBillingView';
import { TicketModal } from './components/TicketModal';
import { PublicClientMenu, PublicOrderTracking } from './components/PublicClientMenu';
import { getStaffRoleMeta, getStatusMeta, getTrialDaysLeft } from './lib/format';
import type { Order, StaffRole } from './types/foodi';

type AppTab = 'dashboard' | 'kds' | 'livraisons' | 'menu' | 'caisse' | 'calendrier' | 'clients' | 'aide' | 'settings';

function getAllowedTabsForRole(role: StaffRole): AppTab[] {
  if (role === 'kitchen') {
    return ['kds', 'menu', 'livraisons', 'calendrier', 'aide'];
  }
  if (role === 'cashier') {
    return ['dashboard', 'kds', 'livraisons', 'menu', 'caisse', 'calendrier', 'clients', 'aide'];
  }
  return ['dashboard', 'kds', 'livraisons', 'menu', 'caisse', 'calendrier', 'clients', 'aide', 'settings'];
}

interface RouteState {
  kind: 'app' | 'public_menu' | 'public_track' | 'public_rider';
  slug?: string;
  table?: string;
  token?: string;
}

function parseHashRoute(): RouteState {
  const hash = window.location.hash.replace(/^#/, '');
  if (hash.startsWith('/m/')) {
    const [pathPart, queryPart] = hash.split('?');
    const slug = decodeURIComponent(pathPart.slice(3));
    const params = new URLSearchParams(queryPart || '');
    return { kind: 'public_menu', slug, table: params.get('table') || undefined };
  }
  if (hash.startsWith('/t/')) {
    const token = decodeURIComponent(hash.slice(3).split('?')[0]);
    return { kind: 'public_track', token };
  }
  if (hash === '/livreur' || hash.startsWith('/livreur/')) {
    const slug = hash.startsWith('/livreur/')
      ? decodeURIComponent(hash.slice('/livreur/'.length).split('?')[0])
      : undefined;
    return { kind: 'public_rider', slug };
  }
  return { kind: 'app' };
}

const FoodiRouterApp: React.FC = () => {
  const {
    currentUser,
    currentRestaurant,
    currentSubscription,
    orders,
    calendarEvents,
    isOnline,
    isCloudSession,
    pendingSyncCount,
    toastMessage,
    logout,
    updateOrderStatus,
    toggleSimulatedOffline,
    showToast
  } = useFoodi();

  const [route, setRoute] = useState<RouteState>(parseHashRoute);
  const [activeTab, setActiveTab] = useState<AppTab>('dashboard');
  const [searchQuery, setSearchQuery] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);
  const [cartCount, setCartCount] = useState(0);
  const [activeTicketId, setActiveTicketId] = useState<string | null>(null);

  useEffect(() => {
    const onHashChange = () => setRoute(parseHashRoute());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        const el = document.getElementById('foodi-global-search');
        el?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const navigateHash = (hash: string) => {
    window.location.hash = hash;
    setRoute(parseHashRoute());
  };

  const activeTicket: Order | null = activeTicketId
    ? orders.find((o) => o.id === activeTicketId) ?? null
    : null;

  const allowedTabs = currentUser ? getAllowedTabsForRole(currentUser.role) : (['dashboard'] as AppTab[]);

  useEffect(() => {
    if (!currentUser) return;
    if (!allowedTabs.includes(activeTab)) {
      setActiveTab(allowedTabs[0]);
    }
  }, [currentUser?.id, currentUser?.role, activeTab]);

  // Routes publiques accessibles SANS connexion (Menu Client QR & Suivi Ticket)
  if (route.kind === 'public_menu' && route.slug) {
    return (
      <>
        <PublicClientMenu
          slug={route.slug}
          initialTable={route.table}
          onBackToApp={() => navigateHash('/app')}
          onOrderCreatedTracking={(tok) => navigateHash(`/t/${encodeURIComponent(tok)}`)}
        />
        {toastMessage && <ToastBanner message={toastMessage} />}
      </>
    );
  }

  if (route.kind === 'public_track' && route.token) {
    return (
      <>
        <PublicOrderTracking
          token={route.token}
          onBackToMenu={(slug) => navigateHash(`/m/${encodeURIComponent(slug)}`)}
          onBackToApp={() => navigateHash('/app')}
        />
        {toastMessage && <ToastBanner message={toastMessage} />}
      </>
    );
  }

  // Espace Livreur mobile direct (#/livreur ou #/livreur/:slug)
  if (route.kind === 'public_rider') {
    return (
      <>
        <DeliveryRidersView
          standaloneRiderMode={true}
          slug={route.slug}
          onBackToApp={() => navigateHash('/app')}
        />
        {toastMessage && <ToastBanner message={toastMessage} />}
      </>
    );
  }

  // Écran Connexion / Inscription 14 jours
  if (!currentUser || !currentRestaurant) {
    return (
      <>
        <AuthScreen onOpenPublicDemo={() => navigateHash('/m/palais-du-thieb?table=Table%2004')} />
        {toastMessage && <ToastBanner message={toastMessage} />}
      </>
    );
  }

  const activeKitchenCount = orders.filter(
    (o) => o.status === 'pending' || o.status === 'preparing' || o.status === 'ready'
  ).length;
  const activeDeliveryCount = orders.filter(
    (o) =>
      o.serviceMode === 'delivery' &&
      o.status !== 'delivered' &&
      o.status !== 'cancelled'
  ).length;
  const nowDate = new Date();
  const todayKey = `${nowDate.getFullYear()}-${String(nowDate.getMonth() + 1).padStart(2, '0')}-${String(nowDate.getDate()).padStart(2, '0')}`;
  const todayPendingEventsCount = calendarEvents.filter(
    (e) => e.date === todayKey && !e.isDone
  ).length;
  const todayShortLabel = nowDate.toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: 'short'
  });
  const trialDaysLeft = getTrialDaysLeft(currentSubscription);
  const roleMeta = getStaffRoleMeta(currentUser.role);

  const allNavItems: Array<{ id: AppTab; label: string; icon: React.ReactNode; badge?: number }> = [
    { id: 'dashboard', label: 'Tableau de bord', icon: <LayoutDashboard className="w-4 h-4" /> },
    {
      id: 'kds',
      label: 'Cuisine KDS',
      icon: <Flame className="w-4 h-4" />,
      badge: activeKitchenCount
    },
    {
      id: 'livraisons',
      label: 'Livreurs & GPS',
      icon: <Bike className="w-4 h-4" />,
      badge: activeDeliveryCount
    },
    { id: 'menu', label: 'Menu & QR', icon: <QrCode className="w-4 h-4" /> },
    { id: 'caisse', label: 'Caisse 0%', icon: <BarChart3 className="w-4 h-4" /> },
    {
      id: 'calendrier',
      label: 'Calendrier',
      icon: <CalendarDays className="w-4 h-4" />,
      badge: todayPendingEventsCount
    },
    { id: 'clients', label: 'Clients', icon: <Users className="w-4 h-4" /> },
    { id: 'aide', label: 'Aide & FAQ', icon: <HelpCircle className="w-4 h-4" /> },
    { id: 'settings', label: 'Paramètres', icon: <Settings className="w-4 h-4" /> }
  ];
  const navItems = allNavItems.filter((item) => allowedTabs.includes(item.id));

  const openPublicMenu = (table?: string) => {
    const q = table ? `?table=${encodeURIComponent(table)}` : '';
    navigateHash(`/m/${encodeURIComponent(currentRestaurant.slug)}${q}`);
  };

  return (
    <div className="min-h-screen pb-[calc(5.25rem+env(safe-area-inset-bottom))] lg:pb-6 lg:p-4">
      <div className="max-w-[1440px] mx-auto lg:rounded-[28px] lg:border lg:border-white/80 lg:shadow-2xl overflow-x-clip bg-[var(--app-bg)] grid grid-cols-1 lg:grid-cols-[240px_minmax(0,1fr)] min-h-[100dvh] lg:min-h-[calc(100vh-2rem)]">
        {/* FOND SOMBRE DU TIROIR MOBILE (TAP POUR FERMER) */}
        {mobileMenuOpen && (
          <div
            className="fixed inset-0 z-40 bg-black/45 backdrop-blur-[2px] lg:hidden"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
        )}

        {/* SIDEBAR DESKTOP + TIROIR MOBILE */}
        <aside
          className={`bg-[var(--app-surface)] border-r border-[var(--app-border)] p-4 pb-safe flex flex-col justify-between gap-5 fixed inset-y-0 left-0 z-50 w-[min(82vw,280px)] overflow-y-auto overscroll-contain transition-transform duration-200 ease-out lg:static lg:w-auto lg:translate-x-0 lg:overflow-visible ${
            mobileMenuOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full'
          }`}
        >
          <div className="space-y-5">
            <div className="flex items-center justify-between px-1">
              <div className="flex items-center gap-2.5">
                <FoodiLogo size={42} className="shrink-0 drop-shadow-sm" />
                <div className="min-w-0">
                  <div className="text-lg font-extrabold tracking-tight leading-none">Foodi</div>
                  <div className="text-[10.5px] text-[var(--text-muted)] truncate max-w-[140px] mt-1">
                    {currentRestaurant.name}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="lg:hidden w-8 h-8 rounded-full foodi-soft flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <nav className="space-y-1">
              {navItems.map((item) => {
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full min-h-[44px] flex items-center justify-between px-3.5 py-2.5 rounded-2xl text-xs font-bold transition ${
                      isActive
                        ? 'bg-[var(--brand-primary-soft)] text-[var(--text-primary)]'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--app-surface-soft)]'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <span style={{ color: isActive ? 'var(--brand-primary)' : undefined }}>
                        {item.icon}
                      </span>
                      <span>{item.label}</span>
                    </span>
                    {item.badge !== undefined && item.badge > 0 && (
                      <span
                        className="px-2 py-0.5 rounded-full text-[10px] font-extrabold text-white"
                        style={{ backgroundColor: 'var(--brand-accent)' }}
                      >
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </div>

          {/* CARTE PROMO / ESSAI 14 JOURS EN BAS DE SIDEBAR */}
          <div className="space-y-2.5">
            <div
              className="rounded-3xl p-4 text-center border border-[var(--app-border)]"
              style={{ backgroundColor: 'var(--brand-promo-bg)' }}
            >
              <img
                src="/images/app-scooter-promo.jpg"
                alt="Livraison Foodi"
                className="w-28 h-20 mx-auto rounded-2xl object-cover mb-2 mix-blend-multiply"
              />
              <div className="text-xs font-extrabold">Essai Performance • {trialDaysLeft}j</div>
              <p className="text-[10.5px] text-[var(--text-secondary)] mt-1 mb-3">
                0% commission Wave &amp; Orange Money + Hors-ligne 2G inclus.
              </p>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('settings');
                  setMobileMenuOpen(false);
                }}
                className="w-full py-2 rounded-full btn-accent text-[11px] font-extrabold"
              >
                Gérer mon plan →
              </button>
            </div>

            <button
              type="button"
              onClick={logout}
              className="w-full py-2 px-3 rounded-xl text-xs font-bold text-[var(--text-secondary)] hover:bg-red-50 hover:text-red-600 flex items-center justify-center gap-1.5 transition"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Déconnexion</span>
            </button>
          </div>
        </aside>

        {/* ZONE PRINCIPALE */}
        <main className="p-3 sm:p-5 lg:p-6 space-y-4 sm:space-y-5 min-w-0">
          {/* TOPBAR MOBILE-FIRST (2 lignes propres sur smartphone, 1 ligne sur desktop) */}
          <header className="space-y-2.5 lg:space-y-0 lg:flex lg:items-center lg:justify-between lg:gap-3">
            {/* Ligne 1 Mobile : Hamburger + Nom resto + Réseau + Caisse */}
            <div className="flex items-center justify-between gap-2 lg:hidden">
              <div className="flex items-center gap-2 min-w-0">
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(true)}
                  className="w-10 h-10 rounded-xl foodi-card flex items-center justify-center shrink-0 active:scale-95 transition"
                  aria-label="Ouvrir le menu"
                >
                  <Menu className="w-5 h-5" />
                </button>
                <div className="min-w-0">
                  <div className="text-sm font-extrabold truncate leading-tight">
                    {currentRestaurant.name}
                  </div>
                  <div className="text-[10.5px] text-[var(--text-muted)] flex items-center gap-1.5 truncate">
                    <span>{currentRestaurant.city}</span>
                    {isCloudSession && <span className="text-sky-700 font-bold">• ☁️ Cloud</span>}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={toggleSimulatedOffline}
                  className={`w-9 h-9 rounded-full inline-flex items-center justify-center border shrink-0 ${
                    isOnline
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                      : 'bg-amber-100 border-amber-300 text-amber-900'
                  }`}
                  title={isOnline ? 'En ligne (cliquer pour tester 2G)' : 'Mode hors-ligne 2G actif'}
                  aria-label={isOnline ? 'En ligne' : 'Hors-ligne'}
                >
                  {isOnline ? <Wifi className="w-4 h-4" /> : <WifiOff className="w-4 h-4" />}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('dashboard');
                    setCartOpen(true);
                  }}
                  className={`min-h-[38px] px-3 py-1.5 rounded-full text-xs font-extrabold inline-flex items-center gap-1.5 shadow-sm shrink-0 ${
                    cartCount > 0 ? 'btn-accent' : 'foodi-card'
                  }`}
                >
                  <ShoppingBag className="w-3.5 h-3.5" />
                  <span>Caisse</span>
                  <span className="px-1.5 py-0.5 rounded-full bg-black/15 text-[10px]">
                    {cartCount}
                  </span>
                </button>
              </div>
            </div>

            {/* Barre de recherche (ligne 2 compacte mobile / gauche sur desktop) */}
            <div className="flex items-center gap-2 flex-1 lg:max-w-md">
              <div className="flex-1 flex items-center gap-2 px-3.5 py-2.5 rounded-full foodi-card min-w-0">
                <Search className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
                <input
                  id="foodi-global-search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Rechercher plat ou client..."
                  className="w-full bg-transparent text-xs outline-none min-w-0"
                />
                <span className="hidden lg:inline px-1.5 py-0.5 rounded bg-[var(--app-bg)] text-[10px] font-bold text-[var(--text-muted)]">
                  ⌘K
                </span>
              </div>

              {/* Raccourcis rapides Calendrier & Aide sur Mobile */}
              <button
                type="button"
                onClick={() => setActiveTab('calendrier')}
                className={`lg:hidden relative min-h-[40px] px-2.5 py-2 rounded-full text-[11px] font-extrabold inline-flex items-center gap-1 shrink-0 transition ${
                  activeTab === 'calendrier' ? 'btn-brand shadow-sm' : 'foodi-card'
                }`}
                aria-label="Calendrier"
              >
                <CalendarDays className="w-4 h-4" />
                <span className="capitalize hidden xs:inline sm:inline">{todayShortLabel}</span>
                {todayPendingEventsCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full text-[9px] font-extrabold bg-[var(--brand-accent)] text-white">
                    {todayPendingEventsCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('aide')}
                className={`lg:hidden w-10 h-10 rounded-full inline-flex items-center justify-center shrink-0 transition ${
                  activeTab === 'aide' ? 'btn-brand shadow-sm' : 'foodi-card'
                }`}
                aria-label="Aide et FAQ"
              >
                <HelpCircle className="w-4 h-4" />
              </button>
            </div>

            {/* Actions Desktop (lg+) */}
            <div className="hidden lg:flex items-center gap-2 flex-wrap">
              {/* Raccourci Aide & FAQ */}
              <button
                type="button"
                onClick={() => setActiveTab('aide')}
                className={`px-3 py-2 rounded-full text-[11px] font-extrabold inline-flex items-center gap-1.5 transition ${
                  activeTab === 'aide'
                    ? 'btn-brand shadow-sm'
                    : 'foodi-card hover:bg-[var(--app-surface-soft)]'
                }`}
                title="Témoignages, FAQ & Support Foodi"
                aria-label="Aide et FAQ"
              >
                <HelpCircle className="w-3.5 h-3.5" />
                <span>Aide &amp; FAQ</span>
              </button>

              {/* Raccourci Calendrier en direct */}
              <button
                type="button"
                onClick={() => setActiveTab('calendrier')}
                className={`px-3 py-2 rounded-full text-[11px] font-extrabold inline-flex items-center gap-1.5 transition ${
                  activeTab === 'calendrier'
                    ? 'btn-brand shadow-sm'
                    : 'foodi-card hover:bg-[var(--app-surface-soft)]'
                }`}
                title="Ouvrir le Calendrier d'activité & réservations"
              >
                <CalendarDays className="w-3.5 h-3.5" />
                <span className="capitalize">{todayShortLabel}</span>
                {todayPendingEventsCount > 0 && (
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[9.5px] font-extrabold ${
                      activeTab === 'calendrier'
                        ? 'bg-white/20 text-white'
                        : 'bg-[var(--brand-accent)] text-white'
                    }`}
                  >
                    {todayPendingEventsCount}
                  </span>
                )}
              </button>

              {/* Badge Cloud Supabase lorsque connecté à un vrai compte */}
              {isCloudSession && (
                <span
                  className="px-2.5 py-1.5 rounded-full text-[10.5px] font-extrabold bg-sky-50 border border-sky-200 text-sky-800 inline-flex items-center gap-1"
                  title="Vos données sont sauvegardées en temps réel dans Supabase PostgreSQL"
                >
                  <span>☁️</span>
                  <span>Supabase</span>
                </span>
              )}

              {/* Indicateur Réseau En ligne / Hors-Ligne 2G */}
              <button
                type="button"
                onClick={toggleSimulatedOffline}
                className={`px-3 py-2 rounded-full text-[11px] font-extrabold inline-flex items-center gap-1.5 border ${
                  isOnline
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-amber-100 border-amber-300 text-amber-900'
                }`}
                title="Cliquer pour tester le mode hors-ligne 2G"
              >
                {isOnline ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
                <span>
                  {isOnline
                    ? 'En ligne'
                    : `Hors-ligne${pendingSyncCount > 0 ? ` (${pendingSyncCount})` : ''}`}
                </span>
              </button>

              {/* Bouton Panier POS */}
              <button
                type="button"
                onClick={() => {
                  setActiveTab('dashboard');
                  setCartOpen(true);
                }}
                className={`px-3.5 py-2 rounded-full text-xs font-extrabold inline-flex items-center gap-1.5 shadow-sm ${
                  cartCount > 0 ? 'btn-accent' : 'foodi-card'
                }`}
              >
                <ShoppingBag className="w-3.5 h-3.5" />
                <span>Caisse</span>
                <span className="px-1.5 py-0.5 rounded-full bg-black/15 text-[10px]">
                  {cartCount}
                </span>
              </button>

              {/* Profil Gérant / Collaborateur avec badge de rôle */}
              <div className="flex items-center gap-2 pl-1.5 pr-3 py-1 rounded-full foodi-card">
                <div
                  className="w-8 h-8 rounded-full flex items-center justify-center text-white text-xs font-extrabold shrink-0"
                  style={{
                    background: 'linear-gradient(135deg, var(--brand-primary) 0%, var(--brand-accent) 100%)'
                  }}
                >
                  {currentUser.fullName
                    .split(/\s+/)
                    .filter(Boolean)
                    .slice(0, 2)
                    .map((p) => p[0]?.toUpperCase() || '')
                    .join('') || 'FD'}
                </div>
                <div className="leading-tight">
                  <div className="text-xs font-extrabold">{currentUser.fullName}</div>
                  <div className="text-[10px] text-[var(--text-muted)]">
                    {roleMeta.emoji} {roleMeta.label} • {currentRestaurant.city}
                  </div>
                </div>
              </div>
            </div>
          </header>

          {/* BANDEAU CLAIR LORSQU'ON EST EN MODE DÉMO LOCAL (ÉVITE LA CONFUSION AVEC UN VRAI COMPTE CLOUD) */}
          {!isCloudSession && (
            <div className="rounded-2xl px-4 py-2.5 bg-amber-50 border border-amber-200 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="text-amber-900 font-semibold">
                🧪 <strong>Mode Démo local</strong> ({currentRestaurant.name} — {currentUser.fullName}). Vos données réelles sont sur votre compte Cloud Supabase.
              </div>
              <button
                type="button"
                onClick={() => {
                  window.location.hash = '/login';
                  logout();
                }}
                className="px-3.5 py-1.5 rounded-full btn-accent text-[11px] font-extrabold shrink-0"
              >
                Me connecter à mon vrai restaurant →
              </button>
            </div>
          )}

          {/* VUE ACTIVE */}
          {activeTab === 'dashboard' && (
            <PosDashboardView
              searchQuery={searchQuery}
              onNavigate={(t) => setActiveTab(t as AppTab)}
              onOpenTicket={(ord) => setActiveTicketId(ord.id)}
              onOpenPublicMenu={() => openPublicMenu('Table 04')}
              cartOpen={cartOpen}
              setCartOpen={setCartOpen}
              onCartCountChange={setCartCount}
            />
          )}
          {activeTab === 'kds' && (
            <KdsKitchenView onOpenTicket={(ord) => setActiveTicketId(ord.id)} />
          )}
          {activeTab === 'livraisons' && (
            <DeliveryRidersView onOpenTicket={(ord) => setActiveTicketId(ord.id)} />
          )}
          {activeTab === 'menu' && <MenuQrView onOpenPublicMenu={openPublicMenu} />}
          {activeTab === 'caisse' && (
            <CashRegisterView
              onOpenTicket={(ord) => setActiveTicketId(ord.id)}
              onOpenCalendar={() => setActiveTab('calendrier')}
            />
          )}
          {activeTab === 'calendrier' && (
            <CalendarView onOpenTicket={(ord) => setActiveTicketId(ord.id)} />
          )}
          {activeTab === 'clients' && <CustomersView searchQuery={searchQuery} />}
          {activeTab === 'aide' && (
            <HelpFaqView onNavigateTab={(t) => setActiveTab(t as AppTab)} />
          )}
          {activeTab === 'settings' && <SettingsBillingView />}
        </main>
      </div>

      {/* BARRE DE NAVIGATION BASSE MOBILE (FILTRÉE PAR RÔLE RBAC) */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-[var(--app-border)] px-1.5 pt-1.5 pb-[max(0.45rem,env(safe-area-inset-bottom))] flex items-center justify-around gap-1 shadow-[0_-6px_24px_-8px_rgba(24,24,27,0.12)]">
        {[
          { id: 'dashboard', label: 'Caisse', icon: <LayoutDashboard className="w-4 h-4" /> },
          { id: 'kds', label: 'Cuisine', icon: <Flame className="w-4 h-4" />, badge: activeKitchenCount },
          { id: 'livraisons', label: 'Livreurs', icon: <Bike className="w-4 h-4" />, badge: activeDeliveryCount },
          { id: 'menu', label: 'Menu QR', icon: <QrCode className="w-4 h-4" /> },
          { id: 'caisse', label: 'Journal', icon: <BarChart3 className="w-4 h-4" /> }
        ]
          .filter((item) => allowedTabs.includes(item.id as AppTab))
          .map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id as AppTab)}
                className={`relative flex-1 min-h-[48px] flex flex-col items-center justify-center py-1 rounded-xl text-[10px] font-bold transition active:scale-95 ${
                  isActive ? 'text-[var(--brand-primary)] bg-[var(--brand-primary-soft)]' : 'text-[var(--text-muted)]'
                }`}
              >
                {item.icon}
                <span className="mt-0.5 leading-none">{item.label}</span>
                {item.badge !== undefined && item.badge > 0 && (
                  <span className="absolute top-1 right-2 min-w-[16px] h-4 px-1 rounded-full bg-[#CC5833] text-white text-[9px] font-extrabold flex items-center justify-center">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
      </nav>

      {/* MODALE TICKET CUISINE & CLIENT IMPRIMABLE */}
      <TicketModal
        order={activeTicket}
        restaurant={currentRestaurant}
        onClose={() => setActiveTicketId(null)}
        onAdvanceStatus={(ord) => {
          const meta = getStatusMeta(ord.status);
          if (!meta.nextStatus) return;
          updateOrderStatus(ord.id, meta.nextStatus);
          showToast(`${ord.orderNumber} → ${getStatusMeta(meta.nextStatus).label}`);
        }}
        onOpenTracking={(tok) => {
          setActiveTicketId(null);
          navigateHash(`/t/${encodeURIComponent(tok)}`);
        }}
      />

      {toastMessage && <ToastBanner message={toastMessage} />}
    </div>
  );
};

const ToastBanner: React.FC<{ message: string }> = ({ message }) => (
  <div
    role="status"
    aria-live="polite"
    className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] lg:bottom-6 left-1/2 -translate-x-1/2 z-50 max-w-[calc(100vw-1.5rem)] px-4 py-2.5 rounded-2xl sm:rounded-full bg-[#18181B] text-white text-xs font-bold shadow-2xl text-center break-words"
  >
    {message}
  </div>
);

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }

  handleRepair = () => {
    try {
      localStorage.removeItem('foodi_saas_db_v1');
    } catch {
      // ignore
    }
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center p-6 bg-[#F4F2EB]">
          <div className="max-w-md w-full bg-white rounded-3xl p-7 shadow-xl text-center space-y-4 border border-black/10">
            <div className="text-3xl">🍲</div>
            <h1 className="text-lg font-extrabold text-[#18181B]">
              Mise à jour de vos données locales requise
            </h1>
            <p className="text-xs text-[#5B645E]">
              Une ancienne version des données locales a été détectée après l&apos;ajout du module
              Livraison &amp; GPS. Cliquez ci-dessous pour réinitialiser proprement l&apos;affichage.
            </p>
            <button
              type="button"
              onClick={this.handleRepair}
              className="w-full py-3 rounded-full bg-[#CC5833] text-white text-xs font-extrabold shadow-md"
            >
              Actualiser Foodi App maintenant
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  return (
    <AppErrorBoundary>
      <FoodiProvider>
        <FoodiRouterApp />
      </FoodiProvider>
    </AppErrorBoundary>
  );
}
