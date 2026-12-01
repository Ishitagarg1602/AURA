import React, { useState, useEffect } from 'react';

export default function ActiveSessionHeader({ session, friendProfile, onEndSession, problemSlug, onOpenWhiteboard }) {
  const [elapsedSec, setElapsedSec] = useState(0);

  useEffect(() => {
    setElapsedSec(0);
    const interval = setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(interval);
  }, [session?.sessionId]);

  const formatTimer = (seconds) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  const friendName = friendProfile?.fullName || 'Collaboration Partner';
  const friendAvatar = friendProfile?.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(friendName)}`;

  return (
    <div
      style={{
        padding: '10px 14px',
        backgroundColor: 'var(--bg-tertiary)',
        borderBottom: '1px solid var(--border-color)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '10px'
      }}
    >
      {/* Friend & Timer */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
        <div style={{ position: 'relative' }}>
          <img
            src={friendAvatar}
            alt={friendName}
            style={{ width: '32px', height: '32px', borderRadius: '50%', objectFit: 'cover' }}
          />
          <span
            style={{
              position: 'absolute',
              bottom: 0,
              right: 0,
              width: '8px',
              height: '8px',
              borderRadius: '50%',
              backgroundColor: '#10b981',
              boxShadow: '0 0 6px #10b981',
              border: '1.5px solid var(--bg-tertiary)'
            }}
          />
        </div>
        <div style={{ minWidth: 0 }}>
          <div
            style={{
              fontSize: '0.85rem',
              fontWeight: 700,
              color: 'var(--text-primary)',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap'
            }}
          >
            {friendName}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.72rem' }}>
            <span style={{ color: 'var(--badge-success-text)', fontWeight: 600 }}>● Live Session</span>
            <span style={{ color: 'var(--text-muted)' }}>•</span>
            <span style={{ color: 'var(--text-secondary)', fontFamily: 'monospace', display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
              <span>{formatTimer(elapsedSec)}</span>
            </span>
          </div>
        </div>
      </div>

      {/* Actions */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
        {onOpenWhiteboard && (
          <button
            onClick={onOpenWhiteboard}
            aria-label="Open Collaborative Whiteboard"
            title="Open Collaborative Whiteboard Modal"
            style={{
              padding: '5px 9px',
              backgroundColor: 'rgba(99, 102, 241, 0.15)',
              color: 'var(--accent-color)',
              border: '1px solid var(--accent-color)',
              borderRadius: '6px',
              fontSize: '0.72rem',
              fontWeight: 600,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
              transition: 'all 0.15s ease'
            }}
          >
            <span>🎨</span>
            <span>Whiteboard</span>
          </button>
        )}
        {problemSlug && (
          <span
            style={{
              fontSize: '0.7rem',
              padding: '3px 7px',
              backgroundColor: 'var(--bg-secondary)',
              border: '1px solid var(--border-color)',
              borderRadius: '4px',
              color: 'var(--text-secondary)'
            }}
          >
            {problemSlug}
          </span>
        )}
        <button
          onClick={onEndSession}
          aria-label="End Collaboration Session"
          title="End Collaboration Session"
          style={{
            padding: '5px 10px',
            backgroundColor: 'var(--badge-error-bg)',
            color: 'var(--badge-error-text)',
            border: '1px solid var(--badge-error-border)',
            borderRadius: '6px',
            fontSize: '0.75rem',
            fontWeight: 600,
            cursor: 'pointer',
            transition: 'all 0.15s ease'
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.backgroundColor = 'rgba(239, 68, 68, 0.25)';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.backgroundColor = 'var(--badge-error-bg)';
          }}
        >
          End
        </button>
      </div>
    </div>
  );
}
