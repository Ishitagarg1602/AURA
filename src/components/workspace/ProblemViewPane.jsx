import React, { useState } from 'react';
import HighlightableText from '../highlighter/HighlightableText';
import FloatingHighlightToolbar from '../highlighter/FloatingHighlightToolbar';
import AnnotationNotePopover from '../highlighter/AnnotationNotePopover';

function getDifficultyBadgeStyle(difficulty = '') {
  const diffUpper = difficulty.toUpperCase();
  if (diffUpper === 'EASY') {
    return {
      bg: 'var(--badge-success-bg)',
      color: 'var(--badge-success-text)',
      border: 'var(--badge-success-border)'
    };
  }
  if (diffUpper === 'MEDIUM') {
    return {
      bg: 'rgba(245, 158, 11, 0.15)',
      color: '#f59e0b',
      border: 'rgba(245, 158, 11, 0.3)'
    };
  }
  return {
    bg: 'var(--badge-error-bg)',
    color: 'var(--badge-error-text)',
    border: 'var(--badge-error-border)'
  };
}

export default function ProblemViewPane({
  problem,
  problems = [],
  selectedSlug = '',
  onSelectProblem = () => {},
  isLoading = false,
  error = null,
  onRetry = () => {},
  annotations = [],
  onAddAnnotation = () => {},
  onUpdateAnnotationNote = () => {},
  onRemoveAnnotation = () => {}
}) {
  const [floatingToolbar, setFloatingToolbar] = useState(null);
  const [activePopover, setActivePopover] = useState(null);

  const handleSelectColor = (color) => {
    if (!floatingToolbar) return;
    onAddAnnotation({
      targetType: 'problem',
      section: floatingToolbar.section,
      text: floatingToolbar.text,
      startOffset: floatingToolbar.startOffset,
      endOffset: floatingToolbar.endOffset,
      color
    });
    setFloatingToolbar(null);
    try {
      window.getSelection()?.removeAllRanges();
    } catch (e) {}
  };

  return (
    <div style={{
      height: '100%',
      display: 'flex',
      flexDirection: 'column',
      backgroundColor: 'var(--bg-secondary)',
      borderRight: '1px solid var(--border-color)',
      overflow: 'hidden',
      position: 'relative'
    }}>
      {/* Problem Selection Toolbar */}
      <div style={{
        padding: '8px 16px',
        backgroundColor: 'var(--bg-secondary)',
        borderBottom: '1px solid var(--border-color)',
        display: 'flex',
        alignItems: 'center',
        gap: '8px'
      }}>
        <label htmlFor="problem-select" style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>
          Problem:
        </label>
        <select
          id="problem-select"
          value={selectedSlug}
          onChange={(e) => onSelectProblem(e.target.value)}
          disabled={isLoading && problems.length === 0}
          style={{
            flex: 1,
            backgroundColor: 'var(--bg-tertiary)',
            color: 'var(--text-primary)',
            border: '1px solid var(--border-color)',
            borderRadius: '4px',
            padding: '4px 8px',
            fontSize: '0.8rem',
            outline: 'none',
            cursor: 'pointer',
            overflow: 'hidden',
            textOverflow: 'ellipsis'
          }}
        >
          {problems.map((p, idx) => (
            <option key={`${p.id || p.slug}_${idx}`} value={p.slug || p.id}>
              {p.questionNumber || (idx + 1)}. {p.title} ({p.difficulty})
            </option>
          ))}
        </select>
      </div>

      {/* Main Problem Details Scroll Area */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '20px' }}>
        {isLoading && (
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            height: '200px',
            color: 'var(--text-secondary)',
            fontSize: '0.9rem'
          }}>
            Loading problem details...
          </div>
        )}

        {!isLoading && error && (
          <div style={{
            padding: '16px',
            borderRadius: '6px',
            backgroundColor: 'var(--badge-error-bg)',
            border: '1px solid var(--badge-error-border)',
            color: 'var(--badge-error-text)',
            fontSize: '0.85rem'
          }}>
            <p style={{ fontWeight: 600, marginBottom: '6px' }}>Error Loading Problem</p>
            <p style={{ marginBottom: '12px' }}>{error}</p>
            <button
              onClick={onRetry}
              style={{
                padding: '4px 10px',
                backgroundColor: 'var(--bg-secondary)',
                color: 'var(--text-primary)',
                border: '1px solid var(--border-color)',
                borderRadius: '4px',
                cursor: 'pointer',
                fontSize: '0.8rem'
              }}
            >
              Retry
            </button>
          </div>
        )}

        {!isLoading && !error && problem && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            {/* Title & Metadata Badges */}
            <div>
              <h2 style={{ fontSize: '1.35rem', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '10px' }}>
                {problem.questionNumber ? <strong style={{ fontWeight: 800 }}>{problem.questionNumber}. </strong> : ''}{problem.title}
              </h2>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                {problem.difficulty && (() => {
                  const badgeStyle = getDifficultyBadgeStyle(problem.difficulty);
                  return (
                    <span style={{
                      padding: '3px 8px',
                      borderRadius: '4px',
                      fontSize: '0.75rem',
                      fontWeight: 600,
                      backgroundColor: badgeStyle.bg,
                      color: badgeStyle.color,
                      border: `1px solid ${badgeStyle.border}`
                    }}>
                      {problem.difficulty}
                    </span>
                  );
                })()}

                {problem.category && (
                  <span style={{
                    padding: '3px 8px',
                    borderRadius: '4px',
                    fontSize: '0.75rem',
                    backgroundColor: 'var(--bg-tertiary)',
                    color: 'var(--text-secondary)',
                    border: '1px solid var(--border-color)'
                  }}>
                    {problem.category}
                  </span>
                )}
              </div>
            </div>

            {/* Description */}
            <div>
              <div style={{
                fontSize: '0.9rem',
                lineHeight: '1.6',
                color: 'var(--text-primary)'
              }}>
                <HighlightableText
                  text={problem.description || ''}
                  section="description"
                  annotations={annotations}
                  onOpenPopover={(ann, pos) => setActivePopover({ annotation: ann, position: pos })}
                  onTriggerToolbar={(sel) => setFloatingToolbar(sel)}
                />
              </div>
            </div>

            {/* Input Format */}
            {problem.inputFormat && (
              <div>
                <h3 style={{ fontSize: '0.95rem', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '6px' }}>
                  Input Format
                </h3>
                <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', lineHeight: '1.5' }}>
                  <HighlightableText
                    text={problem.inputFormat}
                    section="inputFormat"
                    annotations={annotations}
                    onOpenPopover={(ann, pos) => setActivePopover({ annotation: ann, position: pos })}
                    onTriggerToolbar={(sel) => setFloatingToolbar(sel)}
                  />
                </div>
              </div>
            )}

            {/* Output Format */}
            {problem.outputFormat && (
              <div>
                <h3 style={{ fontSize: '0.95rem', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '6px' }}>
                  Output Format
                </h3>
                <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', lineHeight: '1.5' }}>
                  <HighlightableText
                    text={problem.outputFormat}
                    section="outputFormat"
                    annotations={annotations}
                    onOpenPopover={(ann, pos) => setActivePopover({ annotation: ann, position: pos })}
                    onTriggerToolbar={(sel) => setFloatingToolbar(sel)}
                  />
                </div>
              </div>
            )}

            {/* Constraints */}
            {problem.constraints && (
              <div>
                <h3 style={{ fontSize: '0.95rem', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '6px' }}>
                  Constraints
                </h3>
                <div style={{
                  backgroundColor: 'var(--bg-primary)',
                  padding: '10px 14px',
                  borderRadius: '6px',
                  border: '1px solid var(--border-color)',
                  fontSize: '0.8rem',
                  fontFamily: 'monospace',
                  color: 'var(--text-primary)'
                }}>
                  <HighlightableText
                    text={problem.constraints}
                    section="constraints"
                    annotations={annotations}
                    onOpenPopover={(ann, pos) => setActivePopover({ annotation: ann, position: pos })}
                    onTriggerToolbar={(sel) => setFloatingToolbar(sel)}
                  />
                </div>
              </div>
            )}

            {/* Sample Test Cases (Strictly Public Cases Only) */}
            {problem.sampleTestCases && problem.sampleTestCases.length > 0 && (
              <div>
                <h3 style={{ fontSize: '0.95rem', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '12px' }}>
                  Sample Test Cases
                </h3>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                  {problem.sampleTestCases.map((tc, idx) => (
                    <div
                      key={tc.testCaseIndex || idx}
                      style={{
                        backgroundColor: 'var(--bg-primary)',
                        border: '1px solid var(--border-color)',
                        borderRadius: '6px',
                        padding: '12px'
                      }}
                    >
                      <div style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '8px' }}>
                        Example {tc.testCaseIndex || idx + 1}
                      </div>

                      <div style={{ marginBottom: '8px' }}>
                        <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', display: 'block', marginBottom: '4px' }}>
                          Input:
                        </span>
                        <pre style={{
                          backgroundColor: 'var(--bg-secondary)',
                          padding: '6px 10px',
                          borderRadius: '4px',
                          border: '1px solid var(--border-color)',
                          fontFamily: 'monospace',
                          fontSize: '0.8rem',
                          color: 'var(--text-primary)',
                          margin: 0,
                          whiteSpace: 'pre-wrap'
                        }}>
                          {tc.input}
                        </pre>
                      </div>

                      <div>
                        <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', display: 'block', marginBottom: '4px' }}>
                          Expected Output:
                        </span>
                        <pre style={{
                          backgroundColor: 'var(--bg-secondary)',
                          padding: '6px 10px',
                          borderRadius: '4px',
                          border: '1px solid var(--border-color)',
                          fontFamily: 'monospace',
                          fontSize: '0.8rem',
                          color: 'var(--text-primary)',
                          margin: 0,
                          whiteSpace: 'pre-wrap'
                        }}>
                          {tc.expectedOutput}
                        </pre>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {!isLoading && !error && !problem && (
          <div style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
            No problem selected. Please choose a problem from the dropdown above.
          </div>
        )}
      </div>

      {/* Floating Highlight Toolbar */}
      {floatingToolbar && (
        <FloatingHighlightToolbar
          position={floatingToolbar.position}
          onSelectColor={handleSelectColor}
          onClose={() => setFloatingToolbar(null)}
        />
      )}

      {/* Annotation Note Popover */}
      {activePopover && (
        <AnnotationNotePopover
          annotation={activePopover.annotation}
          position={activePopover.position}
          onSaveNote={(id, note) => {
            onUpdateAnnotationNote(id, note);
            setActivePopover(null);
          }}
          onRemove={(id) => {
            onRemoveAnnotation(id);
            setActivePopover(null);
          }}
          onClose={() => setActivePopover(null)}
        />
      )}
    </div>
  );
}
