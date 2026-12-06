const express = require('express');
const router = express.Router();
const friendStore = require('../models/FriendStore');
const { optionalAuthenticateToken } = require('../middleware/authMiddleware');

// GET /api/friends
router.get('/', optionalAuthenticateToken, (req, res) => {
  try {
    const userId = (req.user && req.user.userId) || req.query.userId || 'guest_user';
    const friends = friendStore.getFriends(userId);
    return res.json({
      success: true,
      userId,
      friends
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/friends/request
router.post('/request', optionalAuthenticateToken, (req, res) => {
  try {
    const requesterId = (req.user && req.user.userId) || req.body.requesterId || 'guest_user';
    const { targetEmailOrId } = req.body;

    if (!targetEmailOrId) {
      return res.status(400).json({ success: false, error: 'targetEmailOrId is required.' });
    }

    const friendship = friendStore.sendRequest(requesterId, targetEmailOrId);
    return res.json({
      success: true,
      message: 'Friend request sent.',
      friendship
    });
  } catch (err) {
    return res.status(400).json({ success: false, error: err.message });
  }
});

// POST /api/friends/accept
router.post('/accept', optionalAuthenticateToken, (req, res) => {
  try {
    const userId = (req.user && req.user.userId) || req.body.userId || 'guest_user';
    const { requesterId } = req.body;

    if (!requesterId) {
      return res.status(400).json({ success: false, error: 'requesterId is required.' });
    }

    const friendship = friendStore.acceptRequest(userId, requesterId);
    return res.json({
      success: true,
      message: 'Friend request accepted.',
      friendship
    });
  } catch (err) {
    return res.status(400).json({ success: false, error: err.message });
  }
});

module.exports = router;
