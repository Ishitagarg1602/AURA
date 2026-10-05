const express = require('express');
const router = express.Router();
const userStore = require('../models/UserStore');
const jwtUtils = require('../utils/jwtUtils');
const { authenticateToken } = require('../middleware/authMiddleware');

// POST /api/auth/register
router.post('/register', (req, res) => {
  try {
    const { email, password, fullName, avatar } = req.body;
    const user = userStore.createUser({ email, password, fullName, avatar });
    const token = jwtUtils.sign({ userId: user.userId, email: user.email });

    return res.status(201).json({
      success: true,
      message: 'Registration successful.',
      token,
      user
    });
  } catch (err) {
    return res.status(400).json({ success: false, error: err.message });
  }
});

// POST /api/auth/login
router.post('/login', (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ success: false, error: 'Email and password are required.' });
    }

    const user = userStore.verifyCredentials(email, password);
    if (!user) {
      return res.status(401).json({ success: false, error: 'Invalid email or password credentials.' });
    }

    const token = jwtUtils.sign({ userId: user.userId, email: user.email });
    return res.json({
      success: true,
      message: 'Login successful.',
      token,
      user
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/auth/google
router.post('/google', (req, res) => {
  try {
    const { email, fullName, googleToken } = req.body;
    const userEmail = email || `google_user_${Date.now()}@aura.dev`;
    const userName = fullName || 'Google User';

    let user = userStore.findByEmail(userEmail);
    if (!user) {
      user = userStore.createUser({
        email: userEmail,
        password: `google_oauth_${Date.now()}`,
        fullName: userName,
        avatar: `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(userName)}`
      });
    } else {
      user = userStore.sanitizeUser(user);
    }

    const token = jwtUtils.sign({ userId: user.userId, email: user.email });
    return res.json({
      success: true,
      message: 'Google Sign-In successful.',
      token,
      user
    });
  } catch (err) {
    return res.status(400).json({ success: false, error: err.message });
  }
});

// GET /api/auth/me
router.get('/me', authenticateToken, (req, res) => {
  return res.json({
    success: true,
    user: req.user
  });
});

// GET /api/auth/users (Seed / Demo Users endpoint)
router.get('/users', (req, res) => {
  const users = userStore.getAllUsers();
  return res.json({
    success: true,
    users
  });
});

module.exports = router;
