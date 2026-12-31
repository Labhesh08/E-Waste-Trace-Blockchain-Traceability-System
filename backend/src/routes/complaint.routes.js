import express from 'express';
import crypto from 'node:crypto';
import db from '../db/index.js';
import { ROLES } from '../constants/roles.js';
import { authenticateToken, requireRole } from '../middleware/auth.js';
import { computeCanonicalEventHash } from '../services/hashing.service.js';

const router = express.Router();

// Mock store for offline/standalone test environments
let mockComplaints = [
  {
    id: 'c1111111-1111-1111-1111-111111111111',
    complaint_code: 'CMP-2026-0012',
    customer_id: '00000000-0000-0000-0000-000000000001',
    customer_name: 'Aditi Sharma',
    ewaste_item_id: 'd1111111-1111-1111-1111-111111111111',
    waste_code: 'EW-2025-LAP-0891',
    category: 'lifecycle_status_not_updated',
    title: 'Material recovery status delayed beyond 14 business days',
    description: 'Device was collected on May 12, but recycling facility intake and recovery proof was not updated within the SLA.',
    status: 'UNDER_REVIEW',
    priority: 'medium',
    recycler_id: null,
    recycler_response: null,
    recycler_responded_at: null,
    investigator_id: null,
    investigation_findings: 'Preliminary hash verification shows custody handover was anchored on-chain.',
    resolution_notes: null,
    created_at: new Date('2026-02-10T10:00:00Z').toISOString(),
    updated_at: new Date('2026-02-12T14:30:00Z').toISOString(),
    evidence: [
      {
        id: 'ev-01',
        file_name: 'pickup_receipt_slip.pdf',
        file_url: '/mock/evidence/pickup_receipt_slip.pdf',
        evidence_type: 'custody_slip',
        description: 'Physical handover acknowledgment slip from collection agent'
      }
    ]
  }
];

export function generateComplaintCode() {
  const year = new Date().getFullYear();
  const randomSuffix = crypto.randomInt(1000, 9999);
  return `CMP-${year}-${randomSuffix}`;
}

const ALLOWED_CATEGORIES = [
  'device_not_collected',
  'device_not_received_by_recycler',
  'lifecycle_status_not_updated',
  'suspicious_custody_transfer',
  'recycling_completion_not_confirmed',
  'incorrect_recycling_record',
  'suspected_misuse_or_diversion',
  'blockchain_integrity_mismatch',
  'other'
];

// ============================================================================
// 1. POST /api/complaints (Customer submits complaint)
// ============================================================================
router.post(
  '/',
  authenticateToken,
  requireRole(ROLES.CUSTOMER, ROLES.ADMIN),
  async (req, res, next) => {
    try {
      const { ewasteItemId, category, title, description, priority = 'medium', evidence = [] } = req.body;
      const customerId = req.user.id;

      if (!title || typeof title !== 'string' || title.trim().length === 0) {
        return res.status(400).json({
          error: 'Bad Request',
          message: 'Complaint title is required.',
        });
      }

      if (!description || typeof description !== 'string' || description.trim().length === 0) {
        return res.status(400).json({
          error: 'Bad Request',
          message: 'Detailed description of the issue is required.',
        });
      }

      if (!category || !ALLOWED_CATEGORIES.includes(category)) {
        return res.status(400).json({
          error: 'Bad Request',
          message: `Category must be one of: ${ALLOWED_CATEGORIES.join(', ')}.`,
        });
      }

      const complaintCode = generateComplaintCode();

      if (db.isConfigured()) {
        const insertQuery = `
          INSERT INTO complaints (
            complaint_code, customer_id, ewaste_item_id, category, title, description, priority, status
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, 'SUBMITTED')
          RETURNING *;
        `;
        const result = await db.query(insertQuery, [
          complaintCode,
          customerId,
          ewasteItemId || null,
          category,
          title.trim(),
          description.trim(),
          priority,
        ]);
        const complaint = result.rows[0];

        // Insert evidence if provided
        if (evidence && Array.isArray(evidence) && evidence.length > 0) {
          for (const ev of evidence) {
            await db.query(`
              INSERT INTO complaint_evidence (complaint_id, uploaded_by, file_name, file_url, evidence_type, description)
              VALUES ($1, $2, $3, $4, $5, $6)
            `, [
              complaint.id,
              customerId,
              ev.fileName || 'supporting_document.pdf',
              ev.fileUrl || '/uploads/evidence/document.pdf',
              ev.evidenceType || 'document',
              ev.description || 'Customer provided evidence',
            ]);
          }
        }

        return res.status(201).json({
          success: true,
          message: 'Complaint submitted successfully.',
          complaint,
        });
      }

      // In-Memory mock for dev/standalone
      const newComplaint = {
        id: crypto.randomUUID(),
        complaint_code: complaintCode,
        customer_id: customerId,
        customer_name: req.user.full_name || 'Customer',
        ewaste_item_id: ewasteItemId || null,
        category,
        title: title.trim(),
        description: description.trim(),
        status: 'SUBMITTED',
        priority,
        recycler_id: null,
        recycler_response: null,
        investigator_id: null,
        investigation_findings: null,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        evidence: evidence.map((e, idx) => ({
          id: `ev-${Date.now()}-${idx}`,
          file_name: e.fileName || 'document.pdf',
          file_url: e.fileUrl || '/mock/evidence.pdf',
          evidence_type: e.evidenceType || 'document',
          description: e.description || '',
        })),
      };

      mockComplaints.unshift(newComplaint);

      return res.status(201).json({
        success: true,
        message: 'Complaint submitted successfully.',
        complaint: newComplaint,
      });
    } catch (err) {
      next(err);
    }
  }
);

