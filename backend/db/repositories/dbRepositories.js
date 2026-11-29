const crypto = require('crypto');
const db = require('../pool');
const redisClient = require('../../cache/redisClient');
const userStore = require('../../models/UserStore');
const problemStore = require('../../models/ProblemStore');
const submissionStore = require('../../models/SubmissionStore');

// In-memory fallbacks for tables not already in models/
const inMemoryHighlights = new Map();
const inMemoryHintSessions = new Map();
const inMemoryAlerts = new Map();

class UserRepository {
  async createUser({ email, password, fullName, avatar }) {
    const user = userStore.createUser({ email, password, fullName, avatar });
    if (await db.checkConnection()) {
      await db.query(
        `INSERT INTO users (user_id, email, password_hash, full_name, avatar_url)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (email) DO NOTHING`,
        [user.userId, user.email, userStore._hashPassword(password), user.fullName, user.avatar]
      );
    }
    return user;
  }

  async findById(userId) {
    const cached = await redisClient.getJSON(`user:${userId}`);
    if (cached) return cached;

    if (await db.checkConnection()) {
      const res = await db.query(
        `SELECT user_id AS "userId", email, full_name AS "fullName", avatar_url AS avatar,
                role, independence_avg AS "independenceAvg", total_score AS "totalScore", created_at AS "createdAt"
         FROM users WHERE user_id = $1`,
        [userId]
      );
      if (res.rows[0]) {
        await redisClient.setJSON(`user:${userId}`, res.rows[0], 120);
        return res.rows[0];
      }
    }
    return userStore.findById(userId);
  }

  async findByEmail(email) {
    if (await db.checkConnection()) {
      const res = await db.query(
        `SELECT user_id AS "userId", email, password_hash AS "passwordHash", full_name AS "fullName",
                avatar_url AS avatar, role, independence_avg AS "independenceAvg", total_score AS "totalScore", created_at AS "createdAt"
         FROM users WHERE email = $1`,
        [email.trim().toLowerCase()]
      );
      if (res.rows[0]) return res.rows[0];
    }
    return userStore.findByEmail(email);
  }

  async updateUserScore(userId, deltaScore, latestIndependenceScore) {
    await redisClient.del(`user:${userId}`);
    if (await db.checkConnection()) {
      await db.query(
        `UPDATE users
         SET total_score = total_score + $2,
             independence_avg = ROUND(((independence_avg + $3) / 2.0)::numeric, 2),
             updated_at = NOW()
         WHERE user_id = $1`,
        [userId, deltaScore, latestIndependenceScore]
      );
    }
    return true;
  }
}

class ProblemRepository {
  async getAllProblems() {
    const cached = await redisClient.getJSON('problems:all');
    if (cached) return cached;

    if (await db.checkConnection()) {
      const res = await db.query(
        `SELECT problem_id AS "problemId", slug, title, difficulty, category_tags AS tags,
                time_limit_ms AS "timeLimitMs", memory_limit_kb AS "memoryLimitKb"
         FROM problems ORDER BY title ASC`
      );
      if (res.rows.length > 0) {
        await redisClient.setJSON('problems:all', res.rows, 300);
        return res.rows;
      }
    }
    const list = problemStore.getAllProblems();
    await redisClient.setJSON('problems:all', list, 120);
    return list;
  }

  async getProblemBySlug(slug) {
    const cached = await redisClient.getJSON(`problem:${slug}`);
    if (cached) return cached;

    if (await db.checkConnection()) {
      const res = await db.query(
        `SELECT problem_id AS "problemId", slug, title, difficulty, category_tags AS tags,
                description, constraints_text AS constraints, input_format AS "inputFormat",
                output_format AS "outputFormat", starter_code AS "starterCode",
                time_limit_ms AS "timeLimitMs", memory_limit_kb AS "memoryLimitKb"
         FROM problems WHERE slug = $1`,
        [slug]
      );
      if (res.rows[0]) {
        const tcRes = await db.query(
          `SELECT test_case_index AS "testCaseIndex", input_data AS input,
                  expected_output AS "expectedOutput", is_sample AS "isSample"
           FROM test_cases WHERE problem_id = $1 ORDER BY test_case_index ASC`,
          [res.rows[0].problemId]
        );
        const problem = {
          ...res.rows[0],
          sampleTestCases: tcRes.rows.filter(t => t.isSample),
          hiddenTestCases: tcRes.rows.filter(t => !t.isSample)
        };
        await redisClient.setJSON(`problem:${slug}`, problem, 300);
        return problem;
      }
    }

    const problem = problemStore.getProblemBySlug(slug);
    if (problem) {
      await redisClient.setJSON(`problem:${slug}`, problem, 120);
    }
    return problem;
  }
}

