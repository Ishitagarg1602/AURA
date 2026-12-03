import React, { useState, useRef, useEffect, useCallback } from 'react';
import ProblemViewPane from './ProblemViewPane';
import CodeEditorPane from './CodeEditorPane';
import ExecutionConsole from './ExecutionConsole';
import LanguageSelector from './LanguageSelector';
import AuraMainPanel from '../aura/AuraMainPanel';
import SessionRequestModal from '../aura/SessionRequestModal';

const STORAGE_KEY = 'aura_ide_panel_sizes';

function getStoredSizes() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        leftWidth: typeof parsed.leftWidth === 'number' ? Math.max(260, Math.min(parsed.leftWidth, 700)) : 360,
        auraWidth: typeof parsed.auraWidth === 'number' ? Math.max(320, Math.min(parsed.auraWidth, 650)) : 420,
        editorRatio: typeof parsed.editorRatio === 'number' ? Math.max(25, Math.min(parsed.editorRatio, 80)) : 60
      };
    }
  } catch (e) {
    console.warn('Failed to parse aura_ide_panel_sizes from localStorage', e);
  }
  return { leftWidth: 360, auraWidth: 420, editorRatio: 60 };
}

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
  autoSaveStatus = 'Saved',
  theme = 'dark',
  // AURA Integration Props (Person 1)
  isAuraOpen = true,
  onToggleAura = () => {},
  socketHook,
  webRtcHook,
  incomingSessionRequest = null,
  onAcceptSessionRequest = () => {},
  onDeclineSessionRequest = () => {},
  alerts = [],
  onDismissAlert = () => {},
  onAiTurnUsed = () => {},
  highlighterHook = null,
  user = null
}) {
  const containerRef = useRef(null);
  const middleColRef = useRef(null);
  const animationFrameRef = useRef(null);

  // Panel sizing states
  const [panelSizes, setPanelSizes] = useState(() => getStoredSizes());
  const [isDragging, setIsDragging] = useState(null); // 'left' | 'right' | 'horizontal' | null

  const { leftWidth, auraWidth, editorRatio } = panelSizes;

  // Save sizes helper
  const persistSizes = useCallback((newSizes) => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(newSizes));
    } catch (e) {
      console.warn('Failed to store aura_ide_panel_sizes', e);
    }
  }, []);

  // Update a single dimension
  const updatePanelSize = useCallback((key, value) => {
    setPanelSizes((prev) => {
      const updated = { ...prev, [key]: value };
      persistSizes(updated);
      return updated;
    });
  }, [persistSizes]);

  // Pointer drag listeners on window
  useEffect(() => {
    if (!isDragging) return;

    document.body.classList.add('is-resizing');
    document.body.style.cursor = isDragging === 'horizontal' ? 'row-resize' : 'col-resize';

    const handlePointerMove = (e) => {
      if (!containerRef.current) return;

      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }

      animationFrameRef.current = requestAnimationFrame(() => {
        const containerRect = containerRef.current.getBoundingClientRect();

        if (isDragging === 'left') {
          const maxLeft = Math.floor(containerRect.width * 0.45);
          const newLeft = Math.min(Math.max(260, e.clientX - containerRect.left), maxLeft);
          setPanelSizes((prev) => ({ ...prev, leftWidth: newLeft }));
        } else if (isDragging === 'right') {
          const maxAura = Math.floor(containerRect.width * 0.45);
          const newAura = Math.min(Math.max(320, containerRect.right - e.clientX), maxAura);
          setPanelSizes((prev) => ({ ...prev, auraWidth: newAura }));
        } else if (isDragging === 'horizontal' && middleColRef.current) {
          const midRect = middleColRef.current.getBoundingClientRect();
          const toolbarHeight = 42;
          const availableHeight = midRect.height - toolbarHeight;
          if (availableHeight > 0) {
            const relY = e.clientY - (midRect.top + toolbarHeight);
            const ratio = Math.min(80, Math.max(25, (relY / availableHeight) * 100));
            setPanelSizes((prev) => ({ ...prev, editorRatio: Math.round(ratio) }));
          }
        }

        // Trigger resize event so Monaco recalculates immediately
        window.dispatchEvent(new Event('resize'));
      });
    };

    const handlePointerUp = () => {
      setIsDragging(null);
      document.body.classList.remove('is-resizing');
      document.body.style.cursor = '';

      setPanelSizes((latest) => {
        persistSizes(latest);
        return latest;
      });

      // Final Monaco layout recalculation
      window.dispatchEvent(new Event('resize'));
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);

    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
      document.body.classList.remove('is-resizing');
      document.body.style.cursor = '';
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
    };
  }, [isDragging, persistSizes]);

  // Keyboard navigation for splitters
  const handleLeftSplitterKeyDown = (e) => {
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      updatePanelSize('leftWidth', Math.max(260, leftWidth - 20));
      window.dispatchEvent(new Event('resize'));
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      updatePanelSize('leftWidth', Math.min(600, leftWidth + 20));
      window.dispatchEvent(new Event('resize'));
    } else if (e.key === 'Home') {
      e.preventDefault();
      updatePanelSize('leftWidth', 260);
      window.dispatchEvent(new Event('resize'));
    } else if (e.key === 'End') {
      e.preventDefault();
      updatePanelSize('leftWidth', 550);
      window.dispatchEvent(new Event('resize'));
    }
  };

  const handleRightSplitterKeyDown = (e) => {
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      updatePanelSize('auraWidth', Math.min(600, auraWidth + 20));
      window.dispatchEvent(new Event('resize'));
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      updatePanelSize('auraWidth', Math.max(320, auraWidth - 20));
      window.dispatchEvent(new Event('resize'));
    } else if (e.key === 'Home') {
      e.preventDefault();
      updatePanelSize('auraWidth', 600);
      window.dispatchEvent(new Event('resize'));
    } else if (e.key === 'End') {
      e.preventDefault();
      updatePanelSize('auraWidth', 320);
      window.dispatchEvent(new Event('resize'));
    }
  };

  const handleHorizontalSplitterKeyDown = (e) => {
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      updatePanelSize('editorRatio', Math.max(25, editorRatio - 5));
      window.dispatchEvent(new Event('resize'));
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      updatePanelSize('editorRatio', Math.min(80, editorRatio + 5));
      window.dispatchEvent(new Event('resize'));
    } else if (e.key === 'Home') {
      e.preventDefault();
      updatePanelSize('editorRatio', 25);
      window.dispatchEvent(new Event('resize'));
    } else if (e.key === 'End') {
      e.preventDefault();
      updatePanelSize('editorRatio', 80);
      window.dispatchEvent(new Event('resize'));
    }
  };

  return (
    <div
      ref={containerRef}
      style={{
        display: 'flex',
        flex: 1,
        width: '100%',
        minWidth: 0,
        height: '100%',
        overflow: 'hidden',
        position: 'relative'
      }}
    >
      {/* Left Panel: Problem View */}
      <div
        style={{
          width: `${leftWidth}px`,
          minWidth: '260px',
          maxWidth: '45vw',
          height: '100%',
          flexShrink: 0
        }}
      >
        <ProblemViewPane
          problem={problem}
          problems={problems}
          selectedSlug={selectedSlug}
          onSelectProblem={onSelectProblem}
          isLoading={isLoadingProblem}
          error={problemError}
          onRetry={onRetryProblem}
          annotations={highlighterHook?.problemAnnotations || []}
          onAddAnnotation={highlighterHook?.addAnnotation}
          onUpdateAnnotationNote={highlighterHook?.updateAnnotationNote}
          onRemoveAnnotation={highlighterHook?.removeAnnotation}
        />
      </div>

      {/* Vertical Splitter 1: Between Problem and Editor */}
      <div
        role="separator"
        tabIndex={0}
        aria-orientation="vertical"
        aria-label="Resize problem and editor panels"
        aria-valuenow={Math.round(leftWidth)}
        aria-valuemin={260}
        aria-valuemax={600}
        className={`ide-splitter ide-splitter-vertical ${isDragging === 'left' ? 'is-dragging' : ''}`}
        onPointerDown={(e) => {
          e.preventDefault();
          setIsDragging('left');
        }}
        onKeyDown={handleLeftSplitterKeyDown}
      >
        <div className="ide-splitter-handle-vertical" />
      </div>

      {/* Middle Panel: Code Editor & Execution Console */}
      <div
        ref={middleColRef}
        style={{
          flex: 1,
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          minWidth: '320px',
          overflow: 'hidden'
        }}
      >
        {/* Editor Toolbar */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            padding: '8px 16px',
            backgroundColor: 'var(--bg-secondary)',
            borderBottom: '1px solid var(--border-color)',
            minHeight: '42px',
            flexShrink: 0
          }}
        >
          <LanguageSelector language={language} onLanguageChange={onLanguageChange} />
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            {/* AutoSave Status Indicator */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                fontSize: '0.78rem',
                color:
                  autoSaveStatus === 'Saving...'
                    ? 'var(--accent-color)'
                    : autoSaveStatus === 'Saved'
                    ? 'var(--badge-success-text)'
                    : 'var(--text-secondary)',
                fontWeight: 500,
                transition: 'color 0.2s ease',
                marginRight: '4px'
              }}
            >
              {autoSaveStatus === 'Saving...' && (
                <span style={{ fontSize: '0.65rem', color: 'var(--accent-color)' }}>●</span>
              )}
              {autoSaveStatus === 'Saved' && (
                <span style={{ fontSize: '0.75rem', color: 'var(--badge-success-text)' }}>✓</span>
              )}
              <span>{autoSaveStatus}</span>
            </div>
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
                borderRadius: 'var(--radius-sm)',
                cursor: 'pointer',
                fontSize: '0.82rem',
                fontWeight: 600
              }}
            >
              <span>History</span>
            </button>
            <button
              onClick={onRun}
              disabled={isRunning || isSubmitting}
              style={{
                padding: '6px 14px',
                backgroundColor: 'var(--bg-tertiary)',
                color: 'var(--text-primary)',
                border: '1px solid var(--border-color)',
                borderRadius: 'var(--radius-sm)',
                cursor: isRunning || isSubmitting ? 'not-allowed' : 'pointer',
                opacity: isRunning || isSubmitting ? 0.6 : 1,
                fontSize: '0.82rem',
                fontWeight: 600
              }}
            >
              {isRunning ? 'Running...' : 'Run Code'}
            </button>
            <button
              onClick={onSubmit}
              disabled={isRunning || isSubmitting}
              style={{
                padding: '6px 14px',
                backgroundColor: 'var(--accent-color)',
                color: '#fff',
                border: 'none',
                borderRadius: 'var(--radius-sm)',
                cursor: isRunning || isSubmitting ? 'not-allowed' : 'pointer',
                opacity: isRunning || isSubmitting ? 0.7 : 1,
                fontSize: '0.82rem',
                fontWeight: 600
              }}
            >
              {isSubmitting ? 'Submitting...' : 'Submit Code'}
            </button>
          </div>
        </div>

        {/* Code Editor Pane (Top) */}
        <div style={{ flex: `${editorRatio} 1 0%`, minHeight: '140px', display: 'flex', flexDirection: 'column' }}>
          <CodeEditorPane
            language={language}
            code={code}
            onCodeChange={onCodeChange}
            theme={theme}
            mappedErrors={executionState?.mappedErrors}
            executionCode={executionState?.executionCode}
            compilerOutput={executionState?.compilerOutput}
            problemSlug={selectedSlug}
            alerts={alerts}
            onDismissAlert={onDismissAlert}
            codeAnnotations={highlighterHook?.codeAnnotations || []}
            onAddCodeAnnotation={highlighterHook?.addAnnotation}
            onUpdateCodeAnnotationNote={highlighterHook?.updateAnnotationNote}
            onRemoveCodeAnnotation={highlighterHook?.removeAnnotation}
            sessionId={socketHook?.activeSession?.sessionId}
            user={user}
          />
        </div>

        {/* Horizontal Splitter: Between Code Editor and Execution Console */}
        <div
          role="separator"
          tabIndex={0}
          aria-orientation="horizontal"
          aria-label="Resize editor and execution console"
          aria-valuenow={Math.round(editorRatio)}
          aria-valuemin={25}
          aria-valuemax={80}
          className={`ide-splitter ide-splitter-horizontal ${isDragging === 'horizontal' ? 'is-dragging' : ''}`}
          onPointerDown={(e) => {
            e.preventDefault();
            setIsDragging('horizontal');
          }}
          onKeyDown={handleHorizontalSplitterKeyDown}
        >
          <div className="ide-splitter-handle-horizontal" />
        </div>

        {/* Execution Console (Bottom) */}
        <div style={{ flex: `${100 - editorRatio} 1 0%`, minHeight: '120px', display: 'flex', flexDirection: 'column' }}>
          <ExecutionConsole
            executionState={executionState}
            isRunning={isRunning}
            isSubmitting={isSubmitting}
          />
        </div>
      </div>

      {/* Vertical Splitter 2: Between Editor and AURA Panel (Only rendered when AURA is open) */}
      {isAuraOpen && (
        <div
          role="separator"
          tabIndex={0}
          aria-orientation="vertical"
          aria-label="Resize editor and AURA panel"
          aria-valuenow={Math.round(auraWidth)}
          aria-valuemin={320}
          aria-valuemax={600}
          className={`ide-splitter ide-splitter-vertical ${isDragging === 'right' ? 'is-dragging' : ''}`}
          onPointerDown={(e) => {
            e.preventDefault();
            setIsDragging('right');
          }}
          onKeyDown={handleRightSplitterKeyDown}
        >
          <div className="ide-splitter-handle-vertical" />
        </div>
      )}

      {/* Right Panel: AURA Integrated Assistant Drawer */}
      <AuraMainPanel
        isOpen={isAuraOpen}
        onToggleOpen={onToggleAura}
        problemSlug={selectedSlug}
        problemTitle={problem?.title || selectedSlug}
        language={language}
        code={code}
        executionState={executionState}
        socketHook={socketHook}
        webRtcHook={webRtcHook}
        width={auraWidth}
        onAiTurnUsed={onAiTurnUsed}
      />

      {/* Incoming Session Request Toast Banner */}
      {incomingSessionRequest && (
        <SessionRequestModal
          request={incomingSessionRequest}
          onAccept={onAcceptSessionRequest}
          onDecline={onDeclineSessionRequest}
        />
      )}
    </div>
  );
}
