import React, { useState } from 'react';

// Exact 20 DSA Topics matching AURA taxonomy and platform problem distribution
export const CANONICAL_TOPICS = [
  'Arrays',
  'Strings',
  'Hash Tables',
  'Two Pointers',
  'Sliding Window',
  'Stack',
  'Queue & Heap',
  'Linked Lists',
  'Binary Search',
  'Trees & BST',
  'Tries',
  'Graphs (BFS/DFS)',
  'Dijkstra & Shortest Path',
  'Dynamic Programming',
  'Greedy Algorithms',
  'Backtracking',
  'Divide & Conquer',
  'Bit Manipulation',
  'Union Find',
  'Topological Sort'
];

/**
 * High-Precision 20-Topic Radar Chart for AURA Skill Mastery
 * Uses pure SVG with zero external dependencies.
 */
export default function SkillRadarChart({ topicSkills = {}, onSelectTopic = () => {} }) {
  const [hoveredTopic, setHoveredTopic] = useState(null);

  const size = 520;
  const center = size / 2;
  const radius = 175;
  const numTopics = CANONICAL_TOPICS.length;
  const angleStep = (2 * Math.PI) / numTopics;

  // Grid levels (20%, 40%, 60%, 80%, 100%)
  const levels = [0.2, 0.4, 0.6, 0.8, 1.0];

  // Helper to calculate coordinates
  const getCoordinates = (index, valueRatio) => {
    const angle = index * angleStep - Math.PI / 2;
    const r = radius * Math.max(0.05, Math.min(1.0, valueRatio));
    return {
      x: center + r * Math.cos(angle),
      y: center + r * Math.sin(angle)
    };
  };

  // Polygon points for mastery values
  const dataPoints = CANONICAL_TOPICS.map((topic, idx) => {
    const skillData = topicSkills[topic] || { mastery: 0 };
    const ratio = (skillData.mastery || 0) / 100;
    return getCoordinates(idx, ratio);
  });

  const polygonPath = dataPoints.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ') + ' Z';

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        position: 'relative',
        width: '100%',
        maxWidth: '560px',
        margin: '0 auto'
      }}
    >
      <svg
        viewBox={`0 0 ${size} ${size}`}
        style={{
          width: '100%',
          height: 'auto',
          overflow: 'visible',
          filter: 'drop-shadow(0 4px 16px rgba(0,0,0,0.2))'
        }}
      >
        <defs>
          <linearGradient id="auraRadarGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#6366f1" stopOpacity="0.55" />
            <stop offset="50%" stopColor="#8b5cf6" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#10b981" stopOpacity="0.5" />
          </linearGradient>
          <radialGradient id="radarGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#6366f1" stopOpacity="0.15" />
            <stop offset="100%" stopColor="#6366f1" stopOpacity="0.0" />
          </radialGradient>
        </defs>

        {/* Ambient center background glow */}
        <circle cx={center} cy={center} r={radius} fill="url(#radarGlow)" />

        {/* Concentric 20-gon Grid Rings */}
        {levels.map((lvl) => {
          const ringPoints = CANONICAL_TOPICS.map((_, i) => getCoordinates(i, lvl));
          const ringPath = ringPoints.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ') + ' Z';
          return (
            <g key={lvl}>
              <path
                d={ringPath}
                fill="none"
                stroke="var(--border-color)"
                strokeWidth={lvl === 1.0 ? '1.5' : '1'}
                strokeDasharray={lvl === 1.0 ? 'none' : '3,3'}
                opacity={0.6}
              />
              <text
                x={center + 5}
                y={center - radius * lvl + 10}
                fill="var(--text-muted)"
                fontSize="9"
                fontWeight="600"
              >
                {Math.round(lvl * 100)}%
              </text>
            </g>
          );
        })}

        {/* Radial Axis Lines */}
        {CANONICAL_TOPICS.map((_, i) => {
          const outer = getCoordinates(i, 1.0);
          return (
            <line
              key={i}
              x1={center}
              y1={center}
              x2={outer.x}
              y2={outer.y}
              stroke="var(--border-color)"
              strokeWidth="1"
              opacity={0.4}
            />
          );
        })}

        {/* Mastery Area Polygon */}
        <path
          d={polygonPath}
          fill="url(#auraRadarGrad)"
          stroke="#8b5cf6"
          strokeWidth="2.5"
          style={{ transition: 'all 0.3s ease' }}
        />

        {/* Data Vertices / Nodes */}
        {dataPoints.map((point, idx) => {
          const topic = CANONICAL_TOPICS[idx];
          const skill = topicSkills[topic] || { mastery: 0, solves: 0 };
          const isHovered = hoveredTopic === topic;

          return (
            <circle
              key={topic}
              cx={point.x}
              cy={point.y}
              r={isHovered ? 6.5 : 4}
              fill={isHovered ? '#10b981' : '#6366f1'}
              stroke="#ffffff"
              strokeWidth={isHovered ? 2.5 : 1.5}
              style={{
                cursor: 'pointer',
                transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
                filter: isHovered ? 'drop-shadow(0 0 8px #10b981)' : 'none'
              }}
              onMouseEnter={() => setHoveredTopic(topic)}
              onMouseLeave={() => setHoveredTopic(null)}
              onClick={() => onSelectTopic(topic)}
            />
          );
        })}

        {/* Perimeter Topic Labels */}
        {CANONICAL_TOPICS.map((topic, i) => {
          const labelCoord = getCoordinates(i, 1.18);
          const isHovered = hoveredTopic === topic;
          const skill = topicSkills[topic] || { mastery: 0 };

          // Determine text anchor based on X position relative to center
          let anchor = 'middle';
          if (labelCoord.x > center + 30) anchor = 'start';
          else if (labelCoord.x < center - 30) anchor = 'end';

          return (
            <text
              key={topic}
              x={labelCoord.x}
              y={labelCoord.y + 4}
              textAnchor={anchor}
              fill={isHovered ? 'var(--accent-color)' : 'var(--text-secondary)'}
              fontSize={isHovered ? '11' : '10'}
              fontWeight={isHovered ? '700' : '500'}
              style={{
                cursor: 'pointer',
                transition: 'all 0.15s ease'
              }}
              onMouseEnter={() => setHoveredTopic(topic)}
              onMouseLeave={() => setHoveredTopic(null)}
              onClick={() => onSelectTopic(topic)}
            >
              {topic}
              {skill.mastery > 0 && (
                <tspan fill="#10b981" fontSize="9" fontWeight="700">
                  {' '}({Math.round(skill.mastery)}%)
                </tspan>
              )}
            </text>
          );
        })}
      </svg>

      {/* Interactive Tooltip Callout */}
      {hoveredTopic && (
        <div
          style={{
            position: 'absolute',
            bottom: '10px',
            backgroundColor: 'var(--bg-tertiary)',
            border: '1px solid var(--accent-color)',
            borderRadius: '8px',
            padding: '8px 14px',
            boxShadow: '0 4px 16px rgba(0,0,0,0.3)',
            display: 'flex',
            alignItems: 'center',
            gap: '12px',
            zIndex: 10,
            animation: 'fadeIn 0.2s ease'
          }}
        >
          <div>
            <div style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-primary)' }}>
              {hoveredTopic}
            </div>
            <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>
              Formula: M_new = 0.25·(Score·I(S)/100) + 0.75·M_old
            </div>
          </div>
          <div
            style={{
              padding: '4px 8px',
              backgroundColor: 'rgba(16, 185, 129, 0.15)',
              borderRadius: '6px',
              border: '1px solid rgba(16, 185, 129, 0.3)',
              color: '#10b981',
              fontWeight: 800,
              fontSize: '0.88rem'
            }}
          >
            {Math.round((topicSkills[hoveredTopic]?.mastery || 0))}% Mastery
          </div>
        </div>
      )}
    </div>
  );
}
