import React from 'react';
import UserProfileMenu from '../auth/UserProfileMenu';

export default function HeaderNavbar({
  isAuraOpen = true,
  onToggleAura = () => {},
  onOpenAuthModal = () => {},
  isSocketConnected = false,
  hasActiveSession = false,
  onChangeView = () => {}
}) {
  return (
    <header
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '0 16px',
        backgroundColor: 'var(--bg-secondary)',
        borderBottom: '1px solid var(--border-color)',
        height: '48px',
        flexShrink: 0,
        zIndex: 1000,
        position: 'relative'
      }}
    >
      {/* Brand Logo & Tag */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
        <div
          onClick={() => onChangeView('workspace')}
          style={{
            width: '28px',
            height: '28px',
            borderRadius: '8px',
            background: 'var(--aura-gradient)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#fff',
            fontWeight: 800,
            fontSize: '0.9rem',
            boxShadow: 'var(--aura-glow)',
            cursor: 'pointer'
          }}
        >
          A
        </div>
        <div
          onClick={() => onChangeView('workspace')}
          style={{ display: 'flex', alignItems: 'baseline', gap: '8px', cursor: 'pointer' }}
        >
          <h1 style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-primary)', letterSpacing: '0.2px' }}>
            AURA
          </h1>
          <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Coding Platform</span>
        </div>
      </div>

      {/* Right Controls: AURA Dock Button & User Profile */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
        {/* AURA Sidebar Dock Toggle Button */}
        <button
          onClick={onToggleAura}
          aria-label={isAuraOpen ? 'Collapse AURA Panel' : 'Open AURA Panel'}
          title={isAuraOpen ? 'Collapse AURA Panel' : 'Open AURA Panel'}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            padding: '5px 12px',
            backgroundColor: isAuraOpen ? 'var(--accent-light)' : 'var(--bg-tertiary)',
            color: isAuraOpen ? 'var(--accent-color)' : 'var(--text-primary)',
            border: isAuraOpen ? '1px solid var(--accent-color)' : '1px solid var(--border-color)',
            borderRadius: '6px',
            cursor: 'pointer',
            fontSize: '0.8rem',
            fontWeight: 700,
            position: 'relative',
            transition: 'all 0.15s ease'
          }}
        >
          <span>AURA</span>
          {hasActiveSession && (
            <span
              style={{
                width: '7px',
                height: '7px',
                borderRadius: '50%',
                backgroundColor: '#10b981',
                boxShadow: '0 0 6px #10b981'
              }}
            />
          )}
        </button>

        {/* User Profile Menu / Sign In */}
        <UserProfileMenu onOpenAuthModal={onOpenAuthModal} isSocketConnected={isSocketConnected} />
      </div>
    </header>
  );
}
