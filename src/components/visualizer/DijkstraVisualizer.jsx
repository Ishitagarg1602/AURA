import React from 'react';

/**
 * DijkstraVisualizer Component
 * Displays a weighted graph canvas alongside a real-time Distance Table.
 */
export default function DijkstraVisualizer({ stepData }) {
  if (!stepData) {
    return (
      <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)' }}>
        No Dijkstra state available.
      </div>
    );
  }

  const {
    activeNode = null,
    visitedNodes = [],
    distances = {},
    activeEdges = []
  } = stepData;

  const nodePositions = {
    A: { x: 70, y: 130 },
    B: { x: 190, y: 50 },
    C: { x: 190, y: 210 },
    D: { x: 320, y: 50 },
    E: { x: 320, y: 210 },
    F: { x: 420, y: 130 }
  };

  const edges = [
    { from: 'A', to: 'B', weight: 4 },
    { from: 'A', to: 'C', weight: 2 },
    { from: 'B', to: 'C', weight: 1 },
    { from: 'B', to: 'D', weight: 5 },
    { from: 'C', to: 'D', weight: 8 },
    { from: 'C', to: 'E', weight: 10 },
    { from: 'D', to: 'E', weight: 2 },
    { from: 'D', to: 'F', weight: 6 },
    { from: 'E', to: 'F', weight: 3 }
  ];

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        height: '100%',
        width: '100%',
        padding: '16px',
        boxSizing: 'border-box',
        gap: '20px',
        flexWrap: 'wrap'
      }}
    >
      {/* Weighted Graph Canvas */}
      <div
        style={{
          flex: '1 1 380px',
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
          viewBox="0 0 480 260"
          style={{ width: '100%', height: '100%', overflow: 'visible' }}
        >
          {/* Edges & Weight Badges */}
          {edges.map((e, idx) => {
            const p1 = nodePositions[e.from];
            const p2 = nodePositions[e.to];
            const isRelaxed = activeEdges.includes(`${e.from}-${e.to}`) || activeEdges.includes(`${e.to}-${e.from}`);
            const midX = (p1.x + p2.x) / 2;
            const midY = (p1.y + p2.y) / 2;

            return (
              <g key={`edge_${idx}`}>
                <line
                  x1={p1.x}
                  y1={p1.y}
                  x2={p2.x}
                  y2={p2.y}
                  stroke={isRelaxed ? '#10b981' : 'var(--border-color)'}
                  strokeWidth={isRelaxed ? 3.5 : 2}
                  transition="all 0.25s ease"
                />
                {/* Weight badge */}
                <rect
                  x={midX - 9}
                  y={midY - 8}
                  width={18}
                  height={16}
                  rx={4}
                  fill="var(--bg-primary)"
                  stroke={isRelaxed ? '#10b981' : 'var(--border-color)'}
                  strokeWidth={1}
                />
                <text
                  x={midX}
                  y={midY + 4}
                  textAnchor="middle"
                  fontSize="10"
                  fontWeight="700"
                  fill={isRelaxed ? '#34d399' : 'var(--text-secondary)'}
                >
                  {e.weight}
                </text>
              </g>
            );
          })}

          {/* Nodes */}
          {Object.entries(nodePositions).map(([id, pos]) => {
            const isActive = activeNode === id;
            const isVisited = visitedNodes.includes(id);

            let fill = 'var(--bg-tertiary)';
            let stroke = 'var(--border-color)';
            let textColor = 'var(--text-primary)';

            if (isActive) {
              fill = 'rgba(99, 102, 241, 0.4)';
              stroke = 'var(--accent-color)';
              textColor = '#ffffff';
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
                  r={17}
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

      {/* Real-Time Distance Table */}
      <div
        style={{
          flex: '0 1 240px',
          backgroundColor: 'var(--bg-secondary)',
          borderRadius: '10px',
          border: '1px solid var(--border-color)',
          padding: '12px',
          display: 'flex',
          flexDirection: 'column',
          gap: '8px'
        }}
      >
        <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-primary)', borderBottom: '1px solid var(--border-color)', paddingBottom: '6px' }}>
          Shortest Distance Table: dist[v]
        </div>

        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.75rem' }}>
          <thead>
            <tr style={{ color: 'var(--text-muted)', borderBottom: '1px solid var(--border-color)', textAlign: 'left' }}>
              <th style={{ padding: '4px 6px' }}>Vertex</th>
              <th style={{ padding: '4px 6px' }}>Distance</th>
              <th style={{ padding: '4px 6px' }}>Status</th>
            </tr>
          </thead>
          <tbody>
            {Object.keys(nodePositions).map((v) => {
              const d = distances[v];
              const isCurr = activeNode === v;
              const isDone = visitedNodes.includes(v);

              return (
                <tr
                  key={v}
                  style={{
                    backgroundColor: isCurr ? 'rgba(99, 102, 241, 0.15)' : 'transparent',
                    borderBottom: '1px solid rgba(255,255,255,0.04)',
                    transition: 'all 0.2s ease'
                  }}
                >
                  <td style={{ padding: '6px', fontWeight: 700, color: isCurr ? 'var(--accent-color)' : 'var(--text-primary)' }}>
                    {v}
                  </td>
                  <td style={{ padding: '6px', fontFamily: 'monospace', color: d === Infinity ? 'var(--text-muted)' : 'var(--text-primary)' }}>
                    {d === Infinity ? '∞' : d}
                  </td>
                  <td style={{ padding: '6px' }}>
                    <span
                      style={{
                        padding: '1px 6px',
                        borderRadius: '10px',
                        fontSize: '0.66rem',
                        fontWeight: 600,
                        backgroundColor: isDone ? 'var(--badge-success-bg)' : isCurr ? 'rgba(99, 102, 241, 0.2)' : 'var(--bg-tertiary)',
                        color: isDone ? 'var(--badge-success-text)' : isCurr ? 'var(--accent-color)' : 'var(--text-muted)'
                      }}
                    >
                      {isDone ? 'Visited' : isCurr ? 'Active' : 'Unvisited'}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
