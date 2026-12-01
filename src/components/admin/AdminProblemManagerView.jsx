import React, { useState, useEffect, useCallback } from 'react';
import SystemMetricsCard from './SystemMetricsCard';

export default function AdminProblemManagerView({ user, onNavigateToWorkspace = () => {} }) {
  const [activeTab, setActiveTab] = useState('catalog'); // 'catalog' | 'add' | 'testcases'
  const [problems, setProblems] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);

  // Search & Filter state for catalog
  const [searchTerm, setSearchTerm] = useState('');
  const [difficultyFilter, setDifficultyFilter] = useState('ALL');

  // Form State: Add Problem
  const [addForm, setAddForm] = useState({
    title: '',
    slug: '',
    difficulty: 'EASY',
    category: 'Arrays',
    description: '',
    constraints: '1 <= nums.length <= 10^4\n-10^9 <= nums[i] <= 10^9',
    inputFormat: 'First line contains integer N.\nSecond line contains N integers.',
    outputFormat: 'Return the computed result.',
    sampleCases: [{ input: '4\n2 7 11 15\n9', expectedOutput: '0 1' }],
    hiddenCases: [{ input: '3\n3 2 4\n6', expectedOutput: '1 2' }]
  });
  const [isSubmittingProblem, setIsSubmittingProblem] = useState(false);
  const [problemFeedback, setProblemFeedback] = useState(null);

  // Form State: Upload Test Cases
  const [targetSlug, setTargetSlug] = useState('');
  const [rawTestCases, setRawTestCases] = useState(
    JSON.stringify(
      [
        { input: '5\n1 2 3 4 5\n9', expectedOutput: '3 4', isHidden: true },
        { input: '2\n3 3\n6', expectedOutput: '0 1', isHidden: true }
      ],
      null,
      2
    )
  );
  const [isUploadingTestCases, setIsUploadingTestCases] = useState(false);
  const [testcaseFeedback, setTestcaseFeedback] = useState(null);

  // 1. Fetch administrative problem list with testcase counts
  const fetchAdminProblems = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/problems');
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to fetch admin problems list.');
      }
      setProblems(data.problems || []);
      if (data.problems?.length > 0 && !targetSlug) {
        setTargetSlug(data.problems[0].slug);
      }
    } catch (err) {
      console.error('[AdminProblemManager] fetch error:', err);
      setError(err.message || 'Unable to load problems');
    } finally {
      setIsLoading(false);
    }
  }, [targetSlug]);

  useEffect(() => {
    fetchAdminProblems();
  }, [fetchAdminProblems]);

  // Handle auto slug derivation
  const handleTitleChange = (val) => {
    const derivedSlug = val
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
    setAddForm((prev) => ({
      ...prev,
      title: val,
      slug: prev.slug === '' || prev.slug === derivedSlug.slice(0, -1) ? derivedSlug : prev.slug
    }));
  };

  // Add / Remove sample and hidden case rows
  const addSampleRow = () => {
    setAddForm((prev) => ({
      ...prev,
      sampleCases: [...prev.sampleCases, { input: '', expectedOutput: '' }]
    }));
  };

  const removeSampleRow = (index) => {
    setAddForm((prev) => ({
      ...prev,
      sampleCases: prev.sampleCases.filter((_, idx) => idx !== index)
    }));
  };

  const addHiddenRow = () => {
    setAddForm((prev) => ({
      ...prev,
      hiddenCases: [...prev.hiddenCases, { input: '', expectedOutput: '' }]
    }));
  };

  const removeHiddenRow = (index) => {
    setAddForm((prev) => ({
      ...prev,
      hiddenCases: prev.hiddenCases.filter((_, idx) => idx !== index)
    }));
  };

  // 2. Submit new problem to POST /api/admin/problems
  const handleCreateProblem = async (e) => {
    e.preventDefault();
    if (!addForm.title.trim() || !addForm.slug.trim()) {
      setProblemFeedback({ type: 'error', message: 'Title and Slug are required fields.' });
      return;
    }

    try {
      setIsSubmittingProblem(true);
      setProblemFeedback(null);

      const payload = {
        title: addForm.title.trim(),
        slug: addForm.slug.trim(),
        difficulty: addForm.difficulty,
        category: addForm.category.trim() || 'Algorithms',
        description: addForm.description.trim(),
        constraints: addForm.constraints.trim(),
        inputFormat: addForm.inputFormat.trim(),
        outputFormat: addForm.outputFormat.trim(),
        sampleTestCases: addForm.sampleCases.filter((c) => c.input.trim() || c.expectedOutput.trim()),
        hiddenTestCases: addForm.hiddenCases.filter((c) => c.input.trim() || c.expectedOutput.trim())
      };

      const res = await fetch('/api/admin/problems', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to create problem.');
      }

      setProblemFeedback({
        type: 'success',
        message: `✓ Problem '${payload.title}' (${payload.slug}) successfully created in dataset!`
      });

      // Refresh problem catalog
      fetchAdminProblems();
      setActiveTab('catalog');
    } catch (err) {
      setProblemFeedback({ type: 'error', message: `⚠️ ${err.message}` });
    } finally {
      setIsSubmittingProblem(false);
    }
  };

  // 3. Submit testcases to POST /api/admin/upload-testcases
  const handleUploadTestCases = async (e) => {
    e.preventDefault();
    if (!targetSlug.trim()) {
      setTestcaseFeedback({ type: 'error', message: 'Target problem slug is required.' });
      return;
    }

    let parsed = [];
    try {
      parsed = JSON.parse(rawTestCases);
      if (!Array.isArray(parsed)) {
        throw new Error('Test cases payload must be a JSON array.');
      }
    } catch (err) {
      setTestcaseFeedback({ type: 'error', message: `Invalid JSON format: ${err.message}` });
      return;
    }

    try {
      setIsUploadingTestCases(true);
      setTestcaseFeedback(null);

      const res = await fetch('/api/admin/upload-testcases', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          problemSlug: targetSlug.trim(),
          testCases: parsed
        })
      });
      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to upload test cases.');
      }

      setTestcaseFeedback({
        type: 'success',
        message: `✓ ${data.message} Total now: ${data.sampleCount} sample, ${data.hiddenCount} hidden.`
      });

      fetchAdminProblems();
    } catch (err) {
      setTestcaseFeedback({ type: 'error', message: `⚠️ ${err.message}` });
    } finally {
      setIsUploadingTestCases(false);
    }
  };

  // Filtered problems for catalog
  const filteredProblems = problems.filter((p) => {
    const matchesSearch =
      p.title?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      p.slug?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      p.category?.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesDiff = difficultyFilter === 'ALL' || p.difficulty?.toUpperCase() === difficultyFilter;
    return matchesSearch && matchesDiff;
  });

  return (
    <div
      style={{
        flex: 1,
        overflowY: 'auto',
        backgroundColor: 'var(--bg-primary)',
        padding: '24px 32px',
        display: 'flex',
        flexDirection: 'column',
        gap: '24px'
      }}
    >
      {/* Top Header & Role Indicator */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '16px'
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <h2 style={{ fontSize: '1.4rem', fontWeight: 800, color: 'var(--text-primary)' }}>
              ⚙️ Admin Problem & System Manager
            </h2>
            <span
              style={{
                fontSize: '0.68rem',
                padding: '2px 8px',
                backgroundColor: 'rgba(99, 102, 241, 0.15)',
                color: 'var(--accent-color)',
                borderRadius: '12px',
                fontWeight: 700,
                border: '1px solid rgba(99, 102, 241, 0.3)'
              }}
            >
              AUTHORIZED: {user?.role || 'Lead Architect'}
            </span>
          </div>
          <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
            Manage platform problem dataset, test case suites, and real-time execution gateway telemetry
          </span>
        </div>

        {/* Tab Switcher: Problem Catalog | Add Problem | Upload Test Cases */}
        <div
          style={{
            display: 'flex',
            backgroundColor: 'var(--bg-secondary)',
            padding: '4px',
            borderRadius: '10px',
            border: '1px solid var(--border-color)',
            gap: '4px'
          }}
        >
          {[
            { id: 'catalog', label: 'Problem Catalog', icon: '📋' },
            { id: 'add', label: 'Add Problem', icon: '➕' },
            { id: 'testcases', label: 'Upload Testcases', icon: '🧪' }
          ].map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '6px 14px',
                  borderRadius: '7px',
                  border: 'none',
                  backgroundColor: isActive ? 'var(--accent-color)' : 'transparent',
                  color: isActive ? '#ffffff' : 'var(--text-secondary)',
                  fontSize: '0.8rem',
                  fontWeight: isActive ? 700 : 500,
                  cursor: 'pointer',
                  boxShadow: isActive ? '0 2px 8px rgba(99, 102, 241, 0.35)' : 'none',
                  transition: 'all 0.15s ease'
                }}
              >
                <span>{tab.icon}</span>
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* System Health & Telemetry Metrics Card */}
      <SystemMetricsCard />

      {/* Main Content Area */}
      {activeTab === 'catalog' && (
        <div
          style={{
            backgroundColor: 'var(--bg-secondary)',
            border: '1px solid var(--border-color)',
            borderRadius: '16px',
            padding: '20px 24px',
            display: 'flex',
            flexDirection: 'column',
            gap: '16px',
            boxShadow: '0 2px 12px rgba(0,0,0,0.1)'
          }}
        >
          {/* Catalog Search & Filters Bar */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flex: 1, minWidth: '260px' }}>
              <input
                type="text"
                placeholder="Search problems by title, slug, or category..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                style={{
                  flex: 1,
                  padding: '8px 14px',
                  backgroundColor: 'var(--bg-tertiary)',
                  border: '1px solid var(--border-color)',
                  borderRadius: '8px',
                  color: 'var(--text-primary)',
                  fontSize: '0.82rem',
                  outline: 'none'
                }}
              />
              <select
                value={difficultyFilter}
                onChange={(e) => setDifficultyFilter(e.target.value)}
                style={{
                  padding: '8px 12px',
                  backgroundColor: 'var(--bg-tertiary)',
                  border: '1px solid var(--border-color)',
                  borderRadius: '8px',
                  color: 'var(--text-primary)',
                  fontSize: '0.82rem',
                  outline: 'none',
                  cursor: 'pointer'
                }}
              >
                <option value="ALL">All Difficulties</option>
                <option value="EASY">Easy</option>
                <option value="MEDIUM">Medium</option>
                <option value="HARD">Hard</option>
              </select>
            </div>

            <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
              Showing <strong>{filteredProblems.length}</strong> of <strong>{problems.length}</strong> problems
            </div>
          </div>

          {/* Problems Table */}
          {isLoading ? (
            <div style={{ padding: '36px', textAlign: 'center', color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
              Loading platform problems...
            </div>
          ) : error ? (
            <div style={{ padding: '24px', textAlign: 'center', color: 'var(--badge-error-text)' }}>
              ⚠️ {error}
            </div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.82rem' }}>
                <thead>
                  <tr style={{ backgroundColor: 'var(--bg-tertiary)', borderBottom: '1px solid var(--border-color)', color: 'var(--text-muted)' }}>
                    <th style={{ padding: '10px 14px' }}>Title & Slug</th>
                    <th style={{ padding: '10px 14px' }}>Difficulty</th>
                    <th style={{ padding: '10px 14px' }}>Category</th>
                    <th style={{ padding: '10px 14px', textAlign: 'center' }}>Sample Cases</th>
                    <th style={{ padding: '10px 14px', textAlign: 'center' }}>Hidden Cases</th>
                    <th style={{ padding: '10px 14px' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredProblems.slice(0, 50).map((prob) => {
                    const diffColor =
                      prob.difficulty?.toUpperCase() === 'HARD'
                        ? '#ef4444'
                        : prob.difficulty?.toUpperCase() === 'MEDIUM'
                        ? '#f59e0b'
                        : '#10b981';

                    return (
                      <tr
                        key={prob.slug}
                        style={{ borderBottom: '1px solid var(--border-color)', transition: 'background-color 0.1s ease' }}
                        onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--bg-tertiary)')}
                        onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
                      >
                        <td style={{ padding: '10px 14px' }}>
                          <div style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{prob.title}</div>
                          <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontFamily: 'monospace' }}>
                            {prob.slug}
                          </div>
                        </td>
                        <td style={{ padding: '10px 14px' }}>
                          <span
                            style={{
                              fontSize: '0.7rem',
                              padding: '2px 6px',
                              backgroundColor: `${diffColor}20`,
                              color: diffColor,
                              border: `1px solid ${diffColor}40`,
                              borderRadius: '4px',
                              fontWeight: 700
                            }}
                          >
                            {prob.difficulty}
                          </span>
                        </td>
                        <td style={{ padding: '10px 14px', color: 'var(--text-secondary)' }}>
                          {prob.category || 'Algorithms'}
                        </td>
                        <td style={{ padding: '10px 14px', textAlign: 'center', color: '#10b981', fontWeight: 600 }}>
                          {prob.sampleTestCasesCount || 1}
                        </td>
                        <td style={{ padding: '10px 14px', textAlign: 'center', color: '#6366f1', fontWeight: 600 }}>
                          {prob.hiddenTestCasesCount || 0}
                        </td>
                        <td style={{ padding: '10px 14px' }}>
                          <button
                            onClick={() => {
                              setTargetSlug(prob.slug);
                              setActiveTab('testcases');
                            }}
                            title={`Upload additional test cases for ${prob.slug}`}
                            style={{
                              padding: '4px 10px',
                              backgroundColor: 'var(--bg-tertiary)',
                              border: '1px solid var(--border-color)',
                              borderRadius: '6px',
                              color: 'var(--accent-color)',
                              fontSize: '0.74rem',
                              fontWeight: 600,
                              cursor: 'pointer'
                            }}
                          >
                            + Test Cases
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Add Problem Form View */}
      {activeTab === 'add' && (
        <div
          style={{
            backgroundColor: 'var(--bg-secondary)',
            border: '1px solid var(--border-color)',
            borderRadius: '16px',
            padding: '24px 28px',
            display: 'flex',
            flexDirection: 'column',
            gap: '20px',
            boxShadow: '0 2px 12px rgba(0,0,0,0.1)'
          }}
        >
          <div>
            <h3 style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-primary)' }}>
              Create New Problem in Platform Dataset
            </h3>
            <span style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
              Submits directly to POST /api/admin/problems with starter templates and validation
            </span>
          </div>

          {problemFeedback && (
            <div
              style={{
                padding: '12px 16px',
                borderRadius: '8px',
                fontSize: '0.82rem',
                fontWeight: 600,
                backgroundColor: problemFeedback.type === 'success' ? 'var(--badge-success-bg)' : 'var(--badge-error-bg)',
                color: problemFeedback.type === 'success' ? 'var(--badge-success-text)' : 'var(--badge-error-text)',
                border: `1px solid ${problemFeedback.type === 'success' ? 'var(--badge-success-border)' : 'var(--badge-error-border)'}`
              }}
            >
              {problemFeedback.message}
            </div>
          )}

          <form onSubmit={handleCreateProblem} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 140px', gap: '14px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.74rem', color: 'var(--text-muted)', marginBottom: '4px' }}>
                  Problem Title *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Reverse Linked List"
                  value={addForm.title}
                  onChange={(e) => handleTitleChange(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '8px 12px',
                    backgroundColor: 'var(--bg-tertiary)',
                    border: '1px solid var(--border-color)',
                    borderRadius: '8px',
                    color: 'var(--text-primary)',
                    fontSize: '0.82rem'
                  }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.74rem', color: 'var(--text-muted)', marginBottom: '4px' }}>
                  Slug (Unique Identifier) *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. reverse-linked-list"
                  value={addForm.slug}
                  onChange={(e) => setAddForm((prev) => ({ ...prev, slug: e.target.value }))}
                  style={{
                    width: '100%',
                    padding: '8px 12px',
                    backgroundColor: 'var(--bg-tertiary)',
                    border: '1px solid var(--border-color)',
                    borderRadius: '8px',
                    color: 'var(--text-primary)',
                    fontSize: '0.82rem',
                    fontFamily: 'monospace'
                  }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.74rem', color: 'var(--text-muted)', marginBottom: '4px' }}>
                  Difficulty
                </label>
                <select
                  value={addForm.difficulty}
                  onChange={(e) => setAddForm((prev) => ({ ...prev, difficulty: e.target.value }))}
                  style={{
                    width: '100%',
                    padding: '8px 10px',
                    backgroundColor: 'var(--bg-tertiary)',
                    border: '1px solid var(--border-color)',
                    borderRadius: '8px',
                    color: 'var(--text-primary)',
                    fontSize: '0.82rem'
                  }}
                >
                  <option value="EASY">EASY</option>
                  <option value="MEDIUM">MEDIUM</option>
                  <option value="HARD">HARD</option>
                </select>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.74rem', color: 'var(--text-muted)', marginBottom: '4px' }}>
                  Category Tag
                </label>
                <input
                  type="text"
                  placeholder="e.g. Dynamic Programming, Graphs, Arrays"
                  value={addForm.category}
                  onChange={(e) => setAddForm((prev) => ({ ...prev, category: e.target.value }))}
                  style={{
                    width: '100%',
                    padding: '8px 12px',
                    backgroundColor: 'var(--bg-tertiary)',
                    border: '1px solid var(--border-color)',
                    borderRadius: '8px',
                    color: 'var(--text-primary)',
                    fontSize: '0.82rem'
                  }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.74rem', color: 'var(--text-muted)', marginBottom: '4px' }}>
                  Constraints
                </label>
                <input
                  type="text"
                  placeholder="e.g. 1 <= N <= 10^5"
                  value={addForm.constraints}
                  onChange={(e) => setAddForm((prev) => ({ ...prev, constraints: e.target.value }))}
                  style={{
                    width: '100%',
                    padding: '8px 12px',
                    backgroundColor: 'var(--bg-tertiary)',
                    border: '1px solid var(--border-color)',
                    borderRadius: '8px',
                    color: 'var(--text-primary)',
                    fontSize: '0.82rem'
                  }}
                />
              </div>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.74rem', color: 'var(--text-muted)', marginBottom: '4px' }}>
                Problem Description *
              </label>
              <textarea
                rows={3}
                required
                placeholder="Detailed problem statement, rules, and example specifications..."
                value={addForm.description}
                onChange={(e) => setAddForm((prev) => ({ ...prev, description: e.target.value }))}
                style={{
                  width: '100%',
                  padding: '8px 12px',
                  backgroundColor: 'var(--bg-tertiary)',
                  border: '1px solid var(--border-color)',
                  borderRadius: '8px',
                  color: 'var(--text-primary)',
                  fontSize: '0.82rem',
                  resize: 'vertical'
                }}
              />
            </div>

            {/* Sample Test Cases Row */}
            <div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                  Sample Test Cases (Public)
                </span>
                <button
                  type="button"
                  onClick={addSampleRow}
                  style={{
                    padding: '3px 8px',
                    backgroundColor: 'var(--bg-tertiary)',
                    border: '1px solid var(--border-color)',
                    borderRadius: '4px',
                    color: '#10b981',
                    fontSize: '0.72rem',
                    cursor: 'pointer'
                  }}
                >
                  + Add Sample Case
                </button>
              </div>

              {addForm.sampleCases.map((row, idx) => (
                <div key={idx} style={{ display: 'flex', gap: '10px', marginBottom: '8px' }}>
                  <input
                    type="text"
                    placeholder="Input data"
                    value={row.input}
                    onChange={(e) => {
                      const updated = [...addForm.sampleCases];
                      updated[idx].input = e.target.value;
                      setAddForm((prev) => ({ ...prev, sampleCases: updated }));
                    }}
                    style={{
                      flex: 1,
                      padding: '6px 10px',
                      backgroundColor: 'var(--bg-tertiary)',
                      border: '1px solid var(--border-color)',
                      borderRadius: '6px',
                      color: 'var(--text-primary)',
                      fontSize: '0.78rem',
                      fontFamily: 'monospace'
                    }}
                  />
                  <input
                    type="text"
                    placeholder="Expected Output"
                    value={row.expectedOutput}
                    onChange={(e) => {
                      const updated = [...addForm.sampleCases];
                      updated[idx].expectedOutput = e.target.value;
                      setAddForm((prev) => ({ ...prev, sampleCases: updated }));
                    }}
                    style={{
                      flex: 1,
                      padding: '6px 10px',
                      backgroundColor: 'var(--bg-tertiary)',
                      border: '1px solid var(--border-color)',
                      borderRadius: '6px',
                      color: 'var(--text-primary)',
                      fontSize: '0.78rem',
                      fontFamily: 'monospace'
                    }}
                  />
                  {addForm.sampleCases.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeSampleRow(idx)}
                      style={{
                        padding: '4px 8px',
                        backgroundColor: 'transparent',
                        border: 'none',
                        color: 'var(--badge-error-text)',
                        cursor: 'pointer'
                      }}
                    >
                      ✕
                    </button>
                  )}
                </div>
              ))}
            </div>

            {/* Hidden Test Cases Row */}
            <div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                  Hidden / Secret Test Cases (Judge Only)
                </span>
                <button
                  type="button"
                  onClick={addHiddenRow}
                  style={{
                    padding: '3px 8px',
                    backgroundColor: 'var(--bg-tertiary)',
                    border: '1px solid var(--border-color)',
                    borderRadius: '4px',
                    color: '#6366f1',
                    fontSize: '0.72rem',
                    cursor: 'pointer'
                  }}
                >
                  + Add Hidden Case
                </button>
              </div>

              {addForm.hiddenCases.map((row, idx) => (
                <div key={idx} style={{ display: 'flex', gap: '10px', marginBottom: '8px' }}>
                  <input
                    type="text"
                    placeholder="Secret Input data"
                    value={row.input}
                    onChange={(e) => {
                      const updated = [...addForm.hiddenCases];
                      updated[idx].input = e.target.value;
                      setAddForm((prev) => ({ ...prev, hiddenCases: updated }));
                    }}
                    style={{
                      flex: 1,
                      padding: '6px 10px',
                      backgroundColor: 'var(--bg-tertiary)',
                      border: '1px solid var(--border-color)',
                      borderRadius: '6px',
                      color: 'var(--text-primary)',
                      fontSize: '0.78rem',
                      fontFamily: 'monospace'
                    }}
                  />
                  <input
                    type="text"
                    placeholder="Secret Expected Output"
                    value={row.expectedOutput}
                    onChange={(e) => {
                      const updated = [...addForm.hiddenCases];
                      updated[idx].expectedOutput = e.target.value;
                      setAddForm((prev) => ({ ...prev, hiddenCases: updated }));
                    }}
                    style={{
                      flex: 1,
                      padding: '6px 10px',
                      backgroundColor: 'var(--bg-tertiary)',
                      border: '1px solid var(--border-color)',
                      borderRadius: '6px',
                      color: 'var(--text-primary)',
                      fontSize: '0.78rem',
                      fontFamily: 'monospace'
                    }}
                  />
                  {addForm.hiddenCases.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeHiddenRow(idx)}
                      style={{
                        padding: '4px 8px',
                        backgroundColor: 'transparent',
                        border: 'none',
                        color: 'var(--badge-error-text)',
                        cursor: 'pointer'
                      }}
                    >
                      ✕
                    </button>
                  )}
                </div>
              ))}
            </div>

            <button
              type="submit"
              disabled={isSubmittingProblem}
              style={{
                alignSelf: 'flex-start',
                padding: '10px 24px',
                backgroundColor: 'var(--accent-color)',
                color: '#fff',
                border: 'none',
                borderRadius: '8px',
                fontSize: '0.86rem',
                fontWeight: 700,
                cursor: isSubmittingProblem ? 'not-allowed' : 'pointer',
                opacity: isSubmittingProblem ? 0.7 : 1,
                boxShadow: '0 2px 10px rgba(99, 102, 241, 0.35)'
              }}
            >
              {isSubmittingProblem ? 'Creating Problem...' : 'Create Problem in Dataset'}
            </button>
          </form>
        </div>
      )}

      {/* Upload Test Cases Form View */}
      {activeTab === 'testcases' && (
        <div
          style={{
            backgroundColor: 'var(--bg-secondary)',
            border: '1px solid var(--border-color)',
            borderRadius: '16px',
            padding: '24px 28px',
            display: 'flex',
            flexDirection: 'column',
            gap: '20px',
            boxShadow: '0 2px 12px rgba(0,0,0,0.1)'
          }}
        >
          <div>
            <h3 style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-primary)' }}>
              Batch Test Case Uploader
            </h3>
            <span style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
              Appends sample and hidden test cases to an existing problem via POST /api/admin/upload-testcases
            </span>
          </div>

          {testcaseFeedback && (
            <div
              style={{
                padding: '12px 16px',
                borderRadius: '8px',
                fontSize: '0.82rem',
                fontWeight: 600,
                backgroundColor: testcaseFeedback.type === 'success' ? 'var(--badge-success-bg)' : 'var(--badge-error-bg)',
                color: testcaseFeedback.type === 'success' ? 'var(--badge-success-text)' : 'var(--badge-error-text)',
                border: `1px solid ${testcaseFeedback.type === 'success' ? 'var(--badge-success-border)' : 'var(--badge-error-border)'}`
              }}
            >
              {testcaseFeedback.message}
            </div>
          )}

          <form onSubmit={handleUploadTestCases} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.74rem', color: 'var(--text-muted)', marginBottom: '4px' }}>
                Target Problem Slug *
              </label>
              <input
                type="text"
                required
                placeholder="e.g. two-sum"
                value={targetSlug}
                onChange={(e) => setTargetSlug(e.target.value)}
                style={{
                  width: '100%',
                  maxWidth: '400px',
                  padding: '8px 12px',
                  backgroundColor: 'var(--bg-tertiary)',
                  border: '1px solid var(--border-color)',
                  borderRadius: '8px',
                  color: 'var(--text-primary)',
                  fontSize: '0.82rem',
                  fontFamily: 'monospace'
                }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.74rem', color: 'var(--text-muted)', marginBottom: '4px' }}>
                Test Cases Array (JSON Format) *
              </label>
              <textarea
                rows={10}
                required
                value={rawTestCases}
                onChange={(e) => setRawTestCases(e.target.value)}
                style={{
                  width: '100%',
                  padding: '10px 14px',
                  backgroundColor: 'var(--bg-tertiary)',
                  border: '1px solid var(--border-color)',
                  borderRadius: '8px',
                  color: 'var(--text-primary)',
                  fontSize: '0.82rem',
                  fontFamily: 'monospace'
                }}
              />
            </div>

            <button
              type="submit"
              disabled={isUploadingTestCases}
              style={{
                alignSelf: 'flex-start',
                padding: '10px 24px',
                backgroundColor: 'var(--accent-color)',
                color: '#fff',
                border: 'none',
                borderRadius: '8px',
                fontSize: '0.86rem',
                fontWeight: 700,
                cursor: isUploadingTestCases ? 'not-allowed' : 'pointer',
                opacity: isUploadingTestCases ? 0.7 : 1,
                boxShadow: '0 2px 10px rgba(99, 102, 241, 0.35)'
              }}
            >
              {isUploadingTestCases ? 'Uploading Test Cases...' : 'Upload Test Cases'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
