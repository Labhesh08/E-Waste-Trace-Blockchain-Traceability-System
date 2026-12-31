import express from 'express';
import db from '../db/index.js';
import { ROLES } from '../constants/roles.js';
import { authenticateToken, requireRole, blockDemoAdminMutation } from '../middleware/auth.js';
import { blockchainService } from '../services/blockchain.service.js';
import {
  anchorJourneyEvent,
  runtimeBlockchainTransactions,
} from '../services/anchoring.service.js';
import { getOutboxStats, processOutboxTick } from '../services/outbox.service.js';
import { computeCanonicalEventHash, hashIdentifier } from '../services/hashing.service.js';

const router = express.Router();

/**
 * Run an async mapper over items with bounded concurrency to avoid RPC bursts.
 */
async function mapWithConcurrency(items, concurrency, fn) {
  const results = new Array(items.length);
  let nextIndex = 0;
  const worker = async () => {
    while (nextIndex < items.length) {
      const current = nextIndex++;
      results[current] = await fn(items[current], current);
    }
  };
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, worker);
  await Promise.all(workers);
  return results;
}

// ============================================================================
// 1. GET /api/blockchain/status
// Public / Admin status of node connectivity and contract deployment
// ============================================================================
router.get('/status', async (req, res, next) => {
  try {
    const status = await blockchainService.getStatus();

    let metrics = null;
    let outbox = null;

    if (db.isConfigured()) {
      const countsRes = await db.query(
        `SELECT 
           COUNT(*)::int AS total_proofs,
           COUNT(CASE WHEN transaction_status = 'confirmed' THEN 1 END)::int AS confirmed,
           COUNT(CASE WHEN transaction_status = 'pending' THEN 1 END)::int AS pending,
           COUNT(CASE WHEN transaction_status = 'failed' THEN 1 END)::int AS failed
         FROM blockchain_transactions`
      );
      if (countsRes.rows.length > 0) {
        metrics = {
          totalProofs: countsRes.rows[0].total_proofs || 0,
          confirmed: countsRes.rows[0].confirmed || 0,
          pending: countsRes.rows[0].pending || 0,
          failed: countsRes.rows[0].failed || 0,
        };
      }
      outbox = await getOutboxStats().catch(() => null);
    }

    // Never expose private keys or signer credentials
    return res.status(200).json({
      success: true,
      blockchain: {
        isAvailable: status.isAvailable,
        networkName: status.networkName,
        chainId: status.chainId,
        blockNumber: status.blockNumber,
        contractAddress: status.contractAddress,
        isContractDeployed: status.isContractDeployed,
        isPaused: status.isPaused,
        signerConfigured: Boolean(status.signerConfigured),
        canSubmitTransactions: Boolean(status.canSubmitTransactions),
        error: status.error || null,
      },
      metrics,
      outbox,
    });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// 2. GET /api/blockchain/transactions
// Admin overview of on-chain transactions and retry queue
// ============================================================================
router.get(
  '/transactions',
  authenticateToken,
  requireRole(ROLES.ADMIN),
  async (req, res, next) => {
    try {
      const { status, page = 1, limit = 20 } = req.query;
      const pageNum = Math.max(1, parseInt(page, 10) || 1);
      const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));
      const offset = (pageNum - 1) * limitNum;

      if (db.isConfigured()) {
        const conditions = [];
        const params = [];
        let paramIndex = 1;

        if (status && status !== 'all') {
          conditions.push(`bt.transaction_status = $${paramIndex++}`);
          params.push(status);
        }

        const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

        const countRes = await db.query(
          `SELECT COUNT(*)::int AS total FROM blockchain_transactions bt ${whereClause}`,
          params
        );
        const total = countRes.rows[0]?.total || 0;

        const selectQuery = `
          SELECT 
            bt.*,
            je.event_type, je.new_status, je.data_hash, je.occurred_at,
            ei.waste_code, ei.device_type, ei.brand, ei.model
          FROM blockchain_transactions bt
          LEFT JOIN journey_events je ON bt.journey_event_id = je.id
          LEFT JOIN ewaste_items ei ON (bt.ewaste_item_id = ei.id OR je.ewaste_item_id = ei.id)
          ${whereClause}
          ORDER BY bt.created_at DESC
          LIMIT $${paramIndex++} OFFSET $${paramIndex++}
        `;
        params.push(limitNum, offset);

        const txRes = await db.query(selectQuery, params);

        const verificationSummary = {
          verifiedOnChain: 0,
          historicalReceiptMissing: 0,
          failedOnChain: 0,
          rpcUnavailable: 0,
          notSubmitted: 0,
        };

        const enrichedTransactions = await mapWithConcurrency(txRes.rows, 5, async (tx) => {
          const receipt = await blockchainService.verifyTransactionReceipt(tx.transaction_hash);
          switch (receipt.status) {
            case 'verified_on_chain':
              verificationSummary.verifiedOnChain += 1;
              break;
            case 'historical_receipt_missing':
              verificationSummary.historicalReceiptMissing += 1;
              break;
            case 'failed_on_chain':
              verificationSummary.failedOnChain += 1;
              break;
            case 'rpc_unavailable':
              verificationSummary.rpcUnavailable += 1;
              break;
            default:
              verificationSummary.notSubmitted += 1;
              break;
          }
          return {
            ...tx,
            liveVerificationStatus: receipt.status,
            liveBlockNumber: receipt.blockNumber,
            liveContractMatch: receipt.contractMatch,
          };
        });

        return res.status(200).json({
          success: true,
          transactions: enrichedTransactions,
          verificationSummary,
          pagination: {
            total,
            page: pageNum,
            limit: limitNum,
            totalPages: Math.ceil(total / limitNum) || 1,
          },
        });
      } else {
        return res.status(503).json({
          error: 'Service Unavailable',
          message: 'Transaction history is unavailable because PostgreSQL is not configured.',
        });
      }
    } catch (err) {
      next(err);
    }
  }
);

// ============================================================================
// 3. GET /api/blockchain/events/:eventId
// Detailed cryptographic verification and on-chain proof comparison
// ============================================================================
router.get(
  '/events/:eventId',
  authenticateToken,
  async (req, res, next) => {
    try {
      const { eventId } = req.params;

      let event = null;
      let txRecord = null;

      if (db.isConfigured()) {
        const evRes = await db.query(
          `SELECT je.*, ei.waste_code, ei.device_type, ei.brand, ei.model, ei.owner_id
           FROM journey_events je
           JOIN ewaste_items ei ON je.ewaste_item_id = ei.id
           WHERE je.id = $1`,
          [eventId]
        );

        if (evRes.rows.length === 0) {
          return res.status(404).json({ error: 'Not Found', message: 'Journey event not found.' });
        }

        event = evRes.rows[0];

        // Access check: Customer can only view events for items they own; Staff/Admin can view all
        if (req.user.role === ROLES.CUSTOMER && event.owner_id !== req.user.id) {
          return res.status(403).json({ error: 'Forbidden', message: 'Access denied.' });
        }

        const txRes = await db.query(
          `SELECT * FROM blockchain_transactions WHERE journey_event_id = $1 ORDER BY created_at DESC LIMIT 1`,
          [eventId]
        );
        txRecord = txRes.rows[0] || null;
      } else {
        if (process.env.NODE_ENV !== 'test') {
          return res.status(503).json({
            error: 'Service Unavailable',
            message: 'Event verification is unavailable because PostgreSQL is not configured.',
          });
        }
        const { mockJourneyEvents } = await import('./ewaste.routes.js');
        event = (mockJourneyEvents || []).find((e) => e.id === eventId);
        if (!event) {
          return res.status(404).json({ error: 'Not Found', message: 'Journey event not found.' });
        }
        txRecord = runtimeBlockchainTransactions.find((t) => t.journey_event_id === eventId) || null;
      }

      // 1. Recalculate canonical hash
      const canonical = computeCanonicalEventHash({
        eventId: event.id,
        ewasteItemId: event.ewaste_item_id,
        eventType: event.event_type,
        previousStatus: event.previous_status,
        newStatus: event.new_status,
        occurredAt: event.occurred_at,
        locationDescription: event.location_description,
        evidenceReference: event.evidence_reference,
        metadata: event.operational_details || {},
      });

      // 2. Query On-Chain Proof and independently verify transaction receipt
      const [onChainResult, receiptVerification] = await Promise.all([
        blockchainService.verifyEventProof(
          event.id,
          canonical.dataHash,
          event.ewaste_item_id,
          event.event_type
        ),
        blockchainService.verifyTransactionReceipt(
          event.blockchain_transaction_hash || txRecord?.transaction_hash
        ),
      ]);

      return res.status(200).json({
        success: true,
        event: {
          id: event.id,
          ewasteItemId: event.ewaste_item_id,
          eventIdHash: hashIdentifier(event.id),
          eventType: event.event_type,
          previousStatus: event.previous_status,
          newStatus: event.new_status,
          occurredAt: event.occurred_at,
          recordedDataHash: event.data_hash,
          canonicalDataHash: canonical.dataHash,
          blockchainStatus: event.blockchain_status,
          blockchainTransactionHash: event.blockchain_transaction_hash,
          blockNumber: event.blockchain_block_number || txRecord?.block_number || null,
          liveVerificationStatus: receiptVerification.status,
          liveBlockNumber: receiptVerification.blockNumber,
          liveContractMatch: receiptVerification.contractMatch,
        },
        transaction: txRecord,
        verification: onChainResult,
        receiptVerification,
      });
    } catch (err) {
      next(err);
    }
  }
);

// ============================================================================
// 4. POST /api/blockchain/events/:eventId/submit
// Admin-initiated or retry trigger to anchor a journey event proof on-chain
// ============================================================================
router.post(
  '/events/:eventId/submit',
  authenticateToken,
  requireRole(ROLES.ADMIN),
  blockDemoAdminMutation,
  async (req, res, next) => {
    try {
      const { eventId } = req.params;

      let event = null;

      if (db.isConfigured()) {
        const evRes = await db.query('SELECT * FROM journey_events WHERE id = $1', [eventId]);
        if (evRes.rows.length === 0) {
          return res.status(404).json({ error: 'Not Found', message: 'Journey event not found.' });
        }
        event = evRes.rows[0];
      } else if (process.env.NODE_ENV === 'test') {
        const { mockJourneyEvents } = await import('./ewaste.routes.js');
        event = (mockJourneyEvents || []).find((e) => e.id === eventId);
        if (!event) {
          return res.status(404).json({ error: 'Not Found', message: 'Journey event not found.' });
        }
      } else {
        return res.status(503).json({
          error: 'Service Unavailable',
          message: 'Event anchoring is unavailable because PostgreSQL is not configured.',
        });
      }

      const result = await anchorJourneyEvent(event);

      if (result.success) {
        return res.status(200).json({
          success: true,
          message: result.alreadyAnchored
            ? 'Event proof was already confirmed on-chain (idempotent result).'
            : 'Event proof successfully anchored to blockchain.',
          result,
        });
      } else {
        return res.status(502).json({
          success: false,
          error: 'Blockchain Anchor Failed',
          message: result.error || 'Failed to anchor proof to blockchain.',
          result,
        });
      }
    } catch (err) {
      next(err);
    }
  }
);

// ============================================================================
// 5. GET /api/blockchain/outbox & POST /api/blockchain/outbox/process
// Admin visibility and manual trigger for durable anchoring outbox
// ============================================================================
router.get(
  '/outbox',
  authenticateToken,
  requireRole(ROLES.ADMIN),
  async (req, res, next) => {
    try {
      if (!db.isConfigured()) {
        return res.status(503).json({
          error: 'Service Unavailable',
          message: 'Outbox is unavailable because PostgreSQL is not configured.',
        });
      }
      const stats = await getOutboxStats();
      const jobsRes = await db.query(
        `SELECT id, job_type, ewaste_item_id, journey_event_id, status,
                attempts, max_attempts, next_attempt_at, last_error,
                transaction_hash, block_number, confirmed_at, created_at, updated_at
         FROM blockchain_outbox
         ORDER BY created_at DESC
         LIMIT 50`
      );
      return res.status(200).json({
        success: true,
        stats,
        jobs: jobsRes.rows,
      });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/outbox/process',
  authenticateToken,
  requireRole(ROLES.ADMIN),
  blockDemoAdminMutation,
  async (req, res, next) => {
    try {
      if (!db.isConfigured()) {
        return res.status(503).json({
          error: 'Service Unavailable',
          message: 'Outbox worker is unavailable because PostgreSQL is not configured.',
        });
      }
      const result = await processOutboxTick();
      return res.status(200).json({
        success: true,
        result,
      });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
