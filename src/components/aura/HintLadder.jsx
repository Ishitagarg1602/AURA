import React, { useState, useEffect, useCallback } from 'react';

const DEFAULT_TIERS = [
  { tier: 1, name: 'Problem Reframing & Invariant', penalty: 5 },
  { tier: 2, name: 'Data Structure / Pattern Selection', penalty: 10 },
  { tier: 3, name: 'Algorithmic Blueprint & Edge Cases', penalty: 15 },
  { tier: 4, name: 'Complexity Optimization & Bottleneck', penalty: 20 },
  { tier: 5, name: 'Pseudocode Skeleton', penalty: 25 }
];

export default function HintLadder({
  problemSlug,
  language = 'JAVA',
  code = '',
  onHintUnlocked = () => {}
}) {
  const [hintState, setHintState] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isUnlocking, setIsUnlocking] = useState(false);
  const [error, setError] = useState(null);
  const [confirmTier, setConfirmTier] = useState(null); // Tier object pending confirmation

  // Stated plan approach
  const [statedPlan, setStatedPlan] = useState('');
  const [isSavingPlan, setIsSavingPlan] = useState(false);
  const [planMessage, setPlanMessage] = useState(null);

  // Expanded cards tracking
  const [expandedTiers, setExpandedTiers] = useState({});

  // 1. Fetch Hint State from Backend
  const fetchHintState = useCallback(async () => {
    if (!problemSlug) return;
    try {
      setIsLoading(true);
      setError(null);
      const res = await fetch(`/api/aura/hints/${encodeURIComponent(problemSlug)}`);
      const data = await res.json();
      if (res.ok && data.success) {
        setHintState(data);
        setStatedPlan(data.statedPlan || '');
        // Auto-expand all currently unlocked tiers
        const newExpanded = {};
        (data.hintsHistory || []).forEach((h) => {
          newExpanded[h.tier] = true;
        });
        setExpandedTiers(newExpanded);
      } else {
        throw new Error(data.error || 'Failed to fetch hint session state.');
      }
    } catch (err) {
      console.error('[HintLadder] Fetch state error:', err);
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  }, [problemSlug]);

  useEffect(() => {
    fetchHintState();
  }, [fetchHintState]);

  // 2. Unlock Next Hint Request
  const handleUnlockConfirm = async () => {
    if (!confirmTier || isUnlocking) return;
    const requestedTier = confirmTier.tier;

    try {
      setIsUnlocking(true);
      setError(null);

      const res = await fetch('/api/aura/hints/unlock', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          problemSlug,
          requestedTier,
          language,
          code
        })
      });

      const data = await res.json();

      if (res.status === 409) {
        // Sequential violation handled gracefully
        setError(data.error || `Sequential violation: must unlock Tier ${data.expectedNextTier} first.`);
        setConfirmTier(null);
        return;
      }

      if (!res.ok || !data.success) {
        throw new Error(data.error || data.message || 'Failed to unlock hint.');
      }

      // Update state with newly unlocked hint
      if (data.state) {
        setHintState((prev) => ({
          ...prev,
          ...data.state,
          tiers: prev?.tiers || DEFAULT_TIERS,
          nextTier: data.nextTier
        }));
      } else {
        fetchHintState();
      }

      setExpandedTiers((prev) => ({ ...prev, [requestedTier]: true }));
      setConfirmTier(null);
      onHintUnlocked(data);
    } catch (err) {
      console.error('[HintLadder] Unlock error:', err);
      setError(err.message);
    } finally {
      setIsUnlocking(false);
    }
  };

  // 3. Save Stated Algorithmic Plan
  const handleSavePlan = async () => {
    if (!problemSlug || isSavingPlan) return;
    try {
      setIsSavingPlan(true);
      setPlanMessage(null);
      const res = await fetch('/api/aura/hints/plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          problemSlug,
          statedPlan: statedPlan.trim()
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setPlanMessage('✓ Approach plan saved! Proactive AI will monitor your alignment.');
        setTimeout(() => setPlanMessage(null), 4000);
      } else {
        throw new Error(data.error || 'Failed to save approach plan.');
      }
    } catch (err) {
      console.error('[HintLadder] Save plan error:', err);
      setError(err.message);
    } finally {
      setIsSavingPlan(false);
    }
  };

  const toggleExpand = (tierNum) => {
    setExpandedTiers((prev) => ({ ...prev, [tierNum]: !prev[tierNum] }));
  };

  const tiers = hintState?.tiers || DEFAULT_TIERS;
  const currentTier = hintState?.currentTier || 0;
  const totalPenalty = hintState?.penaltyPoints || 0;

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        backgroundColor: 'var(--bg-secondary)',
        overflowY: 'auto',
        padding: '14px',
        gap: '14px'
      }}
    >
      {/* Header Banner with Progression & Penalty Counter */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          padding: '10px 14px',
          backgroundColor: 'var(--bg-tertiary)',
          borderRadius: 'var(--radius-md)',
          border: '1px solid var(--border-color)',
          flexShrink: 0
        }}
      >
        <div>
          <div style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-primary)' }}>
            Five-Tier Hint Ladder
          </div>
          <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
            {currentTier === 0
              ? 'No hints unlocked yet'
              : `${currentTier} of 5 Tiers Unlocked`}
          </div>
        </div>

        {/* Penalty Badge */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            padding: '4px 10px',
            borderRadius: '20px',
            backgroundColor: totalPenalty > 0 ? 'rgba(239, 68, 68, 0.12)' : 'var(--badge-success-bg)',
            border: `1px solid ${totalPenalty > 0 ? 'var(--badge-error-border)' : 'var(--badge-success-border)'}`,
            fontSize: '0.75rem',
            fontWeight: 700,
            color: totalPenalty > 0 ? 'var(--badge-error-text)' : 'var(--badge-success-text)'
          }}
        >
          <span>{totalPenalty > 0 ? `-${totalPenalty} pts` : '0 penalty'}</span>
        </div>
      </div>

      {/* Error Message */}
      {error && (
        <div
          style={{
            padding: '8px 12px',
            borderRadius: 'var(--radius-sm)',
            backgroundColor: 'var(--badge-error-bg)',
            border: '1px solid var(--badge-error-border)',
            color: 'var(--badge-error-text)',
            fontSize: '0.78rem',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center'
          }}
        >
          <span>{error}</span>
          <button
            onClick={() => setError(null)}
            style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', fontWeight: 700 }}
          >
            ✕
          </button>
        </div>
      )}

      {/* Stated Algorithmic Plan Card */}
      <div
        style={{
          padding: '12px 14px',
          backgroundColor: 'var(--bg-tertiary)',
          borderRadius: 'var(--radius-md)',
          border: '1px solid var(--border-color)',
          display: 'flex',
          flexDirection: 'column',
          gap: '8px'
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <label
            htmlFor="stated-plan-input"
            style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-primary)' }}
          >
            🧠 Your Stated Algorithmic Approach
          </label>
          <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>IIA Monitored</span>
        </div>
        <textarea
          id="stated-plan-input"
          value={statedPlan}
          onChange={(e) => setStatedPlan(e.target.value)}
          placeholder="E.g., I will use a Hash Map to store seen complements in one pass for O(N) time..."
          rows={2}
          style={{
            width: '100%',
            backgroundColor: 'var(--bg-secondary)',
            border: '1px solid var(--border-color)',
            borderRadius: 'var(--radius-sm)',
            padding: '8px 10px',
            color: 'var(--text-primary)',
            fontSize: '0.78rem',
            resize: 'vertical',
            fontFamily: 'inherit'
          }}
        />
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          {planMessage && (
            <span style={{ fontSize: '0.72rem', color: 'var(--badge-success-text)' }}>{planMessage}</span>
          )}
          {!planMessage && <span />}
          <button
            onClick={handleSavePlan}
            disabled={isSavingPlan || !statedPlan.trim()}
            style={{
              padding: '4px 12px',
              fontSize: '0.74rem',
              fontWeight: 600,
              backgroundColor: 'var(--accent-color)',
              color: '#ffffff',
              border: 'none',
              borderRadius: 'var(--radius-sm)',
              cursor: isSavingPlan || !statedPlan.trim() ? 'not-allowed' : 'pointer',
              opacity: isSavingPlan || !statedPlan.trim() ? 0.6 : 1
            }}
          >
            {isSavingPlan ? 'Saving...' : 'Save Approach'}
          </button>
        </div>
      </div>

      {/* Five Hint Cards List */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
        {tiers.map((tier) => {
          const isUnlocked = tier.tier <= currentTier;
          const isAvailable = tier.tier === currentTier + 1;
          const isLocked = tier.tier > currentTier + 1;

          // Find unlocked entry in history
          const hintEntry = (hintState?.hintsHistory || []).find((h) => h.tier === tier.tier);
          const isExpanded = !!expandedTiers[tier.tier];

          return (
            <div
              key={tier.tier}
              style={{
                backgroundColor: isUnlocked
                  ? 'var(--bg-secondary)'
                  : isAvailable
                  ? 'rgba(99, 102, 241, 0.05)'
                  : 'var(--bg-tertiary)',
                borderRadius: 'var(--radius-md)',
                border: isUnlocked
                  ? '1px solid var(--border-color)'
                  : isAvailable
                  ? '1px solid var(--accent-color)'
                  : '1px solid var(--border-color)',
                opacity: isLocked ? 0.65 : 1,
                overflow: 'hidden',
                transition: 'border-color 0.2s ease, box-shadow 0.2s ease'
              }}
            >
              {/* Card Header Bar */}
              <div
                style={{
                  padding: '10px 14px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  cursor: isUnlocked ? 'pointer' : 'default',
                  userSelect: 'none'
                }}
                onClick={() => isUnlocked && toggleExpand(tier.tier)}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  {/* Status Indicator Icon */}
                  <div
                    style={{
                      width: '24px',
                      height: '24px',
                      borderRadius: '50%',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: '0.75rem',
                      fontWeight: 700,
                      backgroundColor: isUnlocked
                        ? 'var(--badge-success-bg)'
                        : isAvailable
                        ? 'var(--accent-light)'
                        : 'rgba(255, 255, 255, 0.05)',
                      color: isUnlocked
                        ? 'var(--badge-success-text)'
                        : isAvailable
                        ? 'var(--accent-color)'
                        : 'var(--text-muted)'
                    }}
                  >
                    {isUnlocked ? '✓' : isAvailable ? tier.tier : '🔒'}
                  </div>

                  <div>
                    <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                      Tier {tier.tier}: {tier.name}
                    </div>
                    <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>
                      Penalty: <strong>-{tier.penalty} pts</strong>
                    </div>
                  </div>
                </div>

                {/* Right Action / Status Badge */}
                <div>
                  {isUnlocked && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <span
                        style={{
                          fontSize: '0.68rem',
                          padding: '2px 6px',
                          borderRadius: '10px',
                          backgroundColor: 'var(--badge-success-bg)',
                          color: 'var(--badge-success-text)',
                          fontWeight: 600
                        }}
                      >
                        Unlocked
                      </span>
                      <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                        {isExpanded ? '▲' : '▼'}
                      </span>
                    </div>
                  )}

                  {isAvailable && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setConfirmTier(tier);
                      }}
                      disabled={isUnlocking}
                      style={{
                        padding: '5px 12px',
                        fontSize: '0.75rem',
                        fontWeight: 700,
                        backgroundColor: 'var(--accent-color)',
                        color: '#ffffff',
                        border: 'none',
                        borderRadius: 'var(--radius-sm)',
                        cursor: 'pointer',
                        boxShadow: 'var(--aura-glow)',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '4px'
                      }}
                    >
                      <span>🔓</span>
                      <span>Unlock (-{tier.penalty} pts)</span>
                    </button>
                  )}

                  {isLocked && (
                    <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontStyle: 'italic' }}>
                      Unlocks after Tier {tier.tier - 1}
                    </span>
                  )}
                </div>
              </div>

              {/* Unlocked Hint Content Body */}
              {isUnlocked && isExpanded && hintEntry && (
                <div
                  style={{
                    padding: '12px 14px',
                    borderTop: '1px solid var(--border-color)',
                    backgroundColor: 'rgba(0, 0, 0, 0.15)',
                    fontSize: '0.82rem',
                    lineHeight: '1.55',
                    color: 'var(--text-primary)'
                  }}
                >
                  <div style={{ whiteSpace: 'pre-wrap' }}>{hintEntry.hintText}</div>
                  {hintEntry.unlockedAt && (
                    <div
                      style={{
                        marginTop: '8px',
                        fontSize: '0.68rem',
                        color: 'var(--text-muted)',
                        display: 'flex',
                        justifyContent: 'space-between'
                      }}
                    >
                      <span>Unlocked at {new Date(hintEntry.unlockedAt).toLocaleTimeString()}</span>
                      <span style={{ color: 'var(--badge-error-text)' }}>
                        Score penalty: -{hintEntry.penaltyApplied || tier.penalty} pts
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Confirmation Modal for Penalized Unlock */}
      {confirmTier && (
        <div
          role="dialog"
          aria-modal="true"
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
            zIndex: 10000,
            padding: '16px'
          }}
        >
          <div
            style={{
              backgroundColor: 'var(--bg-secondary)',
              border: '1px solid var(--border-color)',
              borderRadius: 'var(--radius-lg)',
              maxWidth: '420px',
              width: '100%',
              padding: '20px',
              boxShadow: 'var(--shadow-modal)',
              display: 'flex',
              flexDirection: 'column',
              gap: '14px'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <div
                style={{
                  width: '36px',
                  height: '36px',
                  borderRadius: '50%',
                  backgroundColor: 'rgba(245, 158, 11, 0.15)',
                  border: '1px solid rgba(245, 158, 11, 0.35)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '1.1rem',
                  color: '#f59e0b'
                }}
              >
                ⚠️
              </div>
              <div>
                <h3 style={{ fontSize: '0.98rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                  Unlock Tier {confirmTier.tier}: {confirmTier.name}?
                </h3>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                  Independence Score Penalty Confirmation
                </span>
              </div>
            </div>

            <div
              style={{
                fontSize: '0.82rem',
                color: 'var(--text-secondary)',
                lineHeight: 1.5,
                backgroundColor: 'var(--bg-tertiary)',
                padding: '12px',
                borderRadius: 'var(--radius-sm)',
                border: '1px solid var(--border-color)'
              }}
            >
              Unlocking this hint will apply an authoritative{' '}
              <strong style={{ color: 'var(--badge-error-text)' }}>-{confirmTier.penalty} point deduction</strong> to
              your final Independence Score for <em>{problemSlug}</em>.
              <br />
              <br />
              Are you sure you want to proceed?
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
              <button
                onClick={() => setConfirmTier(null)}
                disabled={isUnlocking}
                style={{
                  padding: '7px 14px',
                  fontSize: '0.8rem',
                  fontWeight: 600,
                  backgroundColor: 'var(--bg-tertiary)',
                  color: 'var(--text-primary)',
                  border: '1px solid var(--border-color)',
                  borderRadius: 'var(--radius-sm)',
                  cursor: 'pointer'
                }}
              >
                Cancel
              </button>
              <button
                onClick={handleUnlockConfirm}
                disabled={isUnlocking}
                style={{
                  padding: '7px 16px',
                  fontSize: '0.8rem',
                  fontWeight: 700,
                  backgroundColor: 'var(--accent-color)',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: 'var(--radius-sm)',
                  cursor: isUnlocking ? 'not-allowed' : 'pointer',
                  opacity: isUnlocking ? 0.7 : 1,
                  boxShadow: 'var(--aura-glow)'
                }}
              >
                {isUnlocking ? 'Unlocking...' : `Confirm Unlock (-${confirmTier.penalty} pts)`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
