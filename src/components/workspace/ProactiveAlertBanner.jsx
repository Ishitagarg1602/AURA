import React, { useState } from 'react';

/**
 * ProactiveAlertBanner Component
 * Displays real-time AST intention-implementation warnings and infinite loop detection
 * above the Monaco editor.
 */
export default function ProactiveAlertBanner({
  alerts = [],
  onJumpToLine = () => {},
  onDismissAlert = () => {}
}) {
  const [currentIndex, setCurrentIndex] = useState(0);

  if (!alerts || alerts.length === 0) return null;

  // Ensure index is within range if alerts change
  const activeIndex = Math.min(currentIndex, alerts.length - 1);
  const alert = alerts[activeIndex];
  if (!alert) return null;

  const severity = String(alert.severity || 'warning').toLowerCase();
  
  // Severity-dependent colors
  let bannerBg = 'rgba(245, 158, 11, 0.12)';
  let bannerBorder = 'rgba(245, 158, 11, 0.35)';
  let textColor = 'var(--text-primary)';
  let badgeBg = 'rgba(245, 158, 11, 0.2)';
  let badgeText = '#f59e0b';
  let icon = '⚠️';

  if (severity === 'critical') {
    bannerBg = 'rgba(239, 68, 68, 0.12)';
    bannerBorder = 'rgba(239, 68, 68, 0.4)';
    badgeBg = 'rgba(239, 68, 68, 0.2)';
    badgeText = '#ef4444';
    icon = '🚨';
  } else if (severity === 'high') {
    bannerBg = 'rgba(249, 115, 22, 0.12)';
    bannerBorder = 'rgba(249, 115, 22, 0.35)';
    badgeBg = 'rgba(249, 115, 22, 0.2)';
    badgeText = '#f97316';
    icon = '⚡';
  }

  const handlePrev = (e) => {
    e.stopPropagation();
    setCurrentIndex((prev) => (prev > 0 ? prev - 1 : alerts.length - 1));
  };

  const handleNext = (e) => {
    e.stopPropagation();
    setCurrentIndex((prev) => (prev < alerts.length - 1 ? prev + 1 : 0));
  };

  const lineNum = alert.lineNumber || alert.line || null;

  return (
    <div
      role="alert"
      className="proactive-alert-banner"
      style={{
        backgroundColor: bannerBg,
        borderBottom: `1px solid ${bannerBorder}`,
        borderLeft: `4px solid ${badgeText}`,
        padding: '7px 14px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '12px',
        fontSize: '0.8rem',
        color: textColor,
        zIndex: 5,
        transition: 'all 0.2s ease',
        animation: 'aura-fade-in 0.2s ease'
      }}
    >
      {/* Alert Content Left */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flex: 1, minWidth: 0 }}>
        {/* Severity & Icon */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
          <span style={{ fontSize: '1rem', lineHeight: 1 }}>{icon}</span>
          <span
            style={{
              padding: '2px 7px',
              borderRadius: '4px',
              backgroundColor: badgeBg,
              color: badgeText,
              fontWeight: 700,
              fontSize: '0.68rem',
              letterSpacing: '0.4px',
              textTransform: 'uppercase'
            }}
          >
            {severity}
          </span>
        </div>

        {/* Message */}
        <div
          style={{
            flex: 1,
            minWidth: 0,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
            lineHeight: 1.4
          }}
          title={alert.message}
        >
          <strong style={{ color: badgeText, marginRight: '6px' }}>
            {alert.alertType ? alert.alertType.replace(/_/g, ' ') : 'AI Advisory'}:
          </strong>
          <span>{alert.message}</span>
        </div>

        {/* Jump-to-line Button */}
        {lineNum && (
          <button
            onClick={() => onJumpToLine(lineNum)}
            title={`Focus line ${lineNum} in editor`}
            style={{
              padding: '2px 8px',
              borderRadius: '4px',
              backgroundColor: 'var(--bg-tertiary)',
              border: `1px solid ${bannerBorder}`,
              color: 'var(--text-primary)',
              fontSize: '0.72rem',
              fontWeight: 600,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
              flexShrink: 0,
              transition: 'all 0.15s ease'
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.backgroundColor = badgeBg;
              e.currentTarget.style.color = badgeText;
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.backgroundColor = 'var(--bg-tertiary)';
              e.currentTarget.style.color = 'var(--text-primary)';
            }}
          >
            <span>📍 Line {lineNum}</span>
          </button>
        )}
      </div>

      {/* Controls Right: Pagination & Dismiss */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
        {alerts.length > 1 && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '3px', fontSize: '0.7rem', color: 'var(--text-muted)' }}>
            <button
              onClick={handlePrev}
              title="Previous Alert"
              style={{
                background: 'transparent',
                border: 'none',
                color: 'var(--text-secondary)',
                cursor: 'pointer',
                padding: '2px 4px',
                fontSize: '0.75rem',
                borderRadius: '3px'
              }}
            >
              ◀
            </button>
            <span>
              {activeIndex + 1}/{alerts.length}
            </span>
            <button
              onClick={handleNext}
              title="Next Alert"
              style={{
                background: 'transparent',
                border: 'none',
                color: 'var(--text-secondary)',
                cursor: 'pointer',
                padding: '2px 4px',
                fontSize: '0.75rem',
                borderRadius: '3px'
              }}
            >
              ▶
            </button>
          </div>
        )}

        <button
          onClick={() => onDismissAlert(alert.alertId || activeIndex)}
          title="Dismiss this advisory (hidden from view)"
          aria-label="Dismiss alert"
          style={{
            background: 'transparent',
            border: 'none',
            color: 'var(--text-muted)',
            cursor: 'pointer',
            padding: '3px 6px',
            fontSize: '0.85rem',
            lineHeight: 1,
            borderRadius: '4px',
            transition: 'color 0.15s ease'
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.color = 'var(--text-primary)';
            e.currentTarget.style.backgroundColor = 'rgba(255,255,255,0.08)';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.color = 'var(--text-muted)';
            e.currentTarget.style.backgroundColor = 'transparent';
          }}
        >
          ✕
        </button>
      </div>
    </div>
  );
}
