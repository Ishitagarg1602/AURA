const crypto = require('crypto');

class SubmissionStore {
  constructor() {
    this.submissions = [];
  }

  /**
   * Save a submission record
   */
  saveSubmission({ problemSlug, language, code, verdict, totalTestCases, passedCount, executionTimeMs, memoryUsedKb }) {
    const submissionId = `sub_${crypto.randomBytes(4).toString('hex')}`;
    const record = {
      submissionId,
      problemSlug,
      language,
      code,
      verdict,
      totalTestCases: totalTestCases || 0,
      passedCount: passedCount || 0,
      executionTimeMs: executionTimeMs || 0,
      memoryUsedKb: memoryUsedKb || 0,
      submittedAt: new Date().toISOString()
    };

    this.submissions.unshift(record); // newest first
    return record;
  }

  /**
   * Get all past submissions for a specific problem slug
   */
  getSubmissionsByProblem(problemSlug) {
    return this.submissions.filter(s => s.problemSlug === problemSlug);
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
