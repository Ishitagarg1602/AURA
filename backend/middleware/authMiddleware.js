const jwtUtils = require('../utils/jwtUtils');
const userStore = require('../models/UserStore');

function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = (authHeader && authHeader.split(' ')[1]) || req.query.token;

  if (!token) {
    return res.status(401).json({ success: false, error: 'Access denied. No authentication token provided.' });
  }

  const payload = jwtUtils.verify(token);
  if (!payload || !payload.userId) {
    return res.status(401).json({ success: false, error: 'Invalid or expired token.' });
  }

  const user = userStore.findById(payload.userId);
  if (!user) {
    return res.status(401).json({ success: false, error: 'User account not found.' });
  }

  req.user = user;
  next();
}

function optionalAuthenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = (authHeader && authHeader.split(' ')[1]) || req.query.token;

  if (token) {
    const payload = jwtUtils.verify(token);
    if (payload && payload.userId) {
      const user = userStore.findById(payload.userId);
      if (user) {
        req.user = user;
      }
    }
  }
  next();
}

module.exports = { authenticateToken, optionalAuthenticateToken };
