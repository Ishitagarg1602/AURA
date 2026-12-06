import React, { useState, useEffect } from 'react';
import TestCaseResultBadges from './TestCaseResultBadges';

const BADGE_TONES = {
  success: {
    bg: 'var(--badge-success-bg)',
    color: 'var(--badge-success-text)',
    border: 'var(--badge-success-border)'
  },
  error: {
    bg: 'var(--badge-error-bg)',
    color: 'var(--badge-error-text)',
    border: 'var(--badge-error-border)'
  },
  warning: {
    bg: 'var(--badge-warning-bg)',
    color: 'var(--badge-warning-text)',
    border: 'var(--badge-warning-border)'
  },
  neutral: {
    bg: 'var(--bg-tertiary)',
    color: 'var(--text-secondary)',
    border: 'var(--border-color)'
  }
};

function formatMemory(memoryKb) {
  return memoryKb >= 1024 ? `${(memoryKb / 1024).toFixed(1)} MB` : `${memoryKb} KB`;
}

function getHeaderVerdict(verdict, isSubmission) {
  if (!verdict) return null;

  if (!isSubmission) {
    switch (verdict) {
      case 'ACCEPTED':
        return { label: 'Passed', ...BADGE_TONES.success };
      case 'COMPILATION_ERROR':
        return { label: 'Compilation Error', ...BADGE_TONES.error };
      case 'RUNTIME_ERROR':
        return { label: 'Runtime Error', ...BADGE_TONES.error };
      case 'TIME_LIMIT_EXCEEDED':
        return { label: 'Time Limit Exceeded', ...BADGE_TONES.warning };
      case 'MEMORY_LIMIT_EXCEEDED':
        return { label: 'Memory Limit Exceeded', ...BADGE_TONES.warning };
      case 'WRONG_ANSWER':
      default:
        return { label: 'Failed', ...BADGE_TONES.error };
    }
  }

  switch (verdict) {
    case 'ACCEPTED':
      return { label: 'Accepted', ...BADGE_TONES.success };
    case 'WRONG_ANSWER':
      return { label: 'Wrong Answer', ...BADGE_TONES.error };
    case 'COMPILATION_ERROR':
      return { label: 'Compilation Error', ...BADGE_TONES.error };
    case 'TIME_LIMIT_EXCEEDED':
      return { label: 'Time Limit Exceeded', ...BADGE_TONES.warning };
    case 'MEMORY_LIMIT_EXCEEDED':
      return { label: 'Memory Limit Exceeded', ...BADGE_TONES.warning };
    case 'RUNTIME_ERROR':
      return { label: 'Runtime Error', ...BADGE_TONES.error };
    default:
      return { label: verdict, ...BADGE_TONES.neutral };
  }
}

