import React from 'react';

/**
 * GraphVisualizer Component
 * Renders an SVG directed graph for BFS & DFS traversals with live Queue/Stack pill
 * and visited sets.
 */
export default function GraphVisualizer({ stepData, mode = 'BFS' }) {
  if (!stepData) {
    return (
      <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)' }}>
        No graph state available.
      </div>
    );
  }

  const {
    activeNodes = [],
    visitedNodes = [],
    frontier = []
  } = stepData;

  // Fixed coordinates for clean, uncluttered 6-node layout
  const nodePositions = {
    A: { x: 90, y: 140 },
    B: { x: 230, y: 70 },
    C: { x: 230, y: 210 },
    D: { x: 380, y: 70 },
    E: { x: 380, y: 210 },
    F: { x: 510, y: 140 }
  };

  const edges = [
    { from: 'A', to: 'B' },
    { from: 'A', to: 'C' },
    { from: 'B', to: 'D' },
    { from: 'B', to: 'E' },
    { from: 'C', to: 'F' },
    { from: 'E', to: 'F' }
  ];

  const isBfs = mode.toUpperCase().includes('BFS');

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
      {/* Real-time Frontier Pill Bar (Queue / Stack) */}
      <div
        style={{
          display: 'flex',
          gap: '12px',
          marginBottom: '14px',
          alignItems: 'center',
          flexWrap: 'wrap',
          justifyContent: 'center'
        }}
      >
        <div
          style={{
            padding: '5px 12px',
            borderRadius: '20px',
            backgroundColor: 'var(--bg-tertiary)',
            border: '1px solid var(--border-color)',
            fontSize: '0.74rem',
            display: 'flex',
            alignItems: 'center',
            gap: '6px'
          }}
        >
          <span style={{ color: 'var(--text-muted)', fontWeight: 600 }}>
            {isBfs ? 'Frontier Queue:' : 'Call Stack:'}
          </span>
          <span style={{ color: 'var(--accent-color)', fontWeight: 700, fontFamily: 'monospace' }}>
            {frontier.length > 0 ? `[ ${frontier.join(', ')} ]` : 'Empty []'}
          </span>
        </div>

        <div
          style={{
            padding: '5px 12px',
            borderRadius: '20px',
            backgroundColor: 'rgba(16, 185, 129, 0.1)',
            border: '1px solid rgba(16, 185, 129, 0.25)',
            fontSize: '0.74rem',
            display: 'flex',
            alignItems: 'center',
            gap: '6px'
          }}
        >
          <span style={{ color: 'var(--badge-success-text)', fontWeight: 600 }}>Visited Set:</span>
          <span style={{ color: 'var(--text-primary)', fontWeight: 700, fontFamily: 'monospace' }}>
            {`{ ${visitedNodes.join(', ') || '∅'} }`}
          </span>
        </div>
      </div>

      {/* SVG Graph Canvas */}
      <div
        style={{
          width: '100%',
          maxWidth: '680px',
          height: '260px',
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
          viewBox="0 0 600 260"
          style={{ width: '100%', height: '100%', overflow: 'visible' }}
        >
          <defs>
            <marker
              id="arrow"
              viewBox="0 0 10 10"
              refX="22"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 0 L 10 5 L 0 10 z" fill="var(--text-muted)" />
            </marker>
            <marker
              id="arrow-active"
              viewBox="0 0 10 10"
              refX="22"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 0 L 10 5 L 0 10 z" fill="var(--accent-color)" />
            </marker>
          </defs>

          {/* Directed Edges */}
          {edges.map((e, idx) => {
            const p1 = nodePositions[e.from];
            const p2 = nodePositions[e.to];
            const isEdgeActive = activeNodes.includes(e.from) && frontier.includes(e.to);

            return (
              <line
                key={`edge_${idx}`}
                x1={p1.x}
                y1={p1.y}
                x2={p2.x}
                y2={p2.y}
                stroke={isEdgeActive ? 'var(--accent-color)' : 'var(--border-color)'}
                strokeWidth={isEdgeActive ? 3 : 2}
                markerEnd={isEdgeActive ? 'url(#arrow-active)' : 'url(#arrow)'}
                transition="all 0.25s ease"
              />
            );
          })}

          {/* Node Circles */}
          {Object.entries(nodePositions).map(([id, pos]) => {
            const isActive = activeNodes.includes(id);
            const isVisited = visitedNodes.includes(id);
            const isFrontier = frontier.includes(id);

            let fill = 'var(--bg-tertiary)';
            let stroke = 'var(--border-color)';
            let textColor = 'var(--text-primary)';

            if (isActive) {
              fill = 'var(--accent-color)';
              stroke = 'var(--accent-color)';
              textColor = '#ffffff';
            } else if (isFrontier) {
              fill = 'rgba(245, 158, 11, 0.25)';
              stroke = '#f59e0b';
              textColor = '#fbbf24';
            } else if (isVisited) {
              fill = 'rgba(16, 185, 129, 0.25)';
              stroke = '#10b981';
              textColor = '#34d399';
            }

            return (
              <g key={id} style={{ transition: 'all 0.25s ease' }}>
                <circle
                  cx={pos.x}
                  cy={pos.y}
                  r={18}
                  fill={fill}
                  stroke={stroke}
                  strokeWidth={isActive ? 3 : 2}
                  filter={isActive ? 'drop-shadow(0 0 8px var(--accent-color))' : 'none'}
                />
                <text
                  x={pos.x}
                  y={pos.y + 4}
                  textAnchor="middle"
                  fontSize="12"
                  fontWeight="700"
                  fill={textColor}
                  fontFamily="'Fira Code', monospace"
                >
                  {id}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Legend */}
      <div style={{ display: 'flex', gap: '16px', marginTop: '14px', fontSize: '0.72rem', flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <div style={{ width: '12px', height: '12px', borderRadius: '50%', backgroundColor: 'var(--accent-color)', border: '2px solid var(--accent-color)' }} />
          <span style={{ color: 'var(--text-secondary)' }}>Currently Dequeued / Active</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <div style={{ width: '12px', height: '12px', borderRadius: '50%', backgroundColor: 'rgba(245, 158, 11, 0.3)', border: '1px solid #f59e0b' }} />
          <span style={{ color: 'var(--text-secondary)' }}>In Frontier ({isBfs ? 'Queue' : 'Stack'})</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <div style={{ width: '12px', height: '12px', borderRadius: '50%', backgroundColor: 'rgba(16, 185, 129, 0.3)', border: '1px solid #10b981' }} />
          <span style={{ color: 'var(--text-secondary)' }}>Visited</span>
        </div>
      </div>
    </div>
  );
}
