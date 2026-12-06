import React, { useState, useEffect, useCallback } from 'react';
import { apiUrl } from '../../utils/realtimeConfig';

export default function SystemMetricsCard() {
  const [metrics, setMetrics] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [lastUpdated, setLastUpdated] = useState(null);

  const fetchMetrics = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await fetch(apiUrl('/api/admin/system/metrics'));
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to fetch telemetry metrics');
      }
      setMetrics(data.metrics);
      setLastUpdated(new Date().toLocaleTimeString());
    } catch (err) {
      console.error('[SystemMetricsCard] error:', err);
      setError(err.message || 'Telemetry unavailable');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchMetrics();
    // Poll telemetry every 15s
    const timer = setInterval(fetchMetrics, 15000);
    return () => clearInterval(timer);
  }, [fetchMetrics]);

  if (isLoading && !metrics) {
    return (
      <div style={{ padding: '20px', textAlign: 'center', color: 'var(--text-secondary)', fontSize: '0.82rem' }}>
        Loading server telemetry metrics...
      </div>
    );
  }

  if (error && !metrics) {
    return (
      <div style={{ padding: '16px', backgroundColor: 'var(--badge-error-bg)', color: 'var(--badge-error-text)', borderRadius: '10px', fontSize: '0.8rem' }}>
        {error}
      </div>
    );
  }

  const m = metrics || {};
  const telemetry = m.telemetry || {};
  const memory = m.memory || {};

  return (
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
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <div
            style={{
              width: '10px',
              height: '10px',
              borderRadius: '50%',
              backgroundColor: '#10b981'
            }}
          />
          <h3 style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)' }}>
            System Health & Real-Time Gateway Telemetry
          </h3>
          <span
            style={{
              fontSize: '0.68rem',
              padding: '2px 8px',
              backgroundColor: 'var(--badge-success-bg)',
              color: 'var(--badge-success-text)',
              border: '1px solid var(--badge-success-border)',
              borderRadius: '10px',
              fontWeight: 700
            }}
          >
            {m.status || 'HEALTHY'}
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', fontSize: '0.74rem' }}>
          <span style={{ color: 'var(--text-muted)' }}>
            Uptime: <strong style={{ color: 'var(--text-primary)' }}>{m.uptime?.formatted || 'Active'}</strong>
          </span>
          <span style={{ color: 'var(--text-muted)' }}>
            Updated: {lastUpdated}
          </span>
          <button
            onClick={fetchMetrics}
            style={{
              padding: '3px 8px',
              backgroundColor: 'var(--bg-tertiary)',
              border: '1px solid var(--border-color)',
              borderRadius: '4px',
              color: 'var(--text-secondary)',
              cursor: 'pointer',
              fontSize: '0.7rem'
            }}
          >
            Refresh
          </button>
        </div>
      </div>

      {/* Telemetry Stat Badges */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
          gap: '12px'
        }}
      >
        <div style={{ backgroundColor: 'var(--bg-tertiary)', padding: '10px 14px', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
          <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Dataset Problems</div>
          <div style={{ fontSize: '1.25rem', fontWeight: 700, color: 'var(--text-primary)', marginTop: '2px' }}>
            {telemetry.totalDatasetProblems || 0}
          </div>
        </div>

        <div style={{ backgroundColor: 'var(--bg-tertiary)', padding: '10px 14px', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
          <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Active Yjs Rooms</div>
          <div style={{ fontSize: '1.25rem', fontWeight: 700, color: 'var(--text-primary)', marginTop: '2px' }}>
            {telemetry.activeYjsRoomsCount || 0}
          </div>
        </div>

        <div style={{ backgroundColor: 'var(--bg-tertiary)', padding: '10px 14px', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
          <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Connected Yjs Peers</div>
          <div style={{ fontSize: '1.25rem', fontWeight: 700, color: 'var(--text-primary)', marginTop: '2px' }}>
            {telemetry.totalConnectedYjsPeers || 0}
          </div>
        </div>

        <div style={{ backgroundColor: 'var(--bg-tertiary)', padding: '10px 14px', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
          <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>WebRTC Calls</div>
          <div style={{ fontSize: '1.25rem', fontWeight: 700, color: 'var(--text-primary)', marginTop: '2px' }}>
            {telemetry.activeWebRtcCalls || 0}
          </div>
        </div>

        <div style={{ backgroundColor: 'var(--bg-tertiary)', padding: '10px 14px', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
          <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Screen Shares</div>
          <div style={{ fontSize: '1.25rem', fontWeight: 700, color: 'var(--text-primary)', marginTop: '2px' }}>
            {telemetry.activeScreenShares || 0}
          </div>
        </div>

        <div style={{ backgroundColor: 'var(--bg-tertiary)', padding: '10px 14px', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
          <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>RAM Usage (RSS)</div>
          <div style={{ fontSize: '1.25rem', fontWeight: 700, color: 'var(--text-primary)', marginTop: '2px' }}>
            {memory.rssMb || 0} MB
          </div>
        </div>
      </div>
    </div>
  );
}
