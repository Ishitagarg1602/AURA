import React from 'react';

/**
 * BstVisualizer Component
 * Renders an interactive SVG Binary Search Tree with connected branches,
 * path highlights, and active node indicators.
 */
export default function BstVisualizer({ stepData }) {
  if (!stepData || !stepData.tree) {
    return (
      <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)' }}>
        No BST layout data available.
      </div>
    );
  }

  const {
    tree = { nodes: [], edges: [] },
    activeNodeId = null,
    path = [],
    found = false
  } = stepData;

  const { nodes = [], edges = [] } = tree;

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
      <div
        style={{
          width: '100%',
          maxWidth: '680px',
          height: '280px',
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
          viewBox="0 0 600 280"
          style={{ width: '100%', height: '100%', overflow: 'visible' }}
        >
          {/* Edge Branches */}
          {edges.map((e, idx) => {
            const isPathEdge = path.includes(e.from) && path.includes(e.to);
            return (
              <line
                key={`edge_${idx}`}
                x1={e.fromX}
                y1={e.fromY}
                x2={e.toX}
                y2={e.toY}
                stroke={isPathEdge ? 'var(--accent-color)' : 'var(--border-color)'}
                strokeWidth={isPathEdge ? 3 : 2}
                strokeDasharray={isPathEdge ? 'none' : '2,2'}
                transition="all 0.2s ease"
              />
            );
          })}

          {/* Node Circles */}
          {nodes.map((n) => {
            const isActive = activeNodeId === n.id;
            const isInPath = path.includes(n.id);
            const isTargetNode = isActive && found;

            let fill = 'var(--bg-tertiary)';
            let stroke = 'var(--border-color)';
            let textColor = 'var(--text-primary)';

            if (isTargetNode) {
              fill = 'rgba(16, 185, 129, 0.3)';
              stroke = '#10b981';
              textColor = '#34d399';
            } else if (isActive) {
              fill = 'rgba(99, 102, 241, 0.35)';
              stroke = 'var(--accent-color)';
              textColor = '#ffffff';
            } else if (isInPath) {
              fill = 'rgba(245, 158, 11, 0.2)';
              stroke = '#f59e0b';
              textColor = '#fbbf24';
            }

            return (
              <g key={n.id} style={{ cursor: 'pointer', transition: 'all 0.25s ease' }}>
                <circle
                  cx={n.x}
                  cy={n.y}
                  r={18}
                  fill={fill}
                  stroke={stroke}
                  strokeWidth={isActive || isTargetNode ? 3 : 2}
                  filter={isActive || isTargetNode ? 'drop-shadow(0 0 6px var(--accent-color))' : 'none'}
                />
                <text
                  x={n.x}
                  y={n.y + 4}
                  textAnchor="middle"
                  fontSize="12"
                  fontWeight="700"
                  fill={textColor}
                  fontFamily="'Fira Code', monospace"
                >
                  {n.val}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Legend */}
      <div style={{ display: 'flex', gap: '16px', marginTop: '14px', fontSize: '0.72rem', flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <div style={{ width: '12px', height: '12px', borderRadius: '50%', backgroundColor: 'var(--bg-tertiary)', border: '1px solid var(--border-color)' }} />
          <span style={{ color: 'var(--text-secondary)' }}>Node</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <div style={{ width: '12px', height: '12px', borderRadius: '50%', backgroundColor: 'rgba(245, 158, 11, 0.3)', border: '1px solid #f59e0b' }} />
          <span style={{ color: 'var(--text-secondary)' }}>Path Traversed</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <div style={{ width: '12px', height: '12px', borderRadius: '50%', backgroundColor: 'rgba(99, 102, 241, 0.4)', border: '2px solid var(--accent-color)' }} />
          <span style={{ color: 'var(--text-secondary)' }}>Current Inspecting</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <div style={{ width: '12px', height: '12px', borderRadius: '50%', backgroundColor: 'rgba(16, 185, 129, 0.35)', border: '2px solid #10b981' }} />
          <span style={{ color: 'var(--text-secondary)' }}>Inserted / Found</span>
        </div>
      </div>
    </div>
  );
}
