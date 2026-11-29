const iiaAstEngine = require('./iiaAstEngine');
const { alertRepository, hintSessionRepository } = require('../db/repositories/dbRepositories');
const { getSocketIO } = require('../sockets/socketServer');

class ProactiveAlertsService {
  constructor() {
    this.debounceTimers = new Map();
  }

  /**
   * Debounced background snapshot evaluator: waits `debounceMs` after the latest keystroke
   * before running AST + heuristic checks and emitting real-time Socket.io alerts.
   */
  scheduleSnapshotEvaluation({ userId = 'guest_user', problemSlug, language = 'JAVA', code = '', statedPlan = '', debounceMs = 1200 }) {
    const key = `${userId}:${problemSlug || 'default'}`;
    if (this.debounceTimers.has(key)) {
      clearTimeout(this.debounceTimers.get(key));
    }

    return new Promise((resolve) => {
      const timer = setTimeout(async () => {
        this.debounceTimers.delete(key);
        try {
          const result = await this.evaluateSnapshot({ userId, problemSlug, language, code, statedPlan });
          resolve(result);
        } catch (err) {
          resolve({ success: false, error: err.message, alerts: [] });
        }
      }, debounceMs);

      this.debounceTimers.set(key, timer);
    });
  }

  /**
   * Immediate snapshot evaluator (used by REST endpoint and debounced worker).
   */
  async evaluateSnapshot({ userId = 'guest_user', problemSlug = 'general', language = 'JAVA', code = '', statedPlan = '' }) {
    let activePlan = statedPlan;
    if (!activePlan) {
      const hintState = await hintSessionRepository.getOrCreate(userId, problemSlug);
      activePlan = hintState.statedPlan || '';
    }

    const iia = await iiaAstEngine.analyze({ code, language, statedPlan: activePlan });
    const alerts = [];

    // 1. AST Syntax errors
    if (iia.astMetrics.syntaxErrors.length > 0) {
      const firstErr = iia.astMetrics.syntaxErrors[0];
      alerts.push({
        alertType: 'SYNTAX_WARNING',
        severity: 'warning',
        lineNumber: firstErr.line,
        message: `Possible syntax issue near line ${firstErr.line} (${firstErr.type}). Check missing semicolons or braces.`
      });
    }

    // 2. Infinite loop heuristic
    const infiniteLoopMatch = code.match(/while\s*\(\s*(true|1)\s*\)/);
    if (infiniteLoopMatch && !/\b(break|return)\b/.test(code)) {
      const lineNum = code.substring(0, infiniteLoopMatch.index).split('\n').length;
      alerts.push({
        alertType: 'INFINITE_LOOP_RISK',
        severity: 'high',
        lineNumber: lineNum,
        message: `Detected \`while (${infiniteLoopMatch[1]})\` on line ${lineNum} without a visible \`break\` or \`return\` guard.`
      });
    }

    // 3. IIA mismatches
    for (const m of iia.mismatches) {
      alerts.push({
        alertType: m.type,
        severity: m.severity,
        lineNumber: m.lineNumber || 1,
        message: m.message
      });
    }

    const savedAlerts = [];
    for (const a of alerts) {
      const saved = await alertRepository.saveAlert({
        userId,
        problemSlug,
        language: iia.language,
        alertType: a.alertType,
        severity: a.severity,
        message: a.message,
        lineNumber: a.lineNumber,
        iiaAlignmentScore: iia.alignmentScore
      });
      savedAlerts.push(saved);
    }

    // Emit proactive alerts over Socket.io if server is active
    const io = getSocketIO();
    if (io && savedAlerts.length > 0) {
      io.to(`user:${userId}`).emit('ai:proactive-alert', {
        problemSlug,
        alignmentScore: iia.alignmentScore,
        alerts: savedAlerts
      });
    }

    return {
      success: true,
      problemSlug,
      language: iia.language,
      alignmentScore: iia.alignmentScore,
      aligned: iia.aligned,
      astMetrics: iia.astMetrics,
      alerts: savedAlerts
    };
  }
}

module.exports = new ProactiveAlertsService();
