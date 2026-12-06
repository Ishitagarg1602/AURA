import React, { useState, useEffect, useCallback, useMemo } from 'react';
import SkillRadarChart, { CANONICAL_TOPICS } from './SkillRadarChart';
import ActivityHeatmap from './ActivityHeatmap';
import StatusBadge from '../common/StatusBadge';
import { getRealtimeHttpBase } from '../../utils/realtimeConfig';

/**
 * Maps problem slugs or titles to one of the 20 canonical DSA topics
 */
function classifyProblemTopic(problemSlug = '', problemTitle = '', category = '') {
  const rawCat = String(category || '').trim();
  if (CANONICAL_TOPICS.includes(rawCat)) return rawCat;
  const text = `${problemSlug} ${problemTitle} ${category}`.toLowerCase().replace(/[-_]/g, ' ');

  if (text.includes('tree') || text.includes('bst') || text.includes('preorder') || text.includes('inorder')) return 'Trees & BST';
  if (text.includes('trie')) return 'Tries';
  if (text.includes('dijkstra') || text.includes('shortest path')) return 'Dijkstra & Shortest Path';
  if (text.includes('topological') || text.includes('course schedule')) return 'Topological Sort';
  if (text.includes('union') || text.includes('connected components') || text.includes('disjoint')) return 'Union Find';
  if (text.includes('graph') || text.includes('bfs') || text.includes('dfs') || text.includes('maze') || text.includes('network')) return 'Graphs (BFS/DFS)';
  if (text.includes('dynamic') || text.includes('dp') || text.includes('climb') || text.includes('stairs') || text.includes('knapsack') || text.includes('coin change')) return 'Dynamic Programming';
  if (text.includes('greedy') || text.includes('jump') || text.includes('intervals') || text.includes('activity')) return 'Greedy Algorithms';
  if (text.includes('backtrack') || text.includes('n-queens') || text.includes('subset') || text.includes('permutation')) return 'Backtracking';
  if (text.includes('divide') || text.includes('merge sort') || text.includes('closest pair')) return 'Divide & Conquer';
  if (text.includes('bit') || text.includes('xor') || text.includes('bitwise')) return 'Bit Manipulation';
  if (text.includes('binary search') || text.includes('search in rotated') || text.includes('search') || text.includes('peak')) return 'Binary Search';
  if (text.includes('linked list') || text.includes('list') || text.includes('pointer')) return 'Linked Lists';
  if (text.includes('heap') || text.includes('priority') || text.includes('k-th') || text.includes('queue')) return 'Queue & Heap';
  if (text.includes('stack') || text.includes('parentheses') || text.includes('calculator')) return 'Stack';
  if (text.includes('sliding window') || text.includes('substring with') || text.includes('max sum subarray')) return 'Sliding Window';
  if (text.includes('two sum') || text.includes('two pointer') || text.includes('palindrome') || text.includes('sort colors')) return 'Two Pointers';
  if (text.includes('hash') || text.includes('map') || text.includes('set') || text.includes('anagram') || text.includes('duplicate')) return 'Hash Tables';
  if (text.includes('string') || text.includes('word') || text.includes('prefix') || text.includes('vowel')) return 'Strings';
  return 'Arrays';
}

