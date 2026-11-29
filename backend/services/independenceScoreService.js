/**
 * Independence Score I(S) Service
 * Quantifies how independently a student solved a problem (0 - 100).
 */

class IndependenceScoreService {
  calculate({
    verdict = 'ACCEPTED',
    testsPassed = 0,
    totalTests = 1,
    hintPenaltyPoints = 0,
    hintTierUsed = 0,
    aiTurnsUsed = 0,
    unresolvedCriticalAlerts = 0
  }) {
    const safeTotal = Math.max(1, totalTests || 1);
    const isAccepted = String(verdict).toUpperCase() === 'ACCEPTED';

    const baseScore = isAccepted
      ? 100
      : Math.round((testsPassed / safeTotal) * 60);

    const hintPenalty = Math.min(75, Math.max(0, hintPenaltyPoints || 0));
    const aiTurnPenalty = Math.min(15, Math.max(0, (aiTurnsUsed || 0) * 2.5));
    const alertPenalty = Math.min(10, Math.max(0, (unresolvedCriticalAlerts || 0) * 5));

    const raw = baseScore - hintPenalty - aiTurnPenalty - alertPenalty;
    const independenceScore = Number(Math.max(0, Math.min(100, raw)).toFixed(2));

    let grade = 'AI-Dependent';
    if (independenceScore >= 90) grade = 'Autonomous Master';
    else if (independenceScore >= 75) grade = 'Guided Explorer';
    else if (independenceScore >= 50) grade = 'Scaffolded Learner';

    return {
      independenceScore,
      grade,
      hintTierUsed,
      breakdown: {
        baseScore,
        hintPenalty,
        aiTurnPenalty,
        alertPenalty
      }
    };
  }
}

module.exports = new IndependenceScoreService();
