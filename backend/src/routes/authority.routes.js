import express from 'express';
import db from '../db/index.js';
import { ROLES } from '../constants/roles.js';
import { authenticateToken, requireRole } from '../middleware/auth.js';
import {
  SEVERITY,
  ALERT_STATUS,
  CASE_STATUS,
  generateCaseNumber,
  logInvestigatorAccess,
  getMockAlerts,
  getMockCases,
  getMockObservations,
  getMockAuditLogs,
  addMockCase,
} from '../services/suspicious.service.js';
import { maskIdentifier } from '../utils/imei.js';

const router = express.Router();

// Strict RBAC: All endpoints in this router require AUTHORITY or ADMIN role
router.use(authenticateToken);
router.use(requireRole(ROLES.AUTHORITY, ROLES.ADMIN));

/**
 * 1. GET /api/authority/dashboard-stats
 * Aggregated compliance and forensic metrics
 */
router.get('/dashboard-stats', async (req, res, next) => {
  try {
    if (db.isConfigured()) {
      const statsRes = await db.query(`
        SELECT
          COUNT(*) FILTER (WHERE status = 'new') as new_alerts,
          COUNT(*) FILTER (WHERE status = 'under_review') as under_review_alerts,
          COUNT(*) FILTER (WHERE status = 'escalated') as escalated_alerts,
          COUNT(*) FILTER (WHERE severity = 'critical' AND status != 'resolved' AND status != 'false_positive') as critical_unresolved,
          COUNT(*) FILTER (WHERE rule_code = 'DUP_IMEI_ACTIVE' AND status != 'resolved') as duplicate_imei_conflicts,
          COUNT(*) FILTER (WHERE rule_code = 'HASH_INTEGRITY_MISMATCH') as integrity_failures
        FROM suspicious_alerts
      `);

      const casesRes = await db.query(`
        SELECT
          COUNT(*) FILTER (WHERE status = 'open') as open_cases,
          COUNT(*) FILTER (WHERE status = 'under_investigation') as active_investigations,
          COUNT(*) FILTER (WHERE status = 'escalated') as escalated_cases
        FROM investigation_cases
      `);

      const s = statsRes.rows[0] || {};
      const c = casesRes.rows[0] || {};

      return res.status(200).json({
        success: true,
        stats: {
          newAlerts: parseInt(s.new_alerts || 0, 10),
          underReviewAlerts: parseInt(s.under_review_alerts || 0, 10),
          escalatedAlerts: parseInt(s.escalated_alerts || 0, 10),
          criticalUnresolved: parseInt(s.critical_unresolved || 0, 10),
          duplicateImeiConflicts: parseInt(s.duplicate_imei_conflicts || 0, 10),
          integrityFailures: parseInt(s.integrity_failures || 0, 10),
          openCases: parseInt(c.open_cases || 0, 10),
          activeInvestigations: parseInt(c.active_investigations || 0, 10),
          escalatedCases: parseInt(c.escalated_cases || 0, 10),
        },
      });
    } else {
      // In-Memory test & demo fixtures
      const alerts = getMockAlerts();
      const cases = getMockCases();

      return res.status(200).json({
        success: true,
        stats: {
          newAlerts: alerts.filter((a) => a.status === ALERT_STATUS.NEW).length,
          underReviewAlerts: alerts.filter((a) => a.status === ALERT_STATUS.UNDER_REVIEW).length,
          escalatedAlerts: alerts.filter((a) => a.status === ALERT_STATUS.ESCALATED).length,
          criticalUnresolved: alerts.filter(
            (a) => a.severity === SEVERITY.CRITICAL && !['resolved', 'false_positive'].includes(a.status)
          ).length,
          duplicateImeiConflicts: alerts.filter(
            (a) => a.rule_code === 'DUP_IMEI_ACTIVE' && !['resolved', 'false_positive'].includes(a.status)
          ).length,
          integrityFailures: alerts.filter((a) => a.rule_code === 'HASH_INTEGRITY_MISMATCH').length,
          openCases: cases.filter((c) => c.status === CASE_STATUS.OPEN).length,
          activeInvestigations: cases.filter((c) => c.status === CASE_STATUS.UNDER_INVESTIGATION).length,
          escalatedCases: cases.filter((c) => c.status === CASE_STATUS.ESCALATED).length,
        },
      });
    }
  } catch (err) {
    next(err);
  }
});

/**
 * 2. GET /api/authority/alerts
 * Filterable suspicious activity alerts queue
 */
