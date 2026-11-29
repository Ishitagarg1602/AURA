const redisClient = require('../cache/redisClient');

/**
 * Creates a Redis-backed (with in-memory TTL fallback) sliding/fixed-window rate limiter.
 */
function createRateLimiter({
  windowSec = 60,
  maxRequests = 60,
  keyPrefix = 'rl:api'
} = {}) {
  return async function rateLimiterMiddleware(req, res, next) {
    try {
      const identifier =
        (req.user && req.user.userId) ||
        req.headers['x-forwarded-for'] ||
        req.ip ||
        'anonymous';

      const key = `${keyPrefix}:${identifier}`;
      const { count, ttlSeconds } = await redisClient.incr(key, windowSec);
      const remaining = Math.max(0, maxRequests - count);

      res.setHeader('X-RateLimit-Limit', String(maxRequests));
      res.setHeader('X-RateLimit-Remaining', String(remaining));
      res.setHeader('X-RateLimit-Reset', String(ttlSeconds));

      if (count > maxRequests) {
        return res.status(429).json({
          success: false,
          error: `Rate limit exceeded. Try again in ${ttlSeconds}s.`,
          retryAfterSeconds: ttlSeconds
        });
      }

      return next();
    } catch (err) {
      // Fail open on rate limiter internal errors so API remains available
      return next();
    }
  };
}

module.exports = { createRateLimiter };
