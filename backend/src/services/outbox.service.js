import crypto from 'node:crypto';
import db from '../db/index.js';
import { blockchainService } from './blockchain.service.js';
import { anchorItemRegistration, anchorJourneyEvent } from './anchoring.service.js';

const DEFAULT_POLL_INTERVAL_MS = Number(process.env.OUTBOX_POLL_INTERVAL_MS || 3000);
const DEFAULT_IDLE_INTERVAL_MS = Number(process.env.OUTBOX_IDLE_INTERVAL_MS || 60000);
const DEFAULT_LOCK_TIMEOUT_SECONDS = 60;
const DEFAULT_BASE_BACKOFF_SECONDS = 5;
const DEFAULT_MAX_BACKOFF_SECONDS = 300;
const DEFAULT_BATCH_SIZE = 5;

let workerTimer = null;
let workerRunning = false;
let workerStopped = true;
const workerId = `worker-${process.pid}-${crypto.randomBytes(4).toString('hex')}`;

/**
 * Calculates exponential retry backoff in seconds, capped at DEFAULT_MAX_BACKOFF_SECONDS.
 * @param {number} attempts Number of attempts already made (>= 1)
 * @returns {number}
 */
export function calculateBackoffSeconds(attempts, baseSeconds = DEFAULT_BASE_BACKOFF_SECONDS) {
  const exp = Math.max(0, attempts - 1);
  return Math.min(DEFAULT_MAX_BACKOFF_SECONDS, baseSeconds * Math.pow(2, exp));
}

/**
 * Enqueues a durable outbox job inside an existing DB transaction client (preferred)
 * or using the default pool. Idempotent on `idempotency_key`.
 *
 * @param {object} params
 * @param {'register_item'|'anchor_event'} params.jobType
 * @param {string|null} [params.ewasteItemId]
 * @param {string|null} [params.journeyEventId]
 * @param {object} [params.payload]
 * @param {number} [params.maxAttempts=5]
 * @param {import('pg').PoolClient|null} [params.client]
 */
export async function enqueueOutboxJob({
  jobType,
  ewasteItemId = null,
  journeyEventId = null,
  payload = {},
  maxAttempts = 5,
  client = null,
}) {
  if (!jobType || !['register_item', 'anchor_event'].includes(jobType)) {
    throw new Error(`Invalid outbox jobType: ${jobType}`);
  }
  if (jobType === 'register_item' && !ewasteItemId) {
    throw new Error('register_item outbox job requires ewasteItemId');
  }
  if (jobType === 'anchor_event' && !journeyEventId) {
    throw new Error('anchor_event outbox job requires journeyEventId');
  }

  const idempotencyKey =
    jobType === 'register_item'
      ? `register_item:${ewasteItemId}`
      : `anchor_event:${journeyEventId}`;

  // Never queue synthetic demo workspace records for real on-chain submission (protects testnet ETH / RPC quota)
  const activeRls = typeof db.getRlsContext === 'function' ? db.getRlsContext() : null;
  if (activeRls?.workspaceId) {
    return { created: false, skippedDemo: true, job: null };
  }

  const executor = client ? client.query.bind(client) : db.query.bind(db);

  const result = await executor(
    `INSERT INTO blockchain_outbox (
       job_type, ewaste_item_id, journey_event_id, idempotency_key,
       payload, status, max_attempts, next_attempt_at
     ) VALUES ($1, $2, $3, $4, $5::jsonb, 'pending', $6, CURRENT_TIMESTAMP)
     ON CONFLICT (idempotency_key) DO NOTHING
     RETURNING *`,
    [jobType, ewasteItemId, journeyEventId, idempotencyKey, JSON.stringify(payload || {}), maxAttempts]
  );

  if (result.rows.length > 0) {
    return { created: true, job: result.rows[0] };
  }

  const existing = await executor(
    `SELECT * FROM blockchain_outbox WHERE idempotency_key = $1`,
    [idempotencyKey]
  );
  return { created: false, job: existing.rows[0] || null };
}

/**
 * Recovers stale 'processing' jobs whose worker lock expired (restart recovery).
 */
