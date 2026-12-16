import React from 'react';

interface IconTileProps {
  className?: string;
}

/**
 * 1. Icône animée : Menu QR Code + WhatsApp (laser de scan + bulle WhatsApp pulsante)
 */
export const QrWhatsappAnimatedIcon: React.FC<IconTileProps> = ({ className = '' }) => (
  <div
    className={`w-10 h-10 sm:w-11 sm:h-11 rounded-2xl shrink-0 flex items-center justify-center bg-gradient-to-br from-[#CC5833]/30 via-[#E97547]/15 to-[#25D366]/15 border border-white/15 shadow-inner ${className}`}
    aria-hidden="true"
  >
    <svg width="26" height="26" viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="qrTileGrad" x1="4" y1="4" x2="26" y2="26" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFF7EB" />
          <stop offset="100%" stopColor="#F5D3B3" />
        </linearGradient>
        <linearGradient id="qrBeamGrad" x1="5" y1="0" x2="25" y2="0" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#E97547" stopOpacity="0" />
          <stop offset="50%" stopColor="#FF9666" stopOpacity="1" />
          <stop offset="100%" stopColor="#E97547" stopOpacity="0" />
        </linearGradient>
      </defs>

      {/* Cadre QR Code */}
      <rect x="4" y="5" width="22" height="22" rx="5" fill="#16211B" fillOpacity="0.85" stroke="url(#qrTileGrad)" strokeOpacity="0.45" strokeWidth="1.2" />

      {/* 3 repères QR Code */}
      <rect x="7.2" y="8.2" width="5.6" height="5.6" rx="1.3" stroke="#FFF7EB" strokeWidth="1.6" />
      <rect x="9.1" y="10.1" width="1.8" height="1.8" rx="0.4" fill="#F08355" />

      <rect x="17.2" y="8.2" width="5.6" height="5.6" rx="1.3" stroke="#FFF7EB" strokeWidth="1.6" />
      <rect x="19.1" y="10.1" width="1.8" height="1.8" rx="0.4" fill="#FFF7EB" />

      <rect x="7.2" y="18.2" width="5.6" height="5.6" rx="1.3" stroke="#FFF7EB" strokeWidth="1.6" />
      <rect x="9.1" y="20.1" width="1.8" height="1.8" rx="0.4" fill="#FFF7EB" />

      {/* Modules QR bas-droite */}
      <rect x="16.8" y="17.6" width="2.2" height="2.2" rx="0.5" fill="#FFE0C2" />
      <rect x="20.6" y="17.6" width="2.2" height="2.2" rx="0.5" fill="#F08355" />
      <rect x="16.8" y="21.4" width="2.2" height="2.2" rx="0.5" fill="#F08355" />
      <rect x="20.6" y="21.4" width="2.2" height="2.2" rx="0.5" fill="#FFF7EB" />

      {/* Faisceau laser de scan animé */}
      <g className="anim-qr-scan">
        <rect x="6" y="8" width="18" height="2" rx="1" fill="url(#qrBeamGrad)" />
      </g>

      {/* Pastille WhatsApp vivante en haut à droite */}
      <circle cx="25.5" cy="7" r="4.2" fill="#25D366" className="anim-ping-ring" />
      <circle cx="25.5" cy="7" r="4.2" fill="#25D366" stroke="#1C2822" strokeWidth="1.4" />
      <path
        d="M23.8 7.1L25 8.3L27.4 5.9"
        stroke="#FFFFFF"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  </div>
);

/**
 * 2. Icône animée : Multi-écrans (PC/Tablette + Smartphone flottant animé)
 */
