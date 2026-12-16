import React from 'react';

interface FoodiLogoProps {
  size?: number;
  className?: string;
}

/**
 * Logo signature Foodi — Cloche gastronomique & vapeur chaleureuse
 * Conçu sur mesure en SVG vectoriel pur (lisible de 16px à 128px sur fond sombre ou clair).
 */
export const FoodiLogo: React.FC<FoodiLogoProps> = ({ size = 44, className = '' }) => {
  const gradId = `foodiBadgeGrad_${size}`;
  const shineId = `foodiShineGrad_${size}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="Logo Foodi Restauration"
    >
      <defs>
        <linearGradient id={gradId} x1="4" y1="3" x2="44" y2="45" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#E97547" />
          <stop offset="55%" stopColor="#CC5833" />
          <stop offset="100%" stopColor="#9E3B1D" />
        </linearGradient>
        <linearGradient id={shineId} x1="10" y1="6" x2="36" y2="38" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
        </linearGradient>
      </defs>

      {/* Badge squircle chaleureux avec léger relief interne */}
      <rect x="2" y="2" width="44" height="44" rx="14" fill={`url(#${gradId})`} />
      <rect x="2.75" y="2.75" width="42.5" height="42.5" rx="13.25" stroke={`url(#${shineId})`} strokeWidth="1.5" />

      {/* Vapeurs fines montant au-dessus de la cloche (plat chaud & rapide) */}
      <path
        d="M19.5 14.2C19.5 12.2 21.2 11.7 21.2 9.8"
        stroke="#FFE4B5"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
      <path
        d="M24 12.8C24 10.5 25.8 9.9 25.8 7.8"
        stroke="#FFFFFF"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <path
        d="M28.6 14.4C28.6 12.5 30.1 12 30.1 10.3"
        stroke="#FFE4B5"
        strokeWidth="2"
        strokeLinecap="round"
      />

      {/* Bouton supérieur de la cloche de service */}
      <circle cx="24" cy="17.2" r="2.2" fill="#FFF7EB" />

      {/* Dôme élégant de la cloche gastronomique */}
      <path
        d="M12.5 31.2C12.5 24.4 17.65 19.2 24 19.2C30.35 19.2 35.5 24.4 35.5 31.2H12.5Z"
        fill="#FFFFFF"
      />

      {/* Reflet courbé subtil sur la cloche */}
      <path
        d="M16.8 28.4C17.4 25.1 19.8 22.8 23.1 22.2"
        stroke="#CC5833"
        strokeOpacity="0.32"
        strokeWidth="2.1"
        strokeLinecap="round"
      />

      {/* Plateau de service qui forme un sourire accueillant */}
      <path
        d="M9.8 33.8C9.8 33.03 10.43 32.4 11.2 32.4H36.8C37.57 32.4 38.2 33.03 38.2 33.8C38.2 34.95 37.27 35.88 36.12 35.88H11.88C10.73 35.88 9.8 34.95 9.8 33.8Z"
        fill="#FFF7EB"
      />
      <path
        d="M17.5 38.3C19.6 39.4 22 39.9 24 39.9C26 39.9 28.4 39.4 30.5 38.3"
        stroke="#FFE4B5"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
};
