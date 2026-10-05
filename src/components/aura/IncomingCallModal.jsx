import React, { useEffect } from 'react';
import { soundEffects } from '../../utils/soundEffects';

export default function IncomingCallModal({ incomingCall, onAccept, onDecline }) {
  useEffect(() => {
    if (incomingCall) {
      soundEffects.playRingtone();
    }
    return () => {
      soundEffects.stopRingtone();
    };
  }, [incomingCall]);

  if (!incomingCall) return null;

  const callerName = incomingCall.callerName || 'Your Friend';
  const callerAvatar = incomingCall.callerAvatar || `https://api.dicebear.com/7.x/lorelei/svg?seed=${encodeURIComponent(callerName)}&backgroundColor=b6e3f4,c0aede`;

  return (
    <div
      style={{
        position: 'fixed',
        top: '64px',
        right: '24px',
        zIndex: 99999,
        width: '360px',
        maxWidth: 'calc(100vw - 48px)',
        backgroundColor: 'var(--bg-secondary)',
        border: '1px solid #10b981',
        borderRadius: '16px',
        boxShadow: '0 10px 30px rgba(16, 185, 129, 0.25)',
        overflow: 'hidden',
        animation: 'slide-in-right 0.3s cubic-bezier(0.16, 1, 0.3, 1)'
      }}
    >
      <div
        style={{
          height: '4px',
          background: 'linear-gradient(90deg, #10b981, #6366f1, #ec4899)',
          width: '100%'
        }}
      />

      <div style={{ padding: '16px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div style={{ position: 'relative' }}>
            <img
              src={callerAvatar}
              alt={callerName}
              style={{
                width: '48px',
                height: '48px',
                borderRadius: '50%',
                objectFit: 'cover',
                border: '2px solid #10b981',
                boxShadow: '0 0 12px rgba(16, 185, 129, 0.4)'
              }}
            />
            <div
              style={{
                position: 'absolute',
                top: '-2px',
                right: '-2px',
                width: '12px',
                height: '12px',
                borderRadius: '50%',
                backgroundColor: '#10b981',
                animation: 'aura-pulse 1s infinite'
              }}
            />
          </div>

          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: '0.75rem', fontWeight: 600, color: '#10b981', letterSpacing: '0.5px' }}>
              INCOMING VOICE CALL
            </div>
            <h4
              style={{
                fontSize: '1rem',
                fontWeight: 700,
                color: 'var(--text-primary)',
                marginTop: '2px',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap'
              }}
            >
              {callerName}
            </h4>
            <p style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '2px' }}>
              Wants to start live pair-programming call
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '10px', marginTop: '16px' }}>
          <button
            onClick={onDecline}
            style={{
              flex: 1,
              padding: '9px 12px',
              backgroundColor: 'var(--badge-error-bg)',
              color: 'var(--badge-error-text)',
              border: '1px solid var(--badge-error-border)',
              borderRadius: '10px',
              fontSize: '0.85rem',
              fontWeight: 600,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px',
              transition: 'all 0.15s ease'
            }}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M10.68 13.31a16 16 0 0 0 3.41 2.6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7 2 2 0 0 1 1.72 2v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.42 19.42 0 0 1-3.33-2.67m-2.67-3.33a19.79 19.79 0 0 1-3.07-8.63A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91"></path>
              <line x1="23" y1="1" x2="1" y2="23"></line>
            </svg>
            <span>Decline</span>
          </button>

          <button
            onClick={onAccept}
            style={{
              flex: 1.2,
              padding: '9px 12px',
              backgroundColor: '#10b981',
              color: '#ffffff',
              border: 'none',
              borderRadius: '10px',
              fontSize: '0.85rem',
              fontWeight: 700,
              cursor: 'pointer',
              boxShadow: '0 4px 14px rgba(16, 185, 129, 0.4)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px',
              transition: 'all 0.15s ease'
            }}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"></path>
            </svg>
            <span>Accept Call</span>
          </button>
        </div>
      </div>
    </div>
  );
}
