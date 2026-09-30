const crypto = require('crypto');

class SubmissionStore {
  constructor() {
    this.submissions = [];
  }

  /**
   * Save a submission record matching the standardized schema
   */
  saveSubmission({
    userId = 'guest_user',
    problemId,
    problemSlug,
    language,
    code,
    verdict,
    testsPassed,
    totalTests,
    runtime,
    memory,
    compilerOutput = ''
  }) {
    const submissionId = `sub_${crypto.randomBytes(4).toString('hex')}`;
    const record = {
      submissionId,
      userId,
      problemId: problemId || problemSlug,
      problemSlug: problemSlug || problemId,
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
      createdAt: new Date().toISOString(),
      submittedAt: new Date().toISOString()
    };

    this.submissions.unshift(record); // newest first
    return record;
  }

  /**
   * Get all past submissions for a specific problem slug or ID
   */
  getSubmissionsByProblem(slugOrId) {
    return this.submissions.filter(s => s.problemSlug === slugOrId || s.problemId === slugOrId);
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
