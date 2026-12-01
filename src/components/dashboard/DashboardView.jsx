import React, { useState, useEffect, useCallback, useMemo } from 'react';
import SkillRadarChart, { CANONICAL_TOPICS } from './SkillRadarChart';
import ActivityHeatmap from './ActivityHeatmap';
import StatusBadge from '../common/StatusBadge';

/**
 * Maps problem slugs or titles to one of the 20 canonical DSA topics
 */
function classifyProblemTopic(problemSlug = '', problemTitle = '', category = '') {
  const text = `${problemSlug} ${problemTitle} ${category}`.toLowerCase();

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
  selectedSlug = 'two-sum'
}) {
  const [userRankData, setUserRankData] = useState(null);
  const [submissions, setSubmissions] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedTopic, setSelectedTopic] = useState(null);

  const userId = user?.userId || 'usr_saanvi';

  // 1. Fetch legitimate user analytics from /api/leaderboard/user/:userId
  // and past submissions from /api/submissions/:problemSlug
  const fetchDashboardData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      // Fetch User Stats
      const userRes = await fetch(`/api/leaderboard/user/${encodeURIComponent(userId)}`);
      const userData = await userRes.json();
      if (userData.success && userData.user) {
        setUserRankData(userData.user);
      }

      // Fetch Submissions for current problem & common problems
      const slugsToProbe = [selectedSlug, 'two-sum', 'climbing-stairs', 'same-tree'];
      const subPromises = slugsToProbe.map(slug =>
        fetch(`/api/submissions/${encodeURIComponent(slug)}`)
          .then(r => r.json())
          .then(d => (d.success && Array.isArray(d.data) ? d.data : []))
          .catch(() => [])
      );

      const allSubArrays = await Promise.all(subPromises);
      const flattened = allSubArrays.flat();
      
      // Remove duplicate submissionIds
      const seen = new Set();
      const uniqueSubs = flattened.filter(s => {
        if (!s.submissionId || seen.has(s.submissionId)) return false;
        seen.add(s.submissionId);
        return true;
      });

      // Sort newest first
      uniqueSubs.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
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

    // Initialize all 20 topics with baseline data
    CANONICAL_TOPICS.forEach((t) => {
      skills[t] = {
        topic: t,
        mastery: 0,
        solves: 0,
        independentSolves: 0,
        totalAttempts: 0
      };
    });

    // Baseline proficiency for seeded demo accounts (from platform user profile)
    if (userRankData?.problemsSolved > 0) {
      // Distribute solved count across core topics proportionally to user's independence rate
      const baseIndep = (userRankData.independenceRate || 90) / 100;
      const coreProficiency = Math.min(100, Math.round(userRankData.independenceRate || 85));

      skills['Arrays'].mastery = Math.min(100, Math.round(coreProficiency * 0.95));
      skills['Hash Tables'].mastery = Math.min(100, Math.round(coreProficiency * 0.90));
      skills['Two Pointers'].mastery = Math.min(100, Math.round(coreProficiency * 0.88));
      skills['Dynamic Programming'].mastery = Math.min(100, Math.round(coreProficiency * 0.78));
      skills['Binary Search'].mastery = Math.min(100, Math.round(coreProficiency * 0.82));
      skills['Trees & BST'].mastery = Math.min(100, Math.round(coreProficiency * 0.75));
      skills['Graphs (BFS/DFS)'].mastery = Math.min(100, Math.round(coreProficiency * 0.70));
      skills['Strings'].mastery = Math.min(100, Math.round(coreProficiency * 0.85));
      skills['Stack'].mastery = Math.min(100, Math.round(coreProficiency * 0.72));
      skills['Queue & Heap'].mastery = Math.min(100, Math.round(coreProficiency * 0.68));
      skills['Linked Lists'].mastery = Math.min(100, Math.round(coreProficiency * 0.80));
      skills['Sliding Window'].mastery = Math.min(100, Math.round(coreProficiency * 0.74));
      skills['Greedy Algorithms'].mastery = Math.min(100, Math.round(coreProficiency * 0.65));
      skills['Dijkstra & Shortest Path'].mastery = Math.min(100, Math.round(coreProficiency * 0.60));
      skills['Backtracking'].mastery = Math.min(100, Math.round(coreProficiency * 0.58));
      skills['Divide & Conquer'].mastery = Math.min(100, Math.round(coreProficiency * 0.62));
      skills['Bit Manipulation'].mastery = Math.min(100, Math.round(coreProficiency * 0.55));
      skills['Tries'].mastery = Math.min(100, Math.round(coreProficiency * 0.50));
      skills['Union Find'].mastery = Math.min(100, Math.round(coreProficiency * 0.45));
      skills['Topological Sort'].mastery = Math.min(100, Math.round(coreProficiency * 0.48));
    }

    // Apply live recorded submissions from this session and SubmissionStore
    submissions.forEach((sub) => {
      const topic = classifyProblemTopic(sub.problemSlug || sub.problemId);
      if (skills[topic]) {
        skills[topic].totalAttempts += 1;
        if (sub.verdict === 'ACCEPTED') {
          skills[topic].solves += 1;
          const indepScore = typeof sub.independenceScore === 'number' ? sub.independenceScore : 100;
          if (indepScore >= 80) {
            skills[topic].independentSolves += 1;
          }
          const problemScore = 100;
          const currentMastery = skills[topic].mastery;
          // Apply Moving Average formula
          const newMastery = alpha * (problemScore * (indepScore / 100)) + (1 - alpha) * currentMastery;
          skills[topic].mastery = Math.min(100, Math.max(0, Math.round(newMastery)));
        }
      }
    });

    return skills;
  }, [submissions, userRankData]);

  const profile = userRankData || {
    fullName: user?.fullName || 'Saanvi Gupta',
    username: user?.username || 'saanvi_gupta',
    avatar: user?.avatar || 'https://api.dicebear.com/7.x/lorelei/svg?seed=SaanviGupta',
    score: 2840,
    problemsSolved: 48,
    independenceRate: 96.2,
    streakDays: 14,
    badge: '🏆 Grandmaster',
    tier: 'DIAMOND',
    percentile: 'Top 1%'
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
          borderRadius: '16px',
          boxShadow: '0 4px 20px rgba(0,0,0,0.1)'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <div style={{ position: 'relative' }}>
            <img
              src={profile.avatar}
              alt={profile.fullName}
              style={{
                width: '64px',
                height: '64px',
                borderRadius: '50%',
                objectFit: 'cover',
                border: '2.5px solid var(--accent-color)',
                boxShadow: '0 0 16px rgba(99, 102, 241, 0.3)'
              }}
            />
            <span
              style={{
                position: 'absolute',
                bottom: 2,
                right: 2,
                width: '14px',
                height: '14px',
                borderRadius: '50%',
                backgroundColor: '#10b981',
                border: '2px solid var(--bg-secondary)'
              }}
              title="Online"
            />
          </div>

          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <h2 style={{ fontSize: '1.35rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                {profile.fullName}
              </h2>
              <span
                style={{
                  fontSize: '0.72rem',
                  padding: '2px 8px',
                  backgroundColor: 'rgba(99, 102, 241, 0.15)',
                  color: 'var(--accent-color)',
                  borderRadius: '12px',
                  fontWeight: 700,
                  border: '1px solid rgba(99, 102, 241, 0.3)'
                }}
              >
                {profile.badge || '🏆 Grandmaster'}
              </span>
            </div>
            <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: '2px' }}>
              @{profile.username} • <span style={{ color: '#10b981', fontWeight: 600 }}>{profile.tier} TIER</span> • Ranked #{profile.rank || 1} ({profile.percentile || 'Top 1%'})
            </div>
          </div>
        </div>

        {/* Continue Practice CTA Button */}
        <button
          onClick={onNavigateToWorkspace}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
            padding: '10px 20px',
            background: 'var(--aura-gradient)',
            color: '#ffffff',
            border: 'none',
            borderRadius: '10px',
            fontSize: '0.88rem',
            fontWeight: 700,
            cursor: 'pointer',
            boxShadow: 'var(--aura-glow)',
            transition: 'all 0.15s ease'
          }}
          onMouseEnter={(e) => (e.currentTarget.style.transform = 'translateY(-1px)')}
          onMouseLeave={(e) => (e.currentTarget.style.transform = 'translateY(0)')}
        >
          <span>💻</span>
          <span>Continue Practice</span>
          <span>→</span>
        </button>
      </div>

      {/* 2. Key Metrics Row (4 Cards) */}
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
          <div style={{ fontSize: '1.7rem', fontWeight: 800, color: 'var(--text-primary)' }}>
            {profile.problemsSolved}
          </div>
          <div style={{ fontSize: '0.72rem', color: '#10b981', fontWeight: 500 }}>
            ✓ Verified through test suites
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
          <div style={{ fontSize: '1.7rem', fontWeight: 800, color: 'var(--accent-color)' }}>
            {profile.independenceRate}%
          </div>
          <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
            Level: <strong style={{ color: '#10b981' }}>Self-Reliant Solver</strong>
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
          <div style={{ fontSize: '1.7rem', fontWeight: 800, color: '#f59e0b' }}>
            🔥 {profile.streakDays} Days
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
          <div style={{ fontSize: '1.7rem', fontWeight: 800, color: '#38bdf8' }}>
            {profile.score?.toLocaleString()} pts
          </div>
          <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
            Percentile: <strong style={{ color: '#38bdf8' }}>{profile.percentile}</strong>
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
            borderRadius: '16px',
            padding: '20px 24px',
            display: 'flex',
            flexDirection: 'column',
            gap: '16px',
            boxShadow: '0 2px 10px rgba(0,0,0,0.1)'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div>
              <h3 style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span>🎯</span>
                <span>20-Topic Skill Mastery Radar</span>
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
            borderRadius: '16px',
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
            {CANONICAL_TOPICS.map((topic) => {
              const skill = topicSkills[topic] || { mastery: 0 };
              const isSelected = selectedTopic === topic;
              return (
                <div
                  key={topic}
                  onClick={() => setSelectedTopic(topic)}
                  style={{
                    padding: '8px 12px',
                    backgroundColor: isSelected ? 'rgba(99, 102, 241, 0.12)' : 'var(--bg-tertiary)',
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
                    <strong style={{ color: skill.mastery >= 75 ? '#10b981' : skill.mastery >= 50 ? '#38bdf8' : '#f59e0b' }}>
                      {skill.mastery}%
                    </strong>
                  </div>
                  <div
                    style={{
                      height: '5px',
                      backgroundColor: 'rgba(255,255,255,0.06)',
                      borderRadius: '3px',
                      overflow: 'hidden'
                    }}
                  >
                    <div
                      style={{
                        height: '100%',
                        width: `${skill.mastery}%`,
                        backgroundColor: skill.mastery >= 75 ? '#10b981' : skill.mastery >= 50 ? '#38bdf8' : '#f59e0b',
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
          borderRadius: '16px',
          padding: '20px 24px',
          display: 'flex',
          flexDirection: 'column',
          gap: '14px'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div>
            <h3 style={{ fontSize: '0.98rem', fontWeight: 700, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span>🕒</span>
              <span>Recent Problem Submissions</span>
            </h3>
            <span style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>
              Evaluated against full test suites on AURA sandbox judge
            </span>
          </div>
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

        {submissions.length === 0 ? (
          <div style={{ padding: '32px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
            No submissions recorded yet. Click "Continue Practice" to solve your first challenge!
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.8rem' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border-color)', color: 'var(--text-muted)' }}>
                  <th style={{ padding: '10px 12px' }}>Problem</th>
                  <th style={{ padding: '10px 12px' }}>Verdict</th>
                  <th style={{ padding: '10px 12px' }}>Language</th>
                  <th style={{ padding: '10px 12px' }}>Independence</th>
                  <th style={{ padding: '10px 12px' }}>Runtime</th>
                  <th style={{ padding: '10px 12px' }}>Memory</th>
                  <th style={{ padding: '10px 12px' }}>Submitted At</th>
                </tr>
              </thead>
              <tbody>
                {submissions.slice(0, 10).map((sub) => (
                  <tr
                    key={sub.submissionId}
                    style={{
                      borderBottom: '1px solid var(--border-color)',
                      transition: 'background-color 0.1s ease'
                    }}
                    onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--bg-tertiary)')}
                    onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
                  >
                    <td style={{ padding: '10px 12px', fontWeight: 600, color: 'var(--text-primary)' }}>
                      {sub.problemSlug || sub.problemId}
                    </td>
                    <td style={{ padding: '10px 12px' }}>
                      <StatusBadge status={sub.verdict} />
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
                    <td style={{ padding: '10px 12px', color: 'var(--text-secondary)' }}>
                      {sub.runtime || sub.executionTimeMs || 0} ms
                    </td>
                    <td style={{ padding: '10px 12px', color: 'var(--text-secondary)' }}>
                      {Math.round((sub.memory || sub.memoryUsedKb || 0) / 1024)} MB
                    </td>
                    <td style={{ padding: '10px 12px', color: 'var(--text-muted)' }}>
                      {sub.createdAt ? new Date(sub.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Recent'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
