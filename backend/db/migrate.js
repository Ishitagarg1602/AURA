const fs = require('fs');
const path = require('path');
const { getPool, checkConnection } = require('./pool');

const MIGRATIONS_DIR = path.join(__dirname, 'migrations');

async function runMigrations() {
  const connected = await checkConnection(true);
  if (!connected) {
    return {
      success: false,
      skipped: true,
      reason: 'PostgreSQL is not configured or unreachable; using in-memory persistence fallback.'
    };
  }

  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        id SERIAL PRIMARY KEY,
        filename VARCHAR(255) NOT NULL UNIQUE,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    const files = fs.readdirSync(MIGRATIONS_DIR)
      .filter(f => f.endsWith('.sql'))
      .sort();

    const appliedRes = await client.query('SELECT filename FROM schema_migrations');
    const appliedSet = new Set(appliedRes.rows.map(r => r.filename));

    const newlyApplied = [];
    for (const file of files) {
      if (appliedSet.has(file)) continue;

      const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8');
      await client.query('BEGIN');
      try {
        await client.query(sql);
        await client.query('INSERT INTO schema_migrations (filename) VALUES ($1)', [file]);
        await client.query('COMMIT');
        newlyApplied.push(file);
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      }
    }

    return {
      success: true,
      skipped: false,
      applied: newlyApplied,
      totalMigrations: files.length
    };
  } finally {
    client.release();
  }
}

if (require.main === module) {
  require('dotenv').config();
  runMigrations()
    .then(res => {
      console.log('[Migrations]', JSON.stringify(res, null, 2));
      process.exit(0);
    })
    .catch(err => {
      console.error('[Migrations Error]', err);
      process.exit(1);
    });
}

module.exports = { runMigrations };