export async function recoverStaleJobs(lockTimeoutSeconds = DEFAULT_LOCK_TIMEOUT_SECONDS) {
  if (!db.isConfigured()) return 0;
  const res = await db.query(
    `UPDATE blockchain_outbox
     SET status = 'failed',
         locked_at = NULL,
         locked_by = NULL,
         next_attempt_at = CURRENT_TIMESTAMP,
         last_error = COALESCE(last_error, 'Worker lock expired; job released for retry.'),
         updated_at = CURRENT_TIMESTAMP
     WHERE status = 'processing'
       AND locked_at < CURRENT_TIMESTAMP - ($1::text || ' seconds')::interval
     RETURNING id`,
    [String(lockTimeoutSeconds)]
  );
  return res.rowCount || 0;
}

/**
 * Claims up to `batchSize` eligible jobs safely using FOR UPDATE SKIP LOCKED.
 */
export async function claimOutboxJobs(batchSize = DEFAULT_BATCH_SIZE) {
  if (!db.isConfigured()) return [];

  return db.withTransaction(async (client) => {
    const res = await client.query(
      `WITH candidate AS (
         SELECT id
         FROM blockchain_outbox
         WHERE status IN ('pending', 'failed')
           AND workspace_id IS NULL
           AND attempts < max_attempts
           AND next_attempt_at <= CURRENT_TIMESTAMP
         ORDER BY
           CASE WHEN job_type = 'register_item' THEN 0 ELSE 1 END ASC,
           created_at ASC
         LIMIT $1
         FOR UPDATE SKIP LOCKED
       )
       UPDATE blockchain_outbox bo
       SET status = 'processing',
           attempts = bo.attempts + 1,
           locked_at = CURRENT_TIMESTAMP,
           locked_by = $2,
           updated_at = CURRENT_TIMESTAMP
       FROM candidate
       WHERE bo.id = candidate.id
       RETURNING bo.*`,
      [batchSize, workerId]
    );
    return res.rows;
  });
}

/**
 * Processes a single claimed outbox job and updates its durable state.
 */
export async function processClaimedJob(job) {
  try {
    let result;
    if (job.job_type === 'register_item') {
      result = await anchorItemRegistration(job.ewaste_item_id);
    } else if (job.job_type === 'anchor_event') {
      result = await anchorJourneyEvent(job.journey_event_id);
    } else {
      throw new Error(`Unsupported job_type: ${job.job_type}`);
    }

    if (result.success) {
      await db.query(
        `UPDATE blockchain_outbox
         SET status = 'confirmed',
             transaction_hash = COALESCE($1, transaction_hash),
             block_number = COALESCE($2, block_number),
             confirmed_at = CURRENT_TIMESTAMP,
             locked_at = NULL,
             locked_by = NULL,
             last_error = NULL,
             updated_at = CURRENT_TIMESTAMP
         WHERE id = $3`,
        [result.transactionHash, result.blockNumber, job.id]
      );
      return { id: job.id, status: 'confirmed', transactionHash: result.transactionHash, blockNumber: result.blockNumber };
    }

    const errorMessage = result.error || 'Blockchain anchor returned unsuccessful status.';
    const isDeadLetter = job.attempts >= job.max_attempts;
    const backoffSeconds = calculateBackoffSeconds(job.attempts);

    await db.query(
      `UPDATE blockchain_outbox
       SET status = $1,
           last_error = $2,
           locked_at = NULL,
           locked_by = NULL,
           next_attempt_at = CURRENT_TIMESTAMP + ($3::text || ' seconds')::interval,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $4`,
      [isDeadLetter ? 'dead_letter' : 'failed', errorMessage, String(backoffSeconds), job.id]
    );

    return { id: job.id, status: isDeadLetter ? 'dead_letter' : 'failed', error: errorMessage };
  } catch (err) {
    const isDeadLetter = job.attempts >= job.max_attempts;
    const backoffSeconds = calculateBackoffSeconds(job.attempts);

    await db.query(
      `UPDATE blockchain_outbox
       SET status = $1,
           last_error = $2,
           locked_at = NULL,
           locked_by = NULL,
           next_attempt_at = CURRENT_TIMESTAMP + ($3::text || ' seconds')::interval,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $4`,
      [isDeadLetter ? 'dead_letter' : 'failed', err.message, String(backoffSeconds), job.id]
    );

    return { id: job.id, status: isDeadLetter ? 'dead_letter' : 'failed', error: err.message };
  }
}