export const MultiDeviceAnimatedIcon: React.FC<IconTileProps> = ({ className = '' }) => (
  <div
    className={`w-10 h-10 sm:w-11 sm:h-11 rounded-2xl shrink-0 flex items-center justify-center bg-gradient-to-br from-[#F59E0B]/25 via-[#E97547]/20 to-[#CC5833]/25 border border-white/15 shadow-inner ${className}`}
    aria-hidden="true"
  >
    <svg width="26" height="26" viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="screenGlow" x1="4" y1="6" x2="22" y2="22" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#355243" />
          <stop offset="100%" stopColor="#1B2A22" />
        </linearGradient>
        <linearGradient id="phoneGrad" x1="18" y1="11" x2="28" y2="27" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F08355" />
          <stop offset="100%" stopColor="#CC5833" />
        </linearGradient>
      </defs>

      {/* Écran PC / Tablette en arrière-plan */}
      <rect x="3" y="6" width="19" height="14" rx="3" fill="url(#screenGlow)" stroke="#FFF7EB" strokeOpacity="0.85" strokeWidth="1.5" />
      <path d="M9 23.5H16" stroke="#FFF7EB" strokeOpacity="0.7" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M12.5 20V23.5" stroke="#FFF7EB" strokeOpacity="0.7" strokeWidth="1.8" strokeLinecap="round" />

      {/* Barres d'interface animées sur l'écran */}
      <rect x="6" y="9.5" width="9" height="2" rx="1" fill="#F08355" className="anim-screen-bar" />
      <rect x="6" y="13.2" width="12" height="1.8" rx="0.9" fill="#FFF7EB" fillOpacity="0.7" className="anim-screen-bar" />
      <rect x="6" y="16.2" width="7" height="1.6" rx="0.8" fill="#A7F3D0" fillOpacity="0.85" />

      {/* Smartphone Android flottant au premier plan */}
      <g className="anim-phone-float">
        <rect x="18" y="10.5" width="10.5" height="16.5" rx="2.8" fill="#131D18" stroke="url(#phoneGrad)" strokeWidth="1.7" />
        <rect x="20.2" y="13.2" width="6.1" height="9.2" rx="1.1" fill="#2A3E33" />
        {/* Mini bouton commande sur le téléphone */}
        <rect x="21.2" y="15" width="4.1" height="1.6" rx="0.8" fill="#FDE68A" />
        <rect x="21.2" y="17.8" width="4.1" height="3.2" rx="0.8" fill="#E97547" />
        <circle cx="23.25" cy="24.5" r="0.95" fill="#FFF7EB" />
      </g>
    </svg>
  </div>
);

/**
 * 3. Icône animée : Mode hors-ligne PWA 2G & synchronisation sécurisée
 */
export const OfflineSyncAnimatedIcon: React.FC<IconTileProps> = ({ className = '' }) => (
  <div
    className={`w-10 h-10 sm:w-11 sm:h-11 rounded-2xl shrink-0 flex items-center justify-center bg-gradient-to-br from-[#F59E0B]/28 via-[#CC5833]/20 to-[#10B981]/20 border border-white/15 shadow-inner ${className}`}
    aria-hidden="true"
  >
    <svg width="26" height="26" viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
      {/* Ondes 2G / Relais pulsantes */}
      <path
        d="M5.5 11.2C8.4 8.2 12.1 6.7 16 6.7C19.9 6.7 23.6 8.2 26.5 11.2"
        stroke="#FCD34D"
        strokeOpacity="0.65"
        strokeWidth="1.9"
        strokeLinecap="round"
        className="anim-wave-2"
      />
      <path
        d="M9.1 14.8C11 12.9 13.4 12 16 12C18.6 12 21 12.9 22.9 14.8"
        stroke="#FFF7EB"
        strokeWidth="2"
        strokeLinecap="round"
        className="anim-wave-1"
      />

      {/* Nuage / stockage local hors-ligne */}
      <path
        d="M8.8 25H21.2C23.5 25 25.3 23.3 25.3 21.1C25.3 19.1 23.8 17.5 21.8 17.2C21.2 14.8 19 13.1 16.4 13.1C13.6 13.1 11.3 15.1 10.9 17.8C8.6 18 6.8 19.8 6.8 22.1C6.8 23.7 7.6 25 8.8 25Z"
        fill="#16221C"
        stroke="#FFF7EB"
        strokeOpacity="0.9"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />

      {/* Roue de synchro locale animée dans le badge */}
      <circle cx="22.8" cy="22.8" r="5.3" fill="#CC5833" stroke="#1C2822" strokeWidth="1.4" />
      <g className="anim-sync-spin">
        <path
          d="M22.8 19.9A2.9 2.9 0 0 1 25.5 21.7M25.7 22.8A2.9 2.9 0 0 1 20.1 23.9"
          stroke="#FFFFFF"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
        <path d="M25.8 20.1V22H23.9" stroke="#FFFFFF" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M19.8 25.5V23.6H21.7" stroke="#FFFFFF" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    </svg>
  </div>
);

/**
 * 4. Icône animée : Bouclier multi-tenant + cadenas avec reflet métallique balayé
 */