export default function ExecutionConsole({
  executionState,
  isRunning = false,
  isSubmitting = false
}) {
  const [selectedCaseIdx, setSelectedCaseIdx] = useState(0);

  useEffect(() => {
    const sampleList = executionState?.sampleCaseResults || executionState?.testCaseResults || [];
    const firstFailIdx = sampleList.findIndex(tc => !tc.passed);
    setSelectedCaseIdx(firstFailIdx !== -1 ? firstFailIdx : 0);
  }, [executionState]);

  const {
    type = 'run',
    submissionId,
    verdict,
    executionTimeMs: rawRuntime,
    runtime: fallbackRuntime,
    memoryUsedKb: rawMemory,
    memory: fallbackMemory,
    totalTestCases: rawTotal,
    totalTests: fallbackTotal,
    passedCount: rawPassed,
    testsPassed: fallbackPassed,
    submittedAt,
    testCaseResults = [],
    sampleCaseResults = [],
    testCaseStatuses = [],
    firstFailedCase = null,
    compilerOutput,
    message,
    independenceScore,
    independenceGrade,
    independenceBreakdown
  } = executionState || {};

  const executionTimeMs = rawRuntime !== undefined ? rawRuntime : (fallbackRuntime !== undefined ? fallbackRuntime : 0);
  const memoryUsedKb = rawMemory !== undefined ? rawMemory : (fallbackMemory !== undefined ? fallbackMemory : 0);
  const totalTestCases = rawTotal !== undefined ? rawTotal : (fallbackTotal !== undefined ? fallbackTotal : 0);
  const passedCount = rawPassed !== undefined ? rawPassed : (fallbackPassed !== undefined ? fallbackPassed : 0);

  const isCompilationError = verdict === 'COMPILATION_ERROR';
  const isSubmission = type === 'submit' || !!submissionId;
  const displayCaseList = isSubmission ? sampleCaseResults : testCaseResults;
  const activeCase = displayCaseList[selectedCaseIdx] || displayCaseList[0];
  const isLoading = isRunning || isSubmitting;

  const headerVerdict = getHeaderVerdict(verdict, isSubmission);
  const hasDiagnosticOutput = Boolean(compilerOutput && compilerOutput.trim().length > 0);
  const isDiagnosticError =
    isCompilationError ||
    verdict === 'RUNTIME_ERROR' ||
    verdict === 'TIME_LIMIT_EXCEEDED' ||
    verdict === 'MEMORY_LIMIT_EXCEEDED';

  const diagnosticHeading = isCompilationError
    ? 'Compiler Diagnostic'
    : (isDiagnosticError ? 'Diagnostic Output' : 'Compiler Warnings');

  const showSubmissionMessage = Boolean(
    message &&
    message.trim().length > 0 &&
    headerVerdict &&
    message.trim().toLowerCase() !== headerVerdict.label.toLowerCase()
  );

  const preBlockStyle = {
    backgroundColor: 'var(--bg-secondary)',
    border: '1px solid var(--border-color)',
    borderRadius: '4px',
    padding: '8px 10px',
    fontSize: '0.78rem',
    fontFamily: 'monospace',
    color: 'var(--text-primary)',
    margin: 0,
    whiteSpace: 'pre-wrap',
    overflowWrap: 'anywhere',
    overflowX: 'auto'
  };

  const renderTestCaseDetail = (tc, headingText) => {
    if (!tc) return null;
    return (
      <div style={{
        backgroundColor: 'var(--bg-primary)',
        border: '1px solid var(--border-color)',
        borderRadius: '6px',
        padding: '10px 12px',
        display: 'flex',
        flexDirection: 'column',
        gap: '8px',
        minWidth: 0
      }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-primary)' }}>
              {headingText}
            </span>
            <span style={{
              fontSize: '0.68rem',
              fontWeight: 700,
              padding: '2px 6px',
              borderRadius: '4px',
              backgroundColor: tc.passed ? 'var(--badge-success-bg)' : 'var(--badge-error-bg)',
              color: tc.passed ? 'var(--badge-success-text)' : 'var(--badge-error-text)',
              border: `1px solid ${tc.passed ? 'var(--badge-success-border)' : 'var(--badge-error-border)'}`
            }}>
              {tc.passed ? 'Passed' : 'Failed'}
            </span>
          </div>

          {(tc.executionTimeMs !== undefined || (tc.memoryUsedKb !== undefined && tc.memoryUsedKb > 0)) && (
            <span style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>
              {tc.executionTimeMs !== undefined && `${tc.executionTimeMs} ms`}
              {tc.executionTimeMs !== undefined && tc.memoryUsedKb !== undefined && tc.memoryUsedKb > 0 && ' | '}
              {tc.memoryUsedKb !== undefined && tc.memoryUsedKb > 0 && formatMemory(tc.memoryUsedKb)}
            </span>
          )}
        </div>

        <div style={{ minWidth: 0 }}>
          <span style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', display: 'block', marginBottom: '3px' }}>
            Input
          </span>
          <pre style={preBlockStyle}>
            {tc.input || '<empty>'}
          </pre>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '10px', minWidth: 0 }}>
          <div style={{ minWidth: 0 }}>
            <span style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', display: 'block', marginBottom: '3px' }}>
              Expected Output
            </span>
            <pre style={preBlockStyle}>
              {tc.expectedOutput}
            </pre>
          </div>

          <div style={{ minWidth: 0 }}>
            <span style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', display: 'block', marginBottom: '3px' }}>
              Actual Output
            </span>
            <pre style={{
              ...preBlockStyle,
              border: `1px solid ${tc.passed ? 'var(--border-color)' : 'var(--badge-error-border)'}`,
              color: tc.passed ? 'var(--text-primary)' : 'var(--badge-error-text)'
            }}>
              {tc.actualOutput || '<empty>'}
            </pre>
          </div>
        </div>

        {tc.stderr && tc.stderr.trim().length > 0 && (
          <div style={{ minWidth: 0 }}>
            <span style={{ fontSize: '0.74rem', color: 'var(--badge-error-text)', display: 'block', marginBottom: '3px' }}>
              Diagnostic Output
            </span>
            <pre style={{
              ...preBlockStyle,
              backgroundColor: 'var(--badge-error-bg)',
              border: '1px solid var(--badge-error-border)',
              color: 'var(--badge-error-text)',
              fontSize: '0.75rem'
            }}>
              {tc.stderr}
            </pre>
          </div>
        )}
      </div>
    );
  };

  const renderDiagnosticSection = () => {
    if (!hasDiagnosticOutput) return null;

    return (
      <div>
        <div style={{
          fontSize: '0.75rem',
          fontWeight: 600,
          color: isDiagnosticError ? 'var(--badge-error-text)' : 'var(--text-secondary)',
          marginBottom: '4px'
        }}>
          {diagnosticHeading}
        </div>
        <pre style={{
          ...preBlockStyle,
          backgroundColor: 'var(--bg-primary)',
          border: `1px solid ${isDiagnosticError ? 'var(--badge-error-border)' : 'var(--border-color)'}`,
          color: isDiagnosticError ? 'var(--badge-error-text)' : 'var(--text-primary)',
          maxHeight: '180px',
          overflowY: 'auto'
        }}>
          {compilerOutput}
        </pre>
      </div>
    );
  };

  const getIndependenceTone = (score) => {
    if (score >= 90) return BADGE_TONES.success;
    if (score >= 75) {
      return {
        bg: 'var(--accent-light)',
        color: 'var(--accent-color)',
        border: 'var(--border-focus)'
      };
    }
    return BADGE_TONES.warning;
  };

  return (
    <div style={{
      height: '100%',
      display: 'flex',
      flexDirection: 'column',
      backgroundColor: 'var(--bg-secondary)',
      borderTop: '1px solid var(--border-color)',
      overflow: 'hidden',
      minWidth: 0
    }}>
      {/* Console Header Bar */}
      <div style={{
        padding: '8px 14px',
        backgroundColor: 'var(--bg-secondary)',
        borderBottom: '1px solid var(--border-color)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '8px',
        flexShrink: 0
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', minWidth: 0 }}>
          <span style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
            Execution Console
          </span>

          {/* Mode Tag */}
          {!isLoading && executionState && (
            <span style={{
              fontSize: '0.7rem',
              fontWeight: 600,
              padding: '2px 6px',
              borderRadius: '3px',
              backgroundColor: isSubmission ? 'var(--accent-light)' : 'var(--bg-tertiary)',
              color: isSubmission ? 'var(--accent-color)' : 'var(--text-secondary)',
              border: `1px solid ${isSubmission ? 'var(--border-focus)' : 'var(--border-color)'}`
            }}>
              {isSubmission ? 'Official Submission' : 'Sample Run'}
            </span>
          )}

          {/* Loading Indicator */}
          {isLoading && (
            <span style={{ fontSize: '0.75rem', color: 'var(--accent-color)', fontWeight: 500 }}>
              ● {isSubmitting ? 'Evaluating Submission...' : 'Running Code...'}
            </span>
          )}

          {/* Single Overall Verdict */}
          {!isLoading && headerVerdict && (
            <span style={{
              display: 'inline-flex',
              alignItems: 'center',
              padding: '2px 8px',
              borderRadius: '4px',
              fontSize: '0.74rem',
              fontWeight: 600,
              backgroundColor: headerVerdict.bg,
              color: headerVerdict.color,
              border: `1px solid ${headerVerdict.border}`,
              letterSpacing: '0.01em'
            }}>
              {headerVerdict.label}
            </span>
          )}
        </div>

        {/* Execution Metrics (Time & Memory) */}
        {!isLoading && executionState && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
            {executionTimeMs !== undefined && (
              <span>
                Runtime: <strong style={{ color: 'var(--text-primary)' }}>{executionTimeMs} ms</strong>
              </span>
            )}
            {memoryUsedKb !== undefined && memoryUsedKb > 0 && (
              <span>
                Memory: <strong style={{ color: 'var(--text-primary)' }}>{formatMemory(memoryUsedKb)}</strong>
              </span>
            )}
          </div>
        )}
      </div>

      {/* Main Console Content Body */}
      <div style={{ flex: 1, overflowY: 'auto', overflowX: 'hidden', padding: '10px 14px', minWidth: 0 }}>
        {/* Loading State */}
        {isLoading && (
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            height: '100%',
            color: 'var(--text-secondary)',
            fontSize: '0.84rem',
            fontStyle: 'italic'
          }}>
            {isSubmitting
              ? 'Submitting solution and evaluating against secret test suite...'
              : 'Compiling and executing code against sample test cases...'}
          </div>
        )}

        {/* Empty / Unexecuted State */}
        {!isLoading && !executionState && (
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            height: '100%',
            color: 'var(--text-secondary)',
            fontSize: '0.84rem',
            textAlign: 'center'
          }}>
            Click "Run Code" to test sample cases, or "Submit Code" to evaluate against the full test suite.
          </div>
        )}

        {/* SUBMISSION RESULT VIEW */}
        {!isLoading && executionState && isSubmission && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', minWidth: 0 }}>
            {/* LeetCode-Style Submission Summary + Per-Case Status Pills */}
            <div style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '8px',
              padding: '10px 12px',
              backgroundColor: 'var(--bg-primary)',
              borderRadius: '6px',
              border: '1px solid var(--border-color)',
              fontSize: '0.78rem'
            }}>
              <div style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '8px 16px'
              }}>
                <div>
                  <span style={{ color: 'var(--text-secondary)' }}>Testcases Passed: </span>
                  <strong style={{
                    color: passedCount === totalTestCases && totalTestCases > 0
                      ? 'var(--badge-success-text)'
                      : 'var(--badge-error-text)'
                  }}>
                    {passedCount} / {totalTestCases}
                  </strong>
                </div>
                <div>
                  <span style={{ color: 'var(--text-secondary)' }}>Submission ID: </span>
                  <strong style={{ color: 'var(--text-primary)', fontFamily: 'monospace' }}>{submissionId || 'N/A'}</strong>
                </div>
                {submittedAt && (
                  <div>
                    <span style={{ color: 'var(--text-secondary)' }}>Submitted: </span>
                    <strong style={{ color: 'var(--text-primary)' }}>{new Date(submittedAt).toLocaleTimeString()}</strong>
                  </div>
                )}
              </div>

              {/* Pass/Fail Status Bar across evaluated suite */}
              {totalTestCases > 0 && (
                <div style={{ height: '5px', width: '100%', backgroundColor: 'var(--bg-tertiary)', borderRadius: '3px', overflow: 'hidden' }}>
                  <div style={{
                    height: '100%',
                    width: `${Math.round((passedCount / totalTestCases) * 100)}%`,
                    backgroundColor: passedCount === totalTestCases ? '#10b981' : '#ef4444',
                    transition: 'width 0.25s ease'
                  }} />
                </div>
              )}

              {/* Compact pass/fail chips showing WHICH case numbers cleared vs failed (without dumping all hidden inputs) */}
              {testCaseStatuses.length > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px', alignItems: 'center' }}>
                  <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginRight: '2px' }}>Suite Status:</span>
                  {testCaseStatuses.slice(0, 20).map((st, idx) => (
                    <span
                      key={st.testCaseIndex || idx + 1}
                      title={`Test Case ${st.testCaseIndex || idx + 1} (${st.isSample ? 'Sample' : 'Hidden'}): ${st.passed ? 'Passed' : 'Failed'}`}
                      style={{
                        fontSize: '0.7rem',
                        fontWeight: 600,
                        padding: '2px 7px',
                        borderRadius: '4px',
                        backgroundColor: st.passed ? 'var(--badge-success-bg)' : 'var(--badge-error-bg)',
                        color: st.passed ? 'var(--badge-success-text)' : 'var(--badge-error-text)',
                        border: `1px solid ${st.passed ? 'var(--badge-success-border)' : 'var(--badge-error-border)'}`
                      }}
                    >
                      Case {st.testCaseIndex || idx + 1} {st.passed ? '✓' : '✗'}
                    </span>
                  ))}
                  {testCaseStatuses.length > 20 && (
                    <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                      +{testCaseStatuses.length - 20} more
                    </span>
                  )}
                </div>
              )}
            </div>

            {showSubmissionMessage && (
              <div style={{
                fontSize: '0.8rem',
                color: 'var(--text-primary)',
                lineHeight: '1.45',
                padding: '8px 10px',
                borderRadius: '4px',
                backgroundColor: verdict === 'ACCEPTED' ? 'var(--badge-success-bg)' : 'var(--badge-error-bg)',
                border: `1px solid ${verdict === 'ACCEPTED' ? 'var(--badge-success-border)' : 'var(--badge-error-border)'}`
              }}>
                {message}
              </div>
            )}

            {renderDiagnosticSection()}

            {/* LeetCode-style First Failed Case Card (shown when a hidden case failed, or highlights failed sample case) */}
            {!(isCompilationError && hasDiagnosticOutput) && firstFailedCase && !firstFailedCase.isSample && (
              renderTestCaseDetail(
                firstFailedCase,
                `First Failed Test Case (#${firstFailedCase.testCaseIndex} • Hidden Case)`
              )
            )}

            {/* Sample Test Cases Breakdown (click any sample case to see if passed or failed) */}
            {!(isCompilationError && hasDiagnosticOutput) && sampleCaseResults.length > 0 && (() => {
              const samplePassed = sampleCaseResults.filter(tc => tc.passed).length;
              return (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '6px' }}>
                    <span style={{ fontSize: '0.76rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
                      Sample Test Cases ({samplePassed}/{sampleCaseResults.length} passed)
                    </span>
                    <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                      Hidden cases stay private (first failure shown if any)
                    </span>
                  </div>
                  <TestCaseResultBadges
                    results={sampleCaseResults}
                    selectedIndex={selectedCaseIdx}
                    onSelect={setSelectedCaseIdx}
                  />
                  {activeCase && renderTestCaseDetail(
                    activeCase,
                    `Sample Test Case ${activeCase.testCaseIndex || selectedCaseIdx + 1}`
                  )}
                </div>
              );
            })()}

            {/* Independence Score I(S) */}
            {independenceScore !== undefined && (() => {
              const gradeTone = getIndependenceTone(independenceScore);
              return (
                <div style={{
                  padding: '10px 12px',
                  borderRadius: '6px',
                  backgroundColor: 'var(--bg-primary)',
                  border: '1px solid var(--border-color)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
                      <span style={{ fontSize: '1.05rem' }} aria-hidden="true">🏆</span>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                          Independence Score:{' '}
                          <span style={{ color: 'var(--accent-color)', fontSize: '0.95rem', fontWeight: 700 }}>
                            {independenceScore} / 100
                          </span>
                        </div>
                        <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                          Quantifies autonomous problem-solving performance across hint, chat, and alert usage.
                        </div>
                      </div>
                    </div>

                    <span style={{
                      padding: '3px 10px',
                      borderRadius: '4px',
                      fontSize: '0.72rem',
                      fontWeight: 600,
                      backgroundColor: gradeTone.bg,
                      color: gradeTone.color,
                      border: `1px solid ${gradeTone.border}`
                    }}>
                      {independenceGrade || (independenceScore >= 90 ? 'Autonomous Master' : (independenceScore >= 75 ? 'Guided Explorer' : 'Scaffolded Learner'))}
                    </span>
                  </div>

                  {independenceBreakdown && (
                    <div style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))',
                      gap: '8px',
                      paddingTop: '8px',
                      borderTop: '1px solid var(--border-color)',
                      fontSize: '0.74rem'
                    }}>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                        <span style={{ color: 'var(--text-muted)', fontSize: '0.7rem' }}>Base Score</span>
                        <strong style={{ color: 'var(--text-primary)' }}>{independenceBreakdown.baseScore || 100} pts</strong>
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                        <span style={{ color: 'var(--text-muted)', fontSize: '0.7rem' }}>Hint Ladder Penalty</span>
                        <strong style={{ color: independenceBreakdown.hintPenalty > 0 ? 'var(--badge-error-text)' : 'var(--text-secondary)' }}>
                          {independenceBreakdown.hintPenalty > 0 ? `-${independenceBreakdown.hintPenalty} pts` : '0 pts'}
                        </strong>
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                        <span style={{ color: 'var(--text-muted)', fontSize: '0.7rem' }}>AI Socratic Turns</span>
                        <strong style={{ color: independenceBreakdown.aiTurnPenalty > 0 ? 'var(--badge-error-text)' : 'var(--text-secondary)' }}>
                          {independenceBreakdown.aiTurnPenalty > 0 ? `-${independenceBreakdown.aiTurnPenalty} pts` : '0 pts'}
                        </strong>
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                        <span style={{ color: 'var(--text-muted)', fontSize: '0.7rem' }}>Unresolved Alerts</span>
                        <strong style={{ color: independenceBreakdown.alertPenalty > 0 ? 'var(--badge-error-text)' : 'var(--text-secondary)' }}>
                          {independenceBreakdown.alertPenalty > 0 ? `-${independenceBreakdown.alertPenalty} pts` : '0 pts'}
                        </strong>
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}
          </div>
        )}

        {/* RUN RESULT VIEW (SAMPLE TEST CASES) */}
        {!isLoading && executionState && !isSubmission && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', minWidth: 0 }}>
            {renderDiagnosticSection()}

            {/* Test Case Navigation & Details (omitted when compilation failed before running cases) */}
            {!(isCompilationError && hasDiagnosticOutput) && testCaseResults.length > 0 && (
              <>
                <TestCaseResultBadges
                  results={testCaseResults}
                  selectedIndex={selectedCaseIdx}
                  onSelect={setSelectedCaseIdx}
                />

                {activeCase && renderTestCaseDetail(
                  activeCase,
                  `Test Case ${activeCase.testCaseIndex || selectedCaseIdx + 1}`
                )}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
