import React, { useState } from 'react';
import TestCaseResultBadges from './TestCaseResultBadges';
import StatusBadge from '../common/StatusBadge';

export default function ExecutionConsole({
  executionState,
  isRunning = false,
  isSubmitting = false
}) {
  const [selectedCaseIdx, setSelectedCaseIdx] = useState(0);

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
    compilerOutput,
    independenceScore,
    independenceGrade,
    independenceBreakdown,
    hintTierUsed
  } = executionState || {};

  const executionTimeMs = rawRuntime !== undefined ? rawRuntime : (fallbackRuntime !== undefined ? fallbackRuntime : 0);
  const memoryUsedKb = rawMemory !== undefined ? rawMemory : (fallbackMemory !== undefined ? fallbackMemory : 0);
  const totalTestCases = rawTotal !== undefined ? rawTotal : (fallbackTotal !== undefined ? fallbackTotal : 0);
  const passedCount = rawPassed !== undefined ? rawPassed : (fallbackPassed !== undefined ? fallbackPassed : 0);

  const isCompilationError = verdict === 'COMPILATION_ERROR';
  const isSubmission = type === 'submit' || !!submissionId;
  const activeCase = testCaseResults[selectedCaseIdx] || testCaseResults[0];

  const isLoading = isRunning || isSubmitting;

  return (
    <div style={{
      height: '100%',
      display: 'flex',
      flexDirection: 'column',
      backgroundColor: 'var(--bg-secondary)',
      borderTop: '1px solid var(--border-color)',
      overflow: 'hidden'
    }}>
      {/* Console Header Bar */}
      <div style={{
        padding: '8px 16px',
        backgroundColor: 'var(--bg-secondary)',
        borderBottom: '1px solid var(--border-color)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '8px'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <span style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
            Execution Console
          </span>

          {/* Mode Tag */}
          {!isLoading && executionState && (
            <span style={{
              fontSize: '0.7rem',
              fontWeight: 600,
              padding: '2px 6px',
              borderRadius: '3px',
              backgroundColor: isSubmission ? 'rgba(99, 102, 241, 0.15)' : 'var(--bg-tertiary)',
              color: isSubmission ? 'var(--accent-color)' : 'var(--text-secondary)',
              border: `1px solid ${isSubmission ? 'rgba(99, 102, 241, 0.3)' : 'var(--border-color)'}`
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

          {/* Verdict Status Badge */}
          {!isLoading && verdict && (
            <StatusBadge verdict={verdict} />
          )}
        </div>

        {/* Execution Metrics (Time & Memory) */}
        {!isLoading && executionState && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px', fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
            {executionTimeMs !== undefined && (
              <span>
                Runtime: <strong style={{ color: 'var(--text-primary)' }}>{executionTimeMs} ms</strong>
              </span>
            )}
            {memoryUsedKb !== undefined && memoryUsedKb > 0 && (
              <span>
                Memory: <strong style={{ color: 'var(--text-primary)' }}>
                  {memoryUsedKb >= 1024 ? `${(memoryUsedKb / 1024).toFixed(1)} MB` : `${memoryUsedKb} KB`}
                </strong>
              </span>
            )}
          </div>
        )}
      </div>

      {/* Main Console Content Body */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '12px 16px' }}>
        {/* Loading State */}
        {isLoading && (
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            height: '100%',
            color: 'var(--text-secondary)',
            fontSize: '0.85rem',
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
            fontSize: '0.85rem'
          }}>
            Click "Run Code" to test sample cases, or "Submit Code" to evaluate against the full test suite.
          </div>
        )}

        {/* SUBMISSION RESULT VIEW */}
        {!isLoading && executionState && isSubmission && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div style={{
              backgroundColor: 'var(--bg-primary)',
              border: '1px solid var(--border-color)',
              borderRadius: '6px',
              padding: '16px',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px'
            }}>
              {/* Submission Score & Verdict Headline */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                <div>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginBottom: '2px' }}>
                    Submission Verdict
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <span style={{ fontSize: '1.25rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                      {verdict}
                    </span>
                    <StatusBadge verdict={verdict} />
                  </div>
                </div>

                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginBottom: '2px' }}>
                    Test Suite Pass Rate
                  </div>
                  <div style={{
                    fontSize: '1.1rem',
                    fontWeight: 700,
                    color: passedCount === totalTestCases && totalTestCases > 0 ? 'var(--badge-success-text)' : 'var(--badge-error-text)'
                  }}>
                    {passedCount} / {totalTestCases} Test Cases Passed
                  </div>
                </div>
              </div>

              {/* Submission Metadata details */}
              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                gap: '10px',
                padding: '10px 12px',
                backgroundColor: 'var(--bg-secondary)',
                borderRadius: '4px',
                border: '1px solid var(--border-color)',
                fontSize: '0.8rem'
              }}>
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
                <div>
                  <span style={{ color: 'var(--text-secondary)' }}>Runtime: </span>
                  <strong style={{ color: 'var(--text-primary)' }}>{executionTimeMs} ms</strong>
                </div>
                <div>
                  <span style={{ color: 'var(--text-secondary)' }}>Memory: </span>
                  <strong style={{ color: 'var(--text-primary)' }}>
                    {memoryUsedKb >= 1024 ? `${(memoryUsedKb / 1024).toFixed(1)} MB` : `${memoryUsedKb} KB`}
                  </strong>
                </div>
              </div>

              {/* Informative Verdict Explanation */}
              <div style={{
                fontSize: '0.85rem',
                color: 'var(--text-primary)',
                lineHeight: '1.5',
                padding: '8px 12px',
                borderRadius: '4px',
                backgroundColor: verdict === 'ACCEPTED' ? 'var(--badge-success-bg)' : 'var(--badge-error-bg)',
                border: `1px solid ${verdict === 'ACCEPTED' ? 'var(--badge-success-border)' : 'var(--badge-error-border)'}`
              }}>
                {verdict === 'ACCEPTED' && 'All secret test cases evaluated and passed successfully! Excellent work.'}
                {verdict === 'WRONG_ANSWER' && 'Your solution produced an incorrect result on one or more hidden test cases.'}
                {verdict === 'COMPILATION_ERROR' && 'The submitted solution encountered a compiler error during test suite evaluation.'}
                {verdict === 'TIME_LIMIT_EXCEEDED' && 'The submitted code exceeded the CPU execution time limit (2.0s) on secret test cases.'}
                {verdict === 'RUNTIME_ERROR' && 'A runtime exception or non-zero process exit occurred during evaluation.'}
              </div>

              {/* Official Independence Score Card I(S) */}
              {independenceScore !== undefined && (
                <div style={{
                  padding: '14px 16px',
                  borderRadius: '10px',
                  backgroundColor: 'var(--bg-secondary)',
                  border: '1px solid var(--border-color)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '12px',
                  background: 'linear-gradient(180deg, rgba(99, 102, 241, 0.08) 0%, rgba(19, 20, 28, 0.4) 100%)'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span style={{ fontSize: '1.2rem' }}>🏆</span>
                      <div>
                        <div style={{ fontSize: '0.86rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                          Independence Score: <span style={{ color: 'var(--accent-color)', fontSize: '1.05rem', fontWeight: 800 }}>{independenceScore} / 100</span>
                        </div>
                        <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                          Quantifies autonomous problem-solving performance across hint, chat, and alert usage.
                        </div>
                      </div>
                    </div>

                    {/* Grade Badge */}
                    <span style={{
                      padding: '4px 12px',
                      borderRadius: '20px',
                      fontSize: '0.75rem',
                      fontWeight: 700,
                      backgroundColor: independenceScore >= 90 ? 'rgba(16, 185, 129, 0.15)' : (independenceScore >= 75 ? 'rgba(59, 130, 246, 0.15)' : 'rgba(245, 158, 11, 0.15)'),
                      color: independenceScore >= 90 ? '#34d399' : (independenceScore >= 75 ? '#60a5fa' : '#fbbf24'),
                      border: `1px solid ${independenceScore >= 90 ? 'rgba(16, 185, 129, 0.3)' : (independenceScore >= 75 ? 'rgba(59, 130, 246, 0.3)' : 'rgba(245, 158, 11, 0.3)')}`
                    }}>
                      {independenceGrade || (independenceScore >= 90 ? 'Autonomous Master' : (independenceScore >= 75 ? 'Guided Explorer' : 'Scaffolded Learner'))}
                    </span>
                  </div>

                  {/* Score Breakdown Pills */}
                  {independenceBreakdown && (
                    <div style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))',
                      gap: '8px',
                      paddingTop: '8px',
                      borderTop: '1px solid rgba(255, 255, 255, 0.08)',
                      fontSize: '0.75rem'
                    }}>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                        <span style={{ color: 'var(--text-muted)', fontSize: '0.7rem' }}>Base Score</span>
                        <strong style={{ color: 'var(--text-primary)' }}>{independenceBreakdown.baseScore || 100} pts</strong>
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                        <span style={{ color: 'var(--text-muted)', fontSize: '0.7rem' }}>Hint Ladder Penalty</span>
                        <strong style={{ color: independenceBreakdown.hintPenalty > 0 ? '#f87171' : 'var(--text-secondary)' }}>
                          {independenceBreakdown.hintPenalty > 0 ? `-${independenceBreakdown.hintPenalty} pts` : '0 pts'}
                        </strong>
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                        <span style={{ color: 'var(--text-muted)', fontSize: '0.7rem' }}>AI Socratic Turns</span>
                        <strong style={{ color: independenceBreakdown.aiTurnPenalty > 0 ? '#f87171' : 'var(--text-secondary)' }}>
                          {independenceBreakdown.aiTurnPenalty > 0 ? `-${independenceBreakdown.aiTurnPenalty} pts` : '0 pts'}
                        </strong>
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                        <span style={{ color: 'var(--text-muted)', fontSize: '0.7rem' }}>Unresolved Alerts</span>
                        <strong style={{ color: independenceBreakdown.alertPenalty > 0 ? '#f87171' : 'var(--text-secondary)' }}>
                          {independenceBreakdown.alertPenalty > 0 ? `-${independenceBreakdown.alertPenalty} pts` : '0 pts'}
                        </strong>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Compiler diagnostic if present */}
              {compilerOutput && compilerOutput.trim().length > 0 && (
                <div style={{ marginTop: '4px' }}>
                  <div style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--badge-error-text)', marginBottom: '4px' }}>
                    Compiler Diagnostic:
                  </div>
                  <pre style={{
                    backgroundColor: 'var(--bg-secondary)',
                    border: '1px solid var(--badge-error-border)',
                    color: 'var(--badge-error-text)',
                    padding: '8px 12px',
                    borderRadius: '4px',
                    fontSize: '0.75rem',
                    fontFamily: 'monospace',
                    margin: 0,
                    whiteSpace: 'pre-wrap',
                    maxHeight: '160px',
                    overflowY: 'auto'
                  }}>
                    {compilerOutput}
                  </pre>
                </div>
              )}
            </div>
          </div>
        )}

        {/* RUN RESULT VIEW (SAMPLE TEST CASES) */}
        {!isLoading && executionState && !isSubmission && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {/* Primary & Sole Compiler Output Banner */}
            {compilerOutput && compilerOutput.trim().length > 0 && (
              <div>
                <div style={{
                  fontSize: '0.8rem',
                  fontWeight: 600,
                  color: isCompilationError ? 'var(--badge-error-text)' : 'var(--text-secondary)',
                  marginBottom: '6px'
                }}>
                  {isCompilationError ? 'Compilation Error Output:' : 'Compiler Warnings:'}
                </div>
                <pre style={{
                  backgroundColor: 'var(--bg-primary)',
                  border: `1px solid ${isCompilationError ? 'var(--badge-error-border)' : 'var(--border-color)'}`,
                  color: isCompilationError ? 'var(--badge-error-text)' : 'var(--text-primary)',
                  padding: '10px 14px',
                  borderRadius: '6px',
                  fontSize: '0.8rem',
                  fontFamily: 'monospace',
                  whiteSpace: 'pre-wrap',
                  maxHeight: '180px',
                  overflowY: 'auto'
                }}>
                  {compilerOutput}
                </pre>
              </div>
            )}

            {/* Test Case Badges / Tabs */}
            {testCaseResults.length > 0 && (
              <div>
                <TestCaseResultBadges
                  results={testCaseResults}
                  selectedIndex={selectedCaseIdx}
                  onSelect={setSelectedCaseIdx}
                />
              </div>
            )}

            {/* Active Test Case Detail Card */}
            {activeCase && (
              <div style={{
                backgroundColor: 'var(--bg-primary)',
                border: '1px solid var(--border-color)',
                borderRadius: '6px',
                padding: '14px',
                display: 'flex',
                flexDirection: 'column',
                gap: '10px'
              }}>
                {/* Test Case Sub-header */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                      Test Case {activeCase.testCaseIndex || selectedCaseIdx + 1}
                    </span>
                    <span style={{
                      fontSize: '0.75rem',
                      fontWeight: 600,
                      padding: '2px 8px',
                      borderRadius: '4px',
                      backgroundColor: activeCase.passed ? 'var(--badge-success-bg)' : 'var(--badge-error-bg)',
                      color: activeCase.passed ? 'var(--badge-success-text)' : 'var(--badge-error-text)',
                      border: `1px solid ${activeCase.passed ? 'var(--badge-success-border)' : 'var(--badge-error-border)'}`
                    }}>
                      {activeCase.passed ? 'Passed' : 'Failed'}
                    </span>
                  </div>

                  {(activeCase.executionTimeMs !== undefined || activeCase.memoryUsedKb !== undefined) && (
                    <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                      {activeCase.executionTimeMs !== undefined && `${activeCase.executionTimeMs} ms`}
                      {activeCase.memoryUsedKb !== undefined && activeCase.memoryUsedKb > 0 && ` | ${activeCase.memoryUsedKb} KB`}
                    </span>
                  )}
                </div>

                {/* Input */}
                <div>
                  <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', display: 'block', marginBottom: '4px' }}>
                    Input:
                  </span>
                  <pre style={{
                    backgroundColor: 'var(--bg-secondary)',
                    padding: '8px 12px',
                    borderRadius: '4px',
                    border: '1px solid var(--border-color)',
                    fontSize: '0.8rem',
                    fontFamily: 'monospace',
                    color: 'var(--text-primary)',
                    margin: 0,
                    whiteSpace: 'pre-wrap'
                  }}>
                    {activeCase.input || '<empty>'}
                  </pre>
                </div>

                {/* Expected Output vs Actual Output */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                  <div>
                    <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', display: 'block', marginBottom: '4px' }}>
                      Expected Output:
                    </span>
                    <pre style={{
                      backgroundColor: 'var(--bg-secondary)',
                      padding: '8px 12px',
                      borderRadius: '4px',
                      border: '1px solid var(--border-color)',
                      fontSize: '0.8rem',
                      fontFamily: 'monospace',
                      color: 'var(--text-primary)',
                      margin: 0,
                      whiteSpace: 'pre-wrap'
                    }}>
                      {activeCase.expectedOutput}
                    </pre>
                  </div>

                  <div>
                    <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', display: 'block', marginBottom: '4px' }}>
                      Actual Output:
                    </span>
                    <pre style={{
                      backgroundColor: 'var(--bg-secondary)',
                      padding: '8px 12px',
                      borderRadius: '4px',
                      border: `1px solid ${activeCase.passed ? 'var(--border-color)' : 'var(--badge-error-border)'}`,
                      fontSize: '0.8rem',
                      fontFamily: 'monospace',
                      color: isCompilationError ? 'var(--text-secondary)' : (activeCase.passed ? 'var(--text-primary)' : 'var(--badge-error-text)'),
                      fontStyle: isCompilationError ? 'italic' : 'normal',
                      margin: 0,
                      whiteSpace: 'pre-wrap'
                    }}>
                      {isCompilationError ? '<Compilation failed: see diagnostic above>' : (activeCase.actualOutput || '<empty>')}
                    </pre>
                  </div>
                </div>

                {/* Standard Error (stderr) */}
                {!isCompilationError && activeCase.stderr && activeCase.stderr.trim().length > 0 && (
                  <div>
                    <span style={{ fontSize: '0.75rem', color: 'var(--badge-error-text)', display: 'block', marginBottom: '4px' }}>
                      Standard Error (stderr):
                    </span>
                    <pre style={{
                      backgroundColor: 'var(--badge-error-bg)',
                      border: '1px solid var(--badge-error-border)',
                      color: 'var(--badge-error-text)',
                      padding: '8px 12px',
                      borderRadius: '4px',
                      fontSize: '0.75rem',
                      fontFamily: 'monospace',
                      margin: 0,
                      whiteSpace: 'pre-wrap'
                    }}>
                      {activeCase.stderr}
                    </pre>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
