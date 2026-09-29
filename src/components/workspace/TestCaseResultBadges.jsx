import React from 'react';

export default function TestCaseResultBadges({
  results = [],
  selectedIndex = 0,
  onSelect = () => {}
}) {
  if (!results || results.length === 0) return null;

  return (
    <div style={{
      display: 'flex',
      gap: '8px',
      alignItems: 'center',
      flexWrap: 'wrap',
      padding: '4px 0'
    }}>
      {results.map((tc, idx) => {
        const isSelected = selectedIndex === idx;
        const isPassed = tc.passed;
        const caseNumber = tc.testCaseIndex || idx + 1;

        return (
          <button
            key={caseNumber}
            onClick={() => onSelect(idx)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '4px 10px',
              borderRadius: '4px',
              fontSize: '0.75rem',
              fontWeight: 600,
              cursor: 'pointer',
              backgroundColor: isSelected
                ? (isPassed ? 'var(--badge-success-bg)' : 'var(--badge-error-bg)')
                : 'var(--bg-tertiary)',
              color: isPassed ? 'var(--badge-success-text)' : 'var(--badge-error-text)',
              border: `1px solid ${isSelected
                ? (isPassed ? 'var(--badge-success-border)' : 'var(--badge-error-border)')
                : 'var(--border-color)'}`,
              outline: 'none',
              boxShadow: isSelected ? '0 0 0 1px currentColor' : 'none'
            }}
          >
            <span style={{
              display: 'inline-block',
              width: '6px',
              height: '6px',
              borderRadius: '50%',
              backgroundColor: isPassed ? 'var(--badge-success-text)' : 'var(--badge-error-text)'
            }} />
            Case {caseNumber} ({isPassed ? 'Passed' : 'Failed'})
          </button>
        );
      })}
    </div>
  );
}
