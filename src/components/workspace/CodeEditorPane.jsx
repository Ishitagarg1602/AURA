import React, { useRef, useEffect, useState } from 'react';
import Editor from '@monaco-editor/react';
import ProactiveAlertBanner from './ProactiveAlertBanner';
import AnnotationNotePopover from '../highlighter/AnnotationNotePopover';
import * as Y from 'yjs';
import { YjsCollabProvider } from '../collaboration/YjsCollabProvider';
import { AuraMonacoBinding } from '../collaboration/AuraMonacoBinding';

const COLLAB_COLORS = ['#8b5cf6', '#10b981', '#0284c7', '#f59e0b', '#ec4899', '#14b8a6'];

function getUserCollabColor(userId) {
  if (!userId) return COLLAB_COLORS[0];
  let hash = 0;
  for (let i = 0; i < userId.length; i++) {
    hash = (hash << 5) - hash + userId.charCodeAt(i);
    hash |= 0;
  }
  return COLLAB_COLORS[Math.abs(hash) % COLLAB_COLORS.length];
}

function defineAuraMonacoThemes(monaco) {
  if (!monaco?.editor) return;
  monaco.editor.defineTheme('aura-dark', {
    base: 'vs-dark',
    inherit: true,
    rules: [],
    colors: {
      'editor.background': '#1C1C1C',
      'editorGutter.background': '#1C1C1C',
      'editorLineNumber.foreground': '#7A7A7A',
      'editorLineNumber.activeForeground': '#E4E2DF',
      'editor.lineHighlightBackground': '#262626',
      'editor.selectionBackground': '#7062B544',
      'editor.inactiveSelectionBackground': '#7062B526',
      'editorWidget.background': '#262626',
      'editorWidget.border': '#3A3A3A',
      'editorHoverWidget.background': '#262626',
      'editorHoverWidget.border': '#3A3A3A'
    }
  });

  monaco.editor.defineTheme('aura-light', {
    base: 'vs',
    inherit: true,
    rules: [],
    colors: {
      'editor.background': '#FAF8F3',
      'editorGutter.background': '#F4F1EB',
      'editorLineNumber.foreground': '#7C776F',
      'editorLineNumber.activeForeground': '#292825',
      'editor.lineHighlightBackground': '#EDE9E2',
      'editor.selectionBackground': '#6655A533',
      'editor.inactiveSelectionBackground': '#6655A51F',
      'editorWidget.background': '#FAF8F3',
      'editorWidget.border': '#DDD8CE',
      'editorHoverWidget.background': '#FAF8F3',
      'editorHoverWidget.border': '#DDD8CE'
    }
  });
}

