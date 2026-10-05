const express = require('express');
const router = express.Router();
const aiService = require('../services/aiService');
const { optionalAuthenticateToken } = require('../middleware/authMiddleware');

// POST /api/aura/talk-ai
router.post('/talk-ai', optionalAuthenticateToken, async (req, res) => {
  try {
    const { problemSlug, language, code, errorMessage, userQuery, history, apiKey } = req.body;

    const response = await aiService.generateSocraticResponse({
      problemSlug,
      language: language || 'JAVA',
      code: code || '',
      errorMessage: errorMessage || '',
      userQuery: userQuery || '',
      history: history || [],
      apiKey: apiKey || null
    });

    return res.json(response);
  } catch (err) {
    console.error('[AI Route Error]', err);
    return res.status(500).json({ success: false, error: err.message || 'Failed to process AI query.' });
  }
});

// GET /api/aura/ai-key-status
router.get('/ai-key-status', (req, res) => {
  const key = aiService.getApiKey();
  const hasApiKey = !!(key && key.trim().length > 5);
  const keyPreview = hasApiKey ? `${key.substring(0, 6)}...${key.substring(key.length - 4)}` : '';
  return res.json({ success: true, hasApiKey, keyPreview });
});

// POST /api/aura/ai-key
router.post('/ai-key', (req, res) => {
  try {
    const { apiKey } = req.body;
    if (!apiKey || typeof apiKey !== 'string') {
      return res.status(400).json({ success: false, error: 'Valid Gemini API Key is required.' });
    }

    aiService.setApiKey(apiKey.trim());
    return res.json({
      success: true,
      message: 'Gemini API Key saved successfully and activated.',
      hasApiKey: true
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
