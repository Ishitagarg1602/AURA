import React from 'react';

/**
 * ChatGPT-style Blue Waveform circular icon button (exact match to user screenshot).
 */
export function VoiceWaveButton({ isActive = false, onClick, title, size = 36 }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title || (isActive ? 'Stop AURA Voice' : 'Start AURA Voice')}
      aria-label={title || (isActive ? 'Stop AURA Voice' : 'Start AURA Voice')}
      style={{
        width: `${size}px`,
        height: `${size}px`,
        borderRadius: '50%',
        backgroundColor: isActive ? '#dc2626' : '#2563eb',
        border: 'none',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        cursor: 'pointer',
        flexShrink: 0,
        boxShadow: isActive ? '0 0 14px rgba(220, 38, 38, 0.45)' : '0 2px 10px rgba(37, 99, 235, 0.35)',
        transition: 'transform 0.15s ease, background-color 0.2s ease'
      }}
      onMouseEnter={(e) => { e.currentTarget.style.transform = 'scale(1.06)'; }}
      onMouseLeave={(e) => { e.currentTarget.style.transform = 'scale(1)'; }}
    >
      {isActive ? (
        <span style={{ width: '11px', height: '11px', borderRadius: '2px', backgroundColor: '#ffffff' }} />
      ) : (
        <svg width={Math.round(size * 0.56)} height={Math.round(size * 0.56)} viewBox="0 0 24 24" fill="none">
          <rect x="4" y="9" width="2.4" height="6" rx="1.2" fill="#ffffff" />
          <rect x="8.8" y="4.5" width="2.4" height="15" rx="1.2" fill="#ffffff" />
          <rect x="13.6" y="7" width="2.4" height="10" rx="1.2" fill="#ffffff" />
          <rect x="18.4" y="9.5" width="2.4" height="5" rx="1.2" fill="#ffffff" />
        </svg>
      )}
    </button>
  );
}

/**
 * ChatGPT-style Glowing Blue-White Cloud Orb for AURA Voice Mode.
 */
export default function AuraBlueCloudOrb({
  voiceState = 'standby', // 'standby' | 'listening' | 'hearing' | 'thinking' | 'speaking' | 'error'
  audioLevel = 0,
  onClick
}) {
  const isActive = voiceState !== 'standby' && voiceState !== 'error';
  const normalized = Math.min(100, Math.max(0, audioLevel));
  const scale = isActive
    ? voiceState === 'speaking'
      ? 1.03 + (normalized / 100) * 0.14
      : voiceState === 'hearing'
      ? 1.02 + (normalized / 100) * 0.16
      : 1.01
    : 0.96;

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '18px 12px 8px',
        width: '100%'
      }}
    >
      <style>{`
        @keyframes auraCloudSpin {
          0% { transform: rotate(0deg) scale(1); }
          50% { transform: rotate(180deg) scale(1.06); }
          100% { transform: rotate(360deg) scale(1); }
        }
        @keyframes auraCloudDrift {
          0%, 100% { transform: translate(0px, 0px) scale(1); }
          50% { transform: translate(6px, -8px) scale(1.08); }
        }
      `}</style>

      <div
        role="button"
        tabIndex={0}
        onClick={onClick}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') onClick?.(); }}
        aria-label={isActive ? 'Tap to stop AURA Voice' : 'Tap to speak with AURA'}
        style={{
          position: 'relative',
          width: '158px',
          height: '158px',
          borderRadius: '50%',
          cursor: 'pointer',
          transform: `scale(${scale})`,
          transition: 'transform 0.14s ease-out, box-shadow 0.25s ease',
          background: 'radial-gradient(circle at 38% 24%, #4f8dfd 0%, #2563eb 38%, #1d4ed8 65%, #dbeafe 100%)',
          boxShadow: isActive
            ? `0 0 ${26 + Math.round(normalized * 0.45)}px rgba(59, 130, 246, 0.55), inset 0 -18px 34px rgba(255, 255, 255, 0.72)`
            : '0 0 22px rgba(59, 130, 246, 0.25), inset 0 -14px 28px rgba(255, 255, 255, 0.55)',
          overflow: 'hidden'
        }}
      >
        {/* Top bright blue atmospheric swirl */}
        <div
          style={{
            position: 'absolute',
            inset: '-18%',
            background:
              'radial-gradient(circle at 62% 22%, rgba(37, 99, 235, 0.95) 0%, rgba(96, 165, 250, 0.6) 36%, transparent 64%),' +
              'radial-gradient(circle at 32% 72%, rgba(255, 255, 255, 0.96) 0%, rgba(219, 234, 254, 0.85) 45%, transparent 72%)',
            animation: isActive ? 'auraCloudSpin 7s linear infinite' : 'auraCloudSpin 16s linear infinite',
            filter: 'blur(6px)'
          }}
        />
        {/* Soft white lower cloud wave */}
        <div
          style={{
            position: 'absolute',
            left: '-12%',
            right: '-12%',
            bottom: '-18%',
            height: '72%',
            borderRadius: '50%',
            background: 'radial-gradient(ellipse at 52% 65%, #ffffff 0%, #eff6ff 52%, rgba(147, 197, 253, 0.15) 85%, transparent 100%)',
            animation: isActive ? 'auraCloudDrift 3.2s ease-in-out infinite' : 'auraCloudDrift 6s ease-in-out infinite',
            filter: 'blur(4px)'
          }}
        />
        {/* Inner specular sheen */}
        <div
          style={{
            position: 'absolute',
            inset: 0,
            borderRadius: '50%',
            background: 'radial-gradient(circle at 50% 15%, rgba(255, 255, 255, 0.35), transparent 55%)'
          }}
        />
      </div>
    </div>
  );
}
