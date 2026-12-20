import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Copy,
  Gift,
  Megaphone,
  MessageCircle,
  PauseCircle,
  PlayCircle,
  Plus,
  Send,
  Sparkles,
  Tag,
  Trash2,
  Users,
  X
} from 'lucide-react';
import { useFoodi } from '../context/FoodiContext';
import {
  formatFcfa,
  formatRelativeTime,
  formatShortFcfa,
  getCustomerLoyaltyTier,
  getPaymentLabel,
  LOYALTY_REWARD_THRESHOLD,
  sanitizePhone
} from '../lib/format';
import type { Customer, PromoCode, PromoDiscountType } from '../types/foodi';

type HubTab = 'clients' | 'promos' | 'relance';
type CustomerSegment = 'all' | 'vip' | 'reward_ready' | 'inactive_7d';
type RelanceTemplateId = 'midi' | 'promo' | 'vip' | 'comeback';

function getCustomerPoints(c: Customer): number {
  return typeof c.loyaltyPoints === 'number'
    ? c.loyaltyPoints
    : Math.max(0, Math.floor(c.totalSpentFcfa / 500));
}

function isInactive7Days(lastOrderAt: string): boolean {
  const ts = new Date(lastOrderAt).getTime();
  if (Number.isNaN(ts)) return false;
  return Date.now() - ts >= 7 * 86400_000;
}

function buildPublicMenuUrl(slug: string): string {
  if (typeof window === 'undefined') return `/#/m/${encodeURIComponent(slug)}`;
  const isLocal = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
  const lan = typeof __FOODI_LAN_ORIGIN__ !== 'undefined' ? __FOODI_LAN_ORIGIN__ : '';
  const origin = isLocal && lan ? lan : window.location.origin;
  return `${origin}/#/m/${encodeURIComponent(slug)}`;
}

function formatPromoBadge(promo: PromoCode): string {
  return promo.discountType === 'percent'
    ? `-${promo.discountValue}%`
    : `-${formatShortFcfa(promo.discountValue)}`;
}