export default function CodeEditorPane({
  language = 'JAVA',
  code = '',
  onCodeChange = () => {},
  theme = 'dark',
  mappedErrors = null,
  executionCode = null,
  compilerOutput = '',
  problemSlug = '',
  alerts = [],
  onDismissAlert = () => {},
  onJumpToLine = null,
  codeAnnotations = [],
  onAddCodeAnnotation = () => {},
  onUpdateCodeAnnotationNote = () => {},
  onRemoveCodeAnnotation = () => {},
  sessionId = null,
  user = null
}) {
  const monacoLanguage = language === 'JAVA' ? 'java' : 'cpp';
  const monacoTheme = theme === 'dark' ? 'aura-dark' : 'aura-light';

  const editorRef = useRef(null);
  const monacoRef = useRef(null);
  const contentListenerRef = useRef(null);
  const cursorListenerRef = useRef(null);
  const mouseDownListenerRef = useRef(null);
  const decorationsCollectionRef = useRef(null);

  const [cursorLine, setCursorLine] = useState(1);
  const [activeCodePopover, setActiveCodePopover] = useState(null);
  const [editorMounted, setEditorMounted] = useState(false);

  // Yjs Multi-Cursor CRDT State
  const ydocRef = useRef(null);
  const yproviderRef = useRef(null);
  const ybindingRef = useRef(null);
  const [collabPeers, setCollabPeers] = useState([]);
  const [collabStatus, setCollabStatus] = useState('disconnected');

  const codeAnnotationsRef = useRef(codeAnnotations);
  codeAnnotationsRef.current = codeAnnotations;
  const languageRef = useRef(language);
  languageRef.current = language;

  const handleJumpToLine = (lineNumber) => {
    if (typeof onJumpToLine === 'function') {
      onJumpToLine(lineNumber);
      return;
    }
    if (editorRef.current && lineNumber) {
      const line = Number(lineNumber);
      if (!isNaN(line) && line > 0) {
        editorRef.current.revealLineInCenter(line);
        editorRef.current.setPosition({ lineNumber: line, column: 1 });
        editorRef.current.focus();
      }
    }
  };

  // Set up editor instance and listeners on mount
  const handleEditorDidMount = (editor, monaco) => {
    defineAuraMonacoThemes(monaco);
    monaco.editor.setTheme(monacoTheme);
    editorRef.current = editor;
    monacoRef.current = monaco;
    window.__auraEditor = editor;
    window.__auraMonaco = monaco;
    setEditorMounted(true);

    // Clear compiler markers immediately whenever the user edits code
    if (contentListenerRef.current) {
      contentListenerRef.current.dispose();
    }
    contentListenerRef.current = editor.onDidChangeModelContent(() => {
      const model = editor.getModel();
      if (model && monacoRef.current) {
        monacoRef.current.editor.setModelMarkers(model, 'compiler', []);
      }
    });

    // Track active cursor line for highlighter controls
    if (cursorListenerRef.current) {
      cursorListenerRef.current.dispose();
    }
    cursorListenerRef.current = editor.onDidChangeCursorPosition((e) => {
      setCursorLine(e.position.lineNumber);
    });

    // Click listener on Glyph Margin or Gutter to open note popover
    if (mouseDownListenerRef.current) {
      mouseDownListenerRef.current.dispose();
    }
    mouseDownListenerRef.current = editor.onMouseDown((e) => {
      const targetType = e.target.type;
      if (
        targetType === monaco.editor.MouseTargetType.GUTTER_GLYPH_MARGIN ||
        targetType === monaco.editor.MouseTargetType.GUTTER_LINE_NUMBERS
      ) {
        const line = e.target.position?.lineNumber;
        if (line) {
          const match = (codeAnnotationsRef.current || []).find(
            (a) =>
              a.targetType === 'code' &&
              (!a.language || a.language === languageRef.current) &&
              line >= (a.startLineNumber || a.lineNumber) &&
              line <= (a.endLineNumber || a.lineNumber)
          );
          if (match) {
            const mouseEvent = e.event.browserEvent;
            setActiveCodePopover({
              annotation: match,
              position: { top: mouseEvent.clientY, left: mouseEvent.clientX }
            });
          }
        }
      }
    });

    // Initialize decorations collection
    if (!decorationsCollectionRef.current) {
      decorationsCollectionRef.current = editor.createDecorationsCollection();
    }
  };

  // Yjs Multi-Cursor Collaborative Editor Lifecycle
  useEffect(() => {
    if (!sessionId || !editorMounted || !editorRef.current || !monacoRef.current) {
      if (ybindingRef.current) {
        ybindingRef.current.destroy();
        ybindingRef.current = null;
      }
      if (yproviderRef.current) {
        yproviderRef.current.destroy();
        yproviderRef.current = null;
      }
      if (ydocRef.current) {
        ydocRef.current.destroy();
        ydocRef.current = null;
      }
      setCollabStatus('disconnected');
      setCollabPeers([]);
      return;
    }

    const editor = editorRef.current;
    const monaco = monacoRef.current;
    const roomName = `${sessionId}_${problemSlug}_${language}`;

    console.log(`[Yjs Collaboration] Initializing room: "${roomName}" for user: ${user?.fullName || 'Collaborator'}`);

    const ydoc = new Y.Doc();
    ydocRef.current = ydoc;

    const userColor = getUserCollabColor(user?.userId);
    const provider = new YjsCollabProvider('/yjs', roomName, ydoc, {
      user: {
        name: user?.fullName || 'Collaborator',
        color: userColor,
        userId: user?.userId || 'usr_unknown'
      }
    });
    yproviderRef.current = provider;

    provider.on('status', ({ status }) => {
      setCollabStatus(status);
    });

    const ytext = ydoc.getText('monaco');
    const binding = new AuraMonacoBinding(ytext, editor, monaco, provider.awareness);
    ybindingRef.current = binding;

    const updatePeers = () => {
      const states = provider.awareness.getStates();
      const peers = [];
      states.forEach((state, cid) => {
        if (cid !== ydoc.clientID && state.user) {
          peers.push({ clientId: cid, ...state.user });
        }
      });
      setCollabPeers(peers);
    };

    provider.awareness.on('change', updatePeers);
    updatePeers();

    provider.connect();

    return () => {
      console.log(`[Yjs Collaboration] Cleaning up room: "${roomName}"`);
      provider.awareness.off('change', updatePeers);
      binding.destroy();
      provider.destroy();
      ydoc.destroy();
      ybindingRef.current = null;
      yproviderRef.current = null;
      ydocRef.current = null;
      setCollabStatus('disconnected');
      setCollabPeers([]);
    };
  }, [sessionId, problemSlug, language, editorMounted, user]);

  // Sync Monaco Line Highlight Decorations (Independent from compiler markers)
  useEffect(() => {
    if (!editorRef.current || !monacoRef.current) return;
    const editor = editorRef.current;
    const monaco = monacoRef.current;
    const model = editor.getModel();
    if (!model) return;

    if (!decorationsCollectionRef.current) {
      decorationsCollectionRef.current = editor.createDecorationsCollection();
    }

    const currentCodeAnnotations = (codeAnnotations || []).filter(
      (a) => a.targetType === 'code' && (!a.language || a.language === language)
    );

    const decorations = currentCodeAnnotations.map((ann) => {
      const startLine = Number(ann.startLineNumber || ann.lineNumber || 1);
      const endLine = Number(ann.endLineNumber || ann.lineNumber || startLine);
      const color = ann.color || 'yellow';

      const hex =
        color === 'green'
          ? '#10b981'
          : color === 'blue'
          ? '#3b82f6'
          : color === 'pink'
          ? '#ec4899'
          : '#eab308';

      return {
        range: new monaco.Range(startLine, 1, endLine, 1),
        options: {
          isWholeLine: true,
          className: `monaco-hl-line-${color}`,
          glyphMarginClassName: `monaco-hl-glyph-${color}${ann.note ? ' has-note' : ''}`,
          glyphMarginHoverMessage: {
            value: ann.note
              ? `📝 **Note:** ${ann.note} *(Click glyph to edit)*`
              : `🖍️ **Line ${startLine} Highlighted (${color})** *(Click glyph to add note)*`
          },
          overviewRuler: {
            color: hex,
            position: monaco.editor.OverviewRulerLane.Right
          }
        }
      };
    });

    decorationsCollectionRef.current.set(decorations);
  }, [codeAnnotations, language, problemSlug]);

  // Sync compiler diagnostic markers with Monaco
  useEffect(() => {
    if (!editorRef.current || !monacoRef.current) return;
    const editor = editorRef.current;
    const monaco = monacoRef.current;
    const model = editor.getModel();
    if (!model) return;

    // Clear markers if no errors
    if (!mappedErrors || !Array.isArray(mappedErrors) || mappedErrors.length === 0) {
      monaco.editor.setModelMarkers(model, 'compiler', []);
      return;
    }

    // Stale check: if executionCode is provided, verify it matches current editor text
    if (executionCode !== undefined && executionCode !== null) {
      const currentCode = model.getValue();
      if (currentCode.trim() !== executionCode.trim()) {
        monaco.editor.setModelMarkers(model, 'compiler', []);
        return;
      }
    }

    const lineCount = model.getLineCount();
    const markers = mappedErrors.map((err) => {
      let line = Number(err.editorLine ?? err.rawLine ?? 1);
      if (isNaN(line) || line < 1) line = 1;

      // If line is beyond lineCount, locate line via compilerOutput or codeSnippet
      if (line > lineCount) {
        let matchedLine = null;
        let snippet = err.codeSnippet?.trim();

        if (!snippet && compilerOutput) {
          const match = compilerOutput.match(/error:[^\n]*\r?\n\s*([^\r\n]+)\r?\n/);
          if (match && match[1]) {
            snippet = match[1].trim();
          }
        }

        if (snippet) {
          for (let l = 1; l <= lineCount; l++) {
            const lineContent = model.getLineContent(l).trim();
            if (lineContent.length > 0 && (lineContent.includes(snippet) || snippet.includes(lineContent))) {
              matchedLine = l;
              break;
            }
          }
        }

        line = matchedLine || Math.min(line, lineCount);
      }

      const maxCol = model.getLineMaxColumn(line);
      let startCol = Number(err.column ?? 1);
      if (isNaN(startCol) || startCol < 1) startCol = 1;
      startCol = Math.min(startCol, maxCol);
      let endCol = maxCol;

      if (startCol >= endCol && startCol > 1) {
        startCol = Math.max(1, endCol - 1);
      }

      const isWarning = err.severity && String(err.severity).toLowerCase() === 'warning';

      return {
        startLineNumber: line,
        startColumn: startCol,
        endLineNumber: line,
        endColumn: endCol,
        message: err.message || 'Compilation error',
        severity: isWarning ? monaco.MarkerSeverity.Warning : monaco.MarkerSeverity.Error,
        source: 'Compiler'
      };
    });

    monaco.editor.setModelMarkers(model, 'compiler', markers);
  }, [mappedErrors, executionCode, compilerOutput]);

  // Clear markers on problem or language change
  useEffect(() => {
    if (editorRef.current && monacoRef.current) {
      const model = editorRef.current.getModel();
      if (model) {
        monacoRef.current.editor.setModelMarkers(model, 'compiler', []);
      }
    }
  }, [language, problemSlug]);

  // Cleanup listeners on unmount
  useEffect(() => {
    return () => {
      if (contentListenerRef.current) contentListenerRef.current.dispose();
      if (cursorListenerRef.current) cursorListenerRef.current.dispose();
      if (mouseDownListenerRef.current) mouseDownListenerRef.current.dispose();
      if (decorationsCollectionRef.current) decorationsCollectionRef.current.clear();
      if (ybindingRef.current) ybindingRef.current.destroy();
      if (yproviderRef.current) yproviderRef.current.destroy();
      if (ydocRef.current) ydocRef.current.destroy();
    };
  }, []);

  // Check if active cursor line has an existing annotation
  const currentLineAnnotation = (codeAnnotations || []).find(
    (a) =>
      a.targetType === 'code' &&
      (!a.language || a.language === language) &&
      cursorLine >= (a.startLineNumber || a.lineNumber) &&
      cursorLine <= (a.endLineNumber || a.lineNumber)
  );

  // Toggle or change highlight on selected line(s)
  const handleToggleLineHighlight = (color) => {
    if (!editorRef.current) return;
    const editor = editorRef.current;
    const selection = editor.getSelection();
    const position = editor.getPosition();

    const startLine = selection
      ? Math.min(selection.startLineNumber, selection.endLineNumber)
      : position?.lineNumber || 1;
    const endLine = selection
      ? Math.max(selection.startLineNumber, selection.endLineNumber)
      : position?.lineNumber || 1;

    // Check if annotation already exists for these lines
    const existing = (codeAnnotations || []).find(
      (a) =>
        a.targetType === 'code' &&
        (!a.language || a.language === language) &&
        ((startLine >= (a.startLineNumber || a.lineNumber) && startLine <= (a.endLineNumber || a.lineNumber)) ||
          (endLine >= (a.startLineNumber || a.lineNumber) && endLine <= (a.endLineNumber || a.lineNumber)))
    );

    if (existing) {
      if (existing.color === color) {
        onRemoveCodeAnnotation(existing.id);
        return;
      } else {
        onAddCodeAnnotation({
          ...existing,
          color
        });
        return;
      }
    }

    const model = editor.getModel();
    const lineSnippet = model ? model.getLineContent(startLine) : '';

    onAddCodeAnnotation({
      targetType: 'code',
      language,
      lineNumber: startLine,
      startLineNumber: startLine,
      endLineNumber: endLine,
      color,
      text: lineSnippet.trim()
    });
  };

  return (
    <div
      style={{
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        backgroundColor: 'var(--bg-primary)',
        borderBottom: '1px solid var(--border-color)',
        minHeight: 0,
        position: 'relative'
      }}
    >
      {/* Editor Header Toolbar */}
      <div
        style={{
          padding: '6px 16px',
          backgroundColor: 'var(--bg-secondary)',
          borderBottom: '1px solid var(--border-color)',
          fontSize: '0.8rem',
          color: 'var(--text-secondary)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          fontWeight: 600,
          userSelect: 'none',
          flexWrap: 'wrap',
          gap: '8px'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span>Code Editor ({language === 'JAVA' ? 'Java' : 'C++'})</span>

          {/* Live Multi-Cursor Collaboration Status Badge */}
          {sessionId && (
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                padding: '2px 8px',
                borderRadius: '12px',
                backgroundColor: collabStatus === 'connected' ? 'rgba(16, 185, 129, 0.15)' : 'rgba(245, 158, 11, 0.15)',
                border: `1px solid ${collabStatus === 'connected' ? 'rgba(16, 185, 129, 0.3)' : 'rgba(245, 158, 11, 0.3)'}`,
                fontSize: '0.72rem',
                color: collabStatus === 'connected' ? '#10b981' : '#f59e0b',
                fontWeight: 600
              }}
            >
              <span
                style={{
                  width: '6px',
                  height: '6px',
                  borderRadius: '50%',
                  backgroundColor: collabStatus === 'connected' ? '#10b981' : '#f59e0b',
                  boxShadow: collabStatus === 'connected' ? '0 0 6px #10b981' : 'none'
                }}
              />
              <span>
                {collabStatus === 'connected'
                  ? `Live Collab${collabPeers.length > 0 ? ` (${collabPeers.length + 1} online)` : ''}`
                  : 'Connecting Collab...'}
              </span>
              {collabPeers.length > 0 && (
                <span style={{ color: 'var(--text-secondary)', fontWeight: 500 }}>
                  • {collabPeers.map((p) => p.name).join(', ')}
                </span>
              )}
            </div>
          )}
        </div>

        {/* Line Highlighter Controls */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 500 }}>
            Highlight line {cursorLine}:
          </span>
          <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
            {[
              { color: 'yellow', hex: '#eab308', title: 'Yellow' },
              { color: 'green', hex: '#10b981', title: 'Green' },
              { color: 'blue', hex: '#3b82f6', title: 'Blue' },
              { color: 'pink', hex: '#ec4899', title: 'Pink' }
            ].map((c) => (
              <button
                key={c.color}
                type="button"
                title={`Highlight line ${cursorLine} with ${c.title}`}
                onClick={() => handleToggleLineHighlight(c.color)}
                style={{
                  width: '18px',
                  height: '18px',
                  borderRadius: '50%',
                  backgroundColor: c.hex,
                  border:
                    currentLineAnnotation?.color === c.color
                      ? '2px solid var(--text-primary)'
                      : '1px solid var(--border-strong)',
                  boxShadow:
                    currentLineAnnotation?.color === c.color
                      ? `0 0 8px ${c.hex}`
                      : 'none',
                  cursor: 'pointer',
                  padding: 0,
                  transition: 'all 0.15s ease'
                }}
                onMouseEnter={(e) => (e.currentTarget.style.transform = 'scale(1.2)')}
                onMouseLeave={(e) => (e.currentTarget.style.transform = 'scale(1)')}
              />
            ))}
          </div>

          {currentLineAnnotation && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '4px', marginLeft: '4px' }}>
              <button
                type="button"
                onClick={() => {
                  const editorDom = editorRef.current?.getDomNode();
                  const rect = editorDom?.getBoundingClientRect() || { top: 120, left: 300 };
                  setActiveCodePopover({
                    annotation: currentLineAnnotation,
                    position: { top: rect.top + 30, left: rect.left + 100 }
                  });
                }}
                style={{
                  padding: '2px 8px',
                  fontSize: '0.7rem',
                  borderRadius: '4px',
                  backgroundColor: 'var(--bg-tertiary)',
                  color: 'var(--text-primary)',
                  border: '1px solid var(--border-color)',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px'
                }}
              >
                <span>📝</span>
                <span>{currentLineAnnotation.note ? 'Edit Note' : 'Add Note'}</span>
              </button>
              <button
                type="button"
                onClick={() => onRemoveCodeAnnotation(currentLineAnnotation.id)}
                title="Remove highlight from this line"
                style={{
                  padding: '2px 6px',
                  fontSize: '0.7rem',
                  borderRadius: '4px',
                  backgroundColor: 'rgba(239, 68, 68, 0.12)',
                  color: '#ef4444',
                  border: '1px solid rgba(239, 68, 68, 0.3)',
                  cursor: 'pointer'
                }}
              >
                Clear
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Proactive Amber Alert Banner (AST Intention-Implementation Alignment & Loops) */}
      <ProactiveAlertBanner
        alerts={alerts}
        onJumpToLine={handleJumpToLine}
        onDismissAlert={onDismissAlert}
      />

      <div style={{ flex: 1, minHeight: 0, width: '100%' }}>
        <Editor
          height="100%"
          width="100%"
          language={monacoLanguage}
          value={code}
          theme={monacoTheme}
          beforeMount={defineAuraMonacoThemes}
          onMount={handleEditorDidMount}
          onChange={(val) => onCodeChange(val ?? '')}
          options={{
            lineNumbers: 'on',
            minimap: { enabled: false },
            fontSize: 14,
            tabSize: 4,
            scrollBeyondLastLine: false,
            automaticLayout: true,
            overviewRulerBorder: false,
            wordWrap: 'on',
            glyphMargin: true,
            renderLineHighlight: 'all',
            hover: { enabled: true, delay: 150 }
          }}
          loading={
            <div style={{ padding: '16px', color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
              Loading Monaco Editor...
            </div>
          }
        />
      </div>

      {/* Code Line Annotation Note Popover */}
      {activeCodePopover && (
        <AnnotationNotePopover
          annotation={activeCodePopover.annotation}
          position={activeCodePopover.position}
          onSaveNote={(id, note) => {
            onUpdateCodeAnnotationNote(id, note);
            setActiveCodePopover(null);
          }}
          onRemove={(id) => {
            onRemoveCodeAnnotation(id);
            setActiveCodePopover(null);
          }}
          onClose={() => setActiveCodePopover(null)}
        />
      )}
    </div>
  );
}