class SubmissionRepository {
  async saveSubmission(payload) {
    const record = submissionStore.saveSubmission({
      ...payload,
      independenceScore: payload.independenceScore,
      hintTierUsed: payload.hintTierUsed
    });
    record.independenceScore = payload.independenceScore !== undefined ? payload.independenceScore : 100;
    record.hintTierUsed = payload.hintTierUsed || 0;

    if (await db.checkConnection()) {
      await db.query(
        `INSERT INTO submissions (
           submission_id, user_id, problem_id, problem_slug, language, code, verdict,
           tests_passed, total_tests, execution_time_ms, memory_used_kb, compiler_output,
           independence_score, hint_tier_used
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`,
        [
          record.submissionId,
          record.userId,
          record.problemId,
          record.problemSlug,
          record.language,
          record.code,
          record.verdict,
          record.testsPassed,
          record.totalTests,
          record.executionTimeMs,
          record.memoryUsedKb,
          record.compilerOutput,
          record.independenceScore,
          record.hintTierUsed
        ]
      );
    }
    await redisClient.del(`submissions:${record.problemSlug}`);
    return record;
  }

  async getSubmissionsByProblem(slugOrId) {
    if (await db.checkConnection()) {
      const res = await db.query(
        `SELECT submission_id AS "submissionId", user_id AS "userId", problem_id AS "problemId",
                problem_slug AS "problemSlug", language, code, verdict,
                tests_passed AS "testsPassed", total_tests AS "totalTests",
                execution_time_ms AS "executionTimeMs", memory_used_kb AS "memoryUsedKb",
                compiler_output AS "compilerOutput", independence_score AS "independenceScore",
                hint_tier_used AS "hintTierUsed", created_at AS "createdAt"
         FROM submissions WHERE problem_slug = $1 OR problem_id = $1
         ORDER BY created_at DESC LIMIT 50`,
        [slugOrId]
      );
      if (res.rows.length > 0) return res.rows;
    }
    return submissionStore.getSubmissionsByProblem(slugOrId);
  }
}

