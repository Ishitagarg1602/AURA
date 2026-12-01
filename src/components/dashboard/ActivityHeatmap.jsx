import React, { useState, useMemo } from 'react';

/**
 * GitHub-Style Submission Activity Heatmap for AURA Dashboard
 * Maps real submission timestamps into daily activity buckets over the past 26 weeks.
 */
export default function ActivityHeatmap({ submissions = [], streakDays = 0 }) {
  const [hoveredCell, setHoveredCell] = useState(null);

  // Generate 26 weeks (182 days) leading up to today
  const { calendarGrid, monthLabels, totalSubmissionsCount, activeDaysCount } = useMemo(() => {
    // Group actual submissions by YYYY-MM-DD
    const countsByDate = {};
    (submissions || []).forEach((sub) => {
      const dateStr = (sub.createdAt || sub.submittedAt || '').slice(0, 10);
      if (dateStr) {
        countsByDate[dateStr] = (countsByDate[dateStr] || 0) + 1;
      }
    });

    const now = new Date();
    const totalDays = 26 * 7; // 26 full weeks
    const todayDayOfWeek = now.getDay(); // 0 = Sunday, 1 = Monday, ...
    
    // Start date aligned to Sunday 26 weeks ago
    const startDate = new Date(now);
    startDate.setDate(now.getDate() - (totalDays - 1 + (todayDayOfWeek === 0 ? 0 : todayDayOfWeek)));
    startDate.setHours(0, 0, 0, 0);

    const grid = [];
    let currentWeek = [];
    const months = [];
    let lastMonth = -1;

    let subTotal = 0;
    let daysWithSubs = 0;

    const iterDate = new Date(startDate);
    for (let i = 0; i < totalDays; i++) {
      const dateStr = iterDate.toISOString().slice(0, 10);
      const count = countsByDate[dateStr] || 0;
      subTotal += count;
      if (count > 0) daysWithSubs++;

      // Track month transitions
      const monthIdx = iterDate.getMonth();
      if (iterDate.getDay() === 0 && monthIdx !== lastMonth) {
        months.push({
          weekIndex: grid.length,
          monthName: iterDate.toLocaleString('default', { month: 'short' })
        });
        lastMonth = monthIdx;
      }

      currentWeek.push({
        date: dateStr,
        dateFormatted: iterDate.toLocaleDateString(undefined, {
          weekday: 'short',
          month: 'short',
          day: 'numeric',
          year: 'numeric'
        }),
        count
      });

      if (currentWeek.length === 7) {
        grid.push(currentWeek);
        currentWeek = [];
      }

      iterDate.setDate(iterDate.getDate() + 1);
    }

    if (currentWeek.length > 0) {
      grid.push(currentWeek);
    }

    return {
      calendarGrid: grid,
      monthLabels: months,
      totalSubmissionsCount: subTotal,
      activeDaysCount: daysWithSubs
    };
  }, [submissions]);

  // Color intensity scale
  const getCellColor = (count) => {
    if (count === 0) return 'var(--bg-tertiary)';
    if (count <= 2) return '#10b98140'; // 25% emerald
    if (count <= 4) return '#10b98180'; // 50% emerald
    if (count <= 7) return '#10b981bf'; // 75% emerald
    return '#10b981'; // 100% emerald
  };

  const dayLabels = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  return (
    <div
      style={{
        backgroundColor: 'var(--bg-secondary)',
        border: '1px solid var(--border-color)',
        borderRadius: '12px',
        padding: '18px 20px',
        display: 'flex',
        flexDirection: 'column',
        gap: '14px',
        position: 'relative'
      }}
    >
      {/* Header Summary */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
        <div>
          <h3 style={{ fontSize: '0.98rem', fontWeight: 700, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span>📅</span>
            <span>Submission Activity Heatmap</span>
          </h3>
          <span style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>
            Real timestamps from your platform submissions over the past 6 months
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '16px', fontSize: '0.78rem' }}>
          <div>
            <span style={{ color: 'var(--text-muted)' }}>Streak: </span>
            <strong style={{ color: '#f59e0b' }}>🔥 {streakDays} Days</strong>
          </div>
          <div>
            <span style={{ color: 'var(--text-muted)' }}>Total Submissions: </span>
            <strong style={{ color: 'var(--text-primary)' }}>{totalSubmissionsCount}</strong>
          </div>
        </div>
      </div>

      {/* Grid Container */}
      <div style={{ overflowX: 'auto', paddingBottom: '6px' }}>
        <div style={{ display: 'inline-flex', flexDirection: 'column', minWidth: '650px' }}>
          {/* Month Labels */}
          <div style={{ display: 'flex', height: '18px', marginLeft: '32px', marginBottom: '4px' }}>
            {calendarGrid.map((_, weekIdx) => {
              const label = monthLabels.find((m) => m.weekIndex === weekIdx);
              return (
                <div
                  key={weekIdx}
                  style={{
                    width: '15px',
                    marginRight: '3px',
                    fontSize: '0.68rem',
                    color: 'var(--text-muted)',
                    fontWeight: 600
                  }}
                >
                  {label ? label.monthName : ''}
                </div>
              );
            })}
          </div>

          {/* Grid Rows (Days of week) */}
          <div style={{ display: 'flex' }}>
            {/* Day of Week Labels */}
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                width: '28px',
                marginRight: '4px',
                height: `${7 * 18}px`,
                fontSize: '0.65rem',
                color: 'var(--text-muted)',
                fontWeight: 600,
                padding: '2px 0'
              }}
            >
              <span>Sun</span>
              <span>Tue</span>
              <span>Thu</span>
              <span>Sat</span>
            </div>

            {/* Weeks Columns */}
            <div style={{ display: 'flex', gap: '3px' }}>
              {calendarGrid.map((week, weekIdx) => (
                <div key={weekIdx} style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                  {week.map((cell) => {
                    const isHovered = hoveredCell?.date === cell.date;
                    return (
                      <div
                        key={cell.date}
                        style={{
                          width: '15px',
                          height: '15px',
                          borderRadius: '3px',
                          backgroundColor: getCellColor(cell.count),
                          border: isHovered ? '1.5px solid #fff' : '1px solid rgba(255,255,255,0.06)',
                          cursor: 'pointer',
                          transition: 'all 0.1s ease',
                          transform: isHovered ? 'scale(1.2)' : 'none',
                          zIndex: isHovered ? 2 : 1
                        }}
                        onMouseEnter={(e) => {
                          const rect = e.currentTarget.getBoundingClientRect();
                          setHoveredCell({ ...cell, x: rect.left + rect.width / 2, y: rect.top });
                        }}
                        onMouseLeave={() => setHoveredCell(null)}
                      />
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Legend Footer */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'flex-end',
          gap: '6px',
          fontSize: '0.72rem',
          color: 'var(--text-muted)'
        }}
      >
        <span>Less</span>
        {[0, 2, 4, 7, 10].map((lvl, idx) => (
          <div
            key={idx}
            style={{
              width: '12px',
              height: '12px',
              borderRadius: '2px',
              backgroundColor: getCellColor(lvl),
              border: '1px solid rgba(255,255,255,0.08)'
            }}
          />
        ))}
        <span>More</span>
      </div>

      {/* Floating Hover Tooltip */}
      {hoveredCell && (
        <div
          style={{
            position: 'fixed',
            top: `${hoveredCell.y - 34}px`,
            left: `${hoveredCell.x}px`,
            transform: 'translateX(-50%)',
            backgroundColor: 'var(--bg-primary)',
            color: 'var(--text-primary)',
            border: '1px solid var(--border-color)',
            boxShadow: '0 4px 12px rgba(0,0,0,0.3)',
            borderRadius: '6px',
            padding: '4px 8px',
            fontSize: '0.72rem',
            fontWeight: 600,
            pointerEvents: 'none',
            zIndex: 9999,
            whiteSpace: 'nowrap'
          }}
        >
          {hoveredCell.count === 0 ? 'No submissions' : `${hoveredCell.count} submission${hoveredCell.count > 1 ? 's' : ''}`} on {hoveredCell.dateFormatted}
        </div>
      )}
    </div>
  );
}
