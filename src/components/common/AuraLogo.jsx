import React, { useId } from 'react';

/**
 * Crisp geometric AURA vector emblem: luminous neural prism + cosmic orbital ring.
 */
export default function AuraLogo({ size = 28, onClick, style = {} }) {
  const uid = useId().replace(/:/g, '');
  const radius = Math.round(size * 0.28);

  return (
    <div
      onClick={onClick}
      aria-label="AURA Logo"
      style={{
        width: `${size}px`,
        height: `${size}px`,
        borderRadius: `${radius}px`,
        overflow: 'hidden',
        boxShadow: '0 0 14px rgba(139, 92, 246, 0.35)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
        cursor: onClick ? 'pointer' : 'default',
        ...style
      }}
    >
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <linearGradient id={`${uid}_bg`} x1="6" y1="4" x2="58" y2="60" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#0B0719" />
            <stop offset="55%" stopColor="#150E31" />
            <stop offset="100%" stopColor="#0A1024" />
          </linearGradient>
          <linearGradient id={`${uid}_prism`} x1="18" y1="12" x2="46" y2="52" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#F5F3FF" />
            <stop offset="45%" stopColor="#A78BFA" />
            <stop offset="100%" stopColor="#38BDF8" />
          </linearGradient>
          <linearGradient id={`${uid}_ring`} x1="8" y1="44" x2="56" y2="20" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.95" />
            <stop offset="50%" stopColor="#8B5CF6" />
            <stop offset="100%" stopColor="#E879F9" stopOpacity="0.9" />
          </linearGradient>
          <radialGradient id={`${uid}_glow`} cx="50%" cy="42%" r="48%">
            <stop offset="0%" stopColor="#8B5CF6" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#8B5CF6" stopOpacity="0" />
          </radialGradient>
        </defs>

        <rect
          x="2"
          y="2"
          width="60"
          height="60"
          rx="16"
          fill={`url(#${uid}_bg)`}
          stroke={`url(#${uid}_ring)`}
          strokeOpacity="0.55"
          strokeWidth="1.6"
        />
        <circle cx="32" cy="30" r="24" fill={`url(#${uid}_glow)`} />

        {/* Back arc of cosmic orbital ring */}
        <path
          d="M12.5 39.5C9.5 34.5 16.5 25.5 29 20.5C41.5 15.5 52.5 16 54.5 21.5"
          stroke={`url(#${uid}_ring)`}
          strokeWidth="2.2"
          strokeLinecap="round"
          opacity="0.42"
        />

        {/* Architectural geometric 'A' Prism */}
        <path
          d="M32 12L48 49H40.6L36.9 40H27.1L23.4 49H16L32 12ZM29.4 33.8H34.6L32 27.1L29.4 33.8Z"
          fill={`url(#${uid}_prism)`}
        />

        {/* Front luminous orbital sweep */}
        <path
          d="M10.5 38.2C13.2 44.2 25.6 43.4 38.2 38.2C48.8 33.8 55.6 26.8 54.3 21.2"
          stroke={`url(#${uid}_ring)`}
          strokeWidth="2.6"
          strokeLinecap="round"
        />

        {/* Neural spark star */}
        <path
          d="M47 13.5L48.2 16.8L51.5 18L48.2 19.2L47 22.5L45.8 19.2L42.5 18L45.8 16.8L47 13.5Z"
          fill="#E0F2FE"
        />
      </svg>
    </div>
  );
}
