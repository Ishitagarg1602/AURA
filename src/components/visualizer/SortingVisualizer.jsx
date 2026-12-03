import React from 'react';

/**
 * SortingVisualizer Component
 * Renders vertical bars with numerical tags, index badges, and animated states.
 */
export default function SortingVisualizer({ stepData }) {
  if (!stepData || !Array.isArray(stepData.array)) {
    return (
      <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)' }}>
        No sorting array state available.
      </div>
    );
  }

  const {
    array = [],
    comparedIndices = [],
    swappedIndices = [],
    sortedIndices = [],
    pivotIndex = null,
    range = null
  } = stepData;

  const maxVal = Math.max(...array, 1);

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        height: '100%',
        width: '100%',
        padding: '20px',
        boxSizing: 'border-box'
      }}
    >
      {/* Bars Canvas Container */}
      <div
        style={{
          display: 'flex',
          alignItems: 'flex-end',
          justifyContent: 'center',
          gap: '12px',
          height: '240px',
          width: '100%',
          maxWidth: '700px',
          borderBottom: '2px solid var(--border-color)',
          paddingBottom: '8px'
        }}
      >
        {array.map((val, idx) => {
          const isCompared = comparedIndices.includes(idx);
          const isSwapped = swappedIndices.includes(idx);
          const isSorted = sortedIndices.includes(idx);
          const isPivot = pivotIndex === idx;
          const isInRange = range ? idx >= range[0] && idx <= range[1] : true;

          const heightPercent = Math.max(14, Math.round((val / maxVal) * 100));

          let barBg = 'var(--bg-tertiary)';
          let barBorder = 'var(--border-color)';
          let textColor = 'var(--text-primary)';

          if (isSorted) {
            barBg = 'rgba(16, 185, 129, 0.25)';
            barBorder = '#10b981';
            textColor = '#34d399';
          } else if (isSwapped) {
            barBg = 'rgba(239, 68, 68, 0.3)';
            barBorder = '#ef4444';
            textColor = '#f87171';
          } else if (isCompared) {
            barBg = 'rgba(245, 158, 11, 0.28)';
            barBorder = '#f59e0b';
            textColor = 'var(--badge-warning-text)';
          } else if (isPivot) {
            barBg = 'rgba(112, 98, 181, 0.28)';
            barBorder = 'var(--accent-color)';
            textColor = 'var(--text-primary)';
          } else if (!isInRange) {
            barBg = 'var(--bg-secondary)';
            barBorder = 'transparent';
            textColor = 'var(--text-muted)';
          }

          return (
            <div
              key={idx}
              style={{
                flex: 1,
                maxWidth: '48px',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                height: '100%',
                justifyContent: 'flex-end'
              }}
            >
              {/* Value Label above bar */}
              <span
                style={{
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  color: textColor,
                  marginBottom: '6px'
                }}
              >
                {val}
              </span>

              {/* Bar Rect */}
              <div
                style={{
                  width: '100%',
                  height: `${heightPercent}%`,
                  backgroundColor: barBg,
                  border: `2px solid ${barBorder}`,
                  borderRadius: '6px 6px 0 0',
                  boxShadow: isCompared || isSwapped || isPivot ? 'var(--aura-glow)' : 'none',
                  transition: 'all 0.25s ease'
                }}
              />

              {/* Index Sub-badge */}
              <span
                style={{
                  fontSize: '0.68rem',
                  color: 'var(--text-muted)',
                  marginTop: '8px'
                }}
              >
                [{idx}]
              </span>
            </div>
          );
        })}
      </div>

      {/* Legend */}
      <div
        style={{
          display: 'flex',
          gap: '16px',
          marginTop: '20px',
          fontSize: '0.72rem',
          flexWrap: 'wrap',
          justifyContent: 'center'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <div style={{ width: '12px', height: '12px', borderRadius: '3px', backgroundColor: 'var(--bg-tertiary)', border: '1px solid var(--border-color)' }} />
          <span style={{ color: 'var(--text-secondary)' }}>Default</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <div style={{ width: '12px', height: '12px', borderRadius: '3px', backgroundColor: 'rgba(245, 158, 11, 0.4)', border: '1px solid #f59e0b' }} />
          <span style={{ color: 'var(--text-secondary)' }}>Comparing</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <div style={{ width: '12px', height: '12px', borderRadius: '3px', backgroundColor: 'rgba(239, 68, 68, 0.4)', border: '1px solid #ef4444' }} />
          <span style={{ color: 'var(--text-secondary)' }}>Swapping</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <div style={{ width: '12px', height: '12px', borderRadius: '3px', backgroundColor: 'rgba(16, 185, 129, 0.35)', border: '1px solid #10b981' }} />
          <span style={{ color: 'var(--text-secondary)' }}>Sorted</span>
        </div>
      </div>
    </div>
  );
}
