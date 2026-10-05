import React, { useEffect, useState } from 'react';
import { soundEffects } from '../../utils/soundEffects';

export default function SessionRequestModal({ request, onAccept, onDecline }) {
  const [countdown, setCountdown] = useState(30);

  useEffect(() => {
    if (!request) return;
    setCountdown(30);

    // Play notification tune/chime immediately!
    soundEffects.playNotificationChime();

    const timer = setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          onDecline(request.requestId);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [request, onDecline]);

  if (!request) return null;

  const requesterName = request.requesterName || request.requesterId || 'Your Friend';
  const requesterAvatar = request.requesterAvatar || `https://api.dicebear.com/7.x/lorelei/svg?seed=${encodeURIComponent(requesterName)}&backgroundColor=b6e3f4,c0aede`;
  const problemName = request.problemContext?.problemTitle || request.problemContext?.problemSlug || 'A coding challenge';

  return (
    <div
      style={{
        position: 'fixed',
        top: '64px',
        right: '24px',
        zIndex: 99999,
        width: '380px',
        maxWidth: 'calc(100vw - 48px)',
        backgroundColor: 'var(--bg-secondary)',
        border: '1px solid var(--accent-color)',
        borderRadius: '16px',
        boxShadow: 'var(--shadow-modal)',
        overflow: 'hidden',
        animation: 'slide-in-right 0.3s cubic-bezier(0.16, 1, 0.3, 1)'
      }}
    >
      {/* Top Banner Accent */}
      <div
        style={{
          height: '4px',
          background: 'var(--aura-gradient)',
          width: '100%'
        }}
      />

      <div style={{ padding: '16px' }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px' }}>
          <img
            src={requesterAvatar}
            alt={requesterName}
            style={{
              width: '42px',
              height: '42px',
              borderRadius: '50%',
              objectFit: 'cover',
              flexShrink: 0,
              boxShadow: 'var(--aura-glow)',
              border: '2px solid var(--accent-color)'
            }}
          />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <h4 style={{ fontSize: '0.95rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                Incoming Session Request
              </h4>
              <span
                style={{
                  fontSize: '0.72rem',
                  fontWeight: 600,
                  color: countdown <= 10 ? 'var(--badge-error-text)' : 'var(--text-secondary)'
                }}
              >
                {countdown}s
              </span>
            </div>
            <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
              <strong style={{ color: 'var(--text-primary)' }}>{requesterName}</strong> wants to pair-program with you on{' '}
              <span style={{ color: 'var(--accent-color)', fontWeight: 600 }}>{problemName}</span>.
            </p>
          </div>
        </div>

        {/* Action Buttons */}
        <div style={{ display: 'flex', gap: '10px', marginTop: '16px' }}>
          <button
            onClick={() => onDecline(request.requestId)}
            style={{
              flex: 1,
              padding: '8px 12px',
              backgroundColor: 'var(--bg-tertiary)',
              color: 'var(--text-primary)',
              border: '1px solid var(--border-color)',
              borderRadius: '8px',
              fontSize: '0.85rem',
              fontWeight: 600,
              cursor: 'pointer',
              transition: 'all 0.15s ease'
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.backgroundColor = 'var(--bg-hover)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.backgroundColor = 'var(--bg-tertiary)';
            }}
          >
            Decline
          </button>
          <button
            onClick={() => onAccept(request.requestId)}
            style={{
              flex: 1.2,
              padding: '8px 12px',
              backgroundColor: '#10b981',
              color: '#ffffff',
              border: 'none',
              borderRadius: '8px',
              fontSize: '0.85rem',
              fontWeight: 700,
              cursor: 'pointer',
              boxShadow: '0 4px 12px rgba(16, 185, 129, 0.3)',
              transition: 'all 0.15s ease'
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.backgroundColor = '#059669';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.backgroundColor = '#10b981';
            }}
          >
            ✓ Accept & Join
          </button>
        </div>
      </div>
    </div>
  );
}
