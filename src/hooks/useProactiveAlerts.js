import { useState, useEffect, useRef, useCallback } from 'react';
import { apiUrl } from '../utils/realtimeConfig';

/**
 * Custom hook to monitor user code snapshots and listen to proactive AI alerts.
 */
export function useProactiveAlerts({
  problemSlug,
  language = 'JAVA',
  code = '',
  socket = null,
  userId = 'guest_user'
}) {
  const [alerts, setAlerts] = useState([]);
  const [dismissedIds, setDismissedIds] = useState(new Set());
  const debounceTimerRef = useRef(null);
  const lastEvaluatedCodeRef = useRef('');

  // 1. Debounced snapshot evaluation via POST /api/aura/alerts/snapshot
  useEffect(() => {
    if (!problemSlug || !code || code.trim().length < 15) {
      setAlerts([]);
      return;
    }

    if (code === lastEvaluatedCodeRef.current) return;

    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }

    debounceTimerRef.current = setTimeout(async () => {
      lastEvaluatedCodeRef.current = code;
      try {
        const res = await fetch(apiUrl('/api/aura/alerts/snapshot'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            userId,
            problemSlug,
            language,
            code,
            debounced: false
          })
        });

        if (res.ok) {
          const data = await res.json();
          if (data.success && Array.isArray(data.alerts)) {
            setAlerts(data.alerts);
          } else {
            setAlerts([]);
          }
        }
      } catch (err) {
        console.warn('[useProactiveAlerts] Snapshot evaluation error:', err);
      }
    }, 1200);

    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    };
  }, [code, problemSlug, language, userId]);

  // 2. Real-time Socket.io listener for proactive alerts
  useEffect(() => {
    if (!socket) return;

    const handleSocketAlert = (data) => {
      if (data && data.problemSlug === problemSlug && Array.isArray(data.alerts)) {
        setAlerts(data.alerts);
      }
    };

    socket.on('ai:proactive-alert', handleSocketAlert);

    return () => {
      socket.off('ai:proactive-alert', handleSocketAlert);
    };
  }, [socket, problemSlug]);

  // Reset dismissed IDs and alerts when problem or signed-in user changes
  useEffect(() => {
    setDismissedIds(new Set());
    setAlerts([]);
    lastEvaluatedCodeRef.current = '';
  }, [problemSlug, userId]);

  const dismissAlert = useCallback((alertId) => {
    setDismissedIds((prev) => new Set([...prev, alertId]));
  }, []);

  // Filter out visually dismissed alerts
  const visibleAlerts = alerts.filter((a) => !dismissedIds.has(a.alertId));

  // Count active critical alerts for independence score penalty calculation
  const unresolvedCriticalAlerts = alerts.filter(
    (a) => String(a.severity).toLowerCase() === 'critical'
  ).length;

  return {
    alerts: visibleAlerts,
    allAlertsCount: alerts.length,
    unresolvedCriticalAlerts,
    dismissAlert
  };
}
