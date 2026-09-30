import React from 'react';

export default function StatusBadge({ verdict }) {
  if (!verdict) return null;

  const getVerdictStyle = (v) => {
    switch (v) {
      case 'ACCEPTED':
        return {
          bg: 'var(--badge-success-bg)',
          color: 'var(--badge-success-text)',
          border: 'var(--badge-success-border)',
          label: 'Accepted'
        };
      case 'WRONG_ANSWER':
        return {
          bg: 'var(--badge-error-bg)',
          color: 'var(--badge-error-text)',
          border: 'var(--badge-error-border)',
          label: 'Wrong Answer'
        };
      case 'COMPILATION_ERROR':
        return {
          bg: 'rgba(239, 68, 68, 0.15)',
          color: '#f87171',
          border: 'rgba(239, 68, 68, 0.35)',
          label: 'Compilation Error'
        };
      case 'TIME_LIMIT_EXCEEDED':
        return {
          bg: 'rgba(245, 158, 11, 0.15)',
          color: '#f59e0b',
          border: 'rgba(245, 158, 11, 0.35)',
          label: 'Time Limit Exceeded'
        };
      case 'MEMORY_LIMIT_EXCEEDED':
        return {
          bg: 'rgba(217, 119, 6, 0.15)',
          color: '#d97706',
          border: 'rgba(217, 119, 6, 0.35)',
          label: 'Memory Limit Exceeded'
        };
      case 'RUNTIME_ERROR':
        return {
          bg: 'rgba(239, 68, 68, 0.15)',
          color: '#ef4444',
          border: 'rgba(239, 68, 68, 0.35)',
          label: 'Runtime Error'
        };
      default:
        return {
          bg: 'var(--bg-tertiary)',
          color: 'var(--text-secondary)',
          border: 'var(--border-color)',
          label: v
        };
    }
  };

  const { bg, color, border, label } = getVerdictStyle(verdict);

  return (
    <span style={{
      display: 'inline-flex',
      alignItems: 'center',
      padding: '3px 10px',
      borderRadius: '4px',
      fontSize: '0.75rem',
      fontWeight: 600,
      backgroundColor: bg,
      color: color,
      border: `1px solid ${border}`,
      letterSpacing: '0.01em'
    }}>
      {label}
    </span>
  );
}