export const CustomersView: React.FC<{ searchQuery: string }> = ({ searchQuery }) => {
  const {
    currentRestaurant,
    customers,
    promoCodes,
    addPromoCode,
    togglePromoCode,
    deletePromoCode,
    redeemCustomerLoyalty,
    markCustomerRelanced,
    deleteCustomer,
    showToast
  } = useFoodi();

  const [hubTab, setHubTab] = useState<HubTab>('clients');
  const [segment, setSegment] = useState<CustomerSegment>('all');
  const [customerToDelete, setCustomerToDelete] = useState<Customer | null>(null);
  const [redeemingId, setRedeemingId] = useState<string | null>(null);

  // Formulaire Nouveau Code Promo
  const [promoCodeInput, setPromoCodeInput] = useState('');
  const [promoLabel, setPromoLabel] = useState('');
  const [promoType, setPromoType] = useState<PromoDiscountType>('percent');
  const [promoValue, setPromoValue] = useState('10');
  const [promoMinOrder, setPromoMinOrder] = useState('0');
  const [promoMaxUses, setPromoMaxUses] = useState('');
  const [promoExpires, setPromoExpires] = useState('');
  const [promoError, setPromoError] = useState<string | null>(null);

  // Campagne Relance WhatsApp
  const [relanceSegment, setRelanceSegment] = useState<CustomerSegment>('all');
  const [relanceTemplate, setRelanceTemplate] = useState<RelanceTemplateId>('midi');
  const [selectedPromoId, setSelectedPromoId] = useState<string>('');
  const [customRelanceText, setCustomRelanceText] = useState<string>('');

  const activePromos = useMemo(() => promoCodes.filter((p) => p.isActive), [promoCodes]);

  const effectivePromo = useMemo(
    () => activePromos.find((p) => p.id === selectedPromoId) ?? activePromos[0] ?? null,
    [activePromos, selectedPromoId]
  );

  const stats = useMemo(() => {
    let vipCount = 0;
    let totalPoints = 0;
    let rewardReadyCount = 0;
    let inactiveCount = 0;

    for (const c of customers) {
      const tier = getCustomerLoyaltyTier(c.ordersCount, c.totalSpentFcfa);
      if (tier.id === 'vip') vipCount += 1;
      const pts = getCustomerPoints(c);
      totalPoints += pts;
      if (pts >= LOYALTY_REWARD_THRESHOLD) rewardReadyCount += 1;
      if (isInactive7Days(c.lastOrderAt)) inactiveCount += 1;
    }

    return { vipCount, totalPoints, rewardReadyCount, inactiveCount };
  }, [customers]);

  if (!currentRestaurant) return null;

  const menuLink = buildPublicMenuUrl(currentRestaurant.slug);
  const q = searchQuery.trim().toLowerCase();

  const filterBySegment = (list: Customer[], seg: CustomerSegment) =>
    list.filter((c) => {
      if (seg === 'vip') {
        return getCustomerLoyaltyTier(c.ordersCount, c.totalSpentFcfa).id === 'vip';
      }
      if (seg === 'reward_ready') {
        return getCustomerPoints(c) >= LOYALTY_REWARD_THRESHOLD;
      }
      if (seg === 'inactive_7d') {
        return isInactive7Days(c.lastOrderAt);
      }
      return true;
    });

  const filteredClients = filterBySegment(
    customers.filter(
      (c) =>
        !q ||
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.neighborhood.toLowerCase().includes(q)
    ),
    segment
  );

  const relanceTargets = filterBySegment(
    customers.filter((c) => Boolean(c.phone && c.phone.trim().length >= 6)),
    relanceSegment
  );

  const buildRelanceMessage = (customer: Customer): string => {
    const firstName = customer.name.split(/\s+/)[0] || customer.name;
    const pts = getCustomerPoints(customer);
    const promoSnippet = effectivePromo
      ? `${effectivePromo.code} (${formatPromoBadge(effectivePromo)})`
      : 'BIENVENUE';

    if (customRelanceText.trim()) {
      return customRelanceText
        .replace(/\{PRENOM\}/gi, firstName)
        .replace(/\{RESTAURANT\}/gi, currentRestaurant.name)
        .replace(/\{CODE\}/gi, promoSnippet)
        .replace(/\{POINTS\}/gi, String(pts))
        .replace(/\{LIEN\}/gi, menuLink);
    }

    if (relanceTemplate === 'promo') {
      return `Bonjour ${firstName} ! 🎟️ Profitez de notre offre spéciale chez *${currentRestaurant.name}* avec le code *${promoSnippet}* sur votre prochaine commande ! Commandez en 15s ici : ${menuLink}`;
    }
    if (relanceTemplate === 'vip') {
      return `Bonjour ${firstName} 👑 ! Merci pour votre fidélité chez *${currentRestaurant.name}* (vous cumulez déjà *${pts} points fidélité* 🎁). Commandez votre plat préféré aujourd'hui : ${menuLink}`;
    }
    if (relanceTemplate === 'comeback') {
      return `Bonjour ${firstName} 👋 ! Cela fait quelques jours qu'on ne vous a pas vu chez *${currentRestaurant.name}*. Nos plats du jour sont chauds et prêts ! Commandez ici : ${menuLink}`;
    }
    return `Bonjour ${firstName} 🍛 ! Nos plats du jour sont prêts chez *${currentRestaurant.name}* (paiement Wave & Orange Money 0% frais). Commandez directement ici : ${menuLink}`;
  };

  const handleConfirmDelete = () => {
    if (!customerToDelete) return;
    deleteCustomer(customerToDelete.id);
    setCustomerToDelete(null);
  };

  const handleRedeem = async (c: Customer) => {
    if (redeemingId) return;
    setRedeemingId(c.id);
    try {
      await redeemCustomerLoyalty(c.id, LOYALTY_REWARD_THRESHOLD);
    } finally {
      setRedeemingId(null);
    }
  };

  const handleCreatePromo = (e: React.FormEvent) => {
    e.preventDefault();
    setPromoError(null);
    const res = addPromoCode({
      code: promoCodeInput,
      label: promoLabel,
      discountType: promoType,
      discountValue: parseInt(promoValue, 10) || 10,
      minOrderFcfa: parseInt(promoMinOrder, 10) || 0,
      maxUses: promoMaxUses.trim() ? parseInt(promoMaxUses, 10) : null,
      expiresAt: promoExpires || null
    });
    if (!res.ok) {
      setPromoError(res.error ?? 'Impossible de créer ce code promo.');
      return;
    }
    setPromoCodeInput('');
    setPromoLabel('');
    setPromoValue(promoType === 'percent' ? '10' : '500');
    setPromoMinOrder('0');
    setPromoMaxUses('');
    setPromoExpires('');
  };

  const copyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      showToast(`✓ Code « ${code} » copié !`);
    } catch {
      showToast(code);
    }
  };

  return (
    <div className="space-y-4">
      {/* EN-TÊTE + ONGLETS HUB FIDÉLITÉ / PROMOS / RELANCE */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold">
            Fidélité Clients, Codes Promo &amp; Relance WhatsApp
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">
            1 point par 500 FCFA dépensés • Récompense dès {LOYALTY_REWARD_THRESHOLD} pts • Base 100 % propriété de{' '}
            <strong>{currentRestaurant.name}</strong>.
          </p>
        </div>

        <div className="w-full sm:w-auto grid grid-cols-3 sm:inline-flex p-1 rounded-2xl sm:rounded-full foodi-card gap-1">
          {[
            {
              id: 'clients',
              label: `Clients (${customers.length})`,
              icon: <Users className="w-3.5 h-3.5 shrink-0" />
            },
            {
              id: 'promos',
              label: `Promos (${activePromos.length})`,
              icon: <Tag className="w-3.5 h-3.5 shrink-0" />
            },
            {
              id: 'relance',
              label: 'Relance WA',
              icon: <Megaphone className="w-3.5 h-3.5 shrink-0" />
            }
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setHubTab(t.id as HubTab)}
              className={`min-h-[38px] px-2.5 sm:px-3.5 py-1.5 rounded-xl sm:rounded-full text-[11px] sm:text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition ${
                hubTab === t.id ? 'btn-brand shadow-sm' : 'text-[var(--text-secondary)]'
              }`}
            >
              {t.icon}
              <span className="truncate">{t.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* KPI FIDÉLITÉ */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
        <div className="foodi-card rounded-2xl p-3 sm:p-4">
          <div className="text-[10.5px] sm:text-[11px] font-bold text-[var(--text-muted)]">
            Base Clients WhatsApp
          </div>
          <div className="text-xl sm:text-2xl font-extrabold tabular-nums mt-0.5">
            {customers.length}
          </div>
          <div className="text-[10px] text-[var(--text-secondary)] mt-0.5">
            100 % synchronisés Cloud
          </div>
        </div>

        <div className="foodi-card rounded-2xl p-3 sm:p-4">
          <div className="text-[10.5px] sm:text-[11px] font-bold text-[var(--text-muted)]">
            👑 Clients VIP Or
          </div>
          <div className="text-xl sm:text-2xl font-extrabold tabular-nums text-amber-700 mt-0.5">
            {stats.vipCount}
          </div>
          <div className="text-[10px] text-[var(--text-secondary)] mt-0.5">
            5+ cmd ou ≥ 25 000 F
          </div>
        </div>

        <div className="foodi-card rounded-2xl p-3 sm:p-4">
          <div className="text-[10.5px] sm:text-[11px] font-bold text-[var(--text-muted)]">
            🎁 Récompenses prêtes
          </div>
          <div className="text-xl sm:text-2xl font-extrabold tabular-nums text-emerald-700 mt-0.5">
            {stats.rewardReadyCount}
          </div>
          <div className="text-[10px] text-emerald-700 font-semibold mt-0.5">
            ≥ {LOYALTY_REWARD_THRESHOLD} points cumulés
          </div>
        </div>

        <div className="foodi-card rounded-2xl p-3 sm:p-4">
          <div className="text-[10.5px] sm:text-[11px] font-bold text-[var(--text-muted)]">
            🎟️ Codes Promo actifs
          </div>
          <div className="text-xl sm:text-2xl font-extrabold tabular-nums text-[var(--brand-accent)] mt-0.5">
            {activePromos.length}
          </div>
          <div className="text-[10px] text-[var(--text-secondary)] mt-0.5">
            {stats.totalPoints.toLocaleString('fr-FR')} pts fidélité actifs
          </div>
        </div>
      </div>

      {/* ====================================================================
          ONGLET 1 : CLIENTS & FIDÉLITÉ
         ==================================================================== */}
      {hubTab === 'clients' && (
        <div className="foodi-card rounded-[22px] p-4 sm:p-5 space-y-4 overflow-hidden">
          <div className="flex overflow-x-auto no-scrollbar sm:flex-wrap items-center gap-2 pb-1 sm:pb-0">
            {[
              { id: 'all', label: `Tous (${customers.length})` },
              { id: 'vip', label: `👑 VIP (${stats.vipCount})` },
              { id: 'reward_ready', label: `🎁 Récompense prête (${stats.rewardReadyCount})` },
              { id: 'inactive_7d', label: `⏰ À relancer +7j (${stats.inactiveCount})` }
            ].map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setSegment(s.id as CustomerSegment)}
                className={`shrink-0 whitespace-nowrap min-h-[36px] px-3 py-1.5 rounded-full text-xs font-bold border transition ${
                  segment === s.id
                    ? 'btn-brand border-transparent'
                    : 'foodi-soft border-[var(--app-border)] text-[var(--text-secondary)]'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>

          {filteredClients.length === 0 ? (
            <div className="text-xs text-[var(--text-muted)] text-center py-10">
              Aucun client dans ce segment pour l&apos;instant.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {filteredClients.map((c) => {
                const tier = getCustomerLoyaltyTier(c.ordersCount, c.totalSpentFcfa);
                const pts = getCustomerPoints(c);
                const progressPct = Math.min(100, Math.round((pts / LOYALTY_REWARD_THRESHOLD) * 100));
                const canRedeem = pts >= LOYALTY_REWARD_THRESHOLD;
                const waUrl = `https://wa.me/${sanitizePhone(c.phone)}?text=${encodeURIComponent(
                  buildRelanceMessage(c)
                )}`;

                return (
                  <article
                    key={c.id}
                    className="rounded-2xl p-3.5 bg-[var(--app-surface-soft)]/80 border border-[var(--app-border)] space-y-2.5 flex flex-col justify-between"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-xs sm:text-sm font-extrabold break-words">
                              {c.name}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${tier.badgeClass}`}
                            >
                              {tier.emoji} {tier.label}
                            </span>
                          </div>
                          <div className="text-[11px] text-[var(--text-muted)] break-all mt-0.5">
                            {c.phone} • 📍 {c.neighborhood || 'Zone non précisée'}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="text-xs sm:text-sm font-extrabold tabular-nums text-[var(--brand-primary)]">
                            {formatFcfa(c.totalSpentFcfa)}
                          </div>
                          <div className="text-[10px] text-[var(--text-muted)]">
                            {c.ordersCount} cmd • {formatRelativeTime(c.lastOrderAt)}
                          </div>
                        </div>
                      </div>

                      {/* Barre de progression Fidélité */}
                      <div className="rounded-xl bg-white border border-[var(--app-border)] p-2.5 space-y-1.5">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-extrabold text-[var(--text-primary)] inline-flex items-center gap-1">
                            <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                            <span>{pts} pts fidélité</span>
                          </span>
                          <span className="text-[10.5px] font-bold text-[var(--text-muted)]">
                            {canRedeem
                              ? '🎁 Récompense débloquée !'
                              : `Encore ${LOYALTY_REWARD_THRESHOLD - pts} pts`}
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-black/5 overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-300"
                            style={{
                              width: `${progressPct}%`,
                              backgroundColor: canRedeem ? '#16A34A' : 'var(--brand-accent)'
                            }}
                          />
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-[var(--text-muted)]">
                          <span>Paiement favori : {getPaymentLabel(c.preferredPayment)}</span>
                          {(c.loyaltyRewardsClaimed ?? 0) > 0 && (
                            <span className="font-bold text-emerald-700">
                              🎁 {c.loyaltyRewardsClaimed} cadeau(x) déjà offert(s)
                            </span>
                          )}
                          {c.lastRelanceAt && (
                            <span className="font-semibold text-sky-700">
                              Relancé {formatRelativeTime(c.lastRelanceAt)}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--app-border)]">
                      {canRedeem ? (
                        <button
                          type="button"
                          disabled={redeemingId === c.id}
                          onClick={() => void handleRedeem(c)}
                          className="min-h-[36px] px-3 py-1.5 rounded-full btn-accent text-[11px] font-extrabold inline-flex items-center gap-1 disabled:opacity-60"
                        >
                          <Gift className="w-3.5 h-3.5" />
                          <span>Offrir cadeau (-{LOYALTY_REWARD_THRESHOLD} pts)</span>
                        </button>
                      ) : (
                        <span className="text-[10.5px] text-[var(--text-muted)] font-semibold">
                          1 pt / 500 F dépensés
                        </span>
                      )}

                      <div className="flex items-center gap-1.5 ml-auto">
                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => markCustomerRelanced(c.id)}
                          className="min-h-[36px] inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#16A34A] text-white font-bold text-[11px] hover:bg-[#15803D] transition"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>Relancer</span>
                        </a>
                        <button
                          type="button"
                          onClick={() => setCustomerToDelete(c)}
                          className="min-h-[36px] inline-flex items-center justify-center px-2.5 py-1.5 rounded-full bg-red-50 text-red-600 border border-red-200 font-bold text-[11px] hover:bg-red-600 hover:text-white hover:border-red-600 transition"
                          title={`Supprimer la fiche de ${c.name}`}
                          aria-label={`Supprimer ${c.name}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ====================================================================
          ONGLET 2 : CODES PROMO
         ==================================================================== */}
      {hubTab === 'promos' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* FORMULAIRE CRÉATION CODE PROMO */}
          <form
            onSubmit={handleCreatePromo}
            className="lg:col-span-5 foodi-card rounded-[22px] p-4 sm:p-5 space-y-3.5"
          >
            <div className="flex items-center gap-2">
              <Tag className="w-4 h-4 text-[var(--brand-accent)]" />
              <h3 className="text-sm font-extrabold">Créer un code promo</h3>
            </div>
            <p className="text-[11px] text-[var(--text-secondary)]">
              Utilisable immédiatement sur votre Menu Client QR et en Caisse POS (vérifié côté serveur).
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-bold text-[var(--text-secondary)] mb-1">
                  Code (ex: BIENVENUE) *
                </label>
                <input
                  required
                  value={promoCodeInput}
                  onChange={(e) =>
                    setPromoCodeInput(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ''))
                  }
                  placeholder="BIENVENUE10"
                  maxLength={24}
                  className="w-full px-3 py-2.5 rounded-xl border border-[var(--app-border-strong)] text-xs font-mono font-extrabold uppercase"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[var(--text-secondary)] mb-1">
                  Libellé court
                </label>
                <input
                  value={promoLabel}
                  onChange={(e) => setPromoLabel(e.target.value)}
                  placeholder="Offre de bienvenue"
                  className="w-full px-3 py-2.5 rounded-xl border border-[var(--app-border-strong)] text-xs font-semibold"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-bold text-[var(--text-secondary)] mb-1">
                  Type de remise
                </label>
                <select
                  value={promoType}
                  onChange={(e) => {
                    const next = e.target.value as PromoDiscountType;
                    setPromoType(next);
                    setPromoValue(next === 'percent' ? '10' : '500');
                  }}
                  className="w-full px-3 py-2.5 rounded-xl border border-[var(--app-border-strong)] bg-white text-xs font-bold"
                >
                  <option value="percent">Pourcentage (%)</option>
                  <option value="fixed_fcfa">Montant fixe (FCFA)</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[var(--text-secondary)] mb-1">
                  Valeur ({promoType === 'percent' ? '%' : 'FCFA'}) *
                </label>
                <input
                  required
                  type="number"
                  min={1}
                  max={promoType === 'percent' ? 90 : 200000}
                  value={promoValue}
                  onChange={(e) => setPromoValue(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-[var(--app-border-strong)] text-xs font-extrabold tabular-nums"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label className="block text-[11px] font-bold text-[var(--text-secondary)] mb-1">
                  Minimum (FCFA)
                </label>
                <input
                  type="number"
                  min={0}
                  step={500}
                  value={promoMinOrder}
                  onChange={(e) => setPromoMinOrder(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[var(--app-border-strong)] text-xs font-bold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[var(--text-secondary)] mb-1">
                  Limite (optionnel)
                </label>
                <input
                  type="number"
                  min={1}
                  value={promoMaxUses}
                  onChange={(e) => setPromoMaxUses(e.target.value)}
                  placeholder="Illimité"
                  className="w-full px-3 py-2 rounded-xl border border-[var(--app-border-strong)] text-xs font-bold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[var(--text-secondary)] mb-1">
                  Expiration
                </label>
                <input
                  type="date"
                  value={promoExpires}
                  onChange={(e) => setPromoExpires(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[var(--app-border-strong)] text-xs font-bold"
                />
              </div>
            </div>

            {promoError && <p className="text-xs font-bold text-red-600">{promoError}</p>}

            <button
              type="submit"
              className="w-full min-h-[44px] py-2.5 rounded-full btn-accent text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shadow-md"
            >
              <Plus className="w-4 h-4" />
              <span>Créer et activer le code promo</span>
            </button>
          </form>

          {/* LISTE DES CODES PROMO */}
          <div className="lg:col-span-7 foodi-card rounded-[22px] p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-extrabold">Vos Codes Promo ({promoCodes.length})</h3>
              <span className="text-[11px] text-[var(--text-muted)] font-semibold">
                {activePromos.length} actif(s)
              </span>
            </div>

            {promoCodes.length === 0 ? (
              <div className="rounded-2xl foodi-soft border border-dashed border-[var(--app-border-strong)] p-7 text-center text-xs text-[var(--text-muted)]">
                Aucun code promo créé pour le moment. Créez par exemple <strong>BIENVENUE10</strong> (-10%) pour booster vos commandes WhatsApp !
              </div>
            ) : (
              <div className="space-y-2.5">
                {promoCodes.map((promo) => {
                  const shareMsg = `🎟️ Offre spéciale chez *${currentRestaurant.name}* !\nUtilisez le code *${promo.code}* pour profiter de *${formatPromoBadge(promo)}*${
                    promo.minOrderFcfa > 0 ? ` (dès ${formatShortFcfa(promo.minOrderFcfa)})` : ''
                  } sur votre commande.\n👉 Commandez ici : ${menuLink}`;
                  const waShareUrl = `https://wa.me/?text=${encodeURIComponent(shareMsg)}`;

                  return (
                    <div
                      key={promo.id}
                      className={`rounded-2xl p-3.5 border space-y-2.5 transition ${
                        promo.isActive
                          ? 'foodi-soft border-[var(--app-border)]'
                          : 'bg-gray-50 border-gray-200 opacity-75'
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-sm font-extrabold px-2.5 py-0.5 rounded-lg bg-white border border-[var(--app-border-strong)]">
                              {promo.code}
                            </span>
                            <span className="px-2.5 py-0.5 rounded-full bg-[var(--brand-accent-soft)] text-[var(--brand-accent)] text-xs font-extrabold">
                              {formatPromoBadge(promo)}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                                promo.isActive
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-gray-200 text-gray-700'
                              }`}
                            >
                              {promo.isActive ? '● Actif' : '⏸ Pause'}
                            </span>
                          </div>
                          <div className="text-[11px] text-[var(--text-secondary)] mt-1">
                            {promo.label || 'Remise restaurant'}
                            {promo.minOrderFcfa > 0
                              ? ` • Min. ${formatShortFcfa(promo.minOrderFcfa)}`
                              : ''}
                            {' • '}
                            <strong>{promo.usesCount}</strong>
                            {promo.maxUses ? ` / ${promo.maxUses}` : ''} utilisation(s)
                            {promo.expiresAt
                              ? ` • Exp. ${new Date(promo.expiresAt).toLocaleDateString('fr-FR')}`
                              : ''}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-1.5 border-t border-[var(--app-border)]">
                        <button
                          type="button"
                          onClick={() => void copyCode(promo.code)}
                          className="min-h-[34px] px-3 py-1 rounded-full bg-white border border-[var(--app-border-strong)] text-[11px] font-bold inline-flex items-center gap-1"
                        >
                          <Copy className="w-3 h-3" />
                          <span>Copier</span>
                        </button>
                        <a
                          href={waShareUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="min-h-[34px] px-3 py-1 rounded-full bg-[#16A34A] text-white text-[11px] font-bold inline-flex items-center gap-1 hover:bg-[#15803D]"
                        >
                          <MessageCircle className="w-3 h-3" />
                          <span>Partager WA</span>
                        </a>
                        <button
                          type="button"
                          onClick={() => togglePromoCode(promo.id)}
                          className="min-h-[34px] px-3 py-1 rounded-full bg-white border border-[var(--app-border-strong)] text-[11px] font-bold inline-flex items-center gap-1"
                        >
                          {promo.isActive ? (
                            <>
                              <PauseCircle className="w-3.5 h-3.5 text-amber-600" />
                              <span>Pause</span>
                            </>
                          ) : (
                            <>
                              <PlayCircle className="w-3.5 h-3.5 text-emerald-600" />
                              <span>Activer</span>
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => deletePromoCode(promo.id)}
                          className="ml-auto min-h-[34px] px-2.5 py-1 rounded-full bg-red-50 text-red-600 border border-red-200 text-[11px] font-bold inline-flex items-center gap-1 hover:bg-red-600 hover:text-white transition"
                          aria-label={`Supprimer ${promo.code}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ====================================================================
          ONGLET 3 : CAMPAGNES DE RELANCE WHATSAPP (1-CLIC)
         ==================================================================== */}
      {hubTab === 'relance' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* CONFIGURATION DU MESSAGE DE RELANCE */}
          <div className="lg:col-span-5 foodi-card rounded-[22px] p-4 sm:p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Megaphone className="w-4 h-4 text-[var(--brand-accent)]" />
              <h3 className="text-sm font-extrabold">Préparer votre relance WhatsApp</h3>
            </div>

            <div className="space-y-1.5">
              <label className="block text-[11px] font-bold text-[var(--text-secondary)]">
                1. Choisissez un modèle prêt à l&apos;emploi
              </label>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { id: 'midi', label: '🍛 Plat du jour' },
                  { id: 'promo', label: '🎟️ Code Promo' },
                  { id: 'vip', label: '👑 Merci VIP' },
                  { id: 'comeback', label: '👋 Inactifs +7j' }
                ].map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => {
                      setRelanceTemplate(tpl.id as RelanceTemplateId);
                      setCustomRelanceText('');
                    }}
                    className={`min-h-[40px] px-3 py-2 rounded-xl text-xs font-extrabold border transition ${
                      relanceTemplate === tpl.id && !customRelanceText
                        ? 'btn-brand border-transparent'
                        : 'foodi-soft border-[var(--app-border-strong)]'
                    }`}
                  >
                    {tpl.label}
                  </button>
                ))}
              </div>
            </div>

            {activePromos.length > 0 && (
              <div>
                <label className="block text-[11px] font-bold text-[var(--text-secondary)] mb-1">
                  Code promo à inclure dans le message
                </label>
                <select
                  value={effectivePromo?.id ?? ''}
                  onChange={(e) => setSelectedPromoId(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-[var(--app-border-strong)] bg-white text-xs font-bold"
                >
                  {activePromos.map((p) => (
                    <option key={p.id} value={p.id}>
                      🎟️ {p.code} ({formatPromoBadge(p)}) — {p.label}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="block text-[11px] font-bold text-[var(--text-secondary)] mb-1">
                2. Cibler un segment clients
              </label>
              <select
                value={relanceSegment}
                onChange={(e) => setRelanceSegment(e.target.value as CustomerSegment)}
                className="w-full px-3 py-2.5 rounded-xl border border-[var(--app-border-strong)] bg-white text-xs font-bold"
              >
                <option value="all">Tous les clients avec WhatsApp ({customers.length})</option>
                <option value="vip">👑 Clients VIP Or uniquement ({stats.vipCount})</option>
                <option value="reward_ready">
                  🎁 Clients avec récompense prête ({stats.rewardReadyCount})
                </option>
                <option value="inactive_7d">
                  ⏰ Clients inactifs depuis +7 jours ({stats.inactiveCount})
                </option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[var(--text-secondary)] mb-1">
                3. Message personnalisé (optionnel)
              </label>
              <textarea
                rows={3}
                value={customRelanceText}
                onChange={(e) => setCustomRelanceText(e.target.value)}
                placeholder="Variables disponibles : {PRENOM}, {RESTAURANT}, {CODE}, {POINTS}, {LIEN}"
                className="w-full px-3 py-2 rounded-xl border border-[var(--app-border-strong)] text-xs outline-none focus:border-[var(--brand-accent)]"
              />
            </div>

            <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-3 space-y-1">
              <div className="text-[10.5px] font-extrabold text-emerald-800 uppercase">
                Aperçu du message WhatsApp
              </div>
              <p className="text-xs text-emerald-950 whitespace-pre-wrap leading-relaxed">
                {buildRelanceMessage(
                  relanceTargets[0] ?? {
                    id: 'preview',
                    restaurantId: currentRestaurant.id,
                    name: 'Aminata',
                    phone: '',
                    neighborhood: currentRestaurant.city,
                    ordersCount: 5,
                    totalSpentFcfa: 25000,
                    preferredPayment: 'wave',
                    loyaltyPoints: 50,
                    lastOrderAt: new Date().toISOString()
                  }
                )}
              </p>
            </div>
          </div>

          {/* LISTE D'ENVOI 1-CLIC */}
          <div className="lg:col-span-7 foodi-card rounded-[22px] p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-extrabold">
                Destinataires prêts à relancer ({relanceTargets.length})
              </h3>
              <span className="text-[11px] text-[var(--text-muted)]">
                Chaque clic ouvre WhatsApp pré-rempli &amp; horodate la relance.
              </span>
            </div>

            {relanceTargets.length === 0 ? (
              <div className="rounded-2xl foodi-soft border border-dashed border-[var(--app-border-strong)] p-8 text-center text-xs text-[var(--text-muted)]">
                Aucun client avec numéro WhatsApp dans ce segment.
              </div>
            ) : (
              <div className="space-y-2">
                {relanceTargets.map((c) => {
                  const tier = getCustomerLoyaltyTier(c.ordersCount, c.totalSpentFcfa);
                  const pts = getCustomerPoints(c);
                  const waUrl = `https://wa.me/${sanitizePhone(c.phone)}?text=${encodeURIComponent(
                    buildRelanceMessage(c)
                  )}`;

                  return (
                    <div
                      key={c.id}
                      className="rounded-2xl foodi-soft border border-[var(--app-border)] p-3 flex flex-wrap items-center justify-between gap-2.5"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-extrabold truncate">{c.name}</span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[9.5px] font-extrabold ${tier.badgeClass}`}
                          >
                            {tier.emoji} {tier.label}
                          </span>
                          <span className="text-[10px] font-bold text-amber-700">{pts} pts</span>
                        </div>
                        <div className="text-[11px] text-[var(--text-muted)] truncate mt-0.5">
                          {c.phone} • Dernière cmd {formatRelativeTime(c.lastOrderAt)}
                          {c.lastRelanceAt
                            ? ` • ✓ Relancé ${formatRelativeTime(c.lastRelanceAt)}`
                            : ''}
                        </div>
                      </div>

                      <a
                        href={waUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => {
                          markCustomerRelanced(c.id);
                          showToast(`💬 Relance WhatsApp ouverte pour ${c.name}`);
                        }}
                        className="min-h-[38px] px-3.5 py-2 rounded-full bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-extrabold inline-flex items-center gap-1.5 shrink-0 transition"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>Envoyer</span>
                      </a>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modale de confirmation de suppression client */}
      {customerToDelete && (
        <div
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setCustomerToDelete(null)}
        >
          <div
            className="w-full max-w-md bg-white rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 pb-safe shadow-2xl border border-[var(--app-border)] space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-red-100 text-red-600 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-[var(--text-primary)]">
                    Supprimer cette fiche client ?
                  </h3>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Cette action retire le client de votre carnet WhatsApp.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCustomerToDelete(null)}
                className="w-8 h-8 rounded-full foodi-soft flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                aria-label="Fermer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-2xl foodi-soft border border-[var(--app-border)] p-3.5 text-xs space-y-1">
              <div className="font-extrabold text-[var(--text-primary)]">
                {customerToDelete.name}
              </div>
              <div className="text-[var(--text-secondary)]">
                {customerToDelete.phone} • {customerToDelete.neighborhood || 'Zone non précisée'}
              </div>
              <div className="text-[11px] text-[var(--text-muted)]">
                {customerToDelete.ordersCount} commande(s) • Total{' '}
                <strong className="text-[var(--text-primary)]">
                  {formatFcfa(customerToDelete.totalSpentFcfa)}
                </strong>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setCustomerToDelete(null)}
                className="min-h-[40px] px-4 py-2 rounded-full foodi-soft text-xs font-bold text-[var(--text-secondary)] hover:bg-black/5 transition"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="min-h-[40px] px-4 py-2 rounded-full bg-red-600 text-white text-xs font-extrabold hover:bg-red-700 inline-flex items-center gap-1.5 transition"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Supprimer la fiche</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
