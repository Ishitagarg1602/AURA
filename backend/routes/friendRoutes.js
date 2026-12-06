const express = require('express');
const router = express.Router();
const friendStore = require('../models/FriendStore');
const userStore = require('../models/UserStore');
const { optionalAuthenticateToken } = require('../middleware/authMiddleware');

// GET /api/friends/search?q=...&userId=...
router.get('/search', optionalAuthenticateToken, (req, res) => {
  try {
    const q = String(req.query.q || '').trim().toLowerCase();
    const currentUserId = (req.user && req.user.userId) || req.query.userId || 'guest_user';
    const allUsers = userStore.getAllUsers();
    const matches = allUsers
      .filter(u => u.userId !== currentUserId)
      .filter(u => {
        if (!q) return true;
        return (
          (u.fullName && u.fullName.toLowerCase().includes(q)) ||
          (u.email && u.email.toLowerCase().includes(q)) ||
          (u.username && u.username.toLowerCase().includes(q)) ||
          (u.userId && u.userId.toLowerCase().includes(q))
        );
      })
      .slice(0, 20);
    return res.json({ success: true, users: matches });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/friends
router.get('/', optionalAuthenticateToken, (req, res) => {
  try {
    const userId = (req.user && req.user.userId) || req.query.userId || 'guest_user';
    const friends = friendStore.getFriends(userId);
    const incomingRequests = friendStore.getIncomingRequests(userId);
    return res.json({
      success: true,
      userId,
      friends,
      incomingRequests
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

// DELETE /api/friends/:friendId
router.delete('/:friendId', optionalAuthenticateToken, (req, res) => {
  try {
    const userId = (req.user && req.user.userId) || req.query.userId || req.body?.userId || 'guest_user';
    const { friendId } = req.params;
    const removed = friendStore.removeFriend(userId, friendId);
    return res.json({
      success: true,
      removed,
      message: removed ? 'Friend removed.' : 'Friendship not found.'
    });
  } catch (err) {
    return res.status(400).json({ success: false, error: err.message });
  }
});

module.exports = router;
