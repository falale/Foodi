import React, { useEffect, useState } from 'react';
import { ArrowRight, HelpCircle, QrCode, Sparkles, Users, Zap } from 'lucide-react';
import { FoodiLogo } from './FoodiLogo';
import { HelpFaqView } from './HelpFaqView';
import {
  DibiterieGrillIcon,
  FastFoodRueIcon,
  MenuVideIcon,
  MultiDeviceAnimatedIcon,
  OfflineSyncAnimatedIcon,
  QrWhatsappAnimatedIcon,
  RestoAfricainIcon,
  TenantShieldAnimatedIcon
} from './AnimatedFeatureIcons';
import { useFoodi } from '../context/FoodiContext';
import { getStaffRoleMeta } from '../lib/format';
import { fetchInvitationPreviewCloud } from '../lib/supabaseSync';
import type { InvitationPreview, StarterTemplate } from '../types/foodi';

interface AuthScreenProps {
  onOpenPublicDemo: () => void;
}

function extractInviteCodeFromHash(): string {
  if (typeof window === 'undefined') return '';
  const hash = window.location.hash || '';
  const qIdx = hash.indexOf('?');
  if (qIdx < 0) return '';
  const params = new URLSearchParams(hash.slice(qIdx + 1));
  return (params.get('code') || '').trim().toUpperCase();
}

