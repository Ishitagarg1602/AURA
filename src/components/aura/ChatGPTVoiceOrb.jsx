import React from 'react';

export default function ChatGPTVoiceOrb({
  isCallActive = false,
  isCalling = false,
  isMuted = false,
  audioLevel = 0, // 0 to 100 amplitude
  friendProfile = {},
  callingLabel = 'Calling friend... waiting to pick up...',
  callingButtonText = 'Calling...',
  onToggleMute = () => {},
  onEndCall = () => {},
  onStartCall = () => {}
}) {
  const friendName = friendProfile?.fullName || 'Friend';
  const friendAvatar = friendProfile?.avatar || `https://api.dicebear.com/7.x/lorelei/svg?seed=${encodeURIComponent(friendName)}&backgroundColor=b6e3f4,c0aede`;

  // Calculate dynamic scale and glow based on real-time audio amplitude
  const normalizedLevel = Math.min(100, Math.max(0, audioLevel));
  const orbScale = 1 + (normalizedLevel / 100) * 0.35; // scales from 1.0 to 1.35
  const glowRadius = 20 + (normalizedLevel / 100) * 50; // glows up to 70px

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '24px 16px',
        backgroundColor: 'var(--bg-secondary)',
        borderRadius: '14px',
        border: '1px solid var(--border-color)',
        position: 'relative',
        overflow: 'hidden',
        minHeight: '310px'
      }}
    >
      {/* Subtle Ambient Backdrop */}
      <div
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: isCallActive
            ? 'radial-gradient(circle at center, var(--accent-light) 0%, transparent 65%)'
            : 'none',
          pointerEvents: 'none',
          zIndex: 0
        }}
      />

      {/* Main Content Layout */}
      <div
        style={{
          position: 'relative',
          zIndex: 1,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: '20px',
          width: '100%'
        }}
      >
        {/* Circular Voice Orb */}
        <div
          style={{
            position: 'relative',
            width: '132px',
            height: '132px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center'
          }}
        >
          {/* Concentric Outer Ripple Ring 1 */}
          <div
            style={{
              position: 'absolute',
              width: '100%',
              height: '100%',
              borderRadius: '50%',
              border: isCallActive ? '1.5px solid var(--accent-color)' : '1px dashed var(--border-color)',
              transform: `scale(${isCallActive ? orbScale * 1.22 : 1})`,
              transition: 'transform 0.08s ease-out, opacity 0.15s ease',
              opacity: isCallActive ? 0.45 : 0.25
            }}
          />

          {/* Concentric Outer Ripple Ring 2 */}
          <div
            style={{
              position: 'absolute',
              width: '100%',
              height: '100%',
              borderRadius: '50%',
              border: isCallActive ? '1px solid var(--accent-color)' : '1px solid transparent',
              transform: `scale(${isCallActive ? orbScale * 1.44 : 1})`,
              transition: 'transform 0.12s ease-out, opacity 0.15s ease',
              opacity: isCallActive ? 0.22 : 0
            }}
          />

          {/* Core Orb */}
          <div
            style={{
              width: '108px',
              height: '108px',
              borderRadius: '50%',
              background: isCallActive
                ? isMuted
                  ? '#b87424'
                  : 'var(--aura-gradient)'
                : isCalling
                ? 'var(--accent-color)'
                : 'var(--bg-tertiary)',
              border: !isCallActive && !isCalling ? '2px solid var(--border-strong)' : 'none',
              transform: `scale(${isCallActive ? orbScale : 1})`,
              boxShadow: isCallActive
                ? isMuted
                  ? '0 0 12px rgba(184, 116, 36, 0.25)'
                  : `0 0 ${Math.round(glowRadius * 0.45)}px rgba(112, 98, 181, 0.35)`
                : isCalling
                ? '0 0 14px rgba(112, 98, 181, 0.28)'
                : '0 2px 8px rgba(0, 0, 0, 0.12)',
              transition: 'transform 0.08s ease-out, box-shadow 0.1s ease',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              position: 'relative',
              overflow: 'hidden'
            }}
          >
            {/* Avatar inside orb core */}
            <img
              src={friendAvatar}
              alt={friendName}
              style={{
                width: '72px',
                height: '72px',
                borderRadius: '50%',
                objectFit: 'cover',
                border: '2px solid var(--bg-secondary)',
                opacity: isMuted ? 0.65 : 0.95
              }}
            />
          </div>
        </div>

        {/* Status Text & Indicator */}
        <div style={{ textAlign: 'center' }}>
          <div
            style={{
              fontSize: '0.96rem',
              fontWeight: 700,
              color: 'var(--text-primary)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px'
            }}
          >
            <span>{friendName}</span>
            {isCallActive && (
              <span
                style={{
                  fontSize: '0.68rem',
                  padding: '2px 8px',
                  backgroundColor: isMuted ? 'var(--badge-warning-bg)' : 'var(--badge-success-bg)',
                  color: isMuted ? 'var(--badge-warning-text)' : 'var(--badge-success-text)',
                  border: `1px solid ${isMuted ? 'var(--badge-warning-border)' : 'var(--badge-success-border)'}`,
                  borderRadius: '12px',
                  fontWeight: 600
                }}
              >
                {isMuted ? 'Muted' : 'Live Connected'}
              </span>
            )}
          </div>

          <p
            style={{
              fontSize: '0.78rem',
              color: 'var(--text-secondary)',
              marginTop: '4px',
              minHeight: '20px'
            }}
          >
            {isCallActive
              ? isMuted
                ? 'Your microphone is muted'
                : normalizedLevel > 15
                ? 'Speaking now...'
                : 'Listening in real-time...'
              : isCalling
              ? callingLabel
              : 'Start a live voice conversation with zero delay'}
          </p>
        </div>

        {/* Equalizer Audio Spectrum Bar (when active) */}
        {isCallActive && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
              height: '24px'
            }}
          >
            {[0.4, 0.8, 1.2, 0.6, 1.0, 0.5, 0.9, 0.3].map((multiplier, idx) => {
              const barHeight = Math.max(4, Math.min(22, (normalizedLevel / 100) * 22 * multiplier));
              return (
                <div
                  key={idx}
                  style={{
                    width: '3px',
                    height: `${barHeight}px`,
                    backgroundColor: isMuted ? 'var(--text-muted)' : 'var(--accent-color)',
                    borderRadius: '2px',
                    transition: 'height 0.08s ease'
                  }}
                />
              );
            })}
          </div>
        )}

        {/* Voice Controls Action Bar */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginTop: '4px' }}>
          {isCallActive ? (
            <>
              {/* Mute / Unmute Button */}
              <button
                onClick={onToggleMute}
                style={{
                  padding: '9px 16px',
                  backgroundColor: isMuted ? 'var(--badge-warning-bg)' : 'var(--bg-tertiary)',
                  color: isMuted ? 'var(--badge-warning-text)' : 'var(--text-primary)',
                  border: isMuted ? '1px solid var(--badge-warning-border)' : '1px solid var(--border-color)',
                  borderRadius: '24px',
                  fontSize: '0.82rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  transition: 'all 0.15s ease'
                }}
              >
                {isMuted ? (
                  <>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <line x1="1" y1="1" x2="23" y2="23"></line>
                      <path d="M9 9v3a3 3 0 0 0 5.12 2.12M15 9.34V4a3 3 0 0 0-5.94-.6"></path>
                      <path d="M17 16.95A7 7 0 0 1 5 12v-2m14 0v2a7 7 0 0 1-.11 1.23"></path>
                      <line x1="12" y1="19" x2="12" y2="23"></line>
                      <line x1="8" y1="23" x2="16" y2="23"></line>
                    </svg>
                    <span>Unmute</span>
                  </>
                ) : (
                  <>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"></path>
                      <path d="M19 10v2a7 7 0 0 1-14 0v-2"></path>
                      <line x1="12" y1="19" x2="12" y2="23"></line>
                      <line x1="8" y1="23" x2="16" y2="23"></line>
                    </svg>
                    <span>Mute</span>
                  </>
                )}
              </button>

              {/* End Call Button (softened crimson retaining destructive meaning) */}
              <button
                onClick={onEndCall}
                style={{
                  padding: '9px 18px',
                  backgroundColor: '#c94a4a',
                  color: '#ffffff',
                  border: '1px solid rgba(201, 74, 74, 0.45)',
                  borderRadius: '24px',
                  fontSize: '0.82rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  transition: 'all 0.15s ease'
                }}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M10.68 13.31a16 16 0 0 0 3.41 2.6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7 2 2 0 0 1 1.72 2v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.42 19.42 0 0 1-3.33-2.67m-2.67-3.33a19.79 19.79 0 0 1-3.07-8.63A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91"></path>
                  <line x1="23" y1="1" x2="1" y2="23"></line>
                </svg>
                <span>End Call</span>
              </button>
            </>
          ) : (
            <button
              onClick={onStartCall}
              disabled={isCalling}
              style={{
                padding: '10px 22px',
                backgroundColor: 'var(--accent-color)',
                color: '#ffffff',
                border: 'none',
                borderRadius: '24px',
                fontSize: '0.86rem',
                fontWeight: 700,
                cursor: isCalling ? 'not-allowed' : 'pointer',
                opacity: isCalling ? 0.7 : 1,
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                transition: 'all 0.15s ease'
              }}
            >
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"></path>
              </svg>
              <span>{isCalling ? callingButtonText : 'Start Voice Call'}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
