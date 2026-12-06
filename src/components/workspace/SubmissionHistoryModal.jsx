import React, { useState, useEffect, useCallback } from 'react';
import StatusBadge from '../common/StatusBadge';
import { apiUrl } from '../../utils/realtimeConfig';

export default function SubmissionHistoryModal({
  isOpen = false,
  onClose = () => {},
  problemSlug = '',
  problemTitle = '',
  userId = 'guest_user',
  token = null,
  initialSubmissionId = null,
  onRestoreCode = () => {}
}) {
  const [submissions, setSubmissions] = useState([]);
  const [selectedSub, setSelectedSub] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);
  const [restoredId, setRestoredId] = useState(null);

  // Clear local state if active user changes so another user's records never flash
  useEffect(() => {
    setSubmissions([]);
    setSelectedSub(null);
  }, [userId]);

  // Fetch user-scoped submissions whenever modal opens or problemSlug/userId changes
  const fetchHistory = useCallback(async (slug) => {
    if (!slug) return;
    setIsLoading(true);
    setError(null);
    try {
      const headers = {};
      if (token) headers['Authorization'] = `Bearer ${token}`;
      const res = await fetch(
        apiUrl(`/api/submissions/${encodeURIComponent(slug)}?userId=${encodeURIComponent(userId || 'guest_user')}`),
        { headers }
      );
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || `HTTP error ${res.status}`);
      }
      if (json.success && Array.isArray(json.data)) {
        setSubmissions(json.data);
        const matched = initialSubmissionId
          ? json.data.find((s) => s.submissionId === initialSubmissionId)
          : null;
        setSelectedSub(matched || (json.data.length > 0 ? json.data[0] : null));
      } else {
        throw new Error(json.error || 'Failed to parse submission records');
      }
    } catch (err) {
      console.error('[SubmissionHistoryModal] fetch error:', err);
      setError(err.message || 'Unable to load submission history.');
      setSubmissions([]);
      setSelectedSub(null);
    } finally {
      setIsLoading(false);
    }
  }, [userId, token, initialSubmissionId]);

  useEffect(() => {
    if (isOpen && problemSlug) {
      setRestoredId(null);
      fetchHistory(problemSlug);
    }
  }, [isOpen, problemSlug, fetchHistory]);

  // Handle escape key to close modal
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleRestore = (sub) => {
    if (!sub || !sub.code) return;
    onRestoreCode(sub.code, sub.language);
    setRestoredId(sub.submissionId);
    setTimeout(() => {
      onClose();
    }, 400);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="history-modal-title"
      onClick={onClose}
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.65)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 1000,
        padding: '20px'
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          backgroundColor: 'var(--bg-secondary)',
          border: '1px solid var(--border-color)',
          borderRadius: '8px',
          width: '900px',
          maxWidth: '95vw',
          height: '620px',
          maxHeight: '90vh',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '0 12px 36px rgba(0, 0, 0, 0.4)',
          overflow: 'hidden'
        }}
      >
        {/* Modal Header */}
        <div style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          padding: '14px 20px',
          borderBottom: '1px solid var(--border-color)',
          backgroundColor: 'var(--bg-secondary)'
        }}>
          <div>
            <h2 id="history-modal-title" style={{ fontSize: '1.05rem', fontWeight: 600, color: 'var(--text-primary)', margin: 0 }}>
              Submission History
            </h2>
            <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
              {problemTitle || problemSlug}
            </span>
          </div>
          <button
            onClick={onClose}
            aria-label="Close modal"
            style={{
              background: 'none',
              border: 'none',
              color: 'var(--text-secondary)',
              fontSize: '1.25rem',
              cursor: 'pointer',
              padding: '4px 8px',
              borderRadius: '4px',
              lineHeight: 1
            }}
          >
            ✕
          </button>
        </div>

        {/* Modal Body */}
        <div style={{ flex: 1, display: 'flex', minHeight: 0 }}>
          {/* Left Column: Submissions List */}
          <div style={{
            width: '340px',
            borderRight: '1px solid var(--border-color)',
            display: 'flex',
            flexDirection: 'column',
            backgroundColor: 'var(--bg-primary)'
          }}>
            <div style={{
              padding: '10px 16px',
              borderBottom: '1px solid var(--border-color)',
              fontSize: '0.8rem',
              fontWeight: 600,
              color: 'var(--text-secondary)',
              display: 'flex',
              justifyContent: 'space-between'
            }}>
              <span>Submissions ({submissions.length})</span>
              {isLoading && <span style={{ color: 'var(--accent-color)' }}>Loading...</span>}
            </div>

            <div style={{ flex: 1, overflowY: 'auto' }}>
              {/* Loading State */}
              {isLoading && submissions.length === 0 && (
                <div style={{ padding: '24px 16px', textAlign: 'center', color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
                  Loading submission records...
                </div>
              )}

              {/* Error State */}
              {!isLoading && error && (
                <div style={{ padding: '16px' }}>
                  <div style={{
                    padding: '12px',
                    borderRadius: '6px',
                    backgroundColor: 'var(--badge-error-bg)',
                    border: '1px solid var(--badge-error-border)',
                    color: 'var(--badge-error-text)',
                    fontSize: '0.8rem'
                  }}>
                    <p style={{ margin: '0 0 8px 0', fontWeight: 600 }}>Error loading history</p>
                    <p style={{ margin: '0 0 10px 0' }}>{error}</p>
                    <button
                      onClick={() => fetchHistory(problemSlug)}
                      style={{
                        padding: '4px 10px',
                        backgroundColor: 'var(--bg-secondary)',
                        color: 'var(--text-primary)',
                        border: '1px solid var(--border-color)',
                        borderRadius: '4px',
                        cursor: 'pointer',
                        fontSize: '0.75rem'
                      }}
                    >
                      Retry
                    </button>
                  </div>
                </div>
              )}

              {/* Empty State */}
              {!isLoading && !error && submissions.length === 0 && (
                <div style={{
                  padding: '36px 20px',
                  textAlign: 'center',
                  color: 'var(--text-secondary)',
                  fontSize: '0.85rem'
                }}>
                  <p style={{ margin: '0 0 8px 0', fontSize: '1.4rem' }}>📝</p>
                  <p style={{ fontWeight: 600, margin: '0 0 4px 0', color: 'var(--text-primary)' }}>No submissions yet</p>
                  <p style={{ fontSize: '0.8rem', margin: 0 }}>
                    Click "Submit Code" on this problem to evaluate and record your solution.
                  </p>
                </div>
              )}

              {/* Submissions List Items */}
              {!error && submissions.map((sub) => {
                const isSelected = selectedSub?.submissionId === sub.submissionId;
                return (
                  <div
                    key={sub.submissionId}
                    onClick={() => setSelectedSub(sub)}
                    style={{
                      padding: '12px 16px',
                      borderBottom: '1px solid var(--border-color)',
                      backgroundColor: isSelected ? 'var(--bg-secondary)' : 'transparent',
                      cursor: 'pointer',
                      transition: 'background-color 0.15s ease',
                      borderLeft: isSelected ? '3px solid var(--accent-color)' : '3px solid transparent'
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                      <StatusBadge verdict={sub.verdict} />
                      <span style={{
                        fontSize: '0.7rem',
                        fontWeight: 600,
                        padding: '2px 6px',
                        borderRadius: '3px',
                        backgroundColor: 'var(--bg-tertiary)',
                        color: 'var(--text-secondary)',
                        border: '1px solid var(--border-color)'
                      }}>
                        {sub.language === 'JAVA' ? 'Java' : 'C++'}
                      </span>
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                      <span>
                        {sub.passedCount !== undefined && sub.totalTestCases !== undefined
                          ? `${sub.passedCount}/${sub.totalTestCases} passed`
                          : ''}
                      </span>
                      <span>
                        {sub.submittedAt ? new Date(sub.submittedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}
                      </span>
                    </div>

                    <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)', marginTop: '4px', fontFamily: 'monospace' }}>
                      {sub.submissionId}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right Column: Submission Details & Code Preview */}
          <div style={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            backgroundColor: 'var(--bg-secondary)',
            minWidth: 0
          }}>
            {selectedSub ? (
              <>
                {/* Detail Summary Bar */}
                <div style={{
                  padding: '12px 20px',
                  borderBottom: '1px solid var(--border-color)',
                  backgroundColor: 'var(--bg-secondary)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: '12px'
                }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <StatusBadge verdict={selectedSub.verdict} />
                      <span style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                        {selectedSub.language === 'JAVA' ? 'Java' : 'C++'} Solution
                      </span>
                    </div>
                    <div style={{ display: 'flex', gap: '14px', fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                      <span>ID: <strong style={{ fontFamily: 'monospace', color: 'var(--text-primary)' }}>{selectedSub.submissionId}</strong></span>
                      {selectedSub.submittedAt && (
                        <span>Date: <strong style={{ color: 'var(--text-primary)' }}>{new Date(selectedSub.submittedAt).toLocaleString()}</strong></span>
                      )}
                      <span>Runtime: <strong style={{ color: 'var(--text-primary)' }}>{selectedSub.executionTimeMs} ms</strong></span>
                      <span>Memory: <strong style={{ color: 'var(--text-primary)' }}>
                        {selectedSub.memoryUsedKb >= 1024
                          ? `${(selectedSub.memoryUsedKb / 1024).toFixed(1)} MB`
                          : `${selectedSub.memoryUsedKb} KB`}
                      </strong></span>
                    </div>
                  </div>

                  {/* Restore Code Button */}
                  <div>
                    {selectedSub.code ? (
                      <button
                        onClick={() => handleRestore(selectedSub)}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px',
                          padding: '6px 14px',
                          backgroundColor: restoredId === selectedSub.submissionId ? 'var(--badge-success-bg)' : 'var(--accent-color)',
                          color: restoredId === selectedSub.submissionId ? 'var(--badge-success-text)' : '#fff',
                          border: restoredId === selectedSub.submissionId ? '1px solid var(--badge-success-border)' : 'none',
                          borderRadius: '4px',
                          cursor: 'pointer',
                          fontSize: '0.8rem',
                          fontWeight: 600,
                          transition: 'all 0.2s ease'
                        }}
                      >
                        {restoredId === selectedSub.submissionId ? '✓ Restored!' : '⟲ Restore Code'}
                      </button>
                    ) : (
                      <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', fontStyle: 'italic' }}>
                        Source code not retained by backend
                      </span>
                    )}
                  </div>
                </div>

                {/* Submitted Code & Failure Diagnostics Area */}
                <div style={{ flex: 1, padding: '16px 20px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  {/* Evaluation Metrics Strip */}
                  <div style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: '10px',
                    padding: '10px 12px',
                    backgroundColor: 'var(--bg-primary)',
                    border: '1px solid var(--border-color)',
                    borderRadius: '6px',
                    fontSize: '0.78rem',
                    color: 'var(--text-secondary)'
                  }}>
                    <span>
                      Tests Passed:{' '}
                      <strong style={{ color: selectedSub.verdict === 'ACCEPTED' ? 'var(--badge-success-text)' : 'var(--text-primary)' }}>
                        {selectedSub.passedCount ?? selectedSub.testsPassed ?? 0}/{selectedSub.totalTestCases ?? selectedSub.totalTests ?? 0}
                      </strong>
                    </span>
                    <span>•</span>
                    <span>
                      Independence Score:{' '}
                      <strong style={{ color: 'var(--accent-color)' }}>
                        {typeof selectedSub.independenceScore === 'number' ? `${selectedSub.independenceScore}%` : '100%'}
                      </strong>
                    </span>
                    {selectedSub.hintTierUsed > 0 && (
                      <>
                        <span>•</span>
                        <span>Hints Used: <strong style={{ color: 'var(--text-primary)' }}>Tier {selectedSub.hintTierUsed}</strong></span>
                      </>
                    )}
                  </div>

                  {/* What Went Wrong (Compiler Error / First Failed Test Case) */}
                  {selectedSub.verdict !== 'ACCEPTED' && (selectedSub.compilerOutput || selectedSub.firstFailedCase) && (
                    <div style={{
                      padding: '12px 14px',
                      backgroundColor: 'var(--badge-error-bg)',
                      border: '1px solid var(--badge-error-border)',
                      borderRadius: '6px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '8px'
                    }}>
                      <div style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--badge-error-text)' }}>
                        What Went Wrong ({selectedSub.verdict})
                      </div>

                      {selectedSub.compilerOutput && (
                        <pre style={{
                          margin: 0,
                          padding: '8px 10px',
                          backgroundColor: 'var(--bg-primary)',
                          borderRadius: '4px',
                          fontSize: '0.76rem',
                          fontFamily: 'Consolas, "Fira Code", monospace',
                          color: 'var(--badge-error-text)',
                          whiteSpace: 'pre-wrap',
                          overflowX: 'auto'
                        }}>
                          {selectedSub.compilerOutput}
                        </pre>
                      )}

                      {selectedSub.firstFailedCase && (
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '8px', fontSize: '0.75rem' }}>
                          <div style={{ backgroundColor: 'var(--bg-primary)', padding: '8px', borderRadius: '4px', border: '1px solid var(--border-color)' }}>
                            <div style={{ color: 'var(--text-muted)', marginBottom: '3px', fontWeight: 600 }}>
                              Failed Case #{selectedSub.firstFailedCase.testCaseIndex} Input
                            </div>
                            <pre style={{ margin: 0, fontFamily: 'monospace', color: 'var(--text-primary)', whiteSpace: 'pre-wrap' }}>
                              {selectedSub.firstFailedCase.input || '(empty)'}
                            </pre>
                          </div>
                          <div style={{ backgroundColor: 'var(--bg-primary)', padding: '8px', borderRadius: '4px', border: '1px solid var(--border-color)' }}>
                            <div style={{ color: 'var(--text-muted)', marginBottom: '3px', fontWeight: 600 }}>Expected Output</div>
                            <pre style={{ margin: 0, fontFamily: 'monospace', color: '#10b981', whiteSpace: 'pre-wrap' }}>
                              {selectedSub.firstFailedCase.expectedOutput ?? ''}
                            </pre>
                          </div>
                          <div style={{ backgroundColor: 'var(--bg-primary)', padding: '8px', borderRadius: '4px', border: '1px solid var(--border-color)' }}>
                            <div style={{ color: 'var(--text-muted)', marginBottom: '3px', fontWeight: 600 }}>Your Output</div>
                            <pre style={{ margin: 0, fontFamily: 'monospace', color: 'var(--badge-error-text)', whiteSpace: 'pre-wrap' }}>
                              {selectedSub.firstFailedCase.actualOutput || selectedSub.firstFailedCase.stderr || '(no output)'}
                            </pre>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  <div style={{
                    fontSize: '0.8rem',
                    fontWeight: 600,
                    color: 'var(--text-secondary)',
                    display: 'flex',
                    justifyContent: 'space-between'
                  }}>
                    <span>Submitted Source Code ({selectedSub.language === 'JAVA' ? 'Java' : 'C++'})</span>
                    <span style={{ fontSize: '0.75rem' }}>{selectedSub.code?.split('\n').length || 0} lines</span>
                  </div>

                  {selectedSub.code ? (
                    <pre style={{
                      backgroundColor: 'var(--bg-primary)',
                      border: '1px solid var(--border-color)',
                      borderRadius: '6px',
                      padding: '14px',
                      margin: 0,
                      fontFamily: 'Consolas, "Fira Code", monospace',
                      fontSize: '0.82rem',
                      lineHeight: '1.5',
                      color: 'var(--text-primary)',
                      whiteSpace: 'pre',
                      overflowX: 'auto',
                      minHeight: '220px'
                    }}>
                      <code>{selectedSub.code}</code>
                    </pre>
                  ) : (
                    <div style={{
                      padding: '30px',
                      textAlign: 'center',
                      color: 'var(--text-secondary)',
                      fontSize: '0.85rem',
                      fontStyle: 'italic',
                      backgroundColor: 'var(--bg-primary)',
                      borderRadius: '6px',
                      border: '1px solid var(--border-color)'
                    }}>
                      Backend did not return source code for this submission record.
                    </div>
                  )}
                </div>
              </>
            ) : (
              <div style={{
                flex: 1,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'var(--text-secondary)',
                fontSize: '0.85rem'
              }}>
                {submissions.length > 0
                  ? 'Select a submission from the list to preview details and code.'
                  : 'No submissions available to preview.'}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
