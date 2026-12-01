import React, { useState, useEffect, useCallback } from 'react';

export default function LeaderboardView({ user, onNavigateToWorkspace = () => {} }) {
  const [filterType, setFilterType] = useState('global'); // 'global' | 'weekly' | 'friends'
  const [leaderboard, setLeaderboard] = useState([]);
  const [userRank, setUserRank] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);

  const currentUserId = user?.userId || 'usr_saanvi';

  // Fetch leaderboard data based on active filter
  const fetchLeaderboard = useCallback(async (type) => {
    setIsLoading(true);
    setError(null);
    try {
      // 1. Fetch leaderboard ranking
      const boardRes = await fetch(`/api/leaderboard?type=${encodeURIComponent(type)}`);
      const boardData = await boardRes.json();
      if (!boardRes.ok || !boardData.success) {
        throw new Error(boardData.error || 'Failed to load leaderboard');
      }
      setLeaderboard(boardData.leaderboard || []);

      // 2. Fetch current user specific rank
      const userRes = await fetch(`/api/leaderboard/user/${encodeURIComponent(currentUserId)}`);
      const userData = await userRes.json();
      if (userRes.ok && userData.success && userData.user) {
        setUserRank(userData.user);
      }
    } catch (err) {
      console.error('[LeaderboardView] Fetch error:', err);
      setError(err.message || 'Unable to load leaderboard data.');
      setLeaderboard([]);
    } finally {
      setIsLoading(false);
    }
  }, [currentUserId]);

  useEffect(() => {
    fetchLeaderboard(filterType);
  }, [filterType, fetchLeaderboard]);

  const getTierColor = (tier) => {
    switch (tier?.toUpperCase()) {
      case 'DIAMOND':
        return { bg: 'rgba(56, 189, 248, 0.15)', text: '#38bdf8', border: 'rgba(56, 189, 248, 0.3)' };
      case 'PLATINUM':
        return { bg: 'rgba(168, 85, 247, 0.15)', text: '#a855f7', border: 'rgba(168, 85, 247, 0.3)' };
      case 'GOLD':
        return { bg: 'rgba(234, 179, 8, 0.15)', text: '#eab308', border: 'rgba(234, 179, 8, 0.3)' };
      case 'SILVER':
      default:
        return { bg: 'rgba(148, 163, 184, 0.15)', text: '#94a3b8', border: 'rgba(148, 163, 184, 0.3)' };
    }
  };

  const getRankMedal = (rank) => {
    if (rank === 1) return '🥇';
    if (rank === 2) return '🥈';
    if (rank === 3) return '🥉';
    return `#${rank}`;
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
      {/* 1. Header & Filter Bar */}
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
          <h2 style={{ fontSize: '1.4rem', fontWeight: 800, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span>🏆</span>
            <span>AURA Global Leaderboard</span>
          </h2>
          <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
            Rankings calibrated by Problems Solved, Independence Score, and Continuous Streaks
          </span>
        </div>

        {/* Filter Tabs: Global | Weekly | Friends */}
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
            { id: 'global', label: 'Global Ranking', icon: '🌍' },
            { id: 'weekly', label: 'Weekly Contenders', icon: '⚡' },
            { id: 'friends', label: 'Friends Network', icon: '👥' }
          ].map((tab) => {
            const isActive = filterType === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setFilterType(tab.id)}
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

      {/* 2. Current User Rank Summary Card */}
      {userRank && (
        <div
          style={{
            backgroundColor: 'rgba(99, 102, 241, 0.08)',
            border: '1.5px solid var(--accent-color)',
            borderRadius: '14px',
            padding: '16px 22px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '14px',
            boxShadow: '0 4px 18px rgba(99, 102, 241, 0.12)'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
            <div
              style={{
                width: '44px',
                height: '44px',
                borderRadius: '50%',
                background: 'var(--aura-gradient)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '1.2rem',
                color: '#fff',
                fontWeight: 800
              }}
            >
              {userRank.rank <= 3 ? getRankMedal(userRank.rank) : `#${userRank.rank}`}
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ fontSize: '0.96rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                  Your Standing: {userRank.fullName}
                </span>
                <span
                  style={{
                    fontSize: '0.68rem',
                    padding: '2px 8px',
                    backgroundColor: 'var(--badge-success-bg)',
                    color: 'var(--badge-success-text)',
                    borderRadius: '10px',
                    fontWeight: 700
                  }}
                >
                  {userRank.percentile || 'Top 1%'}
                </span>
              </div>
              <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', marginTop: '2px' }}>
                {userRank.badge} • Tier: <strong style={{ color: '#10b981' }}>{userRank.tier}</strong>
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '24px', fontSize: '0.8rem' }}>
            <div>
              <div style={{ color: 'var(--text-muted)', fontSize: '0.7rem' }}>Score</div>
              <strong style={{ color: 'var(--text-primary)', fontSize: '0.98rem' }}>{userRank.score?.toLocaleString()}</strong>
            </div>
            <div>
              <div style={{ color: 'var(--text-muted)', fontSize: '0.7rem' }}>Solved</div>
              <strong style={{ color: '#10b981', fontSize: '0.98rem' }}>{userRank.problemsSolved}</strong>
            </div>
            <div>
              <div style={{ color: 'var(--text-muted)', fontSize: '0.7rem' }}>Independence</div>
              <strong style={{ color: 'var(--accent-color)', fontSize: '0.98rem' }}>{userRank.independenceRate}%</strong>
            </div>
            <div>
              <div style={{ color: 'var(--text-muted)', fontSize: '0.7rem' }}>Streak</div>
              <strong style={{ color: '#f59e0b', fontSize: '0.98rem' }}>🔥 {userRank.streakDays}d</strong>
            </div>
          </div>
        </div>
      )}

      {/* 3. Leaderboard Table Container */}
      <div
        style={{
          backgroundColor: 'var(--bg-secondary)',
          border: '1px solid var(--border-color)',
          borderRadius: '16px',
          overflow: 'hidden',
          boxShadow: '0 4px 20px rgba(0,0,0,0.1)'
        }}
      >
        {isLoading ? (
          <div style={{ padding: '48px', textAlign: 'center', color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
            Loading {filterType} rankings...
          </div>
        ) : error ? (
          <div style={{ padding: '36px', textAlign: 'center' }}>
            <div style={{ color: 'var(--badge-error-text)', fontSize: '0.9rem', marginBottom: '12px' }}>
              ⚠️ {error}
            </div>
            <button
              onClick={() => fetchLeaderboard(filterType)}
              style={{
                padding: '6px 14px',
                backgroundColor: 'var(--bg-tertiary)',
                border: '1px solid var(--border-color)',
                borderRadius: '6px',
                color: 'var(--text-primary)',
                cursor: 'pointer'
              }}
            >
              Retry
            </button>
          </div>
        ) : leaderboard.length === 0 ? (
          <div style={{ padding: '48px', textAlign: 'center', color: 'var(--text-muted)' }}>
            No contenders found in this leaderboard category.
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.82rem' }}>
              <thead>
                <tr style={{ backgroundColor: 'var(--bg-tertiary)', borderBottom: '1px solid var(--border-color)', color: 'var(--text-muted)' }}>
                  <th style={{ padding: '12px 16px', width: '70px', textAlign: 'center' }}>Rank</th>
                  <th style={{ padding: '12px 16px' }}>Coder</th>
                  <th style={{ padding: '12px 16px' }}>Score</th>
                  <th style={{ padding: '12px 16px' }}>Problems Solved</th>
                  <th style={{ padding: '12px 16px' }}>Independence Rate</th>
                  <th style={{ padding: '12px 16px' }}>Streak</th>
                  <th style={{ padding: '12px 16px' }}>Tier</th>
                </tr>
              </thead>
              <tbody>
                {leaderboard.map((item) => {
                  const isCurrentUser = item.userId === currentUserId;
                  const tierStyle = getTierColor(item.tier);

                  return (
                    <tr
                      key={item.userId}
                      style={{
                        borderBottom: '1px solid var(--border-color)',
                        backgroundColor: isCurrentUser ? 'rgba(99, 102, 241, 0.08)' : 'transparent',
                        fontWeight: isCurrentUser ? 700 : 500,
                        transition: 'background-color 0.15s ease'
                      }}
                      onMouseEnter={(e) => {
                        if (!isCurrentUser) e.currentTarget.style.backgroundColor = 'var(--bg-tertiary)';
                      }}
                      onMouseLeave={(e) => {
                        if (!isCurrentUser) e.currentTarget.style.backgroundColor = 'transparent';
                      }}
                    >
                      {/* Rank Column */}
                      <td style={{ padding: '12px 16px', textAlign: 'center', fontSize: '0.95rem' }}>
                        {item.rank <= 3 ? (
                          <span style={{ fontSize: '1.2rem' }}>{getRankMedal(item.rank)}</span>
                        ) : (
                          <span style={{ color: 'var(--text-muted)', fontWeight: 700 }}>#{item.rank}</span>
                        )}
                      </td>

                      {/* Coder Avatar & Info */}
                      <td style={{ padding: '12px 16px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                          <img
                            src={item.avatar}
                            alt={item.fullName}
                            style={{
                              width: '36px',
                              height: '36px',
                              borderRadius: '50%',
                              objectFit: 'cover',
                              border: isCurrentUser ? '2px solid var(--accent-color)' : '1px solid var(--border-color)'
                            }}
                          />
                          <div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                              <span style={{ color: 'var(--text-primary)', fontWeight: 700 }}>
                                {item.fullName}
                              </span>
                              {isCurrentUser && (
                                <span
                                  style={{
                                    fontSize: '0.62rem',
                                    padding: '1px 5px',
                                    backgroundColor: 'var(--accent-color)',
                                    color: '#fff',
                                    borderRadius: '4px',
                                    fontWeight: 700
                                  }}
                                >
                                  YOU
                                </span>
                              )}
                            </div>
                            <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                              @{item.username} • {item.badge}
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Score */}
                      <td style={{ padding: '12px 16px', color: '#38bdf8', fontWeight: 800 }}>
                        {item.score?.toLocaleString()} pts
                      </td>

                      {/* Problems Solved */}
                      <td style={{ padding: '12px 16px', color: 'var(--text-primary)' }}>
                        <strong style={{ color: '#10b981' }}>{item.problemsSolved}</strong> solved
                      </td>

                      {/* Independence Rate */}
                      <td style={{ padding: '12px 16px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <span style={{ color: 'var(--text-primary)', minWidth: '40px' }}>
                            {item.independenceRate}%
                          </span>
                          <div
                            style={{
                              flex: 1,
                              maxWidth: '80px',
                              height: '6px',
                              backgroundColor: 'rgba(255,255,255,0.08)',
                              borderRadius: '3px',
                              overflow: 'hidden'
                            }}
                          >
                            <div
                              style={{
                                height: '100%',
                                width: `${Math.min(100, item.independenceRate || 0)}%`,
                                backgroundColor: item.independenceRate >= 90 ? '#10b981' : item.independenceRate >= 80 ? '#38bdf8' : '#f59e0b',
                                borderRadius: '3px'
                              }}
                            />
                          </div>
                        </div>
                      </td>

                      {/* Streak */}
                      <td style={{ padding: '12px 16px', color: '#f59e0b' }}>
                        🔥 {item.streakDays} days
                      </td>

                      {/* Tier Badge */}
                      <td style={{ padding: '12px 16px' }}>
                        <span
                          style={{
                            fontSize: '0.7rem',
                            padding: '3px 8px',
                            backgroundColor: tierStyle.bg,
                            color: tierStyle.text,
                            border: `1px solid ${tierStyle.border}`,
                            borderRadius: '6px',
                            fontWeight: 700
                          }}
                        >
                          {item.tier}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
