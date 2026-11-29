const Redis = require('ioredis');

class CacheClient {
  constructor() {
    this.redis = null;
    this.redisConnected = false;
    // In-memory fallback store with TTL support
    this.memoryStore = new Map();
    this._initRedis();
  }

  _initRedis() {
    if (!process.env.REDIS_URL && !process.env.REDIS_HOST && process.env.ENABLE_REDIS !== 'true') {
      this.redisConnected = false;
      return;
    }

    try {
      const options = {
        lazyConnect: true,
        maxRetriesPerRequest: 1,
        retryStrategy: (times) => (times > 2 ? null : Math.min(times * 200, 1000))
      };

      this.redis = process.env.REDIS_URL
        ? new Redis(process.env.REDIS_URL, options)
        : new Redis({
            host: process.env.REDIS_HOST || '127.0.0.1',
            port: parseInt(process.env.REDIS_PORT || '6379', 10),
            password: process.env.REDIS_PASSWORD || undefined,
            ...options
          });

      this.redis.on('ready', () => {
        this.redisConnected = true;
      });
      this.redis.on('error', () => {
        this.redisConnected = false;
      });
      this.redis.on('close', () => {
        this.redisConnected = false;
      });

      this.redis.connect().catch(() => {
        this.redisConnected = false;
      });
    } catch {
      this.redisConnected = false;
    }
  }

  isRedisConnected() {
    return this.redisConnected && this.redis && this.redis.status === 'ready';
  }

  _purgeExpiredMemory(key) {
    const entry = this.memoryStore.get(key);
    if (!entry) return null;
    if (entry.expiresAt && Date.now() > entry.expiresAt) {
      this.memoryStore.delete(key);
      return null;
    }
    return entry;
  }

  async get(key) {
    if (this.isRedisConnected()) {
      try {
        return await this.redis.get(key);
      } catch {
        this.redisConnected = false;
      }
    }
    const entry = this._purgeExpiredMemory(key);
    return entry ? entry.value : null;
  }

  async set(key, value, ttlSeconds = 300) {
    const strVal = typeof value === 'string' ? value : JSON.stringify(value);
    if (this.isRedisConnected()) {
      try {
        if (ttlSeconds > 0) {
          await this.redis.set(key, strVal, 'EX', ttlSeconds);
        } else {
          await this.redis.set(key, strVal);
        }
        return true;
      } catch {
        this.redisConnected = false;
      }
    }
    this.memoryStore.set(key, {
      value: strVal,
      expiresAt: ttlSeconds > 0 ? Date.now() + ttlSeconds * 1000 : null
    });
    return true;
  }

  async getJSON(key) {
    const raw = await this.get(key);
    if (!raw) return null;
    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }

  async setJSON(key, obj, ttlSeconds = 300) {
    return this.set(key, JSON.stringify(obj), ttlSeconds);
  }

  async del(key) {
    if (this.isRedisConnected()) {
      try {
        await this.redis.del(key);
      } catch {
        this.redisConnected = false;
      }
    }
    this.memoryStore.delete(key);
  }

  async incr(key, windowSeconds = 60) {
    if (this.isRedisConnected()) {
      try {
        const count = await this.redis.incr(key);
        if (count === 1 && windowSeconds > 0) {
          await this.redis.expire(key, windowSeconds);
        }
        const ttl = await this.redis.ttl(key);
        return { count, ttlSeconds: ttl > 0 ? ttl : windowSeconds };
      } catch {
        this.redisConnected = false;
      }
    }

    const existing = this._purgeExpiredMemory(key);
    const now = Date.now();
    if (!existing) {
      this.memoryStore.set(key, {
        value: '1',
        expiresAt: now + windowSeconds * 1000
      });
      return { count: 1, ttlSeconds: windowSeconds };
    }

    const nextCount = parseInt(existing.value, 10) + 1;
    existing.value = String(nextCount);
    const remainingSec = Math.max(1, Math.ceil((existing.expiresAt - now) / 1000));
    return { count: nextCount, ttlSeconds: remainingSec };
  }

  async close() {
    if (this.redis) {
      try {
        await this.redis.quit();
      } catch {
        this.redis.disconnect();
      }
      this.redisConnected = false;
    }
  }
}

module.exports = new CacheClient();