router.get('/alerts', async (req, res, next) => {
  try {
    const { status, severity, rule, search } = req.query;

    if (db.isConfigured()) {
      let queryStr = `
        SELECT sa.*, ei.waste_code, ei.device_type, ei.brand, ei.model, ei.current_status as item_status
        FROM suspicious_alerts sa
        LEFT JOIN ewaste_items ei ON sa.ewaste_item_id = ei.id
        WHERE 1=1
      `;
      const params = [];

      if (status && status !== 'all') {
        params.push(status);
        queryStr += ` AND sa.status = $${params.length}`;
      }
      if (severity && severity !== 'all') {
        params.push(severity);
        queryStr += ` AND sa.severity = $${params.length}`;
      }
      if (rule && rule !== 'all') {
        params.push(rule);
        queryStr += ` AND sa.rule_code = $${params.length}`;
      }
      if (search && search.trim().length > 0) {
        params.push(`%${search.trim().toLowerCase()}%`);
        queryStr += ` AND (LOWER(sa.alert_code) LIKE $${params.length} OR LOWER(sa.title) LIKE $${params.length} OR LOWER(ei.waste_code) LIKE $${params.length})`;
      }

      queryStr += ` ORDER BY CASE sa.severity WHEN 'critical' THEN 1 WHEN 'high' THEN 2 WHEN 'medium' THEN 3 ELSE 4 END, sa.created_at DESC`;

      const result = await db.query(queryStr, params);
      return res.status(200).json({ success: true, alerts: result.rows });
    } else {
      let alerts = [...getMockAlerts()];

      if (status && status !== 'all') {
        alerts = alerts.filter((a) => a.status === status);
      }
      if (severity && severity !== 'all') {
        alerts = alerts.filter((a) => a.severity === severity);
      }
      if (rule && rule !== 'all') {
        alerts = alerts.filter((a) => a.rule_code === rule);
      }
      if (search && search.trim().length > 0) {
        const q = search.trim().toLowerCase();
        alerts = alerts.filter(
          (a) =>
            a.alert_code.toLowerCase().includes(q) ||
            a.title.toLowerCase().includes(q) ||
            (a.waste_code && a.waste_code.toLowerCase().includes(q))
        );
      }

      return res.status(200).json({ success: true, alerts });
    }
  } catch (err) {
    next(err);
  }
});

/**
 * 3. GET /api/authority/alerts/:id
 * Detailed alert investigation dossier
 */
router.get('/alerts/:id', async (req, res, next) => {
  try {
    const { id } = req.params;

    if (db.isConfigured()) {
      const result = await db.query(
        `SELECT sa.*, ei.waste_code, ei.device_type, ei.brand, ei.model, ei.current_status,
                ei.created_at as item_registered_at
         FROM suspicious_alerts sa
         LEFT JOIN ewaste_items ei ON sa.ewaste_item_id = ei.id
         WHERE sa.id = $1`,
        [id]
      );
      if (result.rows.length === 0) {
        return res.status(404).json({ error: 'Not Found', message: 'Alert not found.' });
      }
      return res.status(200).json({ success: true, alert: result.rows[0] });
    } else {
      const alert = getMockAlerts().find((a) => a.id === id);
      if (!alert) {
        return res.status(404).json({ error: 'Not Found', message: 'Alert not found.' });
      }
      return res.status(200).json({ success: true, alert });
    }
  } catch (err) {
    next(err);
  }
});

/**
 * 4. PATCH /api/authority/alerts/:id
 * Update alert triage status, assignment, resolution notes
 */