// ============================================================================
// 2. GET /api/complaints (Role-aware list)
// ============================================================================
router.get('/', authenticateToken, async (req, res, next) => {
  try {
    const { role, id: userId } = req.user;
    const { status, category } = req.query;

    if (db.isConfigured()) {
      let query = `
        SELECT c.*, u.full_name as customer_name, u.email as customer_email,
               ei.waste_code, ei.brand, ei.model, ei.device_type
        FROM complaints c
        JOIN users u ON c.customer_id = u.id
        LEFT JOIN ewaste_items ei ON c.ewaste_item_id = ei.id
      `;
      const params = [];
      const whereClauses = [];

      if (role === ROLES.CUSTOMER) {
        whereClauses.push(`c.customer_id = $${params.length + 1}`);
        params.push(userId);
      } else if (role === ROLES.RECYCLER) {
        // Recycler sees assigned complaints or complaints with pending responses
        whereClauses.push(`(c.recycler_id = $${params.length + 1} OR c.status IN ('AWAITING_RECYCLER_RESPONSE', 'UNDER_REVIEW'))`);
        params.push(req.user.recycler_id || userId);
      }

      if (status) {
        whereClauses.push(`c.status = $${params.length + 1}`);
        params.push(status);
      }

      if (category) {
        whereClauses.push(`c.category = $${params.length + 1}`);
        params.push(category);
      }

      if (whereClauses.length > 0) {
        query += ` WHERE ${whereClauses.join(' AND ')}`;
      }

      query += ` ORDER BY c.created_at DESC`;

      const result = await db.query(query, params);
      return res.status(200).json({
        success: true,
        complaints: result.rows,
        total: result.rowCount,
      });
    }

    // Mock store filter
    let filtered = [...mockComplaints];
    if (role === ROLES.CUSTOMER) {
      filtered = filtered.filter(c => c.customer_id === userId || c.customer_id === '00000000-0000-0000-0000-000000000001');
    }
    if (status) {
      filtered = filtered.filter(c => c.status === status);
    }
    if (category) {
      filtered = filtered.filter(c => c.category === category);
    }

    return res.status(200).json({
      success: true,
      complaints: filtered,
      total: filtered.length,
    });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// 3. GET /api/complaints/:id (Details with Evidence & On-Chain Audit)
// ============================================================================
router.get('/:id', authenticateToken, async (req, res, next) => {
  try {
    const { id } = req.params;
    const { role, id: userId } = req.user;

    if (db.isConfigured()) {
      const query = `
        SELECT c.*, u.full_name as customer_name, u.email as customer_email,
               ei.waste_code, ei.brand, ei.model, ei.device_type, ei.current_status as item_status
        FROM complaints c
        JOIN users u ON c.customer_id = u.id
        LEFT JOIN ewaste_items ei ON c.ewaste_item_id = ei.id
        WHERE c.id::text = $1 OR c.complaint_code = $1;
      `;
      const result = await db.query(query, [id]);
      if (result.rowCount === 0) {
        return res.status(404).json({ error: 'Not Found', message: 'Complaint not found.' });
      }

      const complaint = result.rows[0];

      // IDOR check: Customer can only access their own complaint
      if (role === ROLES.CUSTOMER && complaint.customer_id !== userId) {
        return res.status(403).json({ error: 'Forbidden', message: 'Unauthorized access to complaint.' });
      }

      // Fetch evidence
      const evQuery = `SELECT * FROM complaint_evidence WHERE complaint_id = $1 ORDER BY created_at ASC;`;
      const evRes = await db.query(evQuery, [complaint.id]);
      complaint.evidence = evRes.rows;

      return res.status(200).json({
        success: true,
        complaint,
      });
    }

    const complaint = mockComplaints.find(c => c.id === id || c.complaint_code === id);
    if (!complaint) {
      return res.status(404).json({ error: 'Not Found', message: 'Complaint not found.' });
    }

    if (role === ROLES.CUSTOMER && complaint.customer_id !== userId) {
      return res.status(403).json({ error: 'Forbidden', message: 'Unauthorized access to complaint.' });
    }

    return res.status(200).json({
      success: true,
      complaint,
    });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// 4. POST /api/complaints/:id/request-evidence (Authority Action)
// ============================================================================
router.post(
  '/:id/request-evidence',
  authenticateToken,
  requireRole(ROLES.AUTHORITY, ROLES.ADMIN),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const { instructions, targetRole = 'recycler' } = req.body;

      const nextStatus = targetRole === 'recycler' ? 'AWAITING_RECYCLER_RESPONSE' : 'EVIDENCE_REQUESTED';

      if (db.isConfigured()) {
        const updateQuery = `
          UPDATE complaints
          SET status = $1, investigation_findings = COALESCE(investigation_findings, '') || '\nEvidence Requested: ' || $2, updated_at = CURRENT_TIMESTAMP
          WHERE id::text = $3 OR complaint_code = $3
          RETURNING *;
        `;
        const result = await db.query(updateQuery, [nextStatus, instructions || 'Please provide documentation', id]);
        if (result.rowCount === 0) {
          return res.status(404).json({ error: 'Not Found', message: 'Complaint not found.' });
        }
        return res.status(200).json({ success: true, complaint: result.rows[0] });
      }

      const complaint = mockComplaints.find(c => c.id === id || c.complaint_code === id);
      if (!complaint) {
        return res.status(404).json({ error: 'Not Found', message: 'Complaint not found.' });
      }

      complaint.status = nextStatus;
      complaint.investigation_findings = `${complaint.investigation_findings || ''}\nEvidence requested: ${instructions || 'Documentation needed'}`;
      complaint.updated_at = new Date().toISOString();

      return res.status(200).json({ success: true, complaint });
    } catch (err) {
      next(err);
    }
  }
);

// ============================================================================
// 5. POST /api/complaints/:id/recycler-response (Recycler responds)
// ============================================================================
router.post(
  '/:id/recycler-response',
  authenticateToken,
  requireRole(ROLES.RECYCLER, ROLES.ADMIN),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const { responseText, evidenceUrl } = req.body;

      if (!responseText || responseText.trim().length === 0) {
        return res.status(400).json({ error: 'Bad Request', message: 'Response explanation is required.' });
      }

      if (db.isConfigured()) {
        const updateQuery = `
          UPDATE complaints
          SET status = 'INVESTIGATION_IN_PROGRESS', recycler_response = $1, recycler_responded_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
          WHERE id::text = $2 OR complaint_code = $2
          RETURNING *;
        `;
        const result = await db.query(updateQuery, [responseText.trim(), id]);
        if (result.rowCount === 0) {
          return res.status(404).json({ error: 'Not Found', message: 'Complaint not found.' });
        }
        return res.status(200).json({ success: true, complaint: result.rows[0] });
      }

      const complaint = mockComplaints.find(c => c.id === id || c.complaint_code === id);
      if (!complaint) {
        return res.status(404).json({ error: 'Not Found', message: 'Complaint not found.' });
      }

      complaint.status = 'INVESTIGATION_IN_PROGRESS';
      complaint.recycler_response = responseText.trim();
      complaint.recycler_responded_at = new Date().toISOString();
      complaint.updated_at = new Date().toISOString();

      return res.status(200).json({ success: true, complaint });
    } catch (err) {
      next(err);
    }
  }
);

// ============================================================================
// 6. POST /api/complaints/:id/resolve (Authority records findings and resolves)
// ============================================================================
router.post(
  '/:id/resolve',
  authenticateToken,
  requireRole(ROLES.AUTHORITY, ROLES.ADMIN),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const { findings, resolutionNotes, status = 'RESOLVED' } = req.body;

      const allowedResolutionStatuses = ['RESOLVED', 'ESCALATED', 'CLOSED'];
      if (!allowedResolutionStatuses.includes(status)) {
        return res.status(400).json({
          error: 'Bad Request',
          message: 'Status must be one of: RESOLVED, ESCALATED, or CLOSED.',
        });
      }

      if (db.isConfigured()) {
        const updateQuery = `
          UPDATE complaints
          SET status = $1,
              investigation_findings = $2,
              resolution_notes = $3,
              investigator_id = $4,
              resolved_at = CURRENT_TIMESTAMP,
              updated_at = CURRENT_TIMESTAMP
          WHERE id::text = $5 OR complaint_code = $5
          RETURNING *;
        `;
        const result = await db.query(updateQuery, [status, findings || '', resolutionNotes || '', req.user.id, id]);
        if (result.rowCount === 0) {
          return res.status(404).json({ error: 'Not Found', message: 'Complaint not found.' });
        }
        return res.status(200).json({ success: true, complaint: result.rows[0] });
      }

      const complaint = mockComplaints.find(c => c.id === id || c.complaint_code === id);
      if (!complaint) {
        return res.status(404).json({ error: 'Not Found', message: 'Complaint not found.' });
      }

      complaint.status = status;
      complaint.investigation_findings = findings || complaint.investigation_findings;
      complaint.resolution_notes = resolutionNotes || '';
      complaint.investigator_id = req.user.id;
      complaint.resolved_at = new Date().toISOString();
      complaint.updated_at = new Date().toISOString();

      return res.status(200).json({ success: true, complaint });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
