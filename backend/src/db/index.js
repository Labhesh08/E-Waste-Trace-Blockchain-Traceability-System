import { AsyncLocalStorage } from 'node:async_hooks';
import pg from 'pg';
import dotenv from 'dotenv';

dotenv.config();

const { Pool } = pg;

let pool = null;

// Per-request PostgreSQL RLS context stored safely across async boundaries.
const rlsStorage = new AsyncLocalStorage();

const EMPTY_RLS_CONTEXT = Object.freeze({
  userId: '',
  role: '',
  workspaceId: '',
  bypassRls: false,
});

function normalizeRlsContext(ctx) {
  if (!ctx) return EMPTY_RLS_CONTEXT;
  return {
    userId: ctx.userId ? String(ctx.userId) : '',
    role: ctx.role ? String(ctx.role) : '',
    workspaceId: ctx.workspaceId ? String(ctx.workspaceId) : '',
    bypassRls: ctx.bypassRls === true,
  };
}

/**
 * Returns the active RLS context for the current async execution chain (or null).
 */
export function getRlsContext() {
  return rlsStorage.getStore() || null;
}

/**
 * Runs a callback with a scoped RLS context propagated via AsyncLocalStorage.
 */
export function runWithRlsContext(context, callback) {
  return rlsStorage.run(normalizeRlsContext(context), callback);
}

/**
 * Applies transaction-local PostgreSQL session settings using set_config(..., true)
 * so pooled connections never leak tenant state across requests.
 */
async function applyTxRlsSettings(client, context) {
  const ctx = normalizeRlsContext(context);
  await client.query(
    `SELECT
       set_config('app.current_user_id', $1, true),
       set_config('app.current_user_role', $2, true),
       set_config('app.current_workspace_id', $3, true),
       set_config('app.bypass_rls', $4, true)`,
    [ctx.userId, ctx.role, ctx.workspaceId, ctx.bypassRls ? 'true' : 'false']
  );
}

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
 * Configures sensible timeouts and SSL when connecting to hosted providers like Neon/Supabase.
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
      ssl: isLocalhost ? false : { rejectUnauthorized: true },
    });

    pool.on('error', (err) => {
      console.error('Unexpected idle client error on PostgreSQL pool:', err.message);
    });
  }

  return pool;
}

/**
 * Executes a parameterized SQL query safely against the pool.
 * When an RLS context is active (via AsyncLocalStorage), wraps execution in a
 * short transaction with transaction-local set_config(..., true).
 * @param {string} text - SQL query string
 * @param {Array} [params] - Query parameter values
 * @returns {Promise<pg.QueryResult>}
 */
export async function query(text, params = []) {
  const activePool = getPool();
  if (!activePool) {
    throw new Error('Database is not configured. Set DATABASE_URL in environment.');
  }

  const ctx = getRlsContext();
  if (!ctx) {
    return activePool.query(text, params);
  }

  const client = await activePool.connect();
  try {
    await client.query('BEGIN');
    await applyTxRlsSettings(client, ctx);
    const result = await client.query(text, params);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Executes a callback within a managed database transaction, applying the active
 * RLS context (if any) transaction-locally before invoking the callback.
 * @param {Function} callback - Async function receiving (client)
 * @returns {Promise<any>}
 */
export async function withTransaction(callback) {
  const activePool = getPool();
  if (!activePool) {
    throw new Error('Database is not configured. Set DATABASE_URL in environment.');
  }
  const client = await activePool.connect();
  const ctx = getRlsContext();
  try {
    await client.query('BEGIN');
    if (ctx) {
      await applyTxRlsSettings(client, ctx);
    }
    const result = await callback(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Executes a callback inside an explicit transaction with the given RLS context.
 * Used tightly for server-side login lookups, demo workspace seeding/cleanup,
 * public tracking token lookups, and RLS negative tests.
 */
export async function withRlsContext(context, callback) {
  const activePool = getPool();
  if (!activePool) {
    throw new Error('Database is not configured. Set DATABASE_URL in environment.');
  }
  const client = await activePool.connect();
  try {
    await client.query('BEGIN');
    await applyTxRlsSettings(client, context);
    const result = await runWithRlsContext(context, () => callback(client));
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Checks database connectivity with a lightweight probe query.
 * Sanitizes errors to ensure no connection strings or credentials are leaked.
 */
export async function checkHealth() {
  if (!isConfigured()) {
    return {
      configured: false,
      connected: false,
      message: 'DATABASE_URL environment variable is not configured',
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
      server_time: result.rows[0]?.server_time,
    };
  } catch {
    return {
      configured: true,
      connected: false,
      message: 'Unable to connect to PostgreSQL database',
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
  withRlsContext,
  runWithRlsContext,
  getRlsContext,
  checkHealth,
  isConfigured,
  getPool,
  closePool,
};