export const TenantShieldAnimatedIcon: React.FC<IconTileProps> = ({ className = '' }) => (
  <div
    className={`w-10 h-10 sm:w-11 sm:h-11 rounded-2xl shrink-0 flex items-center justify-center bg-gradient-to-br from-[#34D399]/25 via-[#2E4036]/40 to-[#CC5833]/25 border border-white/15 shadow-inner ${className}`}
    aria-hidden="true"
  >
    <svg width="26" height="26" viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="shieldBodyGrad" x1="7" y1="4" x2="25" y2="28" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#34D399" stopOpacity="0.32" />
          <stop offset="55%" stopColor="#1E352A" />
          <stop offset="100%" stopColor="#CC5833" stopOpacity="0.35" />
        </linearGradient>
        <clipPath id="shieldClip">
          <path d="M16 3.8L25.5 7.6V15.3C25.5 21.4 21.4 26.2 16 28.2C10.6 26.2 6.5 21.4 6.5 15.3V7.6L16 3.8Z" />
        </clipPath>
      </defs>

      {/* Corps du bouclier */}
      <path
        d="M16 3.8L25.5 7.6V15.3C25.5 21.4 21.4 26.2 16 28.2C10.6 26.2 6.5 21.4 6.5 15.3V7.6L16 3.8Z"
        fill="url(#shieldBodyGrad)"
        stroke="#FFF7EB"
        strokeOpacity="0.92"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />

      {/* Reflet lumineux glissant sur le bouclier */}
      <g clipPath="url(#shieldClip)">
        <rect x="6" y="2" width="6" height="28" fill="#FFFFFF" fillOpacity="0.35" className="anim-shield-sheen" />
      </g>

      {/* Coche sécurité animée au centre */}
      <g className="anim-check-pop">
        <circle cx="16" cy="15.8" r="5.3" fill="#10B981" fillOpacity="0.22" stroke="#6EE7B7" strokeWidth="1.2" />
        <path
          d="M13.4 15.8L15.2 17.6L18.9 13.8"
          stroke="#FFFFFF"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
    </svg>
  </div>
);

/* ============================================================================
   Icônes vives & animées pour le sélecteur "Menu de démarrage" (AuthScreen)
   ============================================================================ */

/**
 * A. Resto Africain — Marmite chaude colorée + vapeurs montantes animées
 */
export const RestoAfricainIcon: React.FC = () => (
  <svg
    width="22"
    height="22"
    viewBox="0 0 28 28"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className="shrink-0"
    aria-hidden="true"
  >
    <defs>
      <linearGradient id="potGrad" x1="5" y1="13" x2="23" y2="25" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#EF6C35" />
        <stop offset="100%" stopColor="#B83B18" />
      </linearGradient>
    </defs>

    {/* Vapeurs vivantes */}
    <path
      d="M10 10.5C10 8.8 11.4 8.2 11.4 6.5"
      stroke="#F59E0B"
      strokeWidth="1.9"
      strokeLinecap="round"
      className="anim-steam-1"
    />
    <path
      d="M14 9.8C14 7.8 15.6 7.2 15.6 5.2"
      stroke="#EA580C"
      strokeWidth="2"
      strokeLinecap="round"
      className="anim-steam-2"
    />
    <path
      d="M18 10.5C18 8.8 19.4 8.2 19.4 6.5"
      stroke="#F59E0B"
      strokeWidth="1.9"
      strokeLinecap="round"
      className="anim-steam-3"
    />

    {/* Garniture colorée visible (riz/légumes) */}
    <ellipse cx="14" cy="14" rx="8.2" ry="2.6" fill="#FBBF24" />
    <circle cx="11.2" cy="13.5" r="1.4" fill="#16A34A" />
    <circle cx="16.8" cy="13.4" r="1.3" fill="#DC2626" />
    <circle cx="14.1" cy="13.1" r="1.2" fill="#FFFBEB" />

    {/* Poignées */}
    <path d="M4.2 15.3H6.2M21.8 15.3H23.8" stroke="#9A3412" strokeWidth="2.1" strokeLinecap="round" />

    {/* Corps de la marmite */}
    <path
      d="M5.6 14.2H22.4V17.4C22.4 21.6 19.1 24.5 14 24.5C8.9 24.5 5.6 21.6 5.6 17.4V14.2Z"
      fill="url(#potGrad)"
    />
    <path
      d="M9 17.6C9.7 19.7 11.5 21 14 21"
      stroke="#FED7AA"
      strokeOpacity="0.65"
      strokeWidth="1.6"
      strokeLinecap="round"
    />
  </svg>
);

/**
 * B. Dibiterie / Grill — Flamme vive dansante + braises montantes
 */
