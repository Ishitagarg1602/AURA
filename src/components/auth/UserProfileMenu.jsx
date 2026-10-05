import React, { useState, useRef, useEffect } from 'react';
import { useAuth, DEMO_ACCOUNTS } from '../../hooks/useAuth';

export default function UserProfileMenu({ onOpenAuthModal, isSocketConnected = false }) {
  const { user, isAuthenticated, logout, switchDemoUser } = useAuth();
  const [isOpen, setIsOpen] = useState(false);
  const menuRef = useRef(null);

  // Close dropdown on outside click
  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener('mousedown', handleOutsideClick);
    }
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [isOpen]);

  if (!isAuthenticated || !user) {
    return (
      <button
        onClick={onOpenAuthModal}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '8px',
          padding: '6px 14px',
          backgroundColor: 'var(--accent-color)',
          color: '#ffffff',
          border: 'none',
          borderRadius: '8px',
          fontSize: '0.85rem',
          fontWeight: 600,
          cursor: 'pointer',
          transition: 'all 0.15s ease'
        }}
      >
        <span>👤</span>
        <span>Sign In</span>
      </button>
    );
  }

  return (
    <div style={{ position: 'relative' }} ref={menuRef}>
      <button
        onClick={() => setIsOpen((prev) => !prev)}
        aria-label="User Profile Menu"
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          padding: '4px 10px 4px 6px',
          backgroundColor: 'var(--bg-tertiary)',
          border: '1px solid var(--border-color)',
          borderRadius: '20px',
          cursor: 'pointer',
          outline: 'none',
          transition: 'all 0.15s ease'
        }}
      >
        <div style={{ position: 'relative', width: '26px', height: '26px' }}>
          <img
            src={user.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(user.fullName || 'User')}`}
            alt={user.fullName}
            style={{
              width: '100%',
              height: '100%',
              borderRadius: '50%',
              objectFit: 'cover'
            }}
          />
          {/* Real-time online indicator dot */}
          <span
            title={isSocketConnected ? 'Connected live to Socket server' : 'Offline / Reconnecting'}
            style={{
              position: 'absolute',
              bottom: '-1px',
              right: '-1px',
              width: '8px',
              height: '8px',
              borderRadius: '50%',
              backgroundColor: isSocketConnected ? '#10b981' : '#f59e0b',
              border: '2px solid var(--bg-secondary)',
              boxShadow: isSocketConnected ? '0 0 6px #10b981' : 'none'
            }}
          />
        </div>
        <span
          style={{
            fontSize: '0.85rem',
            fontWeight: 600,
            color: 'var(--text-primary)',
            maxWidth: '120px',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap'
          }}
        >
          {user.fullName || user.email}
        </span>
        <span style={{ fontSize: '0.65rem', color: 'var(--text-secondary)' }}>▼</span>
      </button>

      {/* Profile Dropdown */}
      {isOpen && (
        <div
          style={{
            position: 'absolute',
            top: 'calc(100% + 8px)',
            right: 0,
            width: '260px',
            backgroundColor: 'var(--bg-secondary)',
            border: '1px solid var(--border-color)',
            borderRadius: '12px',
            boxShadow: 'var(--shadow-dropdown)',
            padding: '12px',
            zIndex: 1000,
            animation: 'fade-in 0.15s ease-out'
          }}
        >
          {/* Header Card */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              paddingBottom: '12px',
              marginBottom: '10px',
              borderBottom: '1px solid var(--border-color)'
            }}
          >
            <img
              src={user.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(user.fullName || 'User')}`}
              alt={user.fullName}
              style={{ width: '38px', height: '38px', borderRadius: '50%' }}
            />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div
                style={{
                  fontSize: '0.9rem',
                  fontWeight: 700,
                  color: 'var(--text-primary)',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap'
                }}
              >
                {user.fullName}
              </div>
              <div
                style={{
                  fontSize: '0.75rem',
                  color: 'var(--text-secondary)',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap'
                }}
              >
                {user.email}
              </div>
              <div
                style={{
                  fontSize: '0.68rem',
                  color: isSocketConnected ? 'var(--badge-success-text)' : 'var(--badge-warning-text)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                  marginTop: '2px'
                }}
              >
                <span>●</span>
                <span>{isSocketConnected ? 'Socket Live Presence' : 'Reconnecting...'}</span>
              </div>
            </div>
          </div>

          {/* Quick Demo Switcher Section */}
          <div style={{ marginBottom: '10px' }}>
            <span
              style={{
                display: 'block',
                fontSize: '0.7rem',
                fontWeight: 600,
                color: 'var(--text-muted)',
                textTransform: 'uppercase',
                marginBottom: '6px',
                letterSpacing: '0.5px'
              }}
            >
              Switch Account (Demo Testing)
            </span>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              {DEMO_ACCOUNTS.map((acc) => {
                const isCurrent = acc.userId === user.userId;
                return (
                  <button
                    key={acc.userId}
                    onClick={() => {
                      if (!isCurrent) {
                        switchDemoUser(acc);
                        setIsOpen(false);
                      }
                    }}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '6px 8px',
                      borderRadius: '6px',
                      border: isCurrent ? '1px solid var(--accent-color)' : '1px solid transparent',
                      backgroundColor: isCurrent ? 'var(--accent-light)' : 'transparent',
                      cursor: isCurrent ? 'default' : 'pointer',
                      textAlign: 'left'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <img
                        src={acc.avatar}
                        alt={acc.fullName}
                        style={{ width: '20px', height: '20px', borderRadius: '50%' }}
                      />
                      <span
                        style={{
                          fontSize: '0.8rem',
                          fontWeight: isCurrent ? 700 : 500,
                          color: isCurrent ? 'var(--accent-color)' : 'var(--text-primary)'
                        }}
                      >
                        {acc.fullName}
                      </span>
                    </div>
                    {isCurrent && (
                      <span style={{ fontSize: '0.7rem', color: 'var(--accent-color)', fontWeight: 700 }}>
                        Active
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Actions: Sign in with other account / Sign Out */}
          <div style={{ paddingTop: '8px', borderTop: '1px solid var(--border-color)', display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <button
              onClick={() => {
                setIsOpen(false);
                if (typeof onOpenAuthModal === 'function') onOpenAuthModal();
              }}
              style={{
                width: '100%',
                padding: '7px 10px',
                backgroundColor: 'var(--bg-tertiary)',
                border: '1px solid var(--border-color)',
                borderRadius: '6px',
                color: 'var(--text-primary)',
                fontSize: '0.8rem',
                fontWeight: 600,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                transition: 'all 0.15s ease'
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.borderColor = 'var(--accent-color)';
                e.currentTarget.style.color = 'var(--accent-color)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.borderColor = 'var(--border-color)';
                e.currentTarget.style.color = 'var(--text-primary)';
              }}
            >
              <span>➕</span>
              <span>Sign In with Custom Account</span>
            </button>

            <button
              onClick={() => {
                logout();
                setIsOpen(false);
              }}
              style={{
                width: '100%',
                padding: '7px 10px',
                backgroundColor: 'transparent',
                border: 'none',
                borderRadius: '6px',
                color: 'var(--badge-error-text)',
                fontSize: '0.8rem',
                fontWeight: 600,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                transition: 'background-color 0.15s ease'
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.backgroundColor = 'var(--badge-error-bg)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.backgroundColor = 'transparent';
              }}
            >
              <span>🚪</span>
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
