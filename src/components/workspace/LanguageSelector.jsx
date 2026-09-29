import React from 'react';

export default function LanguageSelector({ language = 'JAVA', onLanguageChange = () => {} }) {
  return (
    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
      <label htmlFor="lang-select" style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
        Language:
      </label>
      <select
        id="lang-select"
        value={language}
        onChange={(e) => onLanguageChange(e.target.value)}
        style={{
          backgroundColor: 'var(--bg-tertiary)',
          color: 'var(--text-primary)',
          border: '1px solid var(--border-color)',
          borderRadius: '4px',
          padding: '4px 8px',
          fontSize: '0.8rem',
          outline: 'none'
        }}
      >
        <option value="JAVA">Java</option>
        <option value="CPP">C++</option>
      </select>
    </div>
  );
}
