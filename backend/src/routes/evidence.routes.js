import express from 'express';
import path from 'node:path';
import db from '../db/index.js';
import { ROLES } from '../constants/roles.js';
import { authenticateToken } from '../middleware/auth.js';
import {
  ALLOWED_EVIDENCE_MIME_TYPES,
  MAX_EVIDENCE_SIZE_BYTES,
  getEvidenceStorageDriver,
  saveEvidenceFile,
  readAndVerifyEvidenceFile,
  deleteEvidenceFile,
} from '../services/evidence.service.js';

const router = express.Router();

const ALLOWED_SCOPES = new Set([
  'device',
  'pickup',
  'event',
  'transport',
  'inspection',
  'certificate',
  'complaint',
]);

// ============================================================================
// POST /api/evidence/upload
// Authenticated upload using JSON base64 payload.
// Supports `local`, `s3`/`r2`, and atomic `postgres` BYTEA storage drivers.
// Enforces concurrency-safe demo quotas via pg_advisory_xact_lock.
// ============================================================================
router.post(
  '/upload',
  authenticateToken,
  express.json({ limit: '15mb' }),
  async (req, res, next) => {
    try {
      if (!db.isConfigured()) {
        return res.status(503).json({
          error: 'Service Unavailable',
          message: 'Evidence storage requires PostgreSQL.',
        });
      }

      const {
        ewasteItemId = null,
        journeyEventId = null,
        complaintId = null,
        scope = 'event',
        originalFilename,
        mimeType,
        contentBase64,
        visibility = 'restricted',
        notes = null,
      } = req.body || {};

      if (!ewasteItemId && !journeyEventId && !complaintId) {
        return res.status(400).json({
          error: 'Bad Request',
          message: 'Evidence must be linked to an e-waste item, journey event, or complaint.',
        });
      }

      const normalizedScope = String(scope).toLowerCase();
      if (!ALLOWED_SCOPES.has(normalizedScope)) {
        return res.status(400).json({
          error: 'Bad Request',
          message: `Invalid evidence scope: ${normalizedScope}`,
        });
      }

      const normalizedMime = String(mimeType || '').toLowerCase().trim();
      if (!ALLOWED_EVIDENCE_MIME_TYPES.has(normalizedMime)) {
        return res.status(400).json({
          error: 'Bad Request',
          message: 'Allowed MIME types are image/jpeg, image/png, image/webp, and application/pdf.',
        });
      }

      if (!contentBase64 || typeof contentBase64 !== 'string') {
        return res.status(400).json({
          error: 'Bad Request',
          message: 'contentBase64 is required.',
        });
      }

      const cleanBase64 = contentBase64.includes(',') ? contentBase64.split(',').pop() : contentBase64;
      const buffer = Buffer.from(cleanBase64, 'base64');
      const isDemo = Boolean(req.user?.isDemo);
      const demoMaxBytes = Number.parseInt(process.env.DEMO_MAX_EVIDENCE_SIZE_BYTES || String(1 * 1024 * 1024), 10);
      const effectiveMaxBytes = isDemo ? Math.min(MAX_EVIDENCE_SIZE_BYTES, demoMaxBytes) : MAX_EVIDENCE_SIZE_BYTES;
      if (buffer.length === 0 || buffer.length > effectiveMaxBytes) {
        return res.status(400).json({
          error: 'Bad Request',
          message: `Evidence file size must be between 1 byte and ${(effectiveMaxBytes / (1024 * 1024)).toFixed(effectiveMaxBytes % (1024 * 1024) === 0 ? 0 : 1)} MB${isDemo ? ' in demo mode' : ''}.`,
        });
      }

      // Authorization check on linked item when provided
      if (ewasteItemId && req.user.role === ROLES.CUSTOMER) {
        const ownerRes = await db.query('SELECT owner_id FROM ewaste_items WHERE id = $1', [ewasteItemId]);
        if (ownerRes.rows.length === 0) {
          return res.status(404).json({ error: 'Not Found', message: 'Linked e-waste item not found.' });
        }
        if (ownerRes.rows[0].owner_id !== req.user.id) {
          return res.status(403).json({ error: 'Forbidden', message: 'You cannot attach evidence to another user’s device.' });
        }
      }

      const safeDisplayName = path.basename(String(originalFilename || 'evidence.bin')).slice(0, 255);
      const driver = getEvidenceStorageDriver();
      const safeVisibility = ['restricted', 'organization', 'authority_only'].includes(visibility)
        ? visibility
        : 'restricted';
      const maxDemoFiles = Number.parseInt(process.env.DEMO_MAX_EVIDENCE_PER_WORKSPACE || '5', 10);
      const maxDemoTotalBytes = Number.parseInt(process.env.DEMO_MAX_TOTAL_EVIDENCE_BYTES || String(100 * 1024 * 1024), 10);

      // Validate magic bytes & compute SHA-256 before writing
      const saved = await saveEvidenceFile({
        buffer,
        scope: normalizedScope,
        originalName: safeDisplayName,
        mimeType: normalizedMime,
        workspaceId: req.user.workspaceId || null,
        driver,
      });

      let insertRow;
      try {
        insertRow = await db.withTransaction(async (client) => {
          if (isDemo && req.user.workspaceId) {
            // Serialize concurrent demo evidence uploads for rock-solid quota enforcement
            await client.query(`SELECT pg_advisory_xact_lock(hashtext('demo_evidence_quota'))`);

            const wsCountRes = await client.query(
              'SELECT COUNT(*)::int AS count FROM evidence_attachments WHERE workspace_id = $1',
              [req.user.workspaceId]
            );
            if ((wsCountRes.rows[0]?.count || 0) >= maxDemoFiles) {
              const err = new Error(
                `Demo workspaces are limited to ${maxDemoFiles} evidence attachments. Reset your sandbox to upload more.`
              );
              err.statusCode = 429;
              err.code = 'DEMO_WORKSPACE_FILE_LIMIT';
              throw err;
            }

            // Scalar aggregate total across ALL demo workspaces (including unpurged expired rows)
            // using transaction-local bypass ONLY for this COUNT/SUM check — never leaks rows.
            await client.query(`SELECT set_config('app.bypass_rls', 'true', true)`);
            const aggRes = await client.query(
              `SELECT COALESCE(SUM(size_bytes), 0)::bigint AS total_bytes
               FROM evidence_attachments
               WHERE workspace_id IS NOT NULL`
            );
            await client.query(`SELECT set_config('app.bypass_rls', 'false', true)`);

            const currentTotal = Number(aggRes.rows[0]?.total_bytes || 0);
            if (currentTotal + saved.sizeBytes > maxDemoTotalBytes) {
              const err = new Error(
                'Aggregate demo evidence storage capacity reached. Please retry after expired sandboxes are cleaned up.'
              );
              err.statusCode = 503;
              err.code = 'DEMO_AGGREGATE_STORAGE_LIMIT';
              throw err;
            }
          }

          const metaInsert = await client.query(
            `INSERT INTO evidence_attachments (
               ewaste_item_id, journey_event_id, complaint_id, scope,
               original_filename, mime_type, size_bytes, sha256_hash,
               storage_key, storage_driver, visibility, uploaded_by, notes
             ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
             RETURNING id, ewaste_item_id, journey_event_id, complaint_id, scope,
                       original_filename, mime_type, size_bytes, sha256_hash,
                       storage_driver, visibility, uploaded_by, notes, created_at`,
            [
              ewasteItemId,
              journeyEventId,
              complaintId,
              normalizedScope,
              safeDisplayName,
              saved.mimeType,
              saved.sizeBytes,
              saved.sha256Hash,
              saved.storageKey,
              driver,
              safeVisibility,
              req.user.id,
              notes ? String(notes).slice(0, 1000) : null,
            ]
          );

          const row = metaInsert.rows[0];
          if (driver === 'postgres') {
            await client.query(
              `INSERT INTO evidence_blobs (evidence_id, workspace_id, content, byte_size)
               VALUES ($1, $2, $3, $4)`,
              [row.id, req.user.workspaceId || null, buffer, saved.sizeBytes]
            );
          }
          return row;
        });
      } catch (dbErr) {
        if (driver !== 'postgres') {
          await deleteEvidenceFile(saved.storageKey, { driver }).catch(() => {});
        }
        if (dbErr.code === 'DEMO_WORKSPACE_FILE_LIMIT') {
          return res.status(429).json({ error: 'Demo Storage Limit Reached', message: dbErr.message });
        }
        if (dbErr.code === 'DEMO_AGGREGATE_STORAGE_LIMIT') {
          return res.status(503).json({ error: 'Demo Storage Capacity Reached', message: dbErr.message });
        }
        throw dbErr;
      }

      return res.status(201).json({
        success: true,
        evidence: insertRow,
      });
    } catch (err) {
      if (err.message?.includes('signature') || err.message?.includes('Unsupported evidence')) {
        return res.status(400).json({ error: 'Bad Request', message: err.message });
      }
      next(err);
    }
  }
);

