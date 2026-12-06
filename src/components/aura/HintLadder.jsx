import React, { useState, useEffect, useCallback } from 'react';
import { getRealtimeHttpBase } from '../../utils/realtimeConfig';

const DEFAULT_TIERS = [
  { tier: 1, name: 'Problem Reframing & Invariant', penalty: 5 },
  { tier: 2, name: 'Data Structure / Pattern Selection', penalty: 10 },
  { tier: 3, name: 'Algorithmic Blueprint & Edge Cases', penalty: 15 },
  { tier: 4, name: 'Complexity Optimization & Bottleneck', penalty: 20 },
  { tier: 5, name: 'Pseudocode Skeleton & Final Fix', penalty: 25 }
];

export default function HintLadder({
  problemSlug,
  language = 'JAVA',
  code = '',
  errorMessage = '',
  userId = 'guest_user',
  penaltySyncKey = 0,
  onHintUnlocked = () => {}
}) {
  const [hintState, setHintState] = useState(null);
  const [adaptiveAnalysis, setAdaptiveAnalysis] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isUnlocking, setIsUnlocking] = useState(false);
  const [refreshingTier, setRefreshingTier] = useState(null);
  const [error, setError] = useState(null);
  const [confirmTier, setConfirmTier] = useState(null);

  const [statedPlan, setStatedPlan] = useState('');
  const [isSavingPlan, setIsSavingPlan] = useState(false);
  const [planMessage, setPlanMessage] = useState(null);
  const [expandedTiers, setExpandedTiers] = useState({});

  const fetchAdaptiveHintState = useCallback(async ({ showSpinner = false } = {}) => {
    if (!problemSlug) return;
    try {
      if (showSpinner) setIsLoading(true);
      setError(null);
      const res = await fetch(`${getRealtimeHttpBase()}/api/aura/hints/adaptive-state`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: userId || 'guest_user',
          problemSlug,
          language,
          code,
          errorMessage,
          statedPlan
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setHintState(data);
        if (data.adaptiveAnalysis) setAdaptiveAnalysis(data.adaptiveAnalysis);
        if (data.statedPlan && !statedPlan) setStatedPlan(data.statedPlan);
        setExpandedTiers((prev) => {
          const next = { ...prev };
          (data.hintsHistory || []).forEach((h) => { next[h.tier] = true; });
          return next;
        });
      } else {
        throw new Error(data.error || 'Failed to fetch adaptive hint state.');
      }
    } catch (err) {
      console.error('[HintLadder] Fetch adaptive state error:', err);
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  }, [problemSlug, language, code, errorMessage, userId]);

  useEffect(() => {
    fetchAdaptiveHintState({ showSpinner: !hintState });
  }, [problemSlug, userId, penaltySyncKey]);

  // Live re-evaluation when user edits code, language, or encounters a compiler error
  useEffect(() => {
    if (!problemSlug) return;
    const timer = setTimeout(() => {
      fetchAdaptiveHintState({ showSpinner: false });
    }, 650);
    return () => clearTimeout(timer);
  }, [code, language, errorMessage]);

  const handleUnlockConfirm = async (tierOverride = null, isRefresh = false) => {
    const targetTier = tierOverride || confirmTier?.tier;
    if (!targetTier || isUnlocking) return;

    try {
      setIsUnlocking(true);
      if (isRefresh) setRefreshingTier(targetTier);
      setError(null);

      const res = await fetch(`${getRealtimeHttpBase()}/api/aura/hints/unlock`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: userId || 'guest_user',
          problemSlug,
          requestedTier: targetTier,
          language,
          code,
          errorMessage,
          adaptive: true,
          refresh: isRefresh
        })
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || data.message || 'Failed to unlock hint.');
      }

      if (data.adaptiveAnalysis) setAdaptiveAnalysis(data.adaptiveAnalysis);
      if (data.state) {
        setHintState((prev) => ({
          ...prev,
          ...data.state,
          unlockedTiers: data.unlockedTiers || prev?.unlockedTiers || [],
          tiers: prev?.tiers || DEFAULT_TIERS,
          nextTier: data.nextTier
        }));
      } else {
        fetchAdaptiveHintState();
      }

      setExpandedTiers((prev) => ({ ...prev, [targetTier]: true }));
      setConfirmTier(null);
      onHintUnlocked(data);
    } catch (err) {
      console.error('[HintLadder] Unlock error:', err);
      setError(err.message);
    } finally {
      setIsUnlocking(false);
      setRefreshingTier(null);
    }
  };

  const handleSavePlan = async () => {
    if (!problemSlug || isSavingPlan) return;
    try {
      setIsSavingPlan(true);
      setPlanMessage(null);
      const res = await fetch(`${getRealtimeHttpBase()}/api/aura/hints/plan`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: userId || 'guest_user',
          problemSlug,
          statedPlan: statedPlan.trim()
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setPlanMessage('Approach plan saved. Adaptive hints & IIA will align to it.');
        setTimeout(() => setPlanMessage(null), 4000);
        fetchAdaptiveHintState();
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
  const unlockedList = hintState?.unlockedTiers || (hintState?.hintsHistory || []).map(h => h.tier);
  const recommendedTierNum = adaptiveAnalysis?.recommendedTier || 1;
  const recommendedTierObj = tiers.find(t => t.tier === recommendedTierNum) || tiers[0];
  const totalPenalty = hintState?.penaltyPoints || 0;
  const aiHintPenalties = hintState?.aiHintPenalties || 0;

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
            Adaptive Hint Ladder
          </div>
          <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
            {unlockedList.length === 0
              ? `Recommended for your code: Tier ${recommendedTierNum}`
              : `${unlockedList.length} of 5 Tiers Unlocked`}
            {aiHintPenalties > 0 ? ` • Includes -${aiHintPenalties} pts AI Chat/Voice hints` : ''}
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
            backgroundColor: totalPenalty > 0 ? 'var(--badge-error-bg)' : 'var(--badge-success-bg)',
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
            Your Stated Algorithmic Approach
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

      {/* Live Adaptive Code Diagnosis Banner */}
      {adaptiveAnalysis && (
        <div
          style={{
            padding: '10px 12px',
            borderRadius: 'var(--radius-md)',
            backgroundColor: 'var(--accent-light)',
            border: '1px solid var(--accent-color)',
            display: 'flex',
            flexDirection: 'column',
            gap: '6px'
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--accent-color)' }}>
              ⚡ Live Code Stage: {adaptiveAnalysis.stageLabel}
            </span>
            <span style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>
              {adaptiveAnalysis.estimatedComplexity}
              {adaptiveAnalysis.dataStructuresDetected?.length ? ` • ${adaptiveAnalysis.dataStructuresDetected.join(', ')}` : ''}
            </span>
          </div>
          <div style={{ fontSize: '0.76rem', color: 'var(--text-primary)', lineHeight: 1.4 }}>
            {adaptiveAnalysis.diagnosis}
          </div>
          {!unlockedList.includes(recommendedTierNum) && (
            <div>
              <button
                type="button"
                onClick={() => setConfirmTier(recommendedTierObj)}
                style={{
                  marginTop: '2px',
                  padding: '5px 11px',
                  fontSize: '0.74rem',
                  fontWeight: 700,
                  backgroundColor: 'var(--accent-color)',
                  color: '#fff',
                  border: 'none',
                  borderRadius: 'var(--radius-sm)',
                  cursor: 'pointer'
                }}
              >
                Unlock Stuck-Point Hint (Tier {recommendedTierNum} • -{recommendedTierObj.penalty} pts)
              </button>
            </div>
          )}
        </div>
      )}

      {/* Five Adaptive Hint Cards List */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
        {tiers.map((tier) => {
          const hintEntry = (hintState?.hintsHistory || []).find((h) => h.tier === tier.tier);
          const isUnlocked = Boolean(hintEntry) || unlockedList.includes(tier.tier);
          const isRecommended = !isUnlocked && tier.tier === recommendedTierNum;
          const isEarlierCovered = !isUnlocked && tier.tier < recommendedTierNum;
          const isExpanded = !!expandedTiers[tier.tier];

          return (
            <div
              key={tier.tier}
              style={{
                backgroundColor: isUnlocked
                  ? 'var(--bg-secondary)'
                  : isRecommended
                  ? 'var(--accent-light)'
                  : 'var(--bg-tertiary)',
                borderRadius: 'var(--radius-md)',
                border: isUnlocked
                  ? '1px solid var(--border-color)'
                  : isRecommended
                  ? '1px solid var(--accent-color)'
                  : '1px solid var(--border-color)',
                opacity: isEarlierCovered ? 0.85 : 1,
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
                        : isRecommended
                        ? 'var(--accent-light)'
                        : 'var(--bg-secondary)',
                      border: `1px solid ${
                        isUnlocked
                          ? 'var(--badge-success-border)'
                          : isRecommended
                          ? 'var(--accent-color)'
                          : 'var(--border-color)'
                      }`,
                      color: isUnlocked
                        ? 'var(--badge-success-text)'
                        : isRecommended
                        ? 'var(--accent-color)'
                        : 'var(--text-muted)'
                    }}
                  >
                    {tier.tier}
                  </div>

                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                      <span style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                        Tier {tier.tier}: {tier.name}
                      </span>
                      {isRecommended && (
                        <span style={{ fontSize: '0.65rem', padding: '1px 6px', borderRadius: '10px', backgroundColor: 'var(--accent-color)', color: '#fff', fontWeight: 700 }}>
                          Recommended
                        </span>
                      )}
                      {isEarlierCovered && (
                        <span style={{ fontSize: '0.65rem', padding: '1px 6px', borderRadius: '10px', backgroundColor: 'var(--bg-secondary)', color: 'var(--text-muted)', border: '1px solid var(--border-color)' }}>
                          Covered in code
                        </span>
                      )}
                    </div>
                    <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>
                      Penalty: <strong>-{tier.penalty} pts</strong>
                    </div>
                  </div>
                </div>

                {/* Right Action / Status Badge — Any tier can be unlocked directly */}
                <div>
                  {isUnlocked ? (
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
                  ) : (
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
                        backgroundColor: isRecommended ? 'var(--accent-color)' : 'var(--bg-secondary)',
                        color: isRecommended ? '#ffffff' : 'var(--text-primary)',
                        border: isRecommended ? 'none' : '1px solid var(--border-color)',
                        borderRadius: 'var(--radius-sm)',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center'
                      }}
                    >
                      <span>Unlock (-{tier.penalty} pts)</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Unlocked Hint Content Body */}
              {isUnlocked && isExpanded && hintEntry && (
                <div
                  style={{
                    padding: '12px 14px',
                    borderTop: '1px solid var(--border-color)',
                    backgroundColor: 'var(--bg-primary)',
                    fontSize: '0.82rem',
                    lineHeight: '1.55',
                    color: 'var(--text-primary)'
                  }}
                >
                  <div style={{ whiteSpace: 'pre-wrap' }}>{hintEntry.hintText}</div>
                  <div
                    style={{
                      marginTop: '10px',
                      fontSize: '0.68rem',
                      color: 'var(--text-muted)',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: '8px'
                    }}
                  >
                    <span>
                      {hintEntry.unlockedAt ? `Adapted at ${new Date(hintEntry.unlockedAt).toLocaleTimeString()}` : ''} •{' '}
                      <span style={{ color: 'var(--badge-error-text)' }}>
                        -{hintEntry.penaltyApplied || tier.penalty} pts
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => handleUnlockConfirm(tier.tier, true)}
                      disabled={isUnlocking}
                      style={{
                        padding: '3px 9px',
                        fontSize: '0.7rem',
                        fontWeight: 600,
                        backgroundColor: 'var(--bg-tertiary)',
                        color: 'var(--accent-color)',
                        border: '1px solid var(--border-color)',
                        borderRadius: '4px',
                        cursor: isUnlocking ? 'not-allowed' : 'pointer'
                      }}
                    >
                      {refreshingTier === tier.tier ? 'Adapting...' : '↻ Re-adapt to Current Code (Free)'}
                    </button>
                  </div>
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
            <div>
              <h3 style={{ fontSize: '0.98rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                Unlock Tier {confirmTier.tier}: {confirmTier.name}?
              </h3>
              <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                Independence Score Penalty Confirmation
              </span>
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
                onClick={() => handleUnlockConfirm(null, false)}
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
                  opacity: isUnlocking ? 0.7 : 1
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