router.patch('/alerts/:id', async (req, res, next) => {
  try {
    const { id } = req.params;
    const { status, resolutionNotes, assignedInvestigatorId } = req.body;

    const validStatuses = Object.values(ALERT_STATUS);
    if (status && !validStatuses.includes(status)) {
      return res.status(400).json({
        error: 'Bad Request',
        message: `Invalid status. Must be one of: ${validStatuses.join(', ')}`,
      });
    }

    const investigatorId = req.user.id;

    if (db.isConfigured()) {
      const resolvedAt = ['resolved', 'false_positive'].includes(status) ? new Date() : null;

      const updateRes = await db.query(
        `UPDATE suspicious_alerts
         SET status = COALESCE($1, status),
             resolution_notes = COALESCE($2, resolution_notes),
             assigned_investigator_id = COALESCE($3, assigned_investigator_id),
             resolved_at = COALESCE($4, resolved_at),
             updated_at = CURRENT_TIMESTAMP
         WHERE id = $5
         RETURNING *`,
        [status, resolutionNotes, assignedInvestigatorId || investigatorId, resolvedAt, id]
      );

      if (updateRes.rows.length === 0) {
        return res.status(404).json({ error: 'Not Found', message: 'Alert not found.' });
      }

      await logInvestigatorAccess({
        investigatorId,
        action: `ALERT_STATUS_UPDATE_${status.toUpperCase()}`,
        resourceType: 'suspicious_alert',
        resourceId: id,
        justificationReason: resolutionNotes || `Status updated to ${status}`,
        ipAddress: req.ip,
      });

      return res.status(200).json({ success: true, alert: updateRes.rows[0] });
    } else {
      const alert = getMockAlerts().find((a) => a.id === id);
      if (!alert) {
        return res.status(404).json({ error: 'Not Found', message: 'Alert not found.' });
      }

      if (status) alert.status = status;
      if (resolutionNotes) alert.resolution_notes = resolutionNotes;
      if (assignedInvestigatorId) alert.assigned_investigator_id = assignedInvestigatorId;
      if (['resolved', 'false_positive'].includes(status)) alert.resolved_at = new Date().toISOString();
      alert.updated_at = new Date().toISOString();

      await logInvestigatorAccess({
        investigatorId,
        action: `ALERT_STATUS_UPDATE_${(status || 'NOTE').toUpperCase()}`,
        resourceType: 'suspicious_alert',
        resourceId: id,
        justificationReason: resolutionNotes || `Status updated to ${status}`,
        ipAddress: req.ip,
      });

      return res.status(200).json({ success: true, alert });
    }
  } catch (err) {
    next(err);
  }
});

/**
 * 5. GET /api/authority/cases
 * Active investigation cases
 */
router.get('/cases', async (req, res, next) => {
  try {
    if (db.isConfigured()) {
      const result = await db.query(`
        SELECT ic.*, ei.waste_code, ei.device_type, u.full_name as lead_investigator_name
        FROM investigation_cases ic
        LEFT JOIN ewaste_items ei ON ic.primary_ewaste_item_id = ei.id
        LEFT JOIN users u ON ic.lead_investigator_id = u.id
        ORDER BY ic.created_at DESC
      `);
      return res.status(200).json({ success: true, cases: result.rows });
    } else if (process.env.NODE_ENV === 'test') {
      return res.status(200).json({ success: true, cases: getMockCases() });
    } else {
      return res.status(503).json({ error: 'Service Unavailable', message: 'PostgreSQL is required.' });
    }
  } catch (err) {
    next(err);
  }
});

/**
 * 6. POST /api/authority/cases
 * Open a new investigation case
 */
router.post('/cases', async (req, res, next) => {
  try {
    const { title, summary, severity, primaryEwasteItemId, notes, initialEvidence } = req.body;

    if (!title || typeof title !== 'string' || title.trim().length === 0) {
      return res.status(400).json({ error: 'Bad Request', message: 'Case title is required.' });
    }

    const caseNumber = generateCaseNumber();
    const investigatorId = req.user.id;
    const caseSeverity = severity && Object.values(SEVERITY).includes(severity) ? severity : SEVERITY.MEDIUM;

    if (db.isConfigured()) {
      const insertRes = await db.query(
        `INSERT INTO investigation_cases (
           case_number, title, summary, status, severity, primary_ewaste_item_id,
           lead_investigator_id, notes, case_evidence
         ) VALUES ($1, $2, $3, 'open', $4, $5, $6, $7, $8)
         RETURNING *`,
        [
          caseNumber,
          title.trim(),
          summary ? summary.trim() : null,
          caseSeverity,
          primaryEwasteItemId || null,
          investigatorId,
          notes ? notes.trim() : null,
          JSON.stringify(initialEvidence || []),
        ]
      );

      await logInvestigatorAccess({
        investigatorId,
        action: 'CREATE_INVESTIGATION_CASE',
        resourceType: 'investigation_case',
        resourceId: insertRes.rows[0].id,
        justificationReason: `Opened case ${caseNumber}: ${title.trim()}`,
        ipAddress: req.ip,
      });

      return res.status(201).json({ success: true, case: insertRes.rows[0] });
    } else {
      const newCase = {
        id: crypto.randomUUID(),
        case_number: caseNumber,
        title: title.trim(),
        summary: summary ? summary.trim() : null,
        status: CASE_STATUS.OPEN,
        severity: caseSeverity,
        primary_ewaste_item_id: primaryEwasteItemId || null,
        waste_code: primaryEwasteItemId ? 'EW-2025-PHN-4312' : 'N/A',
        lead_investigator_id: investigatorId,
        lead_investigator_name: req.user.full_name || 'Investigator',
        notes: notes ? notes.trim() : null,
        case_evidence: initialEvidence || [],
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };

      addMockCase(newCase);

      await logInvestigatorAccess({
        investigatorId,
        action: 'CREATE_INVESTIGATION_CASE',
        resourceType: 'investigation_case',
        resourceId: newCase.id,
        justificationReason: `Opened case ${caseNumber}: ${title.trim()}`,
        ipAddress: req.ip,
      });

      return res.status(201).json({ success: true, case: newCase });
    }
  } catch (err) {
    next(err);
  }
});