export const AuthScreen: React.FC<AuthScreenProps> = ({ onOpenPublicDemo }) => {
  const { login, loginDemo, registerRestaurant, joinWithInviteCode, supabaseReady } = useFoodi();
  const initialInviteCode = extractInviteCodeFromHash();
  const [mode, setMode] = useState<'register' | 'login' | 'join'>(() => {
    if (typeof window === 'undefined') return 'register';
    if (initialInviteCode || window.location.hash.includes('/rejoindre')) return 'join';
    if (window.location.hash.includes('/login')) return 'login';
    return 'register';
  });
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [helpOpen, setHelpOpen] = useState<boolean>(false);

  // Formulaire Rejoindre une équipe (Code d'invitation)
  const [inviteCode, setInviteCode] = useState<string>(initialInviteCode);
  const [invitePreview, setInvitePreview] = useState<InvitationPreview | null>(null);
  const [inviteChecking, setInviteChecking] = useState<boolean>(false);
  const [joinName, setJoinName] = useState('');
  const [joinEmail, setJoinEmail] = useState('');
  const [joinPassword, setJoinPassword] = useState('');
  const [joinExistingAccount, setJoinExistingAccount] = useState(false);

  useEffect(() => {
    if (mode !== 'join') return;
    const clean = inviteCode.trim().toUpperCase();
    if (clean.length < 6) {
      setInvitePreview(null);
      return;
    }
    let cancelled = false;
    setInviteChecking(true);
    const timer = window.setTimeout(() => {
      void fetchInvitationPreviewCloud(clean).then((prev) => {
        if (cancelled) return;
        setInvitePreview(prev);
        if (prev) {
          if (!joinName) setJoinName(prev.invitedName);
          if (!joinEmail) setJoinEmail(prev.invitedEmail);
        }
        setInviteChecking(false);
      });
    }, 350);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [mode, inviteCode]);

  // Formulaire Connexion (vide par défaut pour les vrais comptes SaaS Supabase)
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Formulaire Inscription + Essai 14 jours
  const [fullName, setFullName] = useState('');
  const [restaurantName, setRestaurantName] = useState('');
  const [city, setCity] = useState('Dakar');
  const [country, setCountry] = useState('Sénégal');
  const [whatsappPhone, setWhatsappPhone] = useState('+221 77 ');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [template, setTemplate] = useState<StarterTemplate>('vide');

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await login(loginEmail, loginPassword);
      if (!res.ok) setError(res.error ?? 'Erreur de connexion');
    } finally {
      setSubmitting(false);
    }
  };

  const handleJoinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await joinWithInviteCode({
        inviteCode,
        fullName: joinName,
        email: joinEmail,
        password: joinPassword,
        hasExistingAccount: joinExistingAccount
      });
      if (!res.ok) setError(res.error ?? "Impossible de rejoindre l'équipe");
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await registerRestaurant({
        fullName,
        email,
        password,
        restaurantName,
        city,
        country,
        whatsappPhone,
        template
      });
      if (!res.ok) setError(res.error ?? "Impossible de créer l'espace restaurant");
    } finally {
      setSubmitting(false);
    }
  };

  const templateVisuals: Record<
    StarterTemplate,
    { image: string; badge: string; title: string; subtitle: string }
  > = {
    africain: {
      image: '/images/app-hero-dish.jpg',
      badge: 'Resto Africain',
      title: 'Thiéboudienne, Yassa & Mafé',
      subtitle: 'Votre menu digital prêt à recevoir des commandes WhatsApp'
    },
    dibiterie: {
      image: '/images/app-dish-dibiterie.jpg',
      badge: 'Dibiterie / Grill',
      title: 'Agneau Braisé & Grillades',
      subtitle: 'Tickets cuisine instantanés & encaissement Wave 0%'
    },
    fastfood: {
      image: '/images/app-dish-alloco.jpg',
      badge: 'Fast-Food Rue',
      title: 'Alloco, Poulet & Street-Food',
      subtitle: 'Prise de commande ultra-rapide sur smartphone Android'
    },
    vide: {
      image: '/images/app-dish-yassa.jpg',
      badge: 'Carte Sur Mesure',
      title: 'Créez votre propre carte',
      subtitle: 'Ajoutez vos plats, prix FCFA et QR Codes en 2 minutes'
    }
  };

  const activeVisual = templateVisuals[template];

  return (
    <div
      className="min-h-screen flex items-center justify-center p-3 sm:p-5 lg:p-6"
      style={{
        background: 'linear-gradient(135deg, #F8F1E5 0%, #F1E1C9 52%, #E8CEB0 100%)'
      }}
    >
      <div className="w-full max-w-6xl grid grid-cols-1 lg:grid-cols-12 rounded-2xl sm:rounded-[30px] overflow-hidden border border-white/70 shadow-[0_28px_70px_-24px_rgba(28,40,34,0.35)]">
        {/* Colonne Gauche : Hero Éditorial Ultra-Gras + Icônes Animées (en bas sur mobile, à gauche sur desktop) */}
        <div
          className="order-2 lg:order-1 relative overflow-hidden lg:col-span-5 p-5 sm:p-7 lg:p-9 text-white flex flex-col justify-between gap-7"
          style={{ background: 'linear-gradient(155deg, #2E4036 0%, #1C2822 65%, #151F1A 100%)' }}
        >
          {/* Halo lumineux discret en arrière-plan */}
          <div
            className="pointer-events-none absolute -top-24 -right-24 w-64 h-64 rounded-full opacity-20 blur-3xl"
            style={{ background: 'radial-gradient(circle, #E97547 0%, transparent 70%)' }}
            aria-hidden="true"
          />

          <div className="relative z-10">
            {/* Marque & Logo */}
            <div className="flex flex-wrap items-center justify-between gap-3 mb-6 sm:mb-7">
              <div className="flex items-center gap-3">
                <FoodiLogo size={46} className="shrink-0 drop-shadow-lg" />
                <div>
                  <div className="text-lg sm:text-xl font-extrabold tracking-tight leading-none">
                    Foodi App
                  </div>
                  <div className="text-[11px] sm:text-xs text-white/70 mt-1">
                    SaaS Restauration • Afrique de l&apos;Ouest
                  </div>
                </div>
              </div>

              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#CC5833]/25 border border-[#CC5833]/50 text-[11px] font-bold text-[#FFD5C5]">
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                <span>Essai 14j gratuit</span>
              </div>
            </div>

            {/* Kicker / Sur-titre inspiré de la maquette de référence */}
            <div className="hero-eyebrow mb-3.5">
              CAISSE POS • CUISINE KDS • WHATSAPP 0%
            </div>

            {/* Hero Title Éditorial Foodi (Plus Jakarta Sans + Cormorant Garamond Italique) */}
            <h1 className="hero-display-title text-white mb-5">
              Votre caisse, votre cuisine et vos commandes WhatsApp{' '}
              <span className="hero-display-accent">au même endroit.</span>
            </h1>

            {/* Description & Sous-titre éditorial aéré */}
            <div className="mb-7 space-y-3.5">
              <div className="hero-subtagline text-[#F5EDE2]/95 space-y-1">
                <p>1 clic par action.</p>
                <p>
                  Wave &amp; Orange Money à{' '}
                  <span className="text-[#F08355]">0 % de commission</span>.
                </p>
              </div>
              <p className="hero-description-body text-white/75">
                Pensé pour les restaurants, dibiteries, maquis et fast-foods de rue — rapide,
                lisible et prêt pour le terrain.
              </p>
            </div>

            {/* 4 Avantages avec de véritables icônes riches et animées */}
            <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-3 sm:gap-3.5">
              <li className="group flex items-center gap-3.5 p-3 rounded-2xl bg-white/[0.045] hover:bg-white/[0.085] border border-white/10 transition-colors">
                <QrWhatsappAnimatedIcon />
                <span className="text-[11.5px] sm:text-xs font-semibold text-white/95 leading-relaxed">
                  Menu QR Code &amp; lien WhatsApp prêts en 2 minutes
                </span>
              </li>

              <li className="group flex items-center gap-3.5 p-3 rounded-2xl bg-white/[0.045] hover:bg-white/[0.085] border border-white/10 transition-colors">
                <MultiDeviceAnimatedIcon />
                <span className="text-[11.5px] sm:text-xs font-semibold text-white/95 leading-relaxed">
                  Optimisé smartphone Android, tablette et PC
                </span>
              </li>

              <li className="group flex items-center gap-3.5 p-3 rounded-2xl bg-white/[0.045] hover:bg-white/[0.085] border border-white/10 transition-colors">
                <OfflineSyncAnimatedIcon />
                <span className="text-[11.5px] sm:text-xs font-semibold text-white/95 leading-relaxed">
                  Mode hors-ligne PWA 2G : aucune commande perdue
                </span>
              </li>

              <li className="group flex items-center gap-3.5 p-3 rounded-2xl bg-white/[0.045] hover:bg-white/[0.085] border border-white/10 transition-colors">
                <TenantShieldAnimatedIcon />
                <span className="text-[11.5px] sm:text-xs font-semibold text-white/95 leading-relaxed">
                  Données isolées par restaurant (multi-tenant)
                </span>
              </li>
            </ul>
          </div>

          <div className="relative z-10 pt-5 border-t border-white/15 flex flex-col gap-2.5">
            <button
              type="button"
              onClick={loginDemo}
              className="w-full min-h-[44px] py-3 px-4 rounded-2xl bg-[#E97547] hover:bg-[#D46235] text-white font-extrabold text-xs sm:text-sm inline-flex items-center justify-center gap-2 shadow-lg transition"
            >
              <Zap className="w-4 h-4 shrink-0" />
              <span>Ouvrir le Restaurant Démo (1 clic)</span>
              <ArrowRight className="w-4 h-4 shrink-0" />
            </button>
            <button
              type="button"
              onClick={onOpenPublicDemo}
              className="w-full min-h-[42px] py-2.5 px-4 rounded-2xl bg-white/10 hover:bg-white/15 border border-white/15 text-white font-semibold text-xs inline-flex items-center justify-center gap-2 transition"
            >
              <QrCode className="w-4 h-4 shrink-0 text-[#FFD5C5]" />
              <span className="truncate">Voir le Menu Client Public (/m/palais-du-thieb)</span>
            </button>
            <button
              type="button"
              onClick={() => setHelpOpen(true)}
              className="w-full min-h-[40px] py-2 px-4 rounded-2xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-white/90 font-semibold text-xs inline-flex items-center justify-center gap-2 transition"
            >
              <HelpCircle className="w-4 h-4 shrink-0 text-[#FCD34D]" />
              <span>Témoignages, FAQ &amp; Comprendre Foodi</span>
            </button>
          </div>
        </div>

        {/* Colonne Droite : Mobile-First en premier sur téléphone (order-1 lg:order-2) */}
        <div
          className="order-1 lg:order-2 relative overflow-hidden lg:col-span-7 p-4 sm:p-6 lg:p-7 flex flex-col justify-between gap-3.5 sm:gap-5"
          style={{
            background:
              'linear-gradient(145deg, #FFF7EB 0%, #FDEBD2 48%, #F8D6AE 100%)'
          }}
        >
          {/* En-tête marque compact visible uniquement sur mobile (accès direct au formulaire sans scroller) */}
          <div className="relative z-10 flex items-center justify-between gap-2 lg:hidden">
            <div className="flex items-center gap-2.5">
              <FoodiLogo size={38} className="shrink-0 drop-shadow-md" />
              <div>
                <div className="text-base font-extrabold tracking-tight leading-none text-[#1C2822]">
                  Foodi App
                </div>
                <div className="text-[10.5px] font-semibold text-[#5B645E] mt-0.5">
                  Caisse POS • Cuisine KDS • 0 % comm.
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={loginDemo}
              className="px-3 py-1.5 rounded-full bg-[#2E4036] text-white text-[11px] font-extrabold inline-flex items-center gap-1 shadow-sm shrink-0"
            >
              <Zap className="w-3 h-3 text-[#FCD34D]" />
              <span>Démo</span>
            </button>
          </div>
          {/* Halos colorés doux en arrière-plan (chaleureux & gastronomique) */}
          <div
            className="pointer-events-none absolute -top-20 -right-20 w-72 h-72 rounded-full opacity-35 blur-3xl"
            style={{ background: 'radial-gradient(circle, #F08355 0%, transparent 70%)' }}
            aria-hidden="true"
          />
          <div
            className="pointer-events-none absolute -bottom-24 -left-16 w-72 h-72 rounded-full opacity-30 blur-3xl"
            style={{ background: 'radial-gradient(circle, #F59E0B 0%, transparent 70%)' }}
            aria-hidden="true"
          />

          {/* Bannière Culinaire Visuelle (change dynamiquement selon le menu choisi) */}
          <div className="relative z-10 h-36 sm:h-44 rounded-3xl overflow-hidden shadow-[0_16px_36px_-16px_rgba(124,45,18,0.45)] border border-white/70">
            <img
              key={activeVisual.image}
              src={activeVisual.image}
              alt={activeVisual.title}
              className="auth-dish-img w-full h-full object-cover object-center"
            />
            <div
              className="absolute inset-0"
              style={{
                background:
                  'linear-gradient(95deg, rgba(20, 30, 25, 0.88) 0%, rgba(28, 40, 34, 0.56) 52%, rgba(204, 88, 51, 0.14) 100%)'
              }}
            />

            <div className="absolute inset-0 p-4 sm:p-5 flex flex-col justify-between">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 backdrop-blur-md border border-white/25 text-[10.5px] font-bold text-white">
                  <Sparkles className="w-3 h-3 text-[#FCD34D]" />
                  <span>{activeVisual.badge}</span>
                </span>
                <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#1C2822]/75 backdrop-blur-md border border-white/15 text-[10px] font-extrabold text-[#A7F3D0]">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#34D399] animate-pulse" />
                  <span>Prêt en 2 min • 0 % commission</span>
                </span>
              </div>

              <div className="flex items-end justify-between gap-3">
                <div className="max-w-xs sm:max-w-sm">
                  <div className="text-sm sm:text-base font-extrabold text-white leading-tight drop-shadow-sm">
                    {activeVisual.title}
                  </div>
                  <p className="text-[11px] sm:text-xs text-white/80 mt-0.5 leading-snug">
                    {activeVisual.subtitle}
                  </p>
                </div>

                {/* Miniatures de plats africains */}
                <div className="hidden sm:flex items-center -space-x-2 shrink-0">
                  <img
                    src="/images/app-dish-alloco.jpg"
                    alt="Alloco"
                    className="w-9 h-9 rounded-full object-cover border-2 border-white shadow-md"
                  />
                  <img
                    src="/images/app-dish-yassa.jpg"
                    alt="Poulet Yassa"
                    className="w-9 h-9 rounded-full object-cover border-2 border-white shadow-md"
                  />
                  <img
                    src="/images/app-dish-attieke.jpg"
                    alt="Attiéké Poisson"
                    className="w-9 h-9 rounded-full object-cover border-2 border-white shadow-md"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Carte Formulaire Épurée en Verre Blanc sur le Fond Coloré */}
          <div className="relative z-10 flex-1 bg-white/95 backdrop-blur-md rounded-3xl p-5 sm:p-6 border border-white shadow-[0_18px_45px_-22px_rgba(124,45,18,0.28)] flex flex-col justify-center">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
              <div className="grid grid-cols-3 sm:inline-flex p-1 rounded-2xl sm:rounded-full bg-[#F7F1E7] border border-[#CC5833]/15 w-full sm:w-auto gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setMode('register');
                    setError(null);
                  }}
                  className={`px-2.5 sm:px-4 py-2 rounded-xl sm:rounded-full text-[11px] sm:text-xs font-bold transition text-center ${
                    mode === 'register' ? 'btn-brand shadow-sm' : 'text-[var(--text-secondary)]'
                  }`}
                >
                  Créer resto
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setError(null);
                  }}
                  className={`px-2.5 sm:px-4 py-2 rounded-xl sm:rounded-full text-[11px] sm:text-xs font-bold transition text-center ${
                    mode === 'login' ? 'btn-brand shadow-sm' : 'text-[var(--text-secondary)]'
                  }`}
                >
                  Connexion
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('join');
                    setError(null);
                  }}
                  className={`px-2.5 sm:px-4 py-2 rounded-xl sm:rounded-full text-[11px] sm:text-xs font-bold transition text-center inline-flex items-center justify-center gap-1 ${
                    mode === 'join' ? 'btn-accent shadow-sm' : 'text-[var(--text-secondary)]'
                  }`}
                >
                  <Users className="w-3 h-3 hidden sm:inline" />
                  <span>Équipe</span>
                </button>
              </div>

              <span className="hidden md:inline-flex items-center px-3 py-1 rounded-full bg-[#FFF3E6] border border-[#CC5833]/20 text-[10.5px] font-extrabold text-[#B84522]">
                Sans carte bancaire
              </span>
            </div>

            {error && (
              <div className="mb-4 p-3 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold">
                {error}
              </div>
            )}

            {mode === 'register' ? (
              <form onSubmit={handleRegisterSubmit} className="space-y-3.5">
                <div>
                  <h2 className="text-lg sm:text-xl font-extrabold text-[var(--text-primary)] tracking-tight">
                    Lancez votre essai gratuit de 14 jours
                  </h2>
                  <p className="text-xs text-[var(--text-secondary)] mt-1">
                    Plan <strong className="text-[#2E4036]">Performance</strong> débloqué gratuitement
                    pendant 14 jours (<strong className="text-[#CC5833]">0 % commission</strong>).
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-[var(--text-secondary)] mb-1">
                      Nom du restaurant *
                    </label>
                    <input
                      required
                      value={restaurantName}
                      onChange={(e) => setRestaurantName(e.target.value)}
                      placeholder="Ex: Dibiterie Chez Tantie Awa"
                      className="auth-input w-full px-3.5 py-2.5 rounded-xl border border-[var(--app-border-strong)] text-sm outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-[var(--text-secondary)] mb-1">
                      Votre nom (Gérant) *
                    </label>
                    <input
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Ex: Samuel Sovogui"
                      className="auth-input w-full px-3.5 py-2.5 rounded-xl border border-[var(--app-border-strong)] text-sm outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-[var(--text-secondary)] mb-1">
                      Ville
                    </label>
                    <input
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder="Dakar, Abidjan, Conakry..."
                      className="auth-input w-full px-3.5 py-2.5 rounded-xl border border-[var(--app-border-strong)] text-sm outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-[var(--text-secondary)] mb-1">
                      Pays
                    </label>
                    <select
                      value={country}
                      onChange={(e) => setCountry(e.target.value)}
                      className="auth-input w-full px-3 py-2.5 rounded-xl border border-[var(--app-border-strong)] text-sm outline-none"
                    >
                      <option value="Sénégal">Sénégal</option>
                      <option value="Côte d'Ivoire">Côte d&apos;Ivoire</option>
                      <option value="Guinée">Guinée</option>
                      <option value="Bénin">Bénin</option>
                      <option value="Mali">Mali</option>
                      <option value="Togo">Togo</option>
                      <option value="Burkina Faso">Burkina Faso</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-[var(--text-secondary)] mb-1">
                      WhatsApp commandes *
                    </label>
                    <input
                      required
                      value={whatsappPhone}
                      onChange={(e) => setWhatsappPhone(e.target.value)}
                      placeholder="+221 77 634 74 43"
                      className="auth-input w-full px-3.5 py-2.5 rounded-xl border border-[var(--app-border-strong)] text-sm outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-[var(--text-secondary)] mb-1">
                      Email de connexion *
                    </label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="patron@monresto.sn"
                      className="auth-input w-full px-3.5 py-2.5 rounded-xl border border-[var(--app-border-strong)] text-sm outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-[var(--text-secondary)] mb-1">
                      Mot de passe (6+ car.) *
                    </label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="auth-input w-full px-3.5 py-2.5 rounded-xl border border-[var(--app-border-strong)] text-sm outline-none"
                    />
                  </div>
                </div>

                <div className="pt-1">
                  <label className="block text-[11px] font-bold text-[var(--text-secondary)] mb-2.5">
                    Menu de démarrage (modifiable en 1 clic ensuite)
                  </label>
                  <div className="grid grid-cols-2 gap-2.5">
                    {[
                      { id: 'africain', label: 'Resto Africain', icon: <RestoAfricainIcon /> },
                      { id: 'dibiterie', label: 'Dibiterie / Grill', icon: <DibiterieGrillIcon /> },
                      { id: 'fastfood', label: 'Fast-Food Rue', icon: <FastFoodRueIcon /> },
                      { id: 'vide', label: 'Menu vide', icon: <MenuVideIcon /> }
                    ].map((opt) => {
                      const active = template === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setTemplate(opt.id as StarterTemplate)}
                          className={`px-3.5 py-2.5 rounded-2xl border text-xs font-bold flex items-center justify-between gap-2 transition-all ${
                            active
                              ? 'border-[#CC5833] bg-[#FFF5EB] text-[#1C2822] shadow-sm ring-1 ring-[#CC5833]/25'
                              : 'border-[var(--app-border-strong)] bg-[#FBF9F5] hover:bg-white hover:border-[#CC5833]/40 text-[var(--text-secondary)]'
                          }`}
                        >
                          <span className="inline-flex items-center gap-2 min-w-0">
                            {opt.icon}
                            <span className="whitespace-nowrap">{opt.label}</span>
                          </span>
                          <span
                            className={`w-2 h-2 rounded-full shrink-0 transition ${
                              active ? 'bg-[#CC5833]' : 'bg-black/10'
                            }`}
                          />
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="pt-2 space-y-2">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-3.5 rounded-full text-white font-extrabold text-sm shadow-[0_12px_28px_-8px_rgba(204,88,51,0.65)] hover:brightness-105 active:scale-[0.99] transition disabled:opacity-60"
                    style={{
                      background: 'linear-gradient(95deg, #CC5833 0%, #DF6A3F 55%, #EA7D4C 100%)'
                    }}
                  >
                    {submitting
                      ? 'Création de votre espace sur Supabase...'
                      : "Créer mon restaurant & démarrer l'essai 14 jours →"}
                  </button>
                  {supabaseReady && (
                    <div className="text-center text-[10.5px] font-bold text-emerald-700">
                      ☁️ Vos données seront sauvegardées automatiquement sur Supabase
                    </div>
                  )}
                </div>
              </form>
            ) : mode === 'join' ? (
              <form onSubmit={handleJoinSubmit} className="space-y-3.5">
                <div>
                  <h2 className="text-lg sm:text-xl font-extrabold text-[var(--text-primary)]">
                    Rejoindre l&apos;équipe d&apos;un restaurant
                  </h2>
                  <p className="text-xs text-[var(--text-secondary)] mt-1">
                    Saisissez le code d&apos;invitation envoyé par votre gérant (Caissier, Cuisine ou Gérant).
                  </p>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[var(--text-secondary)] mb-1">
                    Code d&apos;invitation *
                  </label>
                  <input
                    required
                    value={inviteCode}
                    onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                    placeholder="Ex: FD-7K3M-9P2A"
                    className="auth-input w-full px-3.5 py-2.5 rounded-xl border border-[var(--app-border-strong)] text-sm font-mono font-extrabold tracking-wider uppercase outline-none"
                  />
                  {inviteChecking && (
                    <div className="text-[11px] text-[var(--text-muted)] mt-1">
                      Vérification du code...
                    </div>
                  )}
                  {!inviteChecking && invitePreview && (
                    <div className="mt-2 p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 space-y-0.5">
                      <div className="font-extrabold">
                        ✓ Invitation valide : {invitePreview.restaurantName} ({invitePreview.restaurantCity})
                      </div>
                      <div>
                        Poste attribué :{' '}
                        <strong>
                          {getStaffRoleMeta(invitePreview.role).emoji}{' '}
                          {getStaffRoleMeta(invitePreview.role).label}
                        </strong>
                      </div>
                    </div>
                  )}
                </div>

                {!joinExistingAccount && (
                  <div>
                    <label className="block text-[11px] font-bold text-[var(--text-secondary)] mb-1">
                      Votre prénom &amp; nom *
                    </label>
                    <input
                      required
                      value={joinName}
                      onChange={(e) => setJoinName(e.target.value)}
                      placeholder="Ex: Awa Ndiaye"
                      className="auth-input w-full px-3.5 py-2.5 rounded-xl border border-[var(--app-border-strong)] text-sm outline-none"
                    />
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-[var(--text-secondary)] mb-1">
                      Email *
                    </label>
                    <input
                      type="email"
                      required
                      value={joinEmail}
                      onChange={(e) => setJoinEmail(e.target.value)}
                      placeholder="votre@email.com"
                      className="auth-input w-full px-3.5 py-2.5 rounded-xl border border-[var(--app-border-strong)] text-sm outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-[var(--text-secondary)] mb-1">
                      Mot de passe *
                    </label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={joinPassword}
                      onChange={(e) => setJoinPassword(e.target.value)}
                      placeholder="Min. 6 caractères"
                      className="auth-input w-full px-3.5 py-2.5 rounded-xl border border-[var(--app-border-strong)] text-sm outline-none"
                    />
                  </div>
                </div>

                <label className="flex items-center gap-2 text-xs font-semibold text-[var(--text-secondary)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={joinExistingAccount}
                    onChange={(e) => setJoinExistingAccount(e.target.checked)}
                  />
                  <span>J&apos;ai déjà un compte Foodi (connexion directe)</span>
                </label>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3.5 rounded-full btn-accent font-extrabold text-sm shadow-lg disabled:opacity-60"
                >
                  {submitting
                    ? 'Activation de votre accès...'
                    : "Rejoindre l'équipe du restaurant →"}
                </button>
              </form>
            ) : (
              <form onSubmit={handleLoginSubmit} className="space-y-4">
                <div>
                  <h2 className="text-lg sm:text-xl font-extrabold text-[var(--text-primary)]">
                    Connexion à votre espace Foodi
                  </h2>
                  <p className="text-xs text-[var(--text-secondary)] mt-1">
                    Connectez-vous avec l&apos;email et le mot de passe de votre restaurant Supabase.
                  </p>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[var(--text-secondary)] mb-1">
                    Email
                  </label>
                  <input
                    type="email"
                    required
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    placeholder="votre@email.com"
                    className="auth-input w-full px-3.5 py-2.5 rounded-xl border border-[var(--app-border-strong)] text-sm outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[var(--text-secondary)] mb-1">
                    Mot de passe
                  </label>
                  <input
                    type="password"
                    required
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder="Votre mot de passe"
                    className="auth-input w-full px-3.5 py-2.5 rounded-xl border border-[var(--app-border-strong)] text-sm outline-none"
                  />
                </div>

                <div className="pt-1 space-y-2">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-3.5 rounded-full btn-brand font-extrabold text-sm shadow-lg disabled:opacity-60"
                  >
                    {submitting ? 'Connexion en cours...' : 'Ouvrir mon tableau de bord →'}
                  </button>
                  {supabaseReady && (
                    <div className="text-center text-[10.5px] font-bold text-emerald-700">
                      ☁️ Base Cloud Supabase connectée (Auth + RLS)
                    </div>
                  )}
                </div>
              </form>
            )}
          </div>
        </div>
      </div>

      {/* MODALE DÉCOUVERTE : TÉMOIGNAGES, FAQ & SUPPORT FOODI AVANT CONNEXION */}
      {helpOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
          onClick={() => setHelpOpen(false)}
        >
          <div
            className="w-full max-w-5xl max-h-[92vh] overflow-y-auto rounded-[28px] bg-[var(--app-bg)] p-4 sm:p-6 shadow-2xl border border-white/50"
            onClick={(e) => e.stopPropagation()}
          >
            <HelpFaqView
              embeddedInModal={true}
              onClose={() => setHelpOpen(false)}
              onStartDemo={() => {
                setHelpOpen(false);
                loginDemo();
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
};
