const express = require('express');
const router = express.Router();
const problemStore = require('../models/ProblemStore');
const submissionStore = require('../models/SubmissionStore');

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
 * GET /api/submissions/:problemSlug
 * Returns submission history for Person 1's submission history tab
 */
router.get('/submissions/:problemSlug', (req, res) => {
  try {
    const { problemSlug } = req.params;
    const history = submissionStore.getSubmissionsByProblem(problemSlug);
    res.json({ success: true, count: history.length, data: history });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

module.exports = router;
