import React, { useState, useEffect } from 'react';

const COLOR_MAP = {
  yellow: { label: 'Yellow', bg: '#eab308' },
  green: { label: 'Green', bg: '#10b981' },
  blue: { label: 'Blue', bg: '#3b82f6' },
  pink: { label: 'Pink', bg: '#ec4899' }
};

export default function AnnotationNotePopover({
  annotation,
  position,
  onSaveNote,
  onRemove,
  onClose
}) {
  const [noteText, setNoteText] = useState(annotation?.note || '');

  useEffect(() => {
    setNoteText(annotation?.note || '');
  }, [annotation]);

  if (!annotation || !position) return null;

  // Viewport clamping
  const top = Math.max(10, Math.min(window.innerHeight - 240, position.top + 24));
  const left = Math.max(10, Math.min(window.innerWidth - 300, position.left));

  const colorMeta = COLOR_MAP[annotation.color] || COLOR_MAP.yellow;

  const handleSave = () => {
    onSaveNote(annotation.id, noteText);
    onClose();
  };

  return (
    <div
      style={{
        position: 'fixed',
        top: `${top}px`,
        left: `${left}px`,
        zIndex: 10000,
        width: '280px',
        backgroundColor: 'var(--bg-secondary)',
        border: '1px solid var(--border-color)',
        borderRadius: '10px',
        padding: '12px',
        boxShadow: '0 12px 32px rgba(0, 0, 0, 0.45), 0 0 14px rgba(99, 102, 241, 0.2)',
        display: 'flex',
        flexDirection: 'column',
        gap: '8px',
        animation: 'fade-in 0.15s ease-out'
      }}
      onClick={(e) => e.stopPropagation()}
    >
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <span
            style={{
              width: '10px',
              height: '10px',
              borderRadius: '50%',
              backgroundColor: colorMeta.bg
            }}
          />
          <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-primary)' }}>
            {annotation.targetType === 'code'
              ? `Line ${annotation.lineNumber} Annotation`
              : 'Problem Note'}
          </span>
        </div>

        <button
          onClick={onClose}
          style={{
            background: 'transparent',
            border: 'none',
            color: 'var(--text-muted)',
            cursor: 'pointer',
            fontSize: '0.78rem'
          }}
        >
          ✕
        </button>
      </div>

      {/* Author Attribution */}
      <div style={{ fontSize: '0.68rem', color: 'var(--text-secondary)' }}>
        By <strong>{annotation.senderName || 'You'}</strong>
        {annotation.createdAt && ` • ${new Date(annotation.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`}
      </div>

      {/* Note Textarea */}
      <textarea
        value={noteText}
        onChange={(e) => setNoteText(e.target.value)}
        placeholder="Add a thought, invariant, or note for your partner..."
        rows={3}
        style={{
          width: '100%',
          backgroundColor: 'var(--bg-tertiary)',
          border: '1px solid var(--border-color)',
          borderRadius: '6px',
          padding: '6px 8px',
          fontSize: '0.78rem',
          color: 'var(--text-primary)',
          outline: 'none',
          resize: 'none',
          fontFamily: 'Inter, sans-serif',
          lineHeight: 1.4
        }}
      />

      {/* Action Footer */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
        <button
          type="button"
          onClick={() => onRemove(annotation.id)}
          style={{
            padding: '4px 8px',
            backgroundColor: 'rgba(239, 68, 68, 0.12)',
            color: '#ef4444',
            border: '1px solid rgba(239, 68, 68, 0.3)',
            borderRadius: '4px',
            fontSize: '0.72rem',
            fontWeight: 600,
            cursor: 'pointer'
          }}
        >
          Remove
        </button>

        <button
          type="button"
          onClick={handleSave}
          style={{
            padding: '4px 12px',
            backgroundColor: 'var(--accent-color)',
            color: '#fff',
            border: 'none',
            borderRadius: '4px',
            fontSize: '0.72rem',
            fontWeight: 600,
            cursor: 'pointer'
          }}
        >
          Save Note
        </button>
      </div>
    </div>
  );
}
