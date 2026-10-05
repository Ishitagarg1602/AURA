import React from 'react';
import UserProfileMenu from '../auth/UserProfileMenu';

export default function HeaderNavbar({
  autoSaveStatus = 'Saved',
  theme = 'dark',
  onToggleTheme = () => {},
  isAuraOpen = true,
  onToggleAura = () => {},
  onOpenAuthModal = () => {},
  isSocketConnected = false,
  hasActiveSession = false
}) {
  const isDark = theme === 'dark';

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
        zIndex: 1000,
        position: 'relative'
      }}
    >
      {/* Brand Logo & Tag */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
        <div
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
            boxShadow: 'var(--aura-glow)'
          }}
        >
          A
        </div>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px' }}>
          <h1 style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-primary)', letterSpacing: '0.2px' }}>
            AURA
          </h1>
          <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Coding Platform</span>
        </div>
      </div>

      {/* Right Controls: Auto-save, Theme Toggle, AURA Dock Button, User Profile */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
        {/* AutoSave Status Indicator */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            fontSize: '0.78rem',
            color:
              autoSaveStatus === 'Saving...'
                ? 'var(--accent-color)'
                : autoSaveStatus === 'Saved'
                ? 'var(--badge-success-text)'
                : 'var(--text-secondary)',
            fontWeight: 500,
            transition: 'color 0.2s ease',
            marginRight: '4px'
          }}
        >
          {autoSaveStatus === 'Saving...' && (
            <span style={{ fontSize: '0.65rem', color: 'var(--accent-color)' }}>●</span>
          )}
          {autoSaveStatus === 'Saved' && (
            <span style={{ fontSize: '0.75rem', color: 'var(--badge-success-text)' }}>✓</span>
          )}
          <span>{autoSaveStatus}</span>
        </div>

        {/* Theme Toggle Button */}
        <button
          onClick={onToggleTheme}
          aria-label={isDark ? 'Switch to Light Theme' : 'Switch to Dark Theme'}
          title={isDark ? 'Switch to Light Theme' : 'Switch to Dark Theme'}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            padding: '5px 10px',
            backgroundColor: 'var(--bg-tertiary)',
            color: 'var(--text-primary)',
            border: '1px solid var(--border-color)',
            borderRadius: '6px',
            cursor: 'pointer',
            fontSize: '0.78rem',
            fontWeight: 500,
            outline: 'none'
          }}
        >
          <span>{isDark ? '☀️' : '🌙'}</span>
          <span>{isDark ? 'Light' : 'Dark'}</span>
        </button>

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
          <span>⚡</span>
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