class HighlightRepository {
  async saveHighlight({ sessionId, userId, problemSlug, lineStart = 1, lineEnd = 1, color = 'yellow', selectedText, note = '' }) {
    const highlightId = `hl_${crypto.randomBytes(5).toString('hex')}`;
    const record = {
      highlightId,
      sessionId,
      userId,
      problemSlug,
      lineStart,
      lineEnd,
      color,
      selectedText,
      note,
      createdAt: new Date().toISOString()
    };

    if (await db.checkConnection()) {
      await db.query(
        `INSERT INTO highlights (highlight_id, session_id, user_id, problem_slug, line_start, line_end, color, selected_text, note)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
        [highlightId, sessionId, userId, problemSlug, lineStart, lineEnd, color, selectedText, note]
      );
    }
    const list = inMemoryHighlights.get(sessionId) || [];
    list.push(record);
    inMemoryHighlights.set(sessionId, list);
    return record;
  }

  async getHighlightsBySession(sessionId) {
    if (await db.checkConnection()) {
      const res = await db.query(
        `SELECT highlight_id AS "highlightId", session_id AS "sessionId", user_id AS "userId",
                problem_slug AS "problemSlug", line_start AS "lineStart", line_end AS "lineEnd",
                color, selected_text AS "selectedText", note, created_at AS "createdAt"
         FROM highlights WHERE session_id = $1 ORDER BY created_at ASC`,
        [sessionId]
      );
      return res.rows;
    }
    return inMemoryHighlights.get(sessionId) || [];
  }
}

class HintSessionRepository {
  async getOrCreate(userId, problemSlug) {
    const key = `${userId}:${problemSlug}`;
    if (await db.checkConnection()) {
      const res = await db.query(
        `SELECT hint_session_id AS "hintSessionId", user_id AS "userId", problem_slug AS "problemSlug",
                current_tier AS "currentTier", max_tier_unlocked AS "maxTierUnlocked",
                penalty_points AS "penaltyPoints", hints_history AS "hintsHistory",
                stated_plan AS "statedPlan", updated_at AS "updatedAt"
         FROM ai_hint_sessions WHERE user_id = $1 AND problem_slug = $2`,
        [userId, problemSlug]
      );
      if (res.rows[0]) return res.rows[0];

      const hintSessionId = `hint_${crypto.randomBytes(5).toString('hex')}`;
      await db.query(
        `INSERT INTO ai_hint_sessions (hint_session_id, user_id, problem_slug)
         VALUES ($1, $2, $3)`,
        [hintSessionId, userId, problemSlug]
      );
      return {
        hintSessionId,
        userId,
        problemSlug,
        currentTier: 0,
        maxTierUnlocked: 0,
        penaltyPoints: 0,
        hintsHistory: [],
        statedPlan: '',
        updatedAt: new Date().toISOString()
      };
    }

    if (!inMemoryHintSessions.has(key)) {
      inMemoryHintSessions.set(key, {
        hintSessionId: `hint_${crypto.randomBytes(5).toString('hex')}`,
        userId,
        problemSlug,
        currentTier: 0,
        maxTierUnlocked: 0,
        penaltyPoints: 0,
        hintsHistory: [],
        statedPlan: '',
        updatedAt: new Date().toISOString()
      });
    }
    return inMemoryHintSessions.get(key);
  }

  async saveState(state) {
    const key = `${state.userId}:${state.problemSlug}`;
    state.updatedAt = new Date().toISOString();
    inMemoryHintSessions.set(key, state);

    if (await db.checkConnection()) {
      await db.query(
        `UPDATE ai_hint_sessions
         SET current_tier = $3,
             max_tier_unlocked = $4,
             penalty_points = $5,
             hints_history = $6::jsonb,
             stated_plan = $7,
             updated_at = NOW()
         WHERE user_id = $1 AND problem_slug = $2`,
        [
          state.userId,
          state.problemSlug,
          state.currentTier,
          state.maxTierUnlocked,
          state.penaltyPoints,
          JSON.stringify(state.hintsHistory || []),
          state.statedPlan || ''
        ]
      );
    }
    return state;
  }

  async resetState(userId, problemSlug) {
    const key = `${userId}:${problemSlug}`;
    inMemoryHintSessions.delete(key);
    if (await db.checkConnection()) {
      await db.query(
        `DELETE FROM ai_hint_sessions WHERE user_id = $1 AND problem_slug = $2`,
        [userId, problemSlug]
      );
    }
    return this.getOrCreate(userId, problemSlug);
  }
}

class AlertRepository {
  async saveAlert({ userId, problemSlug, language, alertType, severity, message, lineNumber = null, iiaAlignmentScore = 100 }) {
    const alertId = `alert_${crypto.randomBytes(5).toString('hex')}`;
    const record = {
      alertId,
      userId,
      problemSlug,
      language,
      alertType,
      severity,
      message,
      lineNumber,
      iiaAlignmentScore,
      resolved: false,
      createdAt: new Date().toISOString()
    };

    const key = `${userId}:${problemSlug}`;
    const list = inMemoryAlerts.get(key) || [];
    list.unshift(record);
    inMemoryAlerts.set(key, list.slice(0, 50));

    if (await db.checkConnection()) {
      await db.query(
        `INSERT INTO ai_code_alerts (alert_id, user_id, problem_slug, language, alert_type, severity, message, line_number, iia_alignment_score)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
        [alertId, userId, problemSlug, language, alertType, severity, message, lineNumber, iiaAlignmentScore]
      );
    }
    return record;
  }
}

module.exports = {
  userRepository: new UserRepository(),
  problemRepository: new ProblemRepository(),
  submissionRepository: new SubmissionRepository(),
  highlightRepository: new HighlightRepository(),
  hintSessionRepository: new HintSessionRepository(),
  alertRepository: new AlertRepository()
};
