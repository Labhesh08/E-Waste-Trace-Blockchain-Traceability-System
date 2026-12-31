import express from 'express';
import fs from 'node:fs/promises';
import path from 'node:path';
import db from '../db/index.js';
import { ROLES } from '../constants/roles.js';
import { authenticateToken } from '../middleware/auth.js';
import {
  ALLOWED_EVIDENCE_MIME_TYPES,
  MAX_EVIDENCE_SIZE_BYTES,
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
// Authenticated upload using JSON base64 payload (up to 10 MB decoded)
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
      const demoMaxBytes = Number.parseInt(process.env.DEMO_MAX_EVIDENCE_SIZE_BYTES || String(2 * 1024 * 1024), 10);
      const effectiveMaxBytes = isDemo ? Math.min(MAX_EVIDENCE_SIZE_BYTES, demoMaxBytes) : MAX_EVIDENCE_SIZE_BYTES;
      if (buffer.length === 0 || buffer.length > effectiveMaxBytes) {
        return res.status(400).json({
          error: 'Bad Request',
          message: `Evidence file size must be between 1 byte and ${(effectiveMaxBytes / (1024 * 1024)).toFixed(effectiveMaxBytes % (1024 * 1024) === 0 ? 0 : 1)} MB${isDemo ? ' in demo mode' : ''}.`,
        });
      }

      if (isDemo && req.user.workspaceId) {
        const maxDemoFiles = Number.parseInt(process.env.DEMO_MAX_EVIDENCE_PER_WORKSPACE || '10', 10);
        const countRes = await db.query(
          'SELECT COUNT(*)::int AS count FROM evidence_attachments WHERE workspace_id = $1',
          [req.user.workspaceId]
        );
        if ((countRes.rows[0]?.count || 0) >= maxDemoFiles) {
          return res.status(429).json({
            error: 'Demo Storage Limit Reached',
            message: `Demo workspaces are limited to ${maxDemoFiles} evidence attachments. Reset your sandbox to upload more.`,
          });
        }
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

      const saved = await saveEvidenceFile({
        buffer,
        scope: normalizedScope,
        originalName: safeDisplayName,
        mimeType: normalizedMime,
        workspaceId: req.user.workspaceId || null,
      });

      let insertRes;
      try {
        insertRes = await db.query(
          `INSERT INTO evidence_attachments (
             ewaste_item_id, journey_event_id, complaint_id, scope,
             original_filename, mime_type, size_bytes, sha256_hash,
             storage_key, visibility, uploaded_by, notes
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
           RETURNING id, ewaste_item_id, journey_event_id, complaint_id, scope,
                     original_filename, mime_type, size_bytes, sha256_hash,
                     visibility, uploaded_by, notes, created_at`,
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
            ['restricted', 'organization', 'authority_only'].includes(visibility) ? visibility : 'restricted',
            req.user.id,
            notes ? String(notes).slice(0, 1000) : null,
          ]
        );
      } catch (dbErr) {
        // Prevent orphaned evidence files when the database write fails (local or S3/R2)
        await deleteEvidenceFile(saved.storageKey).catch(() => {});
        throw dbErr;
      }

      return res.status(201).json({
        success: true,
        evidence: insertRes.rows[0],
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
// Lists authorized evidence metadata for an item (never exposes storage_key)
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
              visibility, uploaded_by, notes, created_at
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
// Protected download with live SHA-256 tamper check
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
      `SELECT ea.*, ei.owner_id AS item_owner_id
       FROM evidence_attachments ea
       LEFT JOIN ewaste_items ei ON ea.ewaste_item_id = ei.id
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

    const fileResult = await readAndVerifyEvidenceFile({
      storageKey: record.storage_key,
      expectedHash: record.sha256_hash,
    });

    if (!fileResult.integrityValid) {
      return res.status(409).json({
        error: 'Integrity Mismatch',
        message: 'Stored evidence file hash does not match the recorded SHA-256 digest.',
      });
    }

    res.setHeader('Content-Type', record.mime_type);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Evidence-SHA256', fileResult.actualHash);
    res.setHeader('Content-Disposition', `attachment; filename="${path.basename(record.original_filename).replace(/["\r\n]/g, '')}"`);
    return res.status(200).send(fileResult.buffer);
  } catch (err) {
    if (err.code === 'ENOENT') {
      return res.status(404).json({ error: 'Not Found', message: 'Evidence file is missing from storage.' });
    }
    next(err);
  }
});

export default router;
