const express = require('express');
const router = express.Router();
const aiService = require('../services/aiService');
const { optionalAuthenticateToken } = require('../middleware/authMiddleware');

// POST /api/aura/talk-ai
router.post('/talk-ai', optionalAuthenticateToken, async (req, res) => {
  try {
    const { problemSlug, language, code, errorMessage, userQuery } = req.body;

    const response = await aiService.generateSocraticResponse({
      problemSlug,
      language: language || 'JAVA',
      code: code || '',
      errorMessage: errorMessage || '',
      userQuery: userQuery || ''
    });

    return res.json(response);
  } catch (err) {
    console.error('[AI Route Error]', err);
    return res.status(500).json({ success: false, error: err.message || 'Failed to process AI query.' });
  }
});

module.exports = router;
