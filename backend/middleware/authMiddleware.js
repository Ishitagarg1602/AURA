const jwtUtils = require('../utils/jwtUtils');
const userStore = require('../models/UserStore');

function resolveUserFromPayload(payload) {
  let user = userStore.findById(payload.userId);
  if (!user && payload.email) {
    // Re-hydrate statelessly across serverless containers (e.g. Vercel) from verified JWT claims
    user = {
      userId: payload.userId,
      email: payload.email,
      fullName: payload.fullName || payload.email.split('@')[0],
      username: payload.username || payload.email.split('@')[0],
      avatar: payload.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(payload.fullName || payload.email)}`,
      role: payload.role || 'Developer',
      isAdmin: !!payload.isAdmin
    };
  }
  return user;
}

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

  const user = resolveUserFromPayload(payload);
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
      const user = resolveUserFromPayload(payload);
      if (user) {
        req.user = user;
      }
    }
  }
  next();
}

module.exports = { authenticateToken, optionalAuthenticateToken };
