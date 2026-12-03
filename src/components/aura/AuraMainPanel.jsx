import React, { useState } from 'react';
import TalkWithAiPane from './TalkWithAiPane';
import TalkWithFriendPane from './TalkWithFriendPane';

export default function AuraMainPanel({
  isOpen = true,
  onToggleOpen,
  problemSlug,
  problemTitle,
  language,
  code,
  executionState,
  socketHook,
  webRtcHook,
  width = 420,
  onAiTurnUsed = () => {}
}) {
  const [activeTab, setActiveTab] = useState('ai'); // 'ai' | 'friend'

  const { activeSession } = socketHook || {};

  if (!isOpen) return null;

  const panelWidth = typeof width === 'number' ? `${width}px` : (width || '420px');

  return (
    <aside
      aria-label="AURA Assistant and Collaboration Panel"
      style={{
        width: panelWidth,
        maxWidth: '100%',
        height: '100%',
        backgroundColor: 'var(--bg-secondary)',
        borderLeft: '1px solid var(--border-color)',
        display: 'flex',
        flexDirection: 'column',
        position: 'relative',
        zIndex: 10,
        boxShadow: '-4px 0 20px rgba(0, 0, 0, 0.25)',
        flexShrink: 0
      }}
    >
      {/* AURA Header Bar */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '8px 10px',
          backgroundColor: 'var(--bg-secondary)',
          borderBottom: '1px solid var(--border-color)',
          minHeight: '48px',
          boxShadow: '0 1px 3px rgba(0, 0, 0, 0.1)',
          gap: '8px',
          flexShrink: 0,
          minWidth: 0
        }}
      >
        {/* Compact Brand Logo ("A" matching main top-left app logo) */}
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
            boxShadow: 'var(--aura-glow)',
            flexShrink: 0
          }}
        >
          A
        </div>

        {/* Tab Switcher: Talk with AI | Talk with Friend */}
        <div
          style={{
            flex: 1,
            minWidth: 0,
            display: 'flex',
            backgroundColor: 'var(--bg-tertiary)',
            padding: '3px',
            borderRadius: '10px',
            border: '1px solid var(--border-color)',
            gap: '3px'
          }}
        >
          <button
            onClick={() => setActiveTab('ai')}
            style={{
              flex: '1 1 0',
              minWidth: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '4px',
              padding: '5px 6px',
              borderRadius: '7px',
              border: 'none',
              backgroundColor: activeTab === 'ai' ? 'var(--accent-color)' : 'transparent',
              color: activeTab === 'ai' ? '#ffffff' : 'var(--text-secondary)',
              fontSize: '0.75rem',
              fontWeight: activeTab === 'ai' ? 700 : 500,
              cursor: 'pointer',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              boxShadow: activeTab === 'ai' ? 'var(--aura-glow)' : 'none',
              transition: 'all 0.15s ease'
            }}
          >
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" style={{ flexShrink: 0 }}><rect x="3" y="11" width="18" height="10" rx="2"/><circle cx="12" cy="5" r="2"/><path d="M12 7v4"/><line x1="8" y1="16" x2="8" y2="16"/><line x1="16" y1="16" x2="16" y2="16"/></svg>
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>Talk with AI</span>
          </button>

          <button
            onClick={() => setActiveTab('friend')}
            style={{
              flex: '1 1 0',
              minWidth: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '4px',
              padding: '5px 6px',
              borderRadius: '7px',
              border: 'none',
              backgroundColor: activeTab === 'friend' ? 'var(--accent-color)' : 'transparent',
              color: activeTab === 'friend' ? '#ffffff' : 'var(--text-secondary)',
              fontSize: '0.75rem',
              fontWeight: activeTab === 'friend' ? 700 : 500,
              cursor: 'pointer',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              position: 'relative',
              boxShadow: activeTab === 'friend' ? 'var(--aura-glow)' : 'none',
              transition: 'all 0.15s ease'
            }}
          >
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" style={{ flexShrink: 0 }}><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>Talk with Friend</span>
            {activeSession && (
              <span
                title="Active collaboration session live"
                style={{
                  width: '7px',
                  height: '7px',
                  borderRadius: '50%',
                  backgroundColor: '#10b981',
                  boxShadow: '0 0 8px #10b981',
                  flexShrink: 0
                }}
              />
            )}
          </button>
        </div>

        {/* Close / Collapse Toggle */}
        <button
          onClick={onToggleOpen}
          aria-label="Close AURA Panel"
          title="Collapse AURA Panel"
          style={{
            background: 'transparent',
            border: 'none',
            color: 'var(--text-muted)',
            fontSize: '0.9rem',
            cursor: 'pointer',
            padding: '6px',
            borderRadius: '6px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            lineHeight: 1,
            flexShrink: 0
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.color = 'var(--text-primary)';
            e.currentTarget.style.backgroundColor = 'var(--bg-tertiary)';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.color = 'var(--text-muted)';
            e.currentTarget.style.backgroundColor = 'transparent';
          }}
        >
          ✕
        </button>
      </div>

      {/* Main Content Area */}
      <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
        {activeTab === 'ai' ? (
          <TalkWithAiPane
            problemSlug={problemSlug}
            problemTitle={problemTitle}
            language={language}
            code={code}
            executionState={executionState}
            onAiTurnUsed={onAiTurnUsed}
          />
        ) : (
          <TalkWithFriendPane
            problemSlug={problemSlug}
            problemTitle={problemTitle}
            socketHook={socketHook}
            webRtcHook={webRtcHook}
          />
        )}
      </div>
    </aside>
  );
}
