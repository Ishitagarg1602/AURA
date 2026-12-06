const express = require('express');
const router = express.Router();
const problemStore = require('../models/ProblemStore');
const submissionStore = require('../models/SubmissionStore');
const { optionalAuthenticateToken } = require('../middleware/authMiddleware');

/**
 * GET /api/problems
 * Returns array of all available problems (summaries)
 */
router.get('/problems', (req, res) => {
  try {
    const problems = problemStore.getAllProblems();
    res.json({ success: true, count: problems.length, data: problems });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * GET /api/problems/:slug
 * Returns problem details with sample test cases
 */
router.get('/problems/:slug', (req, res) => {
  try {
    const { slug } = req.params;
    const problem = problemStore.getProblemBySlug(slug);

    if (!problem) {
      return res.status(404).json({ success: false, message: `Problem '${slug}' not found.` });
    }

    res.json({ success: true, data: problem });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * GET /api/submissions/user/:userId
 * Returns all submissions across all problems for a specific user
 */
router.get('/submissions/user/:userId', optionalAuthenticateToken, (req, res) => {
  try {
    const paramUserId = req.params.userId;
    const authUserId = req.user && req.user.userId;
    if (authUserId && paramUserId !== authUserId) {
      return res.json({ success: true, count: 0, data: [] });
    }
    const history = submissionStore.getSubmissionsByUser(paramUserId);
    res.json({ success: true, count: history.length, data: history });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * GET /api/submissions/:problemSlug
 * Returns submission history strictly scoped to a specific userId when provided
 */
router.get('/submissions/:problemSlug', optionalAuthenticateToken, (req, res) => {
  try {
    const { problemSlug } = req.params;
    const effectiveUserId = (req.user && req.user.userId) || req.query.userId || null;
    const history = submissionStore.getSubmissionsByProblem(problemSlug, effectiveUserId);
    res.json({ success: true, count: history.length, data: history });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

module.exports = router;
