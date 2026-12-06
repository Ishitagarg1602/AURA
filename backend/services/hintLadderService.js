const { hintSessionRepository } = require('../db/repositories/dbRepositories');
const problemStore = require('../models/ProblemStore');
const aiService = require('./aiService');
const auraCognitiveEngine = require('./auraCognitiveEngine');
const iiaAstEngine = require('./iiaAstEngine');

const HINT_TIERS = [
  { tier: 1, name: 'Problem Reframing & Invariant', penalty: 5 },
  { tier: 2, name: 'Data Structure / Pattern Selection', penalty: 10 },
  { tier: 3, name: 'Algorithmic Blueprint & Edge Cases', penalty: 15 },
  { tier: 4, name: 'Complexity Optimization & Bottleneck', penalty: 20 },
  { tier: 5, name: 'Pseudocode Skeleton & Final Fix', penalty: 25 }
];

class HintLadderService {
  getTierMetadata() {
    return HINT_TIERS;
  }

  async analyzeCodeProgress({ code = '', language = 'JAVA', statedPlan = '', errorMessage = '' } = {}) {
    const trimmed = String(code || '').trim();
    const nonEmptyLines = trimmed
      .split('\n')
      .map(l => l.trim())
      .filter(l => l && !l.startsWith('//') && !l.startsWith('/*') && !l.startsWith('*') && !l.startsWith('import ') && !l.startsWith('#include') && l !== 'using namespace std;');

    const bodyLines = nonEmptyLines.filter(
      l => !/^(public\s+)?class\s+Solution|^(public|private|protected)\s*:?$|^[{}]+$|^return\s+(new\s+int\[\]\{\}|\{\}|0|false|true|null|"");?$/i.test(l)
    );

    let ast = null;
    try {
      ast = await iiaAstEngine.analyze({ code: trimmed, language, statedPlan });
    } catch {
      ast = null;
    }

    // Fallback lightweight heuristic if Tree-sitter WASM is unavailable (e.g. serverless)
    const fallbackLoops = (trimmed.match(/\b(for|while)\s*\(/g) || []).length;
    const fallbackDs = [];
    if (/\b(HashMap|unordered_map|Map)\b/i.test(trimmed)) fallbackDs.push('HashMap');
    if (/\b(HashSet|unordered_set|Set)\b/i.test(trimmed)) fallbackDs.push('HashSet');
    if (/\b(Stack|stack)\b/.test(trimmed)) fallbackDs.push('Stack');
    if (/\b(Queue|PriorityQueue|deque|queue)\b/.test(trimmed)) fallbackDs.push('Queue/Heap');

    const metrics = ast?.astMetrics || {
      maxLoopDepth: fallbackLoops >= 2 ? 2 : fallbackLoops,
      loopCount: fallbackLoops,
      recursionDetected: false,
      dataStructuresDetected: fallbackDs,
      syntaxErrors: [],
      estimatedComplexity: fallbackLoops >= 2 ? 'O(n^2)' : (fallbackLoops === 1 ? 'O(n)' : 'O(1)')
    };
    const mismatches = ast?.mismatches || [];
    const hasCompilerErr = Boolean(errorMessage && String(errorMessage).trim());
    const hasSyntaxErr = (metrics.syntaxErrors || []).length > 0;
    const dsList = metrics.dataStructuresDetected || [];
    const hasOptimalDs = dsList.some(d => /map|set|stack|queue|heap|deque/i.test(d));
    const hasMeaningfulReturn = /\breturn\b/i.test(bodyLines.join('\n'));
    const meaningfulCount = bodyLines.length;

    let recommendedTier = 1;
    let stageLabel = 'Starting Out (Empty / Starter Template)';
    let diagnosis = 'No solution logic written yet. Start by clarifying the core invariant (Tier 1) or choosing a data structure.';

    if (meaningfulCount <= 2 && metrics.loopCount === 0 && !metrics.recursionDetected && dsList.length === 0) {
      recommendedTier = 1;
      stageLabel = 'Starting Out';
      diagnosis = 'You have only the starter signature so far—Tier 1 helps frame what each variable/step means.';
    } else if (!hasCompilerErr && !hasSyntaxErr && meaningfulCount >= 5 && (metrics.loopCount >= 1 || metrics.recursionDetected) && hasMeaningfulReturn && metrics.maxLoopDepth <= 1) {
      recommendedTier = 5;
      stageLabel = `Solution Looks Complete (${metrics.estimatedComplexity})`;
      diagnosis = `Your implementation looks complete (${meaningfulCount} lines${dsList.length ? `, using ${dsList.join(', ')}` : ''}). Run & Submit your code, or unlock Tier 5 only for an edge-case double-check!`;
    } else if (metrics.maxLoopDepth >= 2) {
      recommendedTier = 4;
      stageLabel = `Nested Loop Bottleneck (${metrics.estimatedComplexity})`;
      diagnosis = `Detected nested loops (${metrics.estimatedComplexity})${mismatches.length ? ' and a plan mismatch' : ''}. Jump straight to Tier 4 to eliminate the inner scan bottleneck.`;
    } else if (hasCompilerErr || hasSyntaxErr || (meaningfulCount >= 7 && (metrics.loopCount >= 1 || metrics.recursionDetected))) {
      recommendedTier = hasCompilerErr || hasSyntaxErr ? 5 : (hasOptimalDs ? 3 : 4);
      stageLabel = hasCompilerErr || hasSyntaxErr
        ? 'Stuck on Code / Error Near Finish'
        : 'Mid-Implementation Logic Written';
      diagnosis = hasCompilerErr || hasSyntaxErr
        ? `Syntax or compiler error detected (${metrics.syntaxErrors.length ? `Line ${metrics.syntaxErrors[0].line}` : 'runtime/compile error'}). Use Tier ${recommendedTier} to pinpoint the exact fix.`
        : `You already wrote ${meaningfulCount} lines${dsList.length ? ` using ${dsList.join(', ')}` : ''}. Tier ${recommendedTier} targets the exact next transition or edge case.`;
    } else if (metrics.loopCount >= 1 || metrics.recursionDetected || hasOptimalDs || meaningfulCount >= 4) {
      recommendedTier = 3;
      stageLabel = 'Mid-Code Implementation';
      diagnosis = `You already started implementing (${metrics.loopCount} loop(s)${dsList.length ? `, ${dsList.join(', ')}` : ''}). Skipping basics—Tier 3 focuses on your loop transition and edge cases.`;
    } else {
      recommendedTier = 2;
      stageLabel = 'Early Setup Written';
      diagnosis = 'Initial variables/setup detected. Tier 2 helps select the right data structure before writing the main loop.';
    }

    if (mismatches.length > 0 && recommendedTier < 3) {
      recommendedTier = 3;
    }

    return {
      recommendedTier,
      stageLabel,
      diagnosis,
      estimatedComplexity: metrics.estimatedComplexity || 'O(1)',
      dataStructuresDetected: dsList,
      maxLoopDepth: metrics.maxLoopDepth || 0,
      syntaxErrorCount: (metrics.syntaxErrors || []).length,
      mismatches
    };
  }

  async getState(userId = 'guest_user', problemSlug, adaptiveContext = null) {
    const state = await hintSessionRepository.getOrCreate(userId, problemSlug);
    const unlockedSet = new Set((state.hintsHistory || []).map(h => h.tier));
    let adaptiveAnalysis = null;
    if (adaptiveContext && (adaptiveContext.code !== undefined || adaptiveContext.errorMessage !== undefined)) {
      adaptiveAnalysis = await this.analyzeCodeProgress({
        code: adaptiveContext.code || '',
        language: adaptiveContext.language || 'JAVA',
        statedPlan: state.statedPlan || adaptiveContext.statedPlan || '',
        errorMessage: adaptiveContext.errorMessage || ''
      });
    }

    return {
      ...state,
      unlockedTiers: Array.from(unlockedSet).sort((a, b) => a - b),
      aiHintPenalties: state.aiHintPenalties || 0,
      aiHintCount: state.aiHintCount || 0,
      aiHintEvents: state.aiHintEvents || [],
      adaptiveAnalysis,
      tiers: HINT_TIERS,
      nextTier: adaptiveAnalysis?.recommendedTier || (state.currentTier < 5 ? state.currentTier + 1 : null)
    };
  }

  async setStatedPlan(userId = 'guest_user', problemSlug, statedPlan = '') {
    const state = await hintSessionRepository.getOrCreate(userId, problemSlug);
    state.statedPlan = String(statedPlan || '').trim();
    return hintSessionRepository.saveState(state);
  }

  /**
   * Records a penalty when a user asks for hints via Chat with AI or Voice (Talk with AI).
   */
  async recordAiHintPenalty({ userId = 'guest_user', problemSlug = 'general', source = 'chat', userQuery = '', points = 5 }) {
    if (!problemSlug) problemSlug = 'general';
    const state = await hintSessionRepository.getOrCreate(userId, problemSlug);
    state.aiHintPenalties = (state.aiHintPenalties || 0) + points;
    state.aiHintCount = (state.aiHintCount || 0) + 1;
    state.penaltyPoints = (state.penaltyPoints || 0) + points;
    state.aiHintEvents = [
      {
        source,
        queryPreview: String(userQuery || '').slice(0, 100),
        pointsDeducted: points,
        timestamp: new Date().toISOString()
      },
      ...(state.aiHintEvents || [])
    ].slice(0, 30);

    await hintSessionRepository.saveState(state);
    return {
      penalized: true,
      source,
      pointsDeducted: points,
      aiHintPenalties: state.aiHintPenalties,
      aiHintCount: state.aiHintCount,
      totalPenaltyPoints: state.penaltyPoints
    };
  }

  /**
   * Adaptive hint unlocking:
   * - If `adaptive` is true or non-empty `code` is provided, unlocks ANY requested tier (or the AST-recommended tier)
   *   directly based on where the user is currently stuck in their code.
   * - Supports free re-adaptation (`refresh: true`) when an already-unlocked tier is refreshed for updated code.
   */
  async unlockNextHint({
    userId = 'guest_user',
    problemSlug,
    requestedTier = null,
    language = 'JAVA',
    code = '',
    errorMessage = '',
    adaptive = false,
    refresh = false
  }) {
    if (!problemSlug) {
      throw new Error('problemSlug is required.');
    }

    const state = await hintSessionRepository.getOrCreate(userId, problemSlug);
    const hasCodeContext = Boolean(code && String(code).trim().length > 0);
    const allowAdaptiveJump = Boolean(adaptive || hasCodeContext || refresh);
    const unlockedHistory = state.hintsHistory || [];

    let targetTier = null;
    if (requestedTier !== null && requestedTier !== undefined) {
      targetTier = parseInt(requestedTier, 10);
    } else if (allowAdaptiveJump) {
      const analysis = await this.analyzeCodeProgress({ code, language, statedPlan: state.statedPlan, errorMessage });
      targetTier = analysis.recommendedTier;
    } else {
      targetTier = state.currentTier + 1;
    }

    if (targetTier < 1 || targetTier > 5 || Number.isNaN(targetTier)) {
      throw new Error('Hint tier must be between 1 and 5.');
    }

    const existingEntry = unlockedHistory.find(h => h.tier === targetTier);
    if (existingEntry && !refresh) {
      return {
        success: true,
        alreadyUnlocked: true,
        tier: targetTier,
        hint: existingEntry,
        totalPenaltyPoints: state.penaltyPoints || 0,
        state
      };
    }

    // Preserve strict sequential 409 check ONLY for legacy non-adaptive API callers passing no code/adaptive flag
    const expectedNext = state.currentTier + 1;
    if (!allowAdaptiveJump) {
      if (state.currentTier >= 5) {
        return {
          success: false,
          locked: false,
          alreadyMaxed: true,
          message: 'All 5 hint tiers have already been unlocked for this problem.',
          state
        };
      }
      if (requestedTier !== null && requestedTier !== undefined && targetTier !== expectedNext) {
        return {
          success: false,
          sequentialViolation: true,
          error: `Sequential Hint Ladder violation: you must unlock Tier ${expectedNext} before Tier ${targetTier}.`,
          expectedNextTier: expectedNext,
          state
        };
      }
    }

    const tierMeta = HINT_TIERS.find(t => t.tier === targetTier);
    const problem = problemStore.getProblemBySlug(problemSlug) || {
      title: problemSlug,
      difficulty: 'Medium',
      tags: ['Algorithms']
    };

    const adaptiveAnalysis = await this.analyzeCodeProgress({
      code,
      language,
      statedPlan: state.statedPlan,
      errorMessage
    });

    const hintText = await this._generateTierHint(targetTier, problem, language, code, errorMessage, adaptiveAnalysis);
    const penaltyToCharge = existingEntry && refresh ? 0 : tierMeta.penalty;

    const hintEntry = {
      tier: targetTier,
      tierName: tierMeta.name,
      penaltyApplied: existingEntry ? existingEntry.penaltyApplied : tierMeta.penalty,
      hintText,
      diagnosisAtUnlock: adaptiveAnalysis.diagnosis,
      unlockedAt: new Date().toISOString()
    };

    if (existingEntry && refresh) {
      state.hintsHistory = unlockedHistory.map(h => (h.tier === targetTier ? hintEntry : h));
    } else {
      state.hintsHistory = [...unlockedHistory, hintEntry].sort((a, b) => a.tier - b.tier);
      state.currentTier = Math.max(state.currentTier || 0, targetTier);
      state.maxTierUnlocked = Math.max(state.maxTierUnlocked || 0, targetTier);
      state.penaltyPoints = (state.penaltyPoints || 0) + penaltyToCharge;
    }

    await hintSessionRepository.saveState(state);

    const unlockedSet = new Set(state.hintsHistory.map(h => h.tier));
    return {
      success: true,
      tier: targetTier,
      tierName: tierMeta.name,
      penaltyApplied: penaltyToCharge,
      totalPenaltyPoints: state.penaltyPoints,
      hintText,
      adaptiveAnalysis,
      nextTier: adaptiveAnalysis.recommendedTier,
      unlockedTiers: Array.from(unlockedSet).sort((a, b) => a - b),
      state
    };
  }

  async resetHints(userId = 'guest_user', problemSlug) {
    return hintSessionRepository.resetState(userId, problemSlug);
  }

  async _generateTierHint(tier, problem, language, code, errorMessage = '', adaptiveAnalysis = null) {
    const title = problem.title || 'this problem';
    const tags = Array.isArray(problem.tags) && problem.tags.length > 0 ? problem.tags.join(', ') : 'Core DSA';
    const tierMeta = HINT_TIERS.find(t => t.tier === tier);
    const diagText = adaptiveAnalysis
      ? `Stage: ${adaptiveAnalysis.stageLabel}. AST Complexity: ${adaptiveAnalysis.estimatedComplexity}. DS Detected: [${adaptiveAnalysis.dataStructuresDetected.join(', ') || 'None'}]. Diagnosis: ${adaptiveAnalysis.diagnosis}`
      : '';

    const geminiKey = aiService.getGeminiKey();
    if (geminiKey) {
      try {
        const res = await auraCognitiveEngine.callGemini({
          apiKey: geminiKey,
          systemPrompt:
            `You are AURA's Adaptive 5-Tier Hint Ladder (${tierMeta.name}, Tier ${tier}) for "${title}" in ${language}. ` +
            `Analyze what the user has ALREADY written in the editor, tell them specifically what looks right, WHERE their code is currently wrong/incomplete/stuck, and give ONLY the exact next actionable hint (2-3 crisp sentences, NO full code dump).`,
          userPrompt:
            `Problem: ${title} (${tags})\n` +
            (diagText ? `AST Diagnosis: ${diagText}\n` : '') +
            (errorMessage ? `Compiler/Runtime Error: ${errorMessage.slice(0, 500)}\n` : '') +
            `Current Editor Code (${language}):\n${(code || '// Empty starter').slice(0, 1800)}`
        });
        if (res && res.text) return res.text.trim();
      } catch {
        // Fallback to adaptive deterministic hint below
      }
    }

    const dsNote = adaptiveAnalysis?.dataStructuresDetected?.length
      ? `You're already using ${adaptiveAnalysis.dataStructuresDetected.join(', ')}. `
      : '';
    const errNote = errorMessage
      ? `Address the compiler/runtime issue first (${String(errorMessage).split('\n')[0].slice(0, 120)}). `
      : '';

    switch (tier) {
      case 1:
        return `Tier 1 — Reframing (${title}): Restate what each element or state represents. What invariant must hold at each step?`;
      case 2:
        return `Tier 2 — Data Structure (${tags}): ${dsNote}Pick a structure supporting fast lookup or ordering without extra array scans.`;
      case 3:
        return `Tier 3 — Next Step & Edge Cases: ${errNote}${dsNote}Check your loop boundary, transition update, and empty/duplicate cases in ${language}.`;
      case 4:
        return `Tier 4 — Bottleneck Optimization (${adaptiveAnalysis?.estimatedComplexity || 'Complexity'}): ${adaptiveAnalysis?.maxLoopDepth >= 2 ? 'Your nested loop causes quadratic overhead—replace the inner scan with an O(1) lookup or two pointers.' : 'Eliminate repeated scans or unnecessary allocations inside your loop.'}`;
      case 5:
        return `Tier 5 — Targeted Fix & Skeleton: ${errNote}1) Validate base/boundary guard, 2) Update your state BEFORE/AFTER checking the target condition inside the loop, 3) Verify the exact return type required.`;
      default:
        return `Focus on the next transition in **${title}**.`;
    }
  }
}

module.exports = new HintLadderService();
