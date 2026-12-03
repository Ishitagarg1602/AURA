import React from 'react';

/**
 * DpTableVisualizer Component
 * Renders an interactive 2D Dynamic Programming table showing cell dependencies,
 * formula evaluations, and active cell computations.
 */
export default function DpTableVisualizer({ stepData, items = [], capacity = 5 }) {
  if (!stepData || !stepData.dp) {
    return (
      <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)' }}>
        No DP table data available.
      </div>
    );
  }

  const {
    dp = [],
    activeCell = null,
    dependentCells = [],
    currentItem = null
  } = stepData;

  const rowsCount = dp.length;
  const colsCount = dp[0]?.length || 0;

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
      {/* Active Formula Callout */}
      {currentItem && activeCell && (
        <div
          style={{
            padding: '6px 14px',
            backgroundColor: 'rgba(99, 102, 241, 0.1)',
            border: '1px solid rgba(99, 102, 241, 0.3)',
            borderRadius: '20px',
            fontSize: '0.75rem',
            color: 'var(--text-primary)',
            marginBottom: '14px',
            display: 'flex',
            alignItems: 'center',
            gap: '8px'
          }}
        >
          <span style={{ color: 'var(--accent-color)', fontWeight: 700 }}>Formula:</span>
          <span>
            dp[{activeCell[0]}][{activeCell[1]}] = max(dp[{activeCell[0] - 1}][{activeCell[1]}], dp[{activeCell[0] - 1}][{activeCell[1]} - {currentItem.weight}] + {currentItem.value})
          </span>
        </div>
      )}

      {/* 2D Table Container */}
      <div
        style={{
          width: '100%',
          maxWidth: '680px',
          overflowX: 'auto',
          backgroundColor: 'var(--bg-secondary)',
          borderRadius: '10px',
          border: '1px solid var(--border-color)',
          padding: '14px'
        }}
      >
        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'center', fontSize: '0.76rem' }}>
          <thead>
            <tr>
              <th style={{ padding: '6px', color: 'var(--text-muted)', borderBottom: '1px solid var(--border-color)' }}>
                Items \ Cap
              </th>
              {Array.from({ length: colsCount }, (_, c) => (
                <th
                  key={c}
                  style={{
                    padding: '6px',
                    color: activeCell && activeCell[1] === c ? 'var(--accent-color)' : 'var(--text-muted)',
                    fontWeight: 700,
                    borderBottom: '1px solid var(--border-color)'
                  }}
                >
                  w={c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {dp.map((row, r) => {
              const itemLabel = r === 0 ? 'Base 0' : (items[r - 1]?.name || `i=${r}`);

              return (
                <tr key={r} style={{ borderBottom: '1px solid var(--border-color)' }}>
                  <td
                    style={{
                      padding: '6px 10px',
                      fontWeight: 600,
                      color: activeCell && activeCell[0] === r ? 'var(--accent-color)' : 'var(--text-secondary)',
                      backgroundColor: 'var(--bg-tertiary)',
                      textAlign: 'left',
                      whiteSpace: 'nowrap'
                    }}
                  >
                    {itemLabel}
                  </td>
                  {row.map((val, c) => {
                    const isActive = activeCell && activeCell[0] === r && activeCell[1] === c;
                    const isDependent = dependentCells.some((cell) => cell[0] === r && cell[1] === c);

                    let cellBg = 'transparent';
                    let cellBorder = '1px solid var(--border-color)';
                    let cellColor = val > 0 ? 'var(--text-primary)' : 'var(--text-muted)';

                    if (isActive) {
                      cellBg = 'var(--accent-color)';
                      cellBorder = '2px solid var(--accent-color)';
                      cellColor = '#ffffff';
                    } else if (isDependent) {
                      cellBg = 'rgba(245, 158, 11, 0.2)';
                      cellBorder = '2px dashed #f59e0b';
                      cellColor = 'var(--badge-warning-text)';
                    } else if (val > 0) {
                      cellBg = 'rgba(16, 185, 129, 0.08)';
                    }

                    return (
                      <td
                        key={c}
                        style={{
                          padding: '8px',
                          backgroundColor: cellBg,
                          border: cellBorder,
                          color: cellColor,
                          fontWeight: isActive || isDependent ? 800 : 500,
                          fontFamily: "'Fira Code', monospace",
                          transition: 'all 0.2s ease'
                        }}
                      >
                        {val}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Legend */}
      <div style={{ display: 'flex', gap: '16px', marginTop: '14px', fontSize: '0.72rem', flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <div style={{ width: '14px', height: '14px', backgroundColor: 'rgba(99, 102, 241, 0.35)', border: '2px solid var(--accent-color)', borderRadius: '3px' }} />
          <span style={{ color: 'var(--text-secondary)' }}>Current Evaluating Cell</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <div style={{ width: '14px', height: '14px', backgroundColor: 'rgba(245, 158, 11, 0.2)', border: '2px dashed #f59e0b', borderRadius: '3px' }} />
          <span style={{ color: 'var(--text-secondary)' }}>Dependent Subproblems</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <div style={{ width: '14px', height: '14px', backgroundColor: 'rgba(16, 185, 129, 0.12)', border: '1px solid rgba(16, 185, 129, 0.3)', borderRadius: '3px' }} />
          <span style={{ color: 'var(--text-secondary)' }}>Filled Optimal Value</span>
        </div>
      </div>
    </div>
  );
}