/**
 * Runs one full outbox worker tick: recover stale locks, claim jobs, process sequentially.
 */
export async function processOutboxTick({ batchSize = DEFAULT_BATCH_SIZE } = {}) {
  if (!db.isConfigured() || workerRunning) {
    return { skipped: true, recovered: 0, processed: [] };
  }

  workerRunning = true;
  try {
    const recovered = await recoverStaleJobs();

    // Check blockchain availability before claiming jobs so we do not burn retry counts unnecessarily
    const status = await blockchainService.getStatus();
    if (!status.isAvailable || !status.canSubmitTransactions) {
      return { skipped: true, reason: 'blockchain_unavailable', recovered, processed: [] };
    }

    const jobs = await claimOutboxJobs(batchSize);
    const processed = [];
    for (const job of jobs) {
      const outcome = await processClaimedJob(job);
      processed.push(outcome);
    }

    return { skipped: false, recovered, processed };
  } catch (err) {
    console.warn('[OutboxWorker] Tick error:', err.message);
    return { skipped: false, recovered: 0, processed: [], error: err.message };
  } finally {
    workerRunning = false;
  }
}

/**
 * Starts the adaptive outbox worker loop (backs off to `idleIntervalMs` when queue is empty
 * so serverless PostgreSQL tiers such as Neon can scale to zero cleanly).
 */
export function startOutboxWorker(
  intervalMs = DEFAULT_POLL_INTERVAL_MS,
  idleIntervalMs = Math.max(intervalMs, DEFAULT_IDLE_INTERVAL_MS)
) {
  if (workerTimer || !workerStopped || process.env.NODE_ENV === 'test' || process.env.DISABLE_OUTBOX_WORKER === 'true') {
    return false;
  }
  if (!db.isConfigured()) {
    return false;
  }
  workerStopped = false;

  const scheduleNext = (delayMs) => {
    if (workerStopped) return;
    workerTimer = setTimeout(async () => {
      workerTimer = null;
      const result = await processOutboxTick().catch(() => ({ processed: [] }));
      const hadWork = Boolean(result && (result.recovered > 0 || (result.processed && result.processed.length > 0)));
      scheduleNext(hadWork ? intervalMs : idleIntervalMs);
    }, delayMs);
    if (typeof workerTimer.unref === 'function') {
      workerTimer.unref();
    }
  };

  scheduleNext(intervalMs);
  console.log(`Blockchain outbox worker started (active=${intervalMs}ms, idle=${idleIntervalMs}ms, worker=${workerId})`);
  return true;
}

/**
 * Stops the background outbox worker loop gracefully.
 */
export function stopOutboxWorker() {
  workerStopped = true;
  if (workerTimer) {
    clearTimeout(workerTimer);
    workerTimer = null;
  }
}

export async function getOutboxStats() {
  if (!db.isConfigured()) return null;
  const res = await db.query(
    `SELECT
       COUNT(*)::int AS total,
       COUNT(*) FILTER (WHERE status = 'pending')::int AS pending,
       COUNT(*) FILTER (WHERE status = 'processing')::int AS processing,
       COUNT(*) FILTER (WHERE status = 'confirmed')::int AS confirmed,
       COUNT(*) FILTER (WHERE status = 'failed')::int AS failed,
       COUNT(*) FILTER (WHERE status = 'dead_letter')::int AS dead_letter
     FROM blockchain_outbox`
  );
  return res.rows[0] || { total: 0, pending: 0, processing: 0, confirmed: 0, failed: 0, dead_letter: 0 };
}

export default {
  calculateBackoffSeconds,
  enqueueOutboxJob,
  recoverStaleJobs,
  claimOutboxJobs,
  processClaimedJob,
  processOutboxTick,
  startOutboxWorker,
  stopOutboxWorker,
  getOutboxStats,
};
