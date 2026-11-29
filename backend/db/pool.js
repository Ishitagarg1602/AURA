const { Pool } = require('pg');

let pool = null;
let pgAvailable = false;
let lastCheckedAt = 0;

function createPoolConfig() {
  if (process.env.DATABASE_URL) {
    return {
      connectionString: process.env.DATABASE_URL,
      max: parseInt(process.env.PG_POOL_MAX || '20', 10),
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 3000,
      ssl: process.env.PG_SSL === 'true' ? { rejectUnauthorized: false } : false
    };
  }

  return {
    host: process.env.PGHOST || 'localhost',
    port: parseInt(process.env.PGPORT || '5432', 10),
    user: process.env.PGUSER || 'postgres',
    password: process.env.PGPASSWORD || 'postgres',
    database: process.env.PGDATABASE || 'aura_db',
    max: parseInt(process.env.PG_POOL_MAX || '20', 10),
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 2000
  };
}

function getPool() {
  if (!pool) {
    pool = new Pool(createPoolConfig());
    pool.on('error', (err) => {
      pgAvailable = false;
      if (process.env.DEBUG_DB === 'true') {
        console.warn('[PostgreSQL Pool Error]', err.message);
      }
    });
  }
  return pool;
}

async function checkConnection(force = false) {
  const now = Date.now();
  if (!force && now - lastCheckedAt < 15000) {
    return pgAvailable;
  }
  lastCheckedAt = now;

  // Only attempt connection if explicitly configured or in DB test mode
  if (!process.env.DATABASE_URL && !process.env.PGHOST && process.env.ENABLE_PG !== 'true') {
    pgAvailable = false;
    return false;
  }

  try {
    const p = getPool();
    const client = await p.connect();
    await client.query('SELECT 1');
    client.release();
    pgAvailable = true;
    return true;
  } catch (err) {
    pgAvailable = false;
    return false;
  }
}

async function query(text, params = []) {
  const p = getPool();
  return p.query(text, params);
}

async function getClient() {
  const p = getPool();
  return p.connect();
}

function isConnected() {
  return pgAvailable;
}

async function closePool() {
  if (pool) {
    await pool.end();
    pool = null;
    pgAvailable = false;
  }
}

module.exports = {
  getPool,
  query,
  getClient,
  checkConnection,
  isConnected,
  closePool
};
