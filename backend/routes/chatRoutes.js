const express = require('express');
const router = express.Router();
const chatStorage = require('../utils/chatStorage');
const { optionalAuthenticateToken } = require('../middleware/authMiddleware');

// GET /api/chat/session/:sessionId - Fetch chat history for a session
router.get('/session/:sessionId', optionalAuthenticateToken, (req, res) => {
  try {
    const { sessionId } = req.params;
    if (!sessionId) {
      return res.status(400).json({ success: false, error: 'sessionId parameter is required.' });
    }

    const messages = chatStorage.getSessionMessages(sessionId);
    return res.json({
      success: true,
      sessionId,
      count: messages.length,
      messages
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/chat/send - Save chat message via HTTP REST fallback
router.post('/send', optionalAuthenticateToken, (req, res) => {
  try {
    const { sessionId, senderId, senderName, text } = req.body;
    if (!sessionId || !text) {
      return res.status(400).json({ success: false, error: 'sessionId and text are required.' });
    }

    const messageRecord = chatStorage.saveChatMessage({
      sessionId,
      senderId: senderId || (req.user && req.user.userId) || 'guest',
      senderName,
      text
    });

    return res.status(201).json({
      success: true,
      message: messageRecord
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