// ============================================================================
// GET /api/evidence/item/:itemId
// Lists authorized evidence metadata for an item (never exposes storage_key or BYTEA)
// ============================================================================
router.get('/item/:itemId', authenticateToken, async (req, res, next) => {
  try {
    if (!db.isConfigured()) {
      return res.status(503).json({
        error: 'Service Unavailable',
        message: 'Evidence storage requires PostgreSQL.',
      });
    }

    const { itemId } = req.params;
    const itemRes = await db.query('SELECT id, owner_id FROM ewaste_items WHERE id = $1', [itemId]);
    if (itemRes.rows.length === 0) {
      return res.status(404).json({ error: 'Not Found', message: 'E-waste item not found.' });
    }

    if (req.user.role === ROLES.CUSTOMER && itemRes.rows[0].owner_id !== req.user.id) {
      return res.status(403).json({ error: 'Forbidden', message: 'Access denied.' });
    }

    const result = await db.query(
      `SELECT id, ewaste_item_id, journey_event_id, complaint_id, scope,
              original_filename, mime_type, size_bytes, sha256_hash,
              storage_driver, visibility, uploaded_by, notes, created_at
       FROM evidence_attachments
       WHERE ewaste_item_id = $1
       ORDER BY created_at DESC`,
      [itemId]
    );

    return res.status(200).json({
      success: true,
      evidence: result.rows,
    });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// GET /api/evidence/:id/download
// Protected download with live SHA-256 tamper check (returns HTTP 409 on mismatch)
// ============================================================================
router.get('/:id/download', authenticateToken, async (req, res, next) => {
  try {
    if (!db.isConfigured()) {
      return res.status(503).json({
        error: 'Service Unavailable',
        message: 'Evidence storage requires PostgreSQL.',
      });
    }

    const { id } = req.params;
    const metaRes = await db.query(
      `SELECT ea.*, ei.owner_id AS item_owner_id, eb.content AS blob_content
       FROM evidence_attachments ea
       LEFT JOIN ewaste_items ei ON ea.ewaste_item_id = ei.id
       LEFT JOIN evidence_blobs eb ON eb.evidence_id = ea.id
       WHERE ea.id = $1`,
      [id]
    );

    if (metaRes.rows.length === 0) {
      return res.status(404).json({ error: 'Not Found', message: 'Evidence record not found.' });
    }

    const record = metaRes.rows[0];
    const isPrivileged = [ROLES.ADMIN, ROLES.AUTHORITY].includes(req.user.role);
    const isOwner = record.item_owner_id === req.user.id || record.uploaded_by === req.user.id;

    if (record.visibility === 'authority_only' && !isPrivileged) {
      return res.status(403).json({ error: 'Forbidden', message: 'Authority or admin permission required.' });
    }
    if (req.user.role === ROLES.CUSTOMER && !isOwner) {
      return res.status(403).json({ error: 'Forbidden', message: 'Access denied.' });
    }

    const effectiveDriver = record.storage_driver || getEvidenceStorageDriver();
    const fileResult = await readAndVerifyEvidenceFile({
      storageKey: record.storage_key,
      expectedHash: record.sha256_hash,
      driver: effectiveDriver,
      bufferOverride: effectiveDriver === 'postgres' ? record.blob_content : null,
    });

    if (!fileResult.integrityValid) {
      return res.status(409).json({
        error: 'Integrity Mismatch',
        message: 'Stored evidence file hash does not match the recorded SHA-256 digest.',
      });
    }

    res.setHeader('Content-Type', record.mime_type);
    res.setHeader('Content-Disposition', `attachment; filename="${record.original_filename.replace(/"/g, '')}"`);
    res.setHeader('X-Content-SHA256', fileResult.actualHash);
    res.setHeader('Cache-Control', 'no-store, private');
    return res.status(200).send(fileResult.buffer);
  } catch (err) {
    if (err.code === 'ENOENT' || err.message?.includes('missing or empty')) {
      return res.status(404).json({ error: 'Not Found', message: 'Evidence file is missing from storage.' });
    }
    next(err);
  }
});

export default router;
