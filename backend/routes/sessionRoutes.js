const express = require('express');
const router = express.Router();
const sessionStore = require('../models/SessionStore');
const { optionalAuthenticateToken } = require('../middleware/authMiddleware');

// POST /api/sessions/create
router.post('/create', optionalAuthenticateToken, (req, res) => {
  try {
    const requesterId = (req.user && req.user.userId) || req.body.requesterId;
    const { receiverId } = req.body;

    if (!requesterId || !receiverId) {
      return res.status(400).json({ success: false, error: 'requesterId and receiverId are required.' });
    }

    const session = sessionStore.createSession({ requesterId, receiverId });
    return res.status(201).json({
      success: true,
      message: 'Collaboration session created.',
      session
    });
  } catch (err) {
    return res.status(400).json({ success: false, error: err.message });
  }
});

// POST /api/sessions/end
router.post('/end', optionalAuthenticateToken, (req, res) => {
  try {
    const { sessionId } = req.body;
    if (!sessionId) {
      return res.status(400).json({ success: false, error: 'sessionId is required.' });
    }

    const session = sessionStore.endSession(sessionId);
    return res.json({
      success: true,
      message: 'Session ended successfully.',
      session
    });
  } catch (err) {
    return res.status(400).json({ success: false, error: err.message });
  }
});

// GET /api/sessions/history
router.get('/history', optionalAuthenticateToken, (req, res) => {
  try {
    const userId = (req.user && req.user.userId) || req.query.userId || 'usr_saanvi';
    const history = sessionStore.getUserSessionHistory(userId);
    return res.json({
      success: true,
      userId,
      history
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
