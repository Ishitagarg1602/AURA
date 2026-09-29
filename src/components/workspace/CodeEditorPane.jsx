import React from 'react';
import Editor from '@monaco-editor/react';

export default function CodeEditorPane({
  language = 'JAVA',
  code = '',
  onCodeChange = () => {},
  theme = 'dark'
}) {
  const monacoLanguage = language === 'JAVA' ? 'java' : 'cpp';
  const monacoTheme = theme === 'dark' ? 'vs-dark' : 'light';

  return (
    <div style={{
      height: '100%',
      display: 'flex',
      flexDirection: 'column',
      backgroundColor: 'var(--bg-primary)',
      borderBottom: '1px solid var(--border-color)',
      minHeight: 0
    }}>
      <div style={{
        padding: '8px 16px',
        backgroundColor: 'var(--bg-secondary)',
        borderBottom: '1px solid var(--border-color)',
        fontSize: '0.8rem',
        color: 'var(--text-secondary)',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center'
      }}>
        <span>Code Editor ({language === 'JAVA' ? 'Java' : 'C++'})</span>
      </div>
      <div style={{ flex: 1, minHeight: 0, width: '100%' }}>
        <Editor
          height="100%"
          width="100%"
          language={monacoLanguage}
          value={code}
          theme={monacoTheme}
          onChange={(val) => onCodeChange(val ?? '')}
          options={{
            lineNumbers: 'on',
            minimap: { enabled: false },
            fontSize: 14,
            tabSize: 4,
            scrollBeyondLastLine: false,
            automaticLayout: true,
            overviewRulerBorder: false,
            wordWrap: 'on'
          }}
          loading={
            <div style={{ padding: '16px', color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
              Loading Monaco Editor...
            </div>
          }
        />
      </div>
    </div>
  );
}
