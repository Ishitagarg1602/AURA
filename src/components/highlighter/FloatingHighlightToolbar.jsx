import React from 'react';

const HIGHLIGHT_COLORS = [
  { id: 'yellow', label: 'Yellow', bg: '#eab308', border: '#ca8a04' },
  { id: 'green', label: 'Green', bg: '#10b981', border: '#059669' },
  { id: 'blue', label: 'Blue', bg: '#3b82f6', border: '#2563eb' },
  { id: 'pink', label: 'Pink', bg: '#ec4899', border: '#db2777' }
];

export default function FloatingHighlightToolbar({
  position,
  onSelectColor,
  onClose
}) {
  if (!position) return null;

  // Ensure toolbar stays within viewport bounds
  const top = Math.max(10, position.top - 46);
  const left = Math.max(10, Math.min(window.innerWidth - 220, position.left));

  return (
    <div
      style={{
        position: 'fixed',
        top: `${top}px`,
        left: `${left}px`,
        zIndex: 9999,
        display: 'flex',
        alignItems: 'center',
        gap: '6px',
        padding: '5px 8px',
        backgroundColor: 'var(--bg-secondary)',
        border: '1px solid var(--border-color)',
        borderRadius: '24px',
        boxShadow: '0 8px 24px rgba(0, 0, 0, 0.4), 0 0 10px rgba(99, 102, 241, 0.25)',
        animation: 'fade-in 0.15s ease-out',
        backdropFilter: 'blur(8px)'
      }}
      onMouseDown={(e) => e.stopPropagation()}
    >
      <span style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-secondary)', paddingLeft: '4px' }}>
        Highlight:
      </span>

      {/* 4 Colors: Yellow, Green, Blue, Pink */}
      {HIGHLIGHT_COLORS.map((col) => (
        <button
          key={col.id}
          type="button"
          title={`Highlight in ${col.label}`}
          aria-label={`Highlight in ${col.label}`}
          onClick={() => onSelectColor(col.id)}
          style={{
            width: '20px',
            height: '20px',
            borderRadius: '50%',
            backgroundColor: col.bg,
            border: `1.5px solid ${col.border}`,
            cursor: 'pointer',
            padding: 0,
            transition: 'transform 0.15s ease',
            boxShadow: `0 0 6px ${col.bg}66`
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.transform = 'scale(1.25)';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.transform = 'scale(1)';
          }}
        />
      ))}

      {/* Close button */}
      <button
        type="button"
        title="Dismiss toolbar"
        onClick={onClose}
        style={{
          background: 'transparent',
          border: 'none',
          color: 'var(--text-muted)',
          cursor: 'pointer',
          padding: '2px 4px',
          fontSize: '0.75rem',
          lineHeight: 1
        }}
      >
        ✕
      </button>
    </div>
  );
}
