const express = require('express');
const router = express.Router();
const aiService = require('../services/aiService');
const hintLadderService = require('../services/hintLadderService');
const iiaAstEngine = require('../services/iiaAstEngine');
const proactiveAlertsService = require('../services/proactiveAlertsService');
const graphicalEngine = require('../services/graphicalEngine');
const independenceScoreService = require('../services/independenceScoreService');
const { optionalAuthenticateToken } = require('../middleware/authMiddleware');

function resolveUserId(req) {
  return (req.user && req.user.userId) || req.body?.userId || req.query?.userId || 'guest_user';
}

// POST /api/aura/talk-ai
router.post('/talk-ai', optionalAuthenticateToken, async (req, res) => {
  try {
    const { problemSlug, language, code, errorMessage, userQuery, history, apiKey, provider } = req.body;

    const response = await aiService.generateSocraticResponse({
      problemSlug,
      language: language || 'JAVA',
      code: code || '',
      errorMessage: errorMessage || '',
      userQuery: userQuery || '',
      history: history || [],
      apiKey: apiKey || null,
      provider: provider || 'auto'
    });

    return res.json(response);
  } catch (err) {
    console.error('[AI Route Error]', err);
    return res.status(500).json({ success: false, error: err.message || 'Failed to process AI query.' });
  }
});

// POST /api/aura/talk-ai/stream (SSE Streaming Endpoint with Groq & Gemini)
router.post('/talk-ai/stream', optionalAuthenticateToken, async (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  const sendEvent = (event, data) => {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  try {
    const { problemSlug, language, code, errorMessage, userQuery, history, apiKey, provider } = req.body || {};

    await aiService.streamSocraticResponse({
      problemSlug,
      language: language || 'JAVA',
      code: code || '',
      errorMessage: errorMessage || '',
      userQuery: userQuery || '',
      history: history || [],
      apiKey: apiKey || null,
      provider: provider || 'auto',
      onMeta: (meta) => sendEvent('meta', meta),
      onToken: (text) => sendEvent('token', { text }),
      onDone: (finalPayload) => {
        sendEvent('done', finalPayload);
        res.end();
      }
    });
  } catch (err) {
    console.error('[AI Stream Error]', err);
    sendEvent('error', { success: false, error: err.message || 'Streaming failed' });
    res.end();
  }
});

// GET /api/aura/hints/:problemSlug
router.get('/hints/:problemSlug', optionalAuthenticateToken, async (req, res) => {
  try {
    const userId = resolveUserId(req);
    const state = await hintLadderService.getState(userId, req.params.problemSlug);
    return res.json({ success: true, ...state });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/aura/hints/unlock
router.post('/hints/unlock', optionalAuthenticateToken, async (req, res) => {
  try {
    const userId = resolveUserId(req);
    const { problemSlug, requestedTier, language, code } = req.body;
    const result = await hintLadderService.unlockNextHint({
      userId,
      problemSlug,
      requestedTier,
      language,
      code
    });
    if (result.sequentialViolation) {
      return res.status(409).json(result);
    }
    return res.json(result);
  } catch (err) {
    return res.status(400).json({ success: false, error: err.message });
  }
});

// POST /api/aura/hints/plan
router.post('/hints/plan', optionalAuthenticateToken, async (req, res) => {
  try {
    const userId = resolveUserId(req);
    const { problemSlug, statedPlan } = req.body;
    if (!problemSlug) {
      return res.status(400).json({ success: false, error: 'problemSlug is required.' });
    }
    const state = await hintLadderService.setStatedPlan(userId, problemSlug, statedPlan);
    return res.json({ success: true, state });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/aura/hints/reset
router.post('/hints/reset', optionalAuthenticateToken, async (req, res) => {
  try {
    const userId = resolveUserId(req);
    const { problemSlug } = req.body;
    const state = await hintLadderService.resetHints(userId, problemSlug);
    return res.json({ success: true, state });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/aura/iia/analyze (Tree-sitter AST Intention-Implementation Alignment Engine)
router.post('/iia/analyze', optionalAuthenticateToken, async (req, res) => {
  try {
    const { code = '', language = 'JAVA', statedPlan = '' } = req.body;
    const analysis = await iiaAstEngine.analyze({ code, language, statedPlan });
    return res.json({ success: true, ...analysis });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/aura/alerts/snapshot (Proactive Socratic Code Alerts)
router.post('/alerts/snapshot', optionalAuthenticateToken, async (req, res) => {
  try {
    const userId = resolveUserId(req);
    const { problemSlug = 'general', language = 'JAVA', code = '', statedPlan = '', debounced = false, debounceMs = 800 } = req.body;

    if (debounced) {
      const result = await proactiveAlertsService.scheduleSnapshotEvaluation({
        userId,
        problemSlug,
        language,
        code,
        statedPlan,
        debounceMs
      });
      return res.json(result);
    }

    const result = await proactiveAlertsService.evaluateSnapshot({
      userId,
      problemSlug,
      language,
      code,
      statedPlan
    });
    return res.json(result);
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/aura/visualizer (AI Graphical Learning Engine)
router.post('/visualizer', optionalAuthenticateToken, async (req, res) => {
  try {
    const { query = '', inputData = null, target = null } = req.body;
    if (!query || typeof query !== 'string') {
      return res.status(400).json({ success: false, error: 'query string is required.' });
    }
    const visualTree = await graphicalEngine.generateVisualTree({ query, inputData, target });
    return res.json(visualTree);
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/aura/independence-score
router.post('/independence-score', optionalAuthenticateToken, (req, res) => {
  try {
    const result = independenceScoreService.calculate(req.body || {});
    return res.json({ success: true, ...result });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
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
      return res.status(400).json({ success: false, error: 'Valid API Key is required.' });
    }

    aiService.setApiKey(apiKey.trim());
    return res.json({
      success: true,
      message: 'API Key saved successfully and activated.',
      hasApiKey: true
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
