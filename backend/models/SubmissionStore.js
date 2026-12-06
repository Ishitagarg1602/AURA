const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const SUBMISSIONS_FILE = process.env.VERCEL
  ? path.join('/tmp', 'aura-uploads', 'submissions.json')
  : path.join(__dirname, '..', 'uploads', 'submissions.json');

class SubmissionStore {
  constructor() {
    this.submissions = [];
    this._loadFromDisk();
  }

  _loadFromDisk() {
    try {
      if (!fs.existsSync(SUBMISSIONS_FILE)) return;
      const raw = fs.readFileSync(SUBMISSIONS_FILE, 'utf8');
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        this.submissions = parsed;
      }
    } catch (err) {
      console.warn('[SubmissionStore] Failed loading submissions.json:', err.message);
    }
  }

  _saveToDisk() {
    try {
      const dir = path.dirname(SUBMISSIONS_FILE);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(SUBMISSIONS_FILE, JSON.stringify(this.submissions.slice(0, 1000), null, 2), 'utf8');
    } catch (err) {
      console.warn('[SubmissionStore] Failed persisting submissions.json:', err.message);
    }
  }

  /**
   * Save a submission record matching the standardized schema
   */
  saveSubmission({
    userId = 'guest_user',
    problemId,
    problemSlug,
    problemTitle = '',
    category = '',
    language,
    code,
    verdict,
    testsPassed,
    totalTests,
    runtime,
    memory,
    compilerOutput = '',
    firstFailedCase = null,
    testCaseStatuses = null,
    independenceScore = 100,
    hintTierUsed = 0
  }) {
    const submissionId = `sub_${crypto.randomBytes(4).toString('hex')}`;
    const record = {
      submissionId,
      userId,
      problemId: problemId || problemSlug,
      problemSlug: problemSlug || problemId,
      problemTitle: problemTitle || problemSlug || problemId,
      category: category || '',
      language,
      code,
      verdict,
      testsPassed: testsPassed !== undefined ? testsPassed : 0,
      totalTests: totalTests !== undefined ? totalTests : 0,
      passedCount: testsPassed !== undefined ? testsPassed : 0,
      totalTestCases: totalTests !== undefined ? totalTests : 0,
      runtime: runtime || 0,
      executionTimeMs: runtime || 0,
      memory: memory || 0,
      memoryUsedKb: memory || 0,
      compilerOutput,
      firstFailedCase: firstFailedCase || null,
      testCaseStatuses: Array.isArray(testCaseStatuses) ? testCaseStatuses : null,
      independenceScore: typeof independenceScore === 'number' ? independenceScore : 100,
      hintTierUsed: hintTierUsed || 0,
      createdAt: new Date().toISOString(),
      submittedAt: new Date().toISOString()
    };

    this.submissions.unshift(record); // newest first
    this._saveToDisk();
    return record;
  }

  /**
   * Get all past submissions for a specific problem slug or ID (optionally filtered by userId)
   */
  getSubmissionsByProblem(slugOrId, userId = null) {
    return this.submissions.filter(s => {
      const matchesProblem = s.problemSlug === slugOrId || s.problemId === slugOrId;
      return matchesProblem && (!userId || s.userId === userId);
    });
  }

  /**
   * Get all submissions for a given user across all problems
   */
  getSubmissionsByUser(userId) {
    if (!userId) return [];
    return this.submissions.filter(s => s.userId === userId);
  }

  /**
   * Get submission detail by ID
   */
  getSubmissionById(submissionId) {
    return this.submissions.find(s => s.submissionId === submissionId) || null;
  }
}

// Singleton instance
module.exports = new SubmissionStore();