export default function DashboardView({
  user,
  onNavigateToWorkspace = () => {},
  onInspectSubmission = null,
  selectedSlug = 'two-sum'
}) {
  const [userRankData, setUserRankData] = useState(null);
  const [submissions, setSubmissions] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedTopic, setSelectedTopic] = useState(null);

  const userId = user?.userId || 'guest_user';

  // 1. Fetch live user analytics from /api/leaderboard/user/:userId
  // and all submissions across all problems from /api/submissions/user/:userId
  const fetchDashboardData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const apiBase = getRealtimeHttpBase();
      const [userRes, subRes] = await Promise.all([
        fetch(`${apiBase}/api/leaderboard/user/${encodeURIComponent(userId)}`),
        fetch(`${apiBase}/api/submissions/user/${encodeURIComponent(userId)}`)
      ]);

      const userData = await userRes.json();
      if (userData.success && userData.user) {
        setUserRankData(userData.user);
      }

      const subData = await subRes.json();
      const userSubs = subData.success && Array.isArray(subData.data) ? subData.data : [];

      const uniqueSubs = [...userSubs].sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
      setSubmissions(uniqueSubs);
    } catch (err) {
      console.error('[DashboardView] Error fetching data:', err);
      setError(err.message || 'Failed to load dashboard data.');
    } finally {
      setIsLoading(false);
    }
  }, [userId, selectedSlug]);

  useEffect(() => {
    fetchDashboardData();
  }, [fetchDashboardData]);

  // 2. Compute 20-Topic Mastery using the exponential moving average formula
  // M_new = alpha * (Score * I(S) / 100) + (1 - alpha) * M_old, alpha = 0.25
  const topicSkills = useMemo(() => {
    const alpha = 0.25;
    const skills = {};

    CANONICAL_TOPICS.forEach((t) => {
      skills[t] = {
        topic: t,
        mastery: 0,
        solves: 0,
        solvedSlugs: new Set(),
        independentSolves: 0,
        totalAttempts: 0
      };
    });

    // Apply live recorded submissions chronologically (oldest first) so mastery & counts stay 100% consistent
    const chronological = [...submissions].sort((a, b) => new Date(a.createdAt || a.submittedAt || 0) - new Date(b.createdAt || b.submittedAt || 0));
    chronological.forEach((sub) => {
      const slug = sub.problemSlug || sub.problemId;
      const topic = classifyProblemTopic(slug, sub.problemTitle, sub.category);
      if (skills[topic]) {
        skills[topic].totalAttempts += 1;
        if (sub.verdict === 'ACCEPTED') {
          skills[topic].solvedSlugs.add(slug);
          skills[topic].solves = skills[topic].solvedSlugs.size;
          const indepScore = typeof sub.independenceScore === 'number' ? sub.independenceScore : 100;
          if (indepScore >= 80) {
            skills[topic].independentSolves += 1;
          }
          const problemScore = 100;
          const currentMastery = skills[topic].mastery;
          const newMastery = alpha * (problemScore * (indepScore / 100)) + (1 - alpha) * currentMastery;
          skills[topic].mastery = Math.min(100, Math.max(0, Math.round(newMastery)));
        }
      }
    });

    return skills;
  }, [submissions, userRankData]);

  const stripBadgeEmoji = (label = '') =>
    String(label).replace(/^[\p{Extended_Pictographic}\u2600-\u27BF\uFE0F\u200D\s]+/gu, '').trim();

  const baseProfile = userRankData || {};
  const resolvedFullName =
    baseProfile.fullName && baseProfile.fullName !== 'Guest Developer'
      ? baseProfile.fullName
      : (user?.fullName || 'Guest Developer');
  const resolvedUsername =
    baseProfile.username && baseProfile.username !== 'guest'
      ? baseProfile.username
      : (user?.username || (user?.email ? user.email.split('@')[0] : 'guest'));
  const resolvedAvatar =
    (user?.avatar && (!baseProfile.fullName || baseProfile.fullName === 'Guest Developer'))
      ? user.avatar
      : (baseProfile.avatar || user?.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(resolvedFullName)}`);

  const profile = {
    score: 0,
    problemsSolved: 0,
    independenceRate: 100,
    streakDays: 0,
    badge: 'Novice Solver',
    tier: 'BRONZE',
    percentile: 'Unranked',
    ...baseProfile,
    fullName: resolvedFullName,
    username: resolvedUsername,
    avatar: resolvedAvatar
  };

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
      {/* 1. Header Profile & Continue Practice Banner */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '16px',
          padding: '20px 24px',
          backgroundColor: 'var(--bg-secondary)',
          border: '1px solid var(--border-color)',
          borderRadius: '12px'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <div style={{ position: 'relative' }}>
            <img
              src={profile.avatar}
              alt={profile.fullName}
              style={{
                width: '60px',
                height: '60px',
                borderRadius: '50%',
                objectFit: 'cover',
                border: '2px solid var(--accent-color)'
              }}
            />
            <span
              style={{
                position: 'absolute',
                bottom: 2,
                right: 2,
                width: '12px',
                height: '12px',
                borderRadius: '50%',
                backgroundColor: '#10b981',
                border: '2px solid var(--bg-secondary)'
              }}
              title="Online"
            />
          </div>

          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <h2 style={{ fontSize: '1.3rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                {profile.fullName}
              </h2>
              <span
                style={{
                  fontSize: '0.72rem',
                  padding: '2px 8px',
                  backgroundColor: 'var(--accent-light)',
                  color: 'var(--accent-color)',
                  borderRadius: '10px',
                  fontWeight: 600,
                  border: '1px solid rgba(99, 102, 241, 0.25)'
                }}
              >
                {stripBadgeEmoji(profile.badge) || 'Novice Solver'}
              </span>
            </div>
            <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: '3px' }}>
              @{profile.username} • <span style={{ color: 'var(--accent-color)', fontWeight: 600 }}>{profile.tier} TIER</span>{profile.score > 0 ? ` • Ranked #${profile.rank || 1} (${profile.percentile || 'Unranked'})` : ' • Unranked (Solve a problem to rank)'}
            </div>
          </div>
        </div>

        {/* Continue Practice CTA Button */}
        <button
          onClick={onNavigateToWorkspace}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            padding: '9px 18px',
            backgroundColor: 'var(--accent-color)',
            color: '#ffffff',
            border: 'none',
            borderRadius: '8px',
            fontSize: '0.84rem',
            fontWeight: 600,
            cursor: 'pointer',
            transition: 'background-color 0.15s ease'
          }}
          onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--accent-hover)')}
          onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'var(--accent-color)')}
        >
          <span>Continue Practice</span>
        </button>
      </div>

      {/* 2. Key Metrics Row (4 Consistent Cards) */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
          gap: '16px'
        }}
      >
        {/* Metric 1: Total Problems Solved */}
        <div
          style={{
            backgroundColor: 'var(--bg-secondary)',
            border: '1px solid var(--border-color)',
            borderRadius: '12px',
            padding: '16px 20px',
            display: 'flex',
            flexDirection: 'column',
            gap: '4px'
          }}
        >
          <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', fontWeight: 600, textTransform: 'uppercase' }}>
            Problems Solved
          </div>
          <div style={{ fontSize: '1.65rem', fontWeight: 700, color: 'var(--text-primary)' }}>
            {profile.problemsSolved}
          </div>
          <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
            Verified through test suites
          </div>
        </div>

        {/* Metric 2: Average Independence Score */}
        <div
          style={{
            backgroundColor: 'var(--bg-secondary)',
            border: '1px solid var(--border-color)',
            borderRadius: '12px',
            padding: '16px 20px',
            display: 'flex',
            flexDirection: 'column',
            gap: '4px'
          }}
        >
          <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', fontWeight: 600, textTransform: 'uppercase' }}>
            Avg Independence Score
          </div>
          <div style={{ fontSize: '1.65rem', fontWeight: 700, color: 'var(--accent-color)' }}>
            {profile.independenceRate}%
          </div>
          <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
            Level: <strong style={{ color: 'var(--text-primary)' }}>Self-Reliant Solver</strong>
          </div>
        </div>

        {/* Metric 3: Current Streak */}
        <div
          style={{
            backgroundColor: 'var(--bg-secondary)',
            border: '1px solid var(--border-color)',
            borderRadius: '12px',
            padding: '16px 20px',
            display: 'flex',
            flexDirection: 'column',
            gap: '4px'
          }}
        >
          <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', fontWeight: 600, textTransform: 'uppercase' }}>
            Current Streak
          </div>
          <div style={{ fontSize: '1.65rem', fontWeight: 700, color: 'var(--text-primary)' }}>
            {profile.streakDays} Days
          </div>
          <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
            Active daily problem solving
          </div>
        </div>

        {/* Metric 4: Platform Score */}
        <div
          style={{
            backgroundColor: 'var(--bg-secondary)',
            border: '1px solid var(--border-color)',
            borderRadius: '12px',
            padding: '16px 20px',
            display: 'flex',
            flexDirection: 'column',
            gap: '4px'
          }}
        >
          <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', fontWeight: 600, textTransform: 'uppercase' }}>
            Platform Score
          </div>
          <div style={{ fontSize: '1.65rem', fontWeight: 700, color: 'var(--text-primary)' }}>
            {profile.score?.toLocaleString()} pts
          </div>
          <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
            Percentile: <strong style={{ color: 'var(--text-primary)' }}>{profile.percentile}</strong>
          </div>
        </div>
      </div>

      {/* 3. Main Center Split: Radar Chart & Topic Mastery List */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(320px, 1.25fr) minmax(280px, 1fr)',
          gap: '20px',
          alignItems: 'start'
        }}
      >
        {/* Left: 20-Topic Radar Chart Card */}
        <div
          style={{
            backgroundColor: 'var(--bg-secondary)',
            border: '1px solid var(--border-color)',
            borderRadius: '12px',
            padding: '20px 24px',
            display: 'flex',
            flexDirection: 'column',
            gap: '16px'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div>
              <h3 style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                20-Topic Skill Mastery Radar
              </h3>
              <span style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>
                Longitudinal moving average across canonical data structures & algorithms
              </span>
            </div>
            <span
              style={{
                fontSize: '0.7rem',
                padding: '3px 8px',
                backgroundColor: 'var(--bg-tertiary)',
                borderRadius: '6px',
                color: 'var(--text-muted)'
              }}
            >
              20 Topics Mapped
            </span>
          </div>

          <SkillRadarChart topicSkills={topicSkills} onSelectTopic={setSelectedTopic} />
        </div>

        {/* Right: Topic Proficiency Breakdown Table */}
        <div
          style={{
            backgroundColor: 'var(--bg-secondary)',
            border: '1px solid var(--border-color)',
            borderRadius: '12px',
            padding: '20px 24px',
            display: 'flex',
            flexDirection: 'column',
            gap: '12px',
            maxHeight: '620px',
            overflowY: 'auto'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <h3 style={{ fontSize: '0.96rem', fontWeight: 700, color: 'var(--text-primary)' }}>
              Mastery Breakdown
            </h3>
            <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
              Sorted by Proficiency
            </span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {[...CANONICAL_TOPICS]
              .sort((a, b) => (topicSkills[b]?.mastery || 0) - (topicSkills[a]?.mastery || 0) || (topicSkills[b]?.totalAttempts || 0) - (topicSkills[a]?.totalAttempts || 0))
              .map((topic) => {
              const skill = topicSkills[topic] || { mastery: 0, solves: 0, totalAttempts: 0 };
              const isSelected = selectedTopic === topic;
              return (
                <div
                  key={topic}
                  onClick={() => setSelectedTopic((prev) => (prev === topic ? null : topic))}
                  style={{
                    padding: '8px 12px',
                    backgroundColor: isSelected ? 'var(--accent-light)' : 'var(--bg-tertiary)',
                    border: isSelected ? '1px solid var(--accent-color)' : '1px solid var(--border-color)',
                    borderRadius: '8px',
                    cursor: 'pointer',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '4px',
                    transition: 'all 0.15s ease'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.78rem' }}>
                    <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{topic}</span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>
                        {skill.solves} solved{skill.totalAttempts > 0 ? ` • ${skill.totalAttempts} tries` : ''}
                      </span>
                      <strong style={{ color: skill.mastery >= 75 ? '#10b981' : skill.mastery >= 50 ? 'var(--accent-color)' : '#f59e0b' }}>
                        {skill.mastery}%
                      </strong>
                    </div>
                  </div>
                  <div
                    style={{
                      height: '5px',
                      backgroundColor: 'var(--bg-secondary)',
                      border: '1px solid var(--border-color)',
                      borderRadius: '3px',
                      overflow: 'hidden'
                    }}
                  >
                    <div
                      style={{
                        height: '100%',
                        width: `${skill.mastery}%`,
                        backgroundColor: skill.mastery >= 75 ? '#10b981' : skill.mastery >= 50 ? 'var(--accent-color)' : '#f59e0b',
                        borderRadius: '3px',
                        transition: 'width 0.4s ease'
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* 4. GitHub-Style Activity Heatmap */}
      <ActivityHeatmap submissions={submissions} streakDays={profile.streakDays} />

      {/* 5. Recent Submissions Section */}
      <div
        style={{
          backgroundColor: 'var(--bg-secondary)',
          border: '1px solid var(--border-color)',
          borderRadius: '12px',
          padding: '20px 24px',
          display: 'flex',
          flexDirection: 'column',
          gap: '14px'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
          <div>
            <h3 style={{ fontSize: '0.98rem', fontWeight: 700, color: 'var(--text-primary)' }}>
              Recent Problem Submissions
            </h3>
            <span style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>
              Click any submission to view exact code, test results, and what went wrong
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            {selectedTopic && (
              <button
                onClick={() => setSelectedTopic(null)}
                style={{
                  padding: '4px 10px',
                  backgroundColor: 'var(--accent-light)',
                  border: '1px solid var(--accent-color)',
                  borderRadius: '6px',
                  fontSize: '0.74rem',
                  color: 'var(--accent-color)',
                  fontWeight: 600,
                  cursor: 'pointer'
                }}
              >
                Topic: {selectedTopic} ✕
              </button>
            )}
            <button
              onClick={fetchDashboardData}
              style={{
                padding: '4px 10px',
                backgroundColor: 'var(--bg-tertiary)',
                border: '1px solid var(--border-color)',
                borderRadius: '6px',
                fontSize: '0.74rem',
                color: 'var(--text-secondary)',
                cursor: 'pointer'
              }}
            >
              Refresh
            </button>
          </div>
        </div>

        {(() => {
          const displayedSubmissions = selectedTopic
            ? submissions.filter((s) => classifyProblemTopic(s.problemSlug || s.problemId, s.problemTitle, s.category) === selectedTopic)
            : submissions;

          if (displayedSubmissions.length === 0) {
            return (
              <div style={{ padding: '32px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                {selectedTopic
                  ? `No submissions recorded under "${selectedTopic}" yet.`
                  : 'No submissions recorded yet. Click "Continue Practice" to solve your first challenge!'}
              </div>
            );
          }

          return (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.8rem' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid var(--border-color)', color: 'var(--text-muted)' }}>
                    <th style={{ padding: '10px 12px' }}>Problem</th>
                    <th style={{ padding: '10px 12px' }}>Verdict</th>
                    <th style={{ padding: '10px 12px' }}>Test Cases / Issue</th>
                    <th style={{ padding: '10px 12px' }}>Language</th>
                    <th style={{ padding: '10px 12px' }}>Independence</th>
                    <th style={{ padding: '10px 12px' }}>Submitted At</th>
                    <th style={{ padding: '10px 12px', textAlign: 'right' }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {displayedSubmissions.slice(0, 25).map((sub) => {
                    const passed = sub.passedCount ?? sub.testsPassed ?? 0;
                    const total = sub.totalTestCases ?? sub.totalTests ?? 0;
                    const issueSummary = sub.verdict === 'ACCEPTED'
                      ? `${passed}/${total} passed`
                      : sub.firstFailedCase
                        ? `${passed}/${total} • Failed Case #${sub.firstFailedCase.testCaseIndex}`
                        : sub.compilerOutput
                          ? 'Compilation / Runtime Error'
                          : `${passed}/${total} passed`;

                    return (
                      <tr
                        key={sub.submissionId}
                        onClick={() => {
                          if (onInspectSubmission) {
                            onInspectSubmission(sub.problemSlug || sub.problemId, sub.submissionId);
                          } else {
                            onNavigateToWorkspace();
                          }
                        }}
                        style={{
                          borderBottom: '1px solid var(--border-color)',
                          transition: 'background-color 0.1s ease',
                          cursor: 'pointer'
                        }}
                        onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--bg-tertiary)')}
                        onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
                      >
                        <td style={{ padding: '10px 12px', fontWeight: 600, color: 'var(--text-primary)' }}>
                          {sub.problemTitle || sub.problemSlug || sub.problemId}
                        </td>
                        <td style={{ padding: '10px 12px' }}>
                          <StatusBadge verdict={sub.verdict} />
                        </td>
                        <td style={{ padding: '10px 12px', color: sub.verdict === 'ACCEPTED' ? '#10b981' : 'var(--text-secondary)', fontSize: '0.76rem' }}>
                          {issueSummary}
                        </td>
                        <td style={{ padding: '10px 12px', color: 'var(--text-secondary)' }}>
                          {sub.language || 'JAVA'}
                        </td>
                        <td style={{ padding: '10px 12px' }}>
                          <span
                            style={{
                              padding: '2px 6px',
                              borderRadius: '4px',
                              backgroundColor:
                                (sub.independenceScore || 100) >= 80
                                  ? 'rgba(16, 185, 129, 0.15)'
                                  : 'rgba(245, 158, 11, 0.15)',
                              color: (sub.independenceScore || 100) >= 80 ? '#10b981' : '#f59e0b',
                              fontWeight: 700,
                              fontSize: '0.74rem'
                            }}
                          >
                            {typeof sub.independenceScore === 'number' ? `${sub.independenceScore}%` : '100%'}
                          </span>
                        </td>
                        <td style={{ padding: '10px 12px', color: 'var(--text-muted)' }}>
                          {sub.createdAt ? new Date(sub.createdAt).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'Recent'}
                        </td>
                        <td style={{ padding: '10px 12px', textAlign: 'right' }}>
                          <span style={{ color: 'var(--accent-color)', fontWeight: 600, fontSize: '0.75rem' }}>
                            Inspect →
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          );
        })()}
      </div>
    </div>
  );
}
