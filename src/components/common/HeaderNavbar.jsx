import React from 'react';
import UserProfileMenu from '../auth/UserProfileMenu';
import AuraLogo from './AuraLogo';

export default function HeaderNavbar({
  isAuraOpen = true,
  onToggleAura = () => {},
  onOpenAuthModal = () => {},
  isSocketConnected = false,
  hasActiveSession = false,
  onChangeView = () => {},
  onOpenVisualizer = () => {},
  isVisualizerOpen = false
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
        <AuraLogo size={28} onClick={() => onChangeView('workspace')} />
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

      {/* Right Controls: Graphical Learning, AURA Dock Button & User Profile */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
        {/* Main-Screen Graphical Learning Button */}
        <button
          type="button"
          onClick={onOpenVisualizer}
          title="Open Graphical Learning Algorithm Visualizer"
          aria-label="Graphical Learning"
          className={`aura-graphical-btn${isVisualizerOpen ? ' is-active' : ''}`}
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <line x1="18" y1="20" x2="18" y2="10" />
            <line x1="12" y1="20" x2="12" y2="4" />
            <line x1="6" y1="20" x2="6" y2="14" />
          </svg>
          <span>Graphical Learning</span>
        </button>

        {/* Attractive AURA Activation Pill Button */}
        <button
          type="button"
          onClick={onToggleAura}
          aria-label={isAuraOpen ? 'Collapse AURA Panel' : 'Open AURA Panel'}
          title={isAuraOpen ? 'Collapse AURA Panel' : 'Open AURA Panel'}
          className={`aura-activate-btn${isAuraOpen ? ' is-active' : ''}`}
        >
          <AuraLogo size={18} style={{ boxShadow: 'none', borderRadius: '5px' }} />
          <span className="aura-activate-label">AURA</span>
          <span
            className={`aura-activate-dot${isAuraOpen ? ' is-on' : ''}${hasActiveSession ? ' is-session' : ''}`}
          />
        </button>

        {/* User Profile Menu / Sign In */}
        <UserProfileMenu onOpenAuthModal={onOpenAuthModal} isSocketConnected={isSocketConnected} />
      </div>
    </header>
  );
}
