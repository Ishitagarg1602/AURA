const { hintSessionRepository } = require('../db/repositories/dbRepositories');
const problemStore = require('../models/ProblemStore');
const aiService = require('./aiService');
const auraCognitiveEngine = require('./auraCognitiveEngine');

const HINT_TIERS = [
  { tier: 1, name: 'Problem Reframing & Invariant', penalty: 5 },
  { tier: 2, name: 'Data Structure / Pattern Selection', penalty: 10 },
  { tier: 3, name: 'Algorithmic Blueprint & Edge Cases', penalty: 15 },
  { tier: 4, name: 'Complexity Optimization & Bottleneck', penalty: 20 },
  { tier: 5, name: 'Pseudocode Skeleton', penalty: 25 }
];

class HintLadderService {
  getTierMetadata() {
    return HINT_TIERS;
  }

  async getState(userId = 'guest_user', problemSlug) {
    const state = await hintSessionRepository.getOrCreate(userId, problemSlug);
    return {
      ...state,
      tiers: HINT_TIERS,
      nextTier: state.currentTier < 5 ? state.currentTier + 1 : null
    };
  }

  async setStatedPlan(userId = 'guest_user', problemSlug, statedPlan = '') {
    const state = await hintSessionRepository.getOrCreate(userId, problemSlug);
    state.statedPlan = String(statedPlan || '').trim();
    return hintSessionRepository.saveState(state);
  }

  /**
   * Sequential hint unlocking state machine.
   * Enforces strict 1 -> 2 -> 3 -> 4 -> 5 progression unless requestedTier matches currentTier + 1.
   */
  async unlockNextHint({ userId = 'guest_user', problemSlug, requestedTier = null, language = 'JAVA', code = '' }) {
    if (!problemSlug) {
      throw new Error('problemSlug is required.');
    }

    const state = await hintSessionRepository.getOrCreate(userId, problemSlug);
    const expectedNext = state.currentTier + 1;

    if (state.currentTier >= 5) {
      return {
        success: false,
        locked: false,
        alreadyMaxed: true,
        message: 'All 5 hint tiers have already been unlocked for this problem.',
        state
      };
    }

    if (requestedTier !== null && requestedTier !== undefined) {
      const parsed = parseInt(requestedTier, 10);
      if (parsed <= state.currentTier) {
        const existing = (state.hintsHistory || []).find(h => h.tier === parsed);
        return {
          success: true,
          alreadyUnlocked: true,
          tier: parsed,
          hint: existing || null,
          state
        };
      }
      if (parsed !== expectedNext) {
        return {
          success: false,
          sequentialViolation: true,
          error: `Sequential Hint Ladder violation: you must unlock Tier ${expectedNext} before Tier ${parsed}.`,
          expectedNextTier: expectedNext,
          state
        };
      }
    }

    const tierMeta = HINT_TIERS.find(t => t.tier === expectedNext);
    const problem = problemStore.getProblemBySlug(problemSlug) || {
      title: problemSlug,
      difficulty: 'Medium',
      tags: ['Algorithms']
    };

    const hintText = await this._generateTierHint(expectedNext, problem, language, code);

    const hintEntry = {
      tier: expectedNext,
      tierName: tierMeta.name,
      penaltyApplied: tierMeta.penalty,
      hintText,
      unlockedAt: new Date().toISOString()
    };

    state.currentTier = expectedNext;
    state.maxTierUnlocked = Math.max(state.maxTierUnlocked, expectedNext);
    state.penaltyPoints = (state.penaltyPoints || 0) + tierMeta.penalty;
    state.hintsHistory = [...(state.hintsHistory || []), hintEntry];

    await hintSessionRepository.saveState(state);

    return {
      success: true,
      tier: expectedNext,
      tierName: tierMeta.name,
      penaltyApplied: tierMeta.penalty,
      totalPenaltyPoints: state.penaltyPoints,
      hintText,
      nextTier: expectedNext < 5 ? expectedNext + 1 : null,
      state
    };
  }

  async resetHints(userId = 'guest_user', problemSlug) {
    return hintSessionRepository.resetState(userId, problemSlug);
  }

  async _generateTierHint(tier, problem, language, code) {
    const title = problem.title || 'this problem';
    const tags = Array.isArray(problem.tags) && problem.tags.length > 0 ? problem.tags.join(', ') : 'Core DSA';
    const tierMeta = HINT_TIERS.find(t => t.tier === tier);

    const geminiKey = aiService.getGeminiKey();
    if (geminiKey) {
      try {
        const res = await auraCognitiveEngine.callGemini({
          apiKey: geminiKey,
          systemPrompt: `You are AURA's Progressive 5-Tier Hint Ladder. Generate ONLY Tier ${tier} (${tierMeta.name}) for "${title}" in ${language}. Keep it to 2-3 crisp sentences. Do NOT give full code.`,
          userPrompt: `Problem: ${title}\nTags: ${tags}\nUser Code:\n${(code || '').slice(0, 1200)}`
        });
        if (res && res.text) return res.text.trim();
      } catch {
        // Fallback to deterministic hint below
      }
    }

    switch (tier) {
      case 1:
        return `**Tier 1 — Reframing (${title}):** Restate what each element or state represents. What invariant must remain true after processing each step?`;
      case 2:
        return `**Tier 2 — Data Structure (${tags}):** Consider which structure fits the access pattern here (e.g., HashMap/HashSet, Stack, Queue, Heap, or Two Pointers) without extra scans.`;
      case 3:
        return `**Tier 3 — Algorithmic Blueprint:** Separate your logic into: (1) Base/empty input guard, (2) Core loop or recursive transition, (3) Edge-case handling in **${language}**.`;
      case 4:
        return `**Tier 4 — Complexity Bottleneck:** Check whether any inner loop or repeated recomputation can be eliminated using a state table, pointer, or monotonic structure.`;
      case 5:
        return `**Tier 5 — Pseudocode Skeleton:**\n1. Handle base/empty cases.\n2. Initialize your chosen data structure or pointers.\n3. Iterate/recurse updating state while checking invalid transitions.\n4. Return the final aggregated result.`;
      default:
        return `Focus on breaking **${title}** into smaller subproblems.`;
    }
  }
}

module.exports = new HintLadderService();
