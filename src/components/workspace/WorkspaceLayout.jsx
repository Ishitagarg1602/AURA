import React from 'react';
import ProblemViewPane from './ProblemViewPane';
import CodeEditorPane from './CodeEditorPane';
import ExecutionConsole from './ExecutionConsole';
import LanguageSelector from './LanguageSelector';

export default function WorkspaceLayout({
  problem,
  problems = [],
  selectedSlug = '',
  onSelectProblem = () => {},
  isLoadingProblem = false,
  problemError = null,
  onRetryProblem = () => {},
  language = 'JAVA',
  onLanguageChange = () => {},
  code = '',
  onCodeChange = () => {},
  executionState,
  isRunning = false,
  isSubmitting = false,
  onRun = () => {},
  onSubmit = () => {},
  onOpenHistory = () => {},
  theme = 'dark'
}) {
  return (
    <div style={{
      display: 'flex',
      flex: 1,
      height: 'calc(100vh - 48px)',
      overflow: 'hidden'
    }}>
      {/* Left Panel: Problem View */}
      <div style={{ width: '40%', height: '100%' }}>
        <ProblemViewPane
          problem={problem}
          problems={problems}
          selectedSlug={selectedSlug}
          onSelectProblem={onSelectProblem}
          isLoading={isLoadingProblem}
          error={problemError}
          onRetry={onRetryProblem}
        />
      </div>

      {/* Right Panel: Split between Editor and Console */}
      <div style={{
        width: '60%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column'
      }}>
        {/* Editor Toolbar */}
        <div style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          padding: '8px 16px',
          backgroundColor: 'var(--bg-secondary)',
          borderBottom: '1px solid var(--border-color)'
        }}>
          <LanguageSelector language={language} onLanguageChange={onLanguageChange} />
          <div style={{ display: 'flex', gap: '8px' }}>
            <button
              onClick={onOpenHistory}
              aria-label="Open Submission History"
              title="View past submissions for this problem"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                padding: '6px 12px',
                backgroundColor: 'var(--bg-tertiary)',
                color: 'var(--text-primary)',
                border: '1px solid var(--border-color)',
                borderRadius: '4px',
                cursor: 'pointer',
                fontSize: '0.85rem',
                fontWeight: 500
              }}
            >
              <span>🕒</span>
              <span>History</span>
            </button>
            <button
              onClick={onRun}
              disabled={isRunning || isSubmitting}
              style={{
                padding: '6px 12px',
                backgroundColor: 'var(--bg-tertiary)',
                color: 'var(--text-primary)',
                border: '1px solid var(--border-color)',
                borderRadius: '4px',
                cursor: (isRunning || isSubmitting) ? 'not-allowed' : 'pointer',
                opacity: (isRunning || isSubmitting) ? 0.6 : 1,
                fontSize: '0.85rem',
                fontWeight: 500
              }}
            >
              {isRunning ? 'Running...' : 'Run Code'}
            </button>
            <button
              onClick={onSubmit}
              disabled={isRunning || isSubmitting}
              style={{
                padding: '6px 12px',
                backgroundColor: 'var(--accent-color)',
                color: '#fff',
                border: 'none',
                borderRadius: '4px',
                cursor: (isRunning || isSubmitting) ? 'not-allowed' : 'pointer',
                opacity: (isRunning || isSubmitting) ? 0.7 : 1,
                fontSize: '0.85rem',
                fontWeight: 500
              }}
            >
              {isSubmitting ? 'Submitting...' : 'Submit Code'}
            </button>
          </div>
        </div>

        {/* Code Editor Pane (Top) */}
        <div style={{ flex: '3 1 0%', minHeight: 0 }}>
          <CodeEditorPane
            language={language}
            code={code}
            onCodeChange={onCodeChange}
            theme={theme}
          />
        </div>

        {/* Execution Console (Bottom) */}
        <div style={{ flex: '2 1 0%', minHeight: 0 }}>
          <ExecutionConsole
            executionState={executionState}
            isRunning={isRunning}
            isSubmitting={isSubmitting}
          />
        </div>
      </div>
    </div>
  );
}
