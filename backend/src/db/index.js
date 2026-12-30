import pg from 'pg';
import dotenv from 'dotenv';

dotenv.config();

const { Pool } = pg;

let pool = null;

/**
 * Validates whether the database configuration is present.
 * @returns {boolean}
 */
export function isConfigured() {
  const url = process.env.DATABASE_URL;
  return Boolean(url && url.trim().length > 0);
}

/**
 * Initializes and returns the PostgreSQL connection pool singleton.
 * Configures sensible timeouts and SSL when connecting to hosted providers like Supabase.
 * @returns {pg.Pool|null}
 */
export function getPool() {
  if (!isConfigured()) {
    return null;
  }

  if (!pool) {
    const connectionString = process.env.DATABASE_URL.trim();
    let isLocalhost = false;
    try {
      const hostname = new URL(connectionString).hostname.toLowerCase();
      isLocalhost = ['localhost', '127.0.0.1', '::1', '[::1]'].includes(hostname);
    } catch {
      throw new Error('DATABASE_URL must be a valid PostgreSQL connection URI.');
    }

    pool = new Pool({
      connectionString,
      max: parseInt(process.env.DB_POOL_MAX || '10', 10),
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 5000,
      // Hosted PostgreSQL connections must validate the server certificate.
      ssl: isLocalhost ? false : { rejectUnauthorized: true }
    });

    pool.on('error', (err) => {
      console.error('Unexpected idle client error on PostgreSQL pool:', err.message);
    });
  }

  return pool;
}

/**
 * Executes a parameterized SQL query safely against the pool.
 * @param {string} text - SQL query string
 * @param {Array} [params] - Query parameter values
 * @returns {Promise<pg.QueryResult>}
 */
export async function query(text, params = []) {
  const activePool = getPool();
  if (!activePool) {
    throw new Error('Database is not configured. Set DATABASE_URL in environment.');
  }
  return activePool.query(text, params);
}

/**
 * Executes a callback within a managed database transaction.
 * Automatically handles BEGIN, COMMIT, and ROLLBACK, and releases the client.
 * @param {Function} callback - Async function receiving (client)
 * @returns {Promise<any>}
 */
export async function withTransaction(callback) {
  const activePool = getPool();
  if (!activePool) {
    throw new Error('Database is not configured. Set DATABASE_URL in environment.');
  }
  const client = await activePool.connect();
  try {
    await client.query('BEGIN');
    const result = await callback(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Checks database connectivity with a lightweight probe query.
 * Sanitizes errors to ensure no connection strings or credentials are leaked.
 * @returns {Promise<{configured: boolean, connected: boolean, latency_ms?: number, server_time?: string, message?: string}>}
 */
export async function checkHealth() {
  if (!isConfigured()) {
    return {
      configured: false,
      connected: false,
      message: 'DATABASE_URL environment variable is not configured'
    };
  }

  const activePool = getPool();
  const startTime = Date.now();

  try {
    const result = await activePool.query('SELECT 1 AS alive, NOW() AS server_time, version() AS pg_version');
    const latency_ms = Date.now() - startTime;
    return {
      configured: true,
      connected: true,
      latency_ms,
      server_time: result.rows[0]?.server_time
    };
  } catch (err) {
    return {
      configured: true,
      connected: false,
      message: 'Unable to connect to PostgreSQL database'
    };
  }
}

/**
 * Closes the connection pool gracefully (for tests and application shutdown).
 */
export async function closePool() {
  if (pool) {
    await pool.end();
    pool = null;
  }
}

export default {
  query,
  withTransaction,
  checkHealth,
  isConfigured,
  getPool,
  closePool
};