export const DibiterieGrillIcon: React.FC = () => (
  <svg
    width="22"
    height="22"
    viewBox="0 0 28 28"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className="shrink-0"
    aria-hidden="true"
  >
    <defs>
      <linearGradient id="fireOuter" x1="14" y1="3" x2="14" y2="25" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FACC15" />
        <stop offset="50%" stopColor="#F97316" />
        <stop offset="100%" stopColor="#DC2626" />
      </linearGradient>
      <linearGradient id="fireInner" x1="14" y1="11" x2="14" y2="23" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FEF9C3" />
        <stop offset="100%" stopColor="#F59E0B" />
      </linearGradient>
    </defs>

    {/* Braises étincelantes */}
    <circle cx="8.5" cy="8.5" r="1.3" fill="#F97316" className="anim-ember-1" />
    <circle cx="20" cy="7.5" r="1.2" fill="#FACC15" className="anim-ember-2" />

    {/* Flamme principale animée */}
    <g className="anim-flame-dance">
      <path
        d="M14.6 3.5C15.1 7.2 19.9 9.5 20.4 15C20.8 19.7 17.7 23.6 13.8 23.6C9.6 23.6 7 20.1 7.4 15.8C7.7 12.6 9.9 10.6 10.6 8.3C11.4 9.7 12.1 10.7 12.3 11.4C12.2 8.2 13 5.5 14.6 3.5Z"
        fill="url(#fireOuter)"
      />
      <path
        d="M14.1 12.2C14.7 14.6 16.9 15.9 17 18.7C17.1 21 15.6 22.6 13.8 22.6C11.9 22.6 10.7 21.1 10.9 19C11.1 16.8 13.1 15.1 14.1 12.2Z"
        fill="url(#fireInner)"
      />
    </g>

    {/* Grille de braise dessous */}
    <path d="M6.5 25.2H21.5" stroke="#7C2D12" strokeWidth="2.1" strokeLinecap="round" />
  </svg>
);

/**
 * C. Fast-Food Rue — Burger / Street-food vif avec rebond dynamique
 */
export const FastFoodRueIcon: React.FC = () => (
  <svg
    width="22"
    height="22"
    viewBox="0 0 28 28"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className="shrink-0"
    aria-hidden="true"
  >
    <g className="anim-snack-bounce">
      {/* Pain supérieur doré */}
      <path
        d="M5.5 13C5.5 8.6 9.3 5.8 14 5.8C18.7 5.8 22.5 8.6 22.5 13H5.5Z"
        fill="#F59E0B"
      />
      {/* Graines de sésame */}
      <circle cx="10.5" cy="9.4" r="0.9" fill="#FEF3C7" />
      <circle cx="14.2" cy="8.3" r="0.9" fill="#FEF3C7" />
      <circle cx="17.6" cy="9.6" r="0.9" fill="#FEF3C7" />

      {/* Salade verte vive */}
      <path
        d="M4.8 14.5C6.2 13.4 7.7 15.5 9.3 14.5C10.9 13.4 12.4 15.5 14 14.5C15.6 13.4 17.1 15.5 18.7 14.5C20.3 13.4 21.8 15.5 23.2 14.5"
        stroke="#16A34A"
        strokeWidth="2.4"
        strokeLinecap="round"
      />

      {/* Steak grillé + fromage fondu */}
      <rect x="5.4" y="16" width="17.2" height="3.2" rx="1.6" fill="#7C2D12" />
      <path d="M9.5 16L12.5 18.7L15.8 16H9.5Z" fill="#FACC15" />

      {/* Pain inférieur */}
      <path
        d="M6 20H22V21.2C22 22.8 20.7 24 19.1 24H8.9C7.3 24 6 22.8 6 21.2V20Z"
        fill="#EA580C"
      />
    </g>
  </svg>
);

/**
 * D. Menu vide — Étoiles brillantes vives & scintillantes
 */
export const MenuVideIcon: React.FC = () => (
  <svg
    width="22"
    height="22"
    viewBox="0 0 28 28"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className="shrink-0"
    aria-hidden="true"
  >
    <defs>
      <linearGradient id="sparkleMainGrad" x1="6" y1="4" x2="21" y2="23" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FACC15" />
        <stop offset="55%" stopColor="#F97316" />
        <stop offset="100%" stopColor="#EA580C" />
      </linearGradient>
    </defs>

    {/* Grande étoile scintillante */}
    <path
      d="M12.5 4.2L14.5 10.3L20.6 12.3L14.5 14.3L12.5 20.4L10.5 14.3L4.4 12.3L10.5 10.3L12.5 4.2Z"
      fill="url(#sparkleMainGrad)"
      className="anim-sparkle-main"
    />

    {/* Petite étoile émeraude vive */}
    <path
      d="M21.2 15.2L22.2 18.2L25.2 19.2L22.2 20.2L21.2 23.2L20.2 20.2L17.2 19.2L20.2 18.2L21.2 15.2Z"
      fill="#10B981"
      className="anim-sparkle-sub"
    />

    {/* Point doré haut droite */}
    <circle cx="21.5" cy="7.5" r="1.7" fill="#FBBF24" className="anim-sparkle-sub" />
  </svg>
);
