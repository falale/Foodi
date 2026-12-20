import React, { useEffect, useState } from 'react';
import { Check, Database, Sparkles, Wifi, WifiOff } from 'lucide-react';
import { useFoodi } from '../context/FoodiContext';
import { TeamManagementSection } from './TeamManagementSection';
import { FOODI_PLANS } from '../lib/seedData';
import { formatFcfa, getTrialDaysLeft, OFFICIAL_FOODI_WHATSAPP } from '../lib/format';
import type { BillingCycle } from '../types/foodi';

export const SettingsBillingView: React.FC = () => {
  const {
    currentRestaurant,
    currentSubscription,
    updateRestaurantSettings,
    setThemeMode,
    selectPlan,
    isOnline,
    simulatedOffline,
    toggleSimulatedOffline,
    isCloudSession,
    supabaseReady
  } = useFoodi();

  const [name, setName] = useState(currentRestaurant?.name ?? '');
  const [city, setCity] = useState(currentRestaurant?.city ?? '');
  const [whatsappPhone, setWhatsappPhone] = useState(currentRestaurant?.whatsappPhone ?? '');
  const [waveMerchantPhone, setWaveMerchantPhone] = useState(
    currentRestaurant?.waveMerchantPhone ?? ''
  );
  const [omMerchantPhone, setOmMerchantPhone] = useState(currentRestaurant?.omMerchantPhone ?? '');
  const [riderPin, setRiderPin] = useState(currentRestaurant?.riderPin ?? '2026');
  const [billingCycle, setBillingCycle] = useState<BillingCycle>(
    currentSubscription?.billingCycle ?? 'monthly'
  );

  useEffect(() => {
    if (!currentRestaurant) return;
    setName(currentRestaurant.name);
    setCity(currentRestaurant.city);
    setWhatsappPhone(currentRestaurant.whatsappPhone);
    setWaveMerchantPhone(currentRestaurant.waveMerchantPhone);
    setOmMerchantPhone(currentRestaurant.omMerchantPhone);
    setRiderPin(currentRestaurant.riderPin ?? '2026');
  }, [currentRestaurant?.id]);

  if (!currentRestaurant) return null;
  const trialDaysLeft = getTrialDaysLeft(currentSubscription);

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPin = riderPin.replace(/\s+/g, '').slice(0, 12);
    updateRestaurantSettings({
      name,
      city,
      whatsappPhone,
      waveMerchantPhone,
      omMerchantPhone,
      riderPin: cleanPin.length >= 4 ? cleanPin : '2026'
    });
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* PROFIL DU RESTAURANT */}
        <form onSubmit={handleSaveProfile} className="foodi-card rounded-[22px] p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-base font-extrabold">Profil &amp; Encaissements Mobile Money</h3>
            <button
              type="button"
              onClick={() => updateRestaurantSettings({ isOpen: !currentRestaurant.isOpen })}
              className={`min-h-[34px] px-3 py-1 rounded-full text-xs font-extrabold shrink-0 ${
                currentRestaurant.isOpen
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-red-100 text-red-700'
              }`}
            >
              {currentRestaurant.isOpen ? '● Restaurant Ouvert' : '✕ Fermé aux commandes'}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-[var(--text-secondary)] mb-1">
                Nom du restaurant
              </label>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[var(--app-border-strong)] text-sm"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[var(--text-secondary)] mb-1">
                Ville
              </label>
              <input
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[var(--app-border-strong)] text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-[var(--text-secondary)] mb-1">
              Numéro WhatsApp Commandes
            </label>
            <input
              value={whatsappPhone}
              onChange={(e) => setWhatsappPhone(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-[var(--app-border-strong)] text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-[var(--text-secondary)] mb-1">
                N° Marchand Wave (0%)
              </label>
              <input
                value={waveMerchantPhone}
                onChange={(e) => setWaveMerchantPhone(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[var(--app-border-strong)] text-sm"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[var(--text-secondary)] mb-1">
                N° Orange Money (0%)
              </label>
              <input
                value={omMerchantPhone}
                onChange={(e) => setOmMerchantPhone(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[var(--app-border-strong)] text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-[var(--text-secondary)] mb-1">
              Code PIN Portail Livreur (#/livreur/{currentRestaurant.slug})
            </label>
            <input
              value={riderPin}
              onChange={(e) => setRiderPin(e.target.value)}
              minLength={4}
              maxLength={12}
              placeholder="2026"
              className="w-full px-3 py-2 rounded-xl border border-[var(--app-border-strong)] text-sm font-mono tracking-widest"
            />
            <p className="text-[10.5px] text-[var(--text-muted)] mt-1">
              Communiquez ce code secret à votre brigade pour ouvrir l&apos;espace livreur Cloud en 4G.
            </p>
          </div>

          <button type="submit" className="w-full sm:w-auto min-h-[44px] btn-brand px-5 py-2.5 rounded-full text-xs font-extrabold">
            Enregistrer les informations
          </button>
        </form>

        {/* APPARENCE, MODE HORS-LIGNE & STATUT BACKEND */}
        <div className="foodi-card rounded-[22px] p-4 sm:p-5 space-y-5">
          <div>
            <h3 className="text-base font-extrabold mb-1">Direction Visuelle (Double Thème)</h3>
            <p className="text-xs text-[var(--text-secondary)] mb-3">
              Basculez instantanément entre la charte Foodi (cohérente avec la landing page) et la palette Dribbble.
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setThemeMode('foodi')}
                className={`p-3 rounded-2xl border text-xs font-extrabold transition ${
                  currentRestaurant.themeMode === 'foodi'
                    ? 'border-[#2E4036] bg-[#2E4036]/10 text-[#1C2822]'
                    : 'border-[var(--app-border-strong)]'
                }`}
              >
                🌿 Identité Foodi<br />
                <span className="text-[10px] font-medium opacity-75">Mousse &amp; Argile</span>
              </button>
              <button
                type="button"
                onClick={() => setThemeMode('dribbble')}
                className={`p-3 rounded-2xl border text-xs font-extrabold transition ${
                  currentRestaurant.themeMode === 'dribbble'
                    ? 'border-[#3F8E1E] bg-[#3F8E1E]/10 text-[#2E7D1B]'
                    : 'border-[var(--app-border-strong)]'
                }`}
              >
                🎨 Palette Dribbble<br />
                <span className="text-[10px] font-medium opacity-75">Vert frais &amp; Crème</span>
              </button>
            </div>
          </div>

          <div className="pt-4 border-t border-[var(--app-border)] space-y-2.5">
            <h4 className="text-sm font-extrabold">Résilience 2G / Mode Hors-Ligne PWA</h4>
            <div className="flex flex-wrap items-center justify-between gap-2.5 p-3 rounded-2xl foodi-soft">
              <div className="flex items-center gap-2 text-xs font-bold min-w-0">
                {isOnline ? (
                  <Wifi className="w-4 h-4 text-emerald-600 shrink-0" />
                ) : (
                  <WifiOff className="w-4 h-4 text-amber-600 shrink-0" />
                )}
                <span>{isOnline ? 'En ligne • Synchro instantanée' : 'Hors-ligne • File locale active'}</span>
              </div>
              <button
                type="button"
                onClick={toggleSimulatedOffline}
                className="w-full sm:w-auto min-h-[38px] px-3 py-1.5 rounded-full bg-white border border-[var(--app-border-strong)] text-[11px] font-bold shrink-0"
              >
                {simulatedOffline ? 'Rétablir réseau' : 'Tester coupure 2G'}
              </button>
            </div>

            <div className="flex items-center gap-2 p-3 rounded-2xl foodi-soft text-[11px] text-[var(--text-secondary)]">
              <Database className="w-4 h-4 shrink-0 text-[var(--brand-primary)]" />
              <span>
                Mode base de données :{' '}
                <strong>
                  {isCloudSession
                    ? '☁️ Compte Cloud Supabase actif (PostgreSQL + RLS + Realtime + Storage)'
                    : supabaseReady
                      ? '🧪 Compte Démo local (créez votre compte dans Inscription pour sauvegarder sur Supabase)'
                      : 'Mode Local Persistant Multi-Restaurants'}
                </strong>
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* SECTION GESTION D'ÉQUIPE & RÔLES (RBAC SUPABASE) */}
      <TeamManagementSection />

      {/* SECTION ABONNEMENT & ESSAI GRATUIT 14 JOURS */}
      <div className="foodi-card rounded-[24px] p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-100 text-amber-900 text-xs font-extrabold mb-2">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Essai gratuit Performance actif : {trialDaysLeft} jour(s) restant(s)</span>
            </div>
            <h3 className="text-lg font-extrabold">Votre Abonnement Foodi (0 % Commission)</h3>
          </div>

          <div className="inline-flex p-1 rounded-full foodi-soft border border-[var(--app-border)]">
            <button
              type="button"
              onClick={() => setBillingCycle('monthly')}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold ${
                billingCycle === 'monthly' ? 'btn-brand' : 'text-[var(--text-secondary)]'
              }`}
            >
              Mensuel
            </button>
            <button
              type="button"
              onClick={() => setBillingCycle('yearly')}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold ${
                billingCycle === 'yearly' ? 'btn-brand' : 'text-[var(--text-secondary)]'
              }`}
            >
              Annuel (-20%)
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 pt-1">
          {FOODI_PLANS.map((plan) => {
            const isCurrent = currentSubscription?.plan === plan.id;
            const price = billingCycle === 'monthly' ? plan.monthlyFcfa : plan.yearlyFcfa;
            const oldPrice = billingCycle === 'monthly' ? plan.monthlyOldFcfa : plan.yearlyOldFcfa;
            const waActivateUrl = `https://wa.me/${OFFICIAL_FOODI_WHATSAPP}?text=${encodeURIComponent(
              `Bonjour Foodi, je souhaite activer la formule ${plan.name} (${formatFcfa(price)}/mois, ${
                billingCycle === 'yearly' ? 'annuel' : 'mensuel'
              }) pour mon restaurant ${currentRestaurant.name}.`
            )}`;
            const tierClass =
              plan.id === 'performance'
                ? 'plan-tier-performance'
                : plan.id === 'chaine'
                  ? 'plan-tier-chaine'
                  : 'plan-tier-solo';

            return (
              <div key={plan.id} className={`plan-card-shell ${tierClass}`}>
                <div className="plan-card-glow" aria-hidden="true" />
                <div className="plan-card-beam">
                  <div
                    className={`plan-card-inner p-5 gap-4 ${
                      plan.featured
                        ? 'bg-[var(--brand-hero-from)] shadow-md'
                        : 'bg-white'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <span className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--brand-accent)]">
                          {plan.badge}
                        </span>
                        {isCurrent && (
                          <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-extrabold">
                            Actuel
                          </span>
                        )}
                      </div>
                      <h4 className="text-lg font-extrabold">{plan.name}</h4>
                      <p className="text-xs text-[var(--text-secondary)] mt-1 mb-4">{plan.tagline}</p>

                      <div className="flex flex-wrap items-baseline gap-2 mb-4">
                        {oldPrice && (
                          <span className="text-sm line-through text-[var(--text-muted)] tabular-nums">
                            {oldPrice.toLocaleString('fr-FR')}
                          </span>
                        )}
                        <span className="text-3xl font-extrabold tabular-nums">
                          {price.toLocaleString('fr-FR')}
                        </span>
                        <span className="text-xs text-[var(--text-muted)]">FCFA / mois</span>
                      </div>

                      <ul className="space-y-2 text-xs">
                        {plan.features.map((f) => (
                          <li key={f} className="flex items-start gap-2 leading-snug">
                            <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                            <span>{f}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="space-y-2 pt-3 border-t border-[var(--app-border)]">
                      <button
                        type="button"
                        onClick={() => selectPlan(plan.id, billingCycle)}
                        className={`w-full min-h-[44px] py-2.5 rounded-full text-xs font-extrabold shadow-sm ${
                          plan.featured ? 'btn-accent' : 'btn-brand'
                        }`}
                      >
                        {isCurrent ? 'Formule sélectionnée ✓' : `Choisir ${plan.name}`}
                      </button>
                      <a
                        href={waActivateUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="block text-center text-[11px] font-bold text-[var(--text-secondary)] hover:underline py-1"
                      >
                        Activer par Wave / OM sur WhatsApp →
                      </a>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