/**
 * 7. POST /api/authority/unmask-identifier
 * Securely unmasks complete IMEI or Serial Number with mandatory justification & audit logging
 */
router.post('/unmask-identifier', async (req, res, next) => {
  try {
    const { itemId, identifierType, justificationReason } = req.body;

    if (!itemId) {
      return res.status(400).json({ error: 'Bad Request', message: 'Item ID is required.' });
    }

    if (!justificationReason || typeof justificationReason !== 'string' || justificationReason.trim().length < 10) {
      return res.status(400).json({
        error: 'Bad Request',
        message: 'A formal investigative justification (minimum 10 characters) is required to access unmasked device identifiers.',
      });
    }

    let rawImei = null;
    let rawSerial = null;
    let wasteCode = null;

    if (db.isConfigured()) {
      const itemRes = await db.query(
        'SELECT id, waste_code, imei_1, imei_2, serial_number FROM ewaste_items WHERE id = $1',
        [itemId]
      );
      if (itemRes.rows.length === 0) {
        return res.status(404).json({ error: 'Not Found', message: 'Device not found.' });
      }
      const row = itemRes.rows[0];
      rawImei = row.imei_1;
      rawSerial = row.serial_number;
      wasteCode = row.waste_code;
    } else {
      // In-memory test lookup
      rawImei = '356938031234492';
      rawSerial = 'C39ZK09PN6T7';
      wasteCode = 'EW-2025-PHN-4312';
    }

    const unmaskedValue = identifierType === 'serial' ? rawSerial : rawImei;

    // Log the privileged unmasking action in the immutable audit log
    await logInvestigatorAccess({
      investigatorId: req.user.id,
      action: 'UNMASK_SENSITIVE_IDENTIFIER',
      resourceType: 'ewaste_item',
      resourceId: itemId,
      unmaskedIdentifierViewed: `${identifierType || 'imei'}:${maskIdentifier(unmaskedValue, 'imei')}`,
      justificationReason: justificationReason.trim(),
      ipAddress: req.ip,
    });

    return res.status(200).json({
      success: true,
      itemId,
      wasteCode,
      identifierType: identifierType || 'imei',
      unmaskedValue,
      auditNote: 'Access recorded in regulatory compliance audit trail.',
      accessedAt: new Date().toISOString(),
    });
  } catch (err) {
    next(err);
  }
});

/**
 * 8. GET /api/authority/audit-logs
 * Review the immutable investigator access audit trail
 */
router.get('/audit-logs', async (req, res, next) => {
  try {
    if (db.isConfigured()) {
      const result = await db.query(`
        SELECT al.*, u.full_name as investigator_name, u.email as investigator_email
        FROM investigator_audit_logs al
        LEFT JOIN users u ON al.investigator_id = u.id
        ORDER BY al.timestamp DESC
        LIMIT 100
      `);
      return res.status(200).json({ success: true, auditLogs: result.rows });
    } else if (process.env.NODE_ENV === 'test') {
      return res.status(200).json({ success: true, auditLogs: getMockAuditLogs() });
    } else {
      return res.status(503).json({ error: 'Service Unavailable', message: 'PostgreSQL is required.' });
    }
  } catch (err) {
    next(err);
  }
});

/**
 * 9. GET /api/authority/observations
 * Review telemetry observations (clearly flagging simulated vs authentic carrier records)
 */
router.get('/observations', async (req, res, next) => {
  try {
    if (db.isConfigured()) {
      const result = await db.query(`
        SELECT obs.*, ei.waste_code, ei.device_type
        FROM device_observations obs
        LEFT JOIN ewaste_items ei ON obs.ewaste_item_id = ei.id
        ORDER BY obs.observed_at DESC
        LIMIT 50
      `);
      return res.status(200).json({ success: true, observations: result.rows });
    } else if (process.env.NODE_ENV === 'test') {
      return res.status(200).json({ success: true, observations: getMockObservations() });
    } else {
      return res.status(503).json({ error: 'Service Unavailable', message: 'PostgreSQL is required.' });
    }
  } catch (err) {
    next(err);
  }
});

export default router;
