import React from 'react';

export default function HeaderNavbar({
  autoSaveStatus = 'Saved',
  theme = 'dark',
  onToggleTheme = () => {}
}) {
  const isDark = theme === 'dark';

  return (
    <header style={{
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      padding: '10px 16px',
      backgroundColor: 'var(--bg-secondary)',
      borderBottom: '1px solid var(--border-color)',
      height: '48px'
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
        <h1 style={{ fontSize: '1.1rem', fontWeight: 600, color: 'var(--text-primary)' }}>AURA</h1>
        <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Coding Platform</span>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
        <div style={{
          display: 'flex',
          alignItems: 'center',
          gap: '6px',
          fontSize: '0.8rem',
          color: autoSaveStatus === 'Saving...' ? 'var(--accent-color)' : (autoSaveStatus === 'Saved' ? 'var(--badge-success-text)' : 'var(--text-secondary)'),
          fontWeight: 500,
          transition: 'color 0.2s ease'
        }}>
          {autoSaveStatus === 'Saving...' && (
            <span style={{ fontSize: '0.65rem', color: 'var(--accent-color)' }}>●</span>
          )}
          {autoSaveStatus === 'Saved' && (
            <span style={{ fontSize: '0.75rem', color: 'var(--badge-success-text)' }}>✓</span>
          )}
          <span>{autoSaveStatus}</span>
        </div>
        <button
          onClick={onToggleTheme}
          aria-label={isDark ? 'Switch to Light Theme' : 'Switch to Dark Theme'}
          title={isDark ? 'Switch to Light Theme' : 'Switch to Dark Theme'}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            padding: '4px 10px',
            backgroundColor: 'var(--bg-tertiary)',
            color: 'var(--text-primary)',
            border: '1px solid var(--border-color)',
            borderRadius: '4px',
            cursor: 'pointer',
            fontSize: '0.8rem',
            fontWeight: 500,
            outline: 'none'
          }}
        >
          <span>{isDark ? '☀️' : '🌙'}</span>
          <span>{isDark ? 'Light' : 'Dark'}</span>
        </button>
      </div>
    </header>
  );
}
