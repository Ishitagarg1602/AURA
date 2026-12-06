import React, { useState, useEffect, useCallback } from 'react';
import { apiUrl } from '../../utils/realtimeConfig';

export default function LeaderboardView({ user, onNavigateToWorkspace = () => {} }) {
  const [filterType, setFilterType] = useState('global'); // 'global' | 'weekly' | 'friends'
  const [leaderboard, setLeaderboard] = useState([]);
  const [userRank, setUserRank] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);

  const currentUserId = user?.userId || 'guest_user';

  // Fetch leaderboard data based on active filter
  const fetchLeaderboard = useCallback(async (type) => {
    setIsLoading(true);
    setError(null);
    try {
      // 1. Fetch live leaderboard ranking from unified backend
      const boardRes = await fetch(apiUrl(`/api/leaderboard?type=${encodeURIComponent(type)}&userId=${encodeURIComponent(currentUserId)}`));
      const boardData = await boardRes.json();
      if (!boardRes.ok || !boardData.success) {
        throw new Error(boardData.error || 'Failed to load leaderboard');
      }
      setLeaderboard(boardData.leaderboard || []);

      // 2. Fetch current user specific rank
      const userRes = await fetch(apiUrl(`/api/leaderboard/user/${encodeURIComponent(currentUserId)}`));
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
        return { bg: 'var(--accent-light)', text: 'var(--accent-color)', border: 'rgba(99, 102, 241, 0.25)' };
      case 'PLATINUM':
        return { bg: 'var(--bg-tertiary)', text: 'var(--text-primary)', border: 'var(--border-strong)' };
      case 'GOLD':
        return { bg: 'var(--badge-warning-bg)', text: 'var(--badge-warning-text)', border: 'var(--badge-warning-border)' };
      case 'SILVER':
      default:
        return { bg: 'var(--bg-tertiary)', text: 'var(--text-secondary)', border: 'var(--border-color)' };
    }
  };

  const stripBadgeEmoji = (label = '') =>
    String(label).replace(/^[\p{Extended_Pictographic}\u2600-\u27BF\uFE0F\u200D\s]+/gu, '').trim();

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
          <h2 style={{ fontSize: '1.35rem', fontWeight: 700, color: 'var(--text-primary)' }}>
            AURA Global Leaderboard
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
            { id: 'global', label: 'Global Ranking' },
            { id: 'weekly', label: 'Weekly Contenders' },
            { id: 'friends', label: 'Friends Network' }
          ].map((tab) => {
            const isActive = filterType === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setFilterType(tab.id)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  padding: '6px 14px',
                  borderRadius: '7px',
                  border: 'none',
                  backgroundColor: isActive ? 'var(--accent-color)' : 'transparent',
                  color: isActive ? '#ffffff' : 'var(--text-secondary)',
                  fontSize: '0.8rem',
                  fontWeight: isActive ? 700 : 500,
                  cursor: 'pointer',
                  transition: 'all 0.15s ease'
                }}
              >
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
            backgroundColor: 'var(--accent-light)',
            border: '1px solid var(--accent-color)',
            borderRadius: '12px',
            padding: '16px 22px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '14px'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
            <div
              style={{
                width: '40px',
                height: '40px',
                borderRadius: '50%',
                backgroundColor: 'var(--accent-color)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '0.95rem',
                color: '#fff',
                fontWeight: 700
              }}
            >
              {userRank.rank}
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
                    backgroundColor: 'var(--bg-secondary)',
                    color: 'var(--accent-color)',
                    border: '1px solid var(--border-color)',
                    borderRadius: '10px',
                    fontWeight: 600
                  }}
                >
                  {userRank.percentile || 'Top 1%'}
                </span>
              </div>
              <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', marginTop: '2px' }}>
                {stripBadgeEmoji(userRank.badge)} • Tier: <strong style={{ color: 'var(--text-primary)' }}>{userRank.tier}</strong>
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
              <strong style={{ color: 'var(--text-primary)', fontSize: '0.98rem' }}>{userRank.problemsSolved}</strong>
            </div>
            <div>
              <div style={{ color: 'var(--text-muted)', fontSize: '0.7rem' }}>Independence</div>
              <strong style={{ color: 'var(--accent-color)', fontSize: '0.98rem' }}>{userRank.independenceRate}%</strong>
            </div>
            <div>
              <div style={{ color: 'var(--text-muted)', fontSize: '0.7rem' }}>Streak</div>
              <strong style={{ color: 'var(--text-primary)', fontSize: '0.98rem' }}>{userRank.streakDays}d</strong>
            </div>
          </div>
        </div>
      )}

      {/* 3. Leaderboard Table Container */}
      <div
        style={{
          backgroundColor: 'var(--bg-secondary)',
          border: '1px solid var(--border-color)',
          borderRadius: '12px',
          overflow: 'hidden'
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 16px', borderBottom: '1px solid var(--border-color)', fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
          <span>Live backend rankings ({leaderboard.length} contenders)</span>
          <button
            onClick={() => fetchLeaderboard(filterType)}
            disabled={isLoading}
            style={{
              padding: '4px 10px',
              backgroundColor: 'var(--bg-tertiary)',
              border: '1px solid var(--border-color)',
              borderRadius: '6px',
              color: 'var(--text-primary)',
              fontSize: '0.74rem',
              fontWeight: 600,
              cursor: isLoading ? 'not-allowed' : 'pointer'
            }}
          >
            {isLoading ? 'Syncing...' : 'Refresh'}
          </button>
        </div>
        {isLoading ? (
          <div style={{ padding: '48px', textAlign: 'center', color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
            Loading {filterType} rankings...
          </div>
        ) : error ? (
          <div style={{ padding: '36px', textAlign: 'center' }}>
            <div style={{ color: 'var(--badge-error-text)', fontSize: '0.9rem', marginBottom: '12px' }}>
              {error}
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
                        backgroundColor: isCurrentUser ? 'var(--accent-light)' : 'transparent',
                        fontWeight: isCurrentUser ? 600 : 500,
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
                      <td style={{ padding: '12px 16px', textAlign: 'center', fontSize: '0.88rem' }}>
                        <span
                          style={{
                            color: item.rank <= 3 || isCurrentUser ? 'var(--accent-color)' : 'var(--text-muted)',
                            fontWeight: 700
                          }}
                        >
                          {item.rank}
                        </span>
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
                              @{item.username} • {stripBadgeEmoji(item.badge)}
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Score */}
                      <td style={{ padding: '12px 16px', color: 'var(--text-primary)', fontWeight: 700 }}>
                        {item.score?.toLocaleString()} pts
                      </td>

                      {/* Problems Solved */}
                      <td style={{ padding: '12px 16px', color: 'var(--text-secondary)' }}>
                        <strong style={{ color: 'var(--text-primary)' }}>{item.problemsSolved}</strong> solved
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
                              backgroundColor: 'var(--bg-tertiary)',
                              border: '1px solid var(--border-color)',
                              borderRadius: '3px',
                              overflow: 'hidden'
                            }}
                          >
                            <div
                              style={{
                                height: '100%',
                                width: `${Math.min(100, item.independenceRate || 0)}%`,
                                backgroundColor: 'var(--accent-color)',
                                borderRadius: '3px'
                              }}
                            />
                          </div>
                        </div>
                      </td>

                      {/* Streak */}
                      <td style={{ padding: '12px 16px', color: 'var(--text-secondary)' }}>
                        {item.streakDays} days
                      </td>

                      {/* Tier Badge */}
                      <td style={{ padding: '12px 16px' }}>
                        <span
                          style={{
                            fontSize: '0.7rem',
                            padding: '2px 8px',
                            backgroundColor: tierStyle.bg,
                            color: tierStyle.text,
                            border: `1px solid ${tierStyle.border}`,
                            borderRadius: '6px',
                            fontWeight: 600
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
