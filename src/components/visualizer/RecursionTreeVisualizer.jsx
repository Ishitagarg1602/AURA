import React from 'react';

/**
 * RecursionTreeVisualizer Component
 * Displays recursive call tree graphs with live call stack frames and evaluated returns.
 */
export default function RecursionTreeVisualizer({ stepData, nodes = [], edges = [] }) {
  if (!stepData) {
    return (
      <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)' }}>
        No recursion state available.
      </div>
    );
  }

  const {
    activeCallId = null,
    completedCallIds = [],
    stack = []
  } = stepData;

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        height: '100%',
        width: '100%',
        padding: '16px',
        boxSizing: 'border-box'
      }}
    >
      {/* Live Call Stack Display */}
      <div
        style={{
          display: 'flex',
          gap: '8px',
          alignItems: 'center',
          marginBottom: '12px',
          padding: '6px 14px',
          borderRadius: '20px',
          backgroundColor: 'var(--bg-tertiary)',
          border: '1px solid var(--border-color)',
          fontSize: '0.74rem'
        }}
      >
        <span style={{ color: 'var(--text-muted)', fontWeight: 600 }}>Active Call Stack:</span>
        <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
          {stack.length > 0 ? (
            stack.map((frame, i) => (
              <span
                key={i}
                style={{
                  padding: '2px 8px',
                  borderRadius: '12px',
                  backgroundColor: i === stack.length - 1 ? 'var(--accent-color)' : 'var(--bg-secondary)',
                  border: i === stack.length - 1 ? 'none' : '1px solid var(--border-color)',
                  color: i === stack.length - 1 ? '#ffffff' : 'var(--text-primary)',
                  fontWeight: 700,
                  fontSize: '0.68rem',
                  fontFamily: 'monospace'
                }}
              >
                {frame}
              </span>
            ))
          ) : (
            <span style={{ color: 'var(--text-muted)', fontStyle: 'italic' }}>Empty (All calls resolved)</span>
          )}
        </div>
      </div>

      {/* SVG Call Tree Canvas */}
      <div
        style={{
          width: '100%',
          maxWidth: '680px',
          height: '270px',
          backgroundColor: 'var(--bg-secondary)',
          borderRadius: '10px',
          border: '1px solid var(--border-color)',
          overflow: 'hidden',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center'
        }}
      >
        <svg
          viewBox="0 0 600 270"
          style={{ width: '100%', height: '100%', overflow: 'visible' }}
        >
          {/* Edges */}
          {edges.map((e, idx) => {
            const p1 = nodes.find((n) => n.id === e.from);
            const p2 = nodes.find((n) => n.id === e.to);
            if (!p1 || !p2) return null;

            const isEdgeActive = e.from === activeCallId || e.to === activeCallId;

            return (
              <line
                key={`edge_${idx}`}
                x1={p1.x}
                y1={p1.y}
                x2={p2.x}
                y2={p2.y}
                stroke={isEdgeActive ? 'var(--accent-color)' : 'var(--border-color)'}
                strokeWidth={isEdgeActive ? 2.5 : 1.5}
                strokeDasharray={isEdgeActive ? 'none' : '2,2'}
                transition="all 0.2s ease"
              />
            );
          })}

          {/* Node Call Rects */}
          {nodes.map((n) => {
            const isActive = activeCallId === n.id;
            const isCompleted = completedCallIds.includes(n.id);

            let bg = 'var(--bg-tertiary)';
            let stroke = 'var(--border-color)';
            let textColor = 'var(--text-primary)';

            if (isActive) {
              bg = 'var(--accent-color)';
              stroke = 'var(--accent-color)';
              textColor = '#ffffff';
            } else if (isCompleted) {
              bg = 'rgba(16, 185, 129, 0.25)';
              stroke = '#10b981';
              textColor = '#34d399';
            }

            return (
              <g key={n.id} style={{ transition: 'all 0.25s ease' }}>
                <rect
                  x={n.x - 28}
                  y={n.y - 14}
                  width={56}
                  height={28}
                  rx={6}
                  fill={bg}
                  stroke={stroke}
                  strokeWidth={isActive ? 2.5 : 1.5}
                  filter={isActive ? 'drop-shadow(0 0 8px var(--accent-color))' : 'none'}
                />
                <text
                  x={n.x}
                  y={n.y + 4}
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="700"
                  fill={textColor}
                  fontFamily="'Fira Code', monospace"
                >
                  {isCompleted ? `f(${n.val})=${n.result}` : `f(${n.val})`}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Legend */}
      <div style={{ display: 'flex', gap: '16px', marginTop: '14px', fontSize: '0.72rem', flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <div style={{ width: '12px', height: '12px', borderRadius: '3px', backgroundColor: 'var(--bg-tertiary)', border: '1px solid var(--border-color)' }} />
          <span style={{ color: 'var(--text-secondary)' }}>Pending Call</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <div style={{ width: '12px', height: '12px', borderRadius: '3px', backgroundColor: 'var(--accent-color)', border: '2px solid var(--accent-color)' }} />
          <span style={{ color: 'var(--text-secondary)' }}>Active Frame (On Stack)</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <div style={{ width: '12px', height: '12px', borderRadius: '3px', backgroundColor: 'rgba(16, 185, 129, 0.3)', border: '1px solid #10b981' }} />
          <span style={{ color: 'var(--text-secondary)' }}>Evaluated & Returned</span>
        </div>
      </div>
    </div>
  );
}
