import express from 'express';
import crypto from 'node:crypto';
import db from '../db/index.js';
import { ROLES } from '../constants/roles.js';
import { authenticateToken, requireRole } from '../middleware/auth.js';
import { computeEventHash, mockItems, mockPickups, mockJourneyEvents } from './ewaste.routes.js';
import { mockShipments } from './transport.routes.js';
import { anchorJourneyEvent } from '../services/anchoring.service.js';
import { enqueueOutboxJob } from '../services/outbox.service.js';
import { computeCanonicalEventHash } from '../services/hashing.service.js';

const router = express.Router();

/**
 * Generates an official circular recycling certificate number
 * Format: CERT-YYYY-REC-XXXXX
 * @returns {string}
 */
export function generateCertificateNumber() {
  const year = new Date().getFullYear();
  const randomSuffix = crypto.randomInt(10000, 99999);
  return `CERT-${year}-REC-${randomSuffix}`;
}

// ============================================================================
// IN-MEMORY FIXTURES (For offline testing when db.isConfigured() is false)
// ============================================================================
let mockRecyclerOrg = {
  id: 'c1111111-1111-1111-1111-111111111111',
  organization_name: 'EcoTech Recyclers Pvt Ltd (Plant #4)',
  registration_or_license_reference: 'CPCB/E-WASTE/2021/KA-0492',
  address: 'Plot 48, 2nd Phase Peenya Industrial Area, Bengaluru',
  verification_status: 'verified',
  is_active: true,
};

let mockRecyclerItems = [
  {
    id: 'd1111111-1111-1111-1111-111111111111',
    waste_code: 'EW-2025-LAP-0891',
    device_type: 'laptop',
    brand: 'ThinkPad',
    model: 'X1 Carbon Gen 8',
    approximate_weight_grams: 1200,
    condition: 'Non-functional motherboard',
    current_status: 'materials_recovered',
    recycler_id: 'c1111111-1111-1111-1111-111111111111',
    created_at: '2025-05-10T04:45:00.000Z',
  },
  {
    id: 'd2222222-2222-2222-2222-222222222222',
    waste_code: 'EW-2025-PHN-4312',
    device_type: 'mobile_phone',
    brand: 'Apple',
    model: 'iPhone 11 Pro 64GB',
    approximate_weight_grams: 188,
    condition: 'Cracked display & depleted battery',
    current_status: 'recycled',
    recycler_id: 'c1111111-1111-1111-1111-111111111111',
    created_at: '2025-05-08T04:00:00.000Z',
  },
  {
    id: 'd3333333-3333-3333-3333-333333333333',
    waste_code: 'EW-2025-LAP-1044',
    device_type: 'laptop',
    brand: 'Dell',
    model: 'Latitude 5420',
    approximate_weight_grams: 1400,
    condition: 'Working with battery swelling',
    current_status: 'received_by_recycler',
    recycler_id: 'c1111111-1111-1111-1111-111111111111',
    created_at: '2025-05-19T04:00:00.000Z',
  },
  {
    id: 'd4444444-4444-4444-4444-444444444444',
    waste_code: 'EW-2025-PHN-9021',
    device_type: 'mobile_phone',
    brand: 'Samsung',
    model: 'Galaxy S21',
    approximate_weight_grams: 169,
    condition: 'Touch screen unresponsive',
    current_status: 'inspected',
    recycler_id: 'c1111111-1111-1111-1111-111111111111',
    created_at: '2025-05-20T04:00:00.000Z',
  },
];

let mockInspections = [
  {
    id: 'i1111111-1111-1111-1111-111111111111',
    ewaste_item_id: 'd1111111-1111-1111-1111-111111111111',
    recycler_id: 'c1111111-1111-1111-1111-111111111111',
    inspector_id: 'a6666666-6666-6666-6666-666666666666',
    inspection_result: 'accepted',
    device_condition: 'Chassis intact, display scratch-free, motherboard dead',
    device_category: 'laptop',
    measured_weight_grams: 1220,
    reusable_components: ['16GB DDR4 RAM', '512GB NVMe SSD', 'Keyboard Assembly'],
    notes: 'Safe for mechanical dismantling line B',
    evidence_reference: 'INSPECT-0891',
    inspected_at: '2025-05-15T07:45:00.000Z',
  },
];

let mockDismantling = [
  {
    id: 'dm111111-1111-1111-1111-111111111111',
    ewaste_item_id: 'd1111111-1111-1111-1111-111111111111',
    recycler_id: 'c1111111-1111-1111-1111-111111111111',
    dismantled_by: 'a6666666-6666-6666-6666-666666666666',
    components_separated: ['Lithium-Ion Battery Pack', 'Motherboard PCB', 'Aluminium-Magnesium Chassis', 'Display Panel', 'Copper Heat Pipes'],
    hazardous_materials_safeguarded: true,
    notes: 'Battery removed under fire-safe glove box and placed in isolation bay #3',
    dismantled_at: '2025-05-16T10:30:00.000Z',
  },
];

let mockRecoveries = [
  { id: 'g1', ewaste_item_id: 'd1111111-1111-1111-1111-111111111111', recycler_id: 'c1111111-1111-1111-1111-111111111111', material_type: 'copper', quantity_grams: 142 },
  { id: 'g2', ewaste_item_id: 'd1111111-1111-1111-1111-111111111111', recycler_id: 'c1111111-1111-1111-1111-111111111111', material_type: 'aluminum', quantity_grams: 420 },
  { id: 'g3', ewaste_item_id: 'd1111111-1111-1111-1111-111111111111', recycler_id: 'c1111111-1111-1111-1111-111111111111', material_type: 'plastics', quantity_grams: 380 },
  { id: 'g4', ewaste_item_id: 'd1111111-1111-1111-1111-111111111111', recycler_id: 'c1111111-1111-1111-1111-111111111111', material_type: 'steel', quantity_grams: 190 },
  { id: 'g5', ewaste_item_id: 'd2222222-2222-2222-2222-222222222222', recycler_id: 'c1111111-1111-1111-1111-111111111111', material_type: 'copper', quantity_grams: 18 },
  { id: 'g6', ewaste_item_id: 'd2222222-2222-2222-2222-222222222222', recycler_id: 'c1111111-1111-1111-1111-111111111111', material_type: 'cobalt', quantity_grams: 10 },
];

let mockCertificates = [
  {
    id: 'h2222222-2222-2222-2222-222222222222',
    ewaste_item_id: 'd2222222-2222-2222-2222-222222222222',
    recycler_id: 'c1111111-1111-1111-1111-111111111111',
    certificate_number: 'CERT-EWASTE-2025-99812',
    completion_date: '2025-05-13',
    total_processed_weight_grams: 188,
    verification_hash: '3a92ef88147dca89021e90b7654a32cd18f990ac77eb401923184cdfe0179a3b',
    created_at: '2025-05-13T04:40:00.000Z',
  },
];

/**
 * Resolves and verifies caller's recycler organization ID.
 * Admins can query any organization; Recyclers are strictly scoped to their assigned organization.
 * @param {import('express').Request} req
 * @returns {Promise<string>}
 */
async function resolveCallerRecyclerId(req) {
  const user = req.user;
  const isAdmin = user.role === ROLES.ADMIN;

  // Admin can optionally scope to a specific recycler or system default
  if (isAdmin) {
    if (req.query.recyclerId || req.body.recyclerId) {
      return req.query.recyclerId || req.body.recyclerId;
    }
    // Default fallback to first active recycler
    if (db.isConfigured()) {
      const recRes = await db.query('SELECT id FROM recyclers WHERE is_active = true ORDER BY created_at ASC LIMIT 1');
      if (recRes.rows.length > 0) return recRes.rows[0].id;
    }
    return mockRecyclerOrg.id;
  }

  // Recycler role: check token or database
  if (user.recyclerId) {
    return user.recyclerId;
  }

  if (db.isConfigured()) {
    const res = await db.query('SELECT recycler_id FROM users WHERE id = $1', [user.id]);
    if (res.rows.length > 0 && res.rows[0].recycler_id) {
      return res.rows[0].recycler_id;
    }
  }

  // For testing convenience with mock user
  return mockRecyclerOrg.id;
}

// ============================================================================
// 1. GET /api/recycler/dashboard-stats
// Facility KPI metrics: incoming, awaiting inspection, dismantling, recovery, completed
// ============================================================================
router.get(
  '/dashboard-stats',
  authenticateToken,
  requireRole(ROLES.RECYCLER, ROLES.ADMIN),
  async (req, res, next) => {
    try {
      const recyclerId = await resolveCallerRecyclerId(req);

      if (db.isConfigured()) {
        // Query item counts scoped to this recycler
        const countsRes = await db.query(
          `SELECT 
            COUNT(CASE WHEN current_status = 'received_by_recycler' THEN 1 END)::int AS awaiting_inspection,
            COUNT(CASE WHEN current_status = 'inspected' THEN 1 END)::int AS in_dismantling,
            COUNT(CASE WHEN current_status = 'dismantled' THEN 1 END)::int AS in_recovery,
            COUNT(CASE WHEN current_status = 'materials_recovered' THEN 1 END)::int AS ready_for_completion,
            COUNT(CASE WHEN current_status = 'recycled' THEN 1 END)::int AS completed_recycling,
            COUNT(CASE WHEN current_status = 'cancelled' THEN 1 END)::int AS disputed_or_rejected,
            COALESCE(SUM(CASE WHEN current_status = 'recycled' THEN approximate_weight_grams ELSE 0 END), 0)::int AS total_processed_weight_grams
           FROM ewaste_items
           WHERE recycler_id = $1`,
          [recyclerId]
        );

        // Query incoming shipments destined for this recycler
        const shipmentsRes = await db.query(
          `SELECT 
            COUNT(CASE WHEN status IN ('dispatched', 'in_transit') THEN 1 END)::int AS incoming_in_transit,
            COUNT(CASE WHEN status = 'delivered' THEN 1 END)::int AS awaiting_intake,
            COUNT(*)::int AS total_shipments
           FROM shipments
           WHERE destination_recycler_id = $1`,
          [recyclerId]
        );

        // Query aggregated recovered materials
        const materialsRes = await db.query(
          `SELECT material_type, SUM(quantity_grams)::int AS total_grams
           FROM material_recoveries
           WHERE recycler_id = $1
           GROUP BY material_type
           ORDER BY total_grams DESC`,
          [recyclerId]
        );

        const recoveredSummary = {};
        for (const row of materialsRes.rows) {
          recoveredSummary[row.material_type] = row.total_grams;
        }

        const counts = countsRes.rows[0] || {};
        const shipCounts = shipmentsRes.rows[0] || {};

        return res.status(200).json({
          success: true,
          recyclerId,
          stats: {
            awaitingInspection: counts.awaiting_inspection || 0,
            inDismantling: counts.in_dismantling || 0,
            inRecovery: counts.in_recovery || 0,
            readyForCompletion: counts.ready_for_completion || 0,
            completedRecycling: counts.completed_recycling || 0,
            disputedOrRejected: counts.disputed_or_rejected || 0,
            totalProcessedWeightGrams: counts.total_processed_weight_grams || 0,
            incomingInTransit: shipCounts.incoming_in_transit || 0,
            awaitingIntake: shipCounts.awaiting_intake || 0,
            totalShipments: shipCounts.total_shipments || 0,
            recoveredMaterials: recoveredSummary,
          },
        });
      } else {
        // In-memory fallback
        const items = mockRecyclerItems.filter((i) => i.recycler_id === recyclerId);
        const recoveredSummary = {};
        mockRecoveries
          .filter((r) => r.recycler_id === recyclerId)
          .forEach((r) => {
            recoveredSummary[r.material_type] = (recoveredSummary[r.material_type] || 0) + r.quantity_grams;
          });

        return res.status(200).json({
          success: true,
          recyclerId,
          stats: {
            awaitingInspection: items.filter((i) => i.current_status === 'received_by_recycler').length,
            inDismantling: items.filter((i) => i.current_status === 'inspected').length,
            inRecovery: items.filter((i) => i.current_status === 'dismantled').length,
            readyForCompletion: items.filter((i) => i.current_status === 'materials_recovered').length,
            completedRecycling: items.filter((i) => i.current_status === 'recycled').length,
            disputedOrRejected: items.filter((i) => i.current_status === 'cancelled').length,
            totalProcessedWeightGrams: items
              .filter((i) => i.current_status === 'recycled')
              .reduce((acc, curr) => acc + (curr.approximate_weight_grams || 0), 0),
            incomingInTransit: mockShipments.filter((s) => ['dispatched', 'in_transit'].includes(s.status)).length,
            awaitingIntake: mockShipments.filter((s) => s.status === 'delivered').length,
            awaitingPickups: mockPickups.filter((p) => ['requested', 'assigned', 'scheduled'].includes(p.status)).length,
            totalShipments: mockShipments.length,
            recoveredMaterials: recoveredSummary,
          },
        });
      }
    } catch (err) {
      next(err);
    }
  }
);

// ============================================================================
// 2. GET /api/recycler/items
// Lists e-waste items in custody of this recycler facility
// ============================================================================
router.get(
  '/items',
  authenticateToken,
  requireRole(ROLES.RECYCLER, ROLES.ADMIN),
  async (req, res, next) => {
    try {
      const recyclerId = await resolveCallerRecyclerId(req);
      const { status, search, page = 1, limit = 20 } = req.query;

      const pageNum = Math.max(1, parseInt(page, 10) || 1);
      const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));
      const offset = (pageNum - 1) * limitNum;

      if (db.isConfigured()) {
        const conditions = ['(ei.recycler_id = $1 OR s.destination_recycler_id = $1)'];
        const params = [recyclerId];
        let paramIndex = 2;

        if (status && status !== 'all') {
          conditions.push(`ei.current_status = $${paramIndex++}`);
          params.push(status);
        }

        if (search) {
          const q = `%${search.trim().toLowerCase()}%`;
          conditions.push(
            `(LOWER(ei.waste_code) LIKE $${paramIndex} OR LOWER(ei.brand) LIKE $${paramIndex} OR LOWER(COALESCE(ei.model, '')) LIKE $${paramIndex})`
          );
          params.push(q);
          paramIndex++;
        }

        const whereClause = `WHERE ${conditions.join(' AND ')}`;

        const countRes = await db.query(
          `SELECT COUNT(DISTINCT ei.id)::int AS total
           FROM ewaste_items ei
           LEFT JOIN shipments s ON ei.id = s.ewaste_item_id
           ${whereClause}`,
          params
        );
        const total = countRes.rows[0]?.total || 0;

        const selectQuery = `
          SELECT DISTINCT ON (ei.id)
            ei.id,
            ei.waste_code,
            ei.device_type,
            ei.brand,
            ei.model,
            ei.condition,
            ei.approximate_weight_grams,
            ei.current_status,
            ei.created_at,
            ei.updated_at,
            s.shipment_reference,
            s.vehicle_number,
            rc.certificate_number
          FROM ewaste_items ei
          LEFT JOIN shipments s ON ei.id = s.ewaste_item_id
          LEFT JOIN recycling_certificates rc ON ei.id = rc.ewaste_item_id
          ${whereClause}
          ORDER BY ei.id, ei.created_at DESC
          LIMIT $${paramIndex++} OFFSET $${paramIndex++}
        `;

        params.push(limitNum, offset);
        const result = await db.query(selectQuery, params);

        return res.status(200).json({
          success: true,
          items: result.rows.map((r) => ({
            id: r.id,
            wasteCode: r.waste_code,
            deviceType: r.device_type,
            brand: r.brand,
            model: r.model,
            condition: r.condition,
            weightGrams: r.approximate_weight_grams,
            currentStatus: r.current_status,
            shipmentReference: r.shipment_reference,
            vehicleNumber: r.vehicle_number,
            certificateNumber: r.certificate_number,
            createdAt: r.created_at,
            updatedAt: r.updated_at,
          })),
          pagination: {
            total,
            page: pageNum,
            limit: limitNum,
            totalPages: Math.ceil(total / limitNum) || 1,
          },
        });
      } else {
        let list = mockRecyclerItems.filter((i) => i.recycler_id === recyclerId);
        if (status && status !== 'all') list = list.filter((i) => i.current_status === status);
        if (search) {
          const q = search.trim().toLowerCase();
          list = list.filter((i) => i.waste_code.toLowerCase().includes(q) || i.brand.toLowerCase().includes(q));
        }

        const total = list.length;
        const paginated = list.slice(offset, offset + limitNum);

        return res.status(200).json({
          success: true,
          items: paginated.map((r) => ({
            id: r.id,
            wasteCode: r.waste_code,
            deviceType: r.device_type,
            brand: r.brand,
            model: r.model,
            condition: r.condition,
            weightGrams: r.approximate_weight_grams,
            currentStatus: r.current_status,
            createdAt: r.created_at,
          })),
          pagination: {
            total,
            page: pageNum,
            limit: limitNum,
            totalPages: Math.ceil(total / limitNum) || 1,
          },
        });
      }
    } catch (err) {
      next(err);
    }
  }
);

// ============================================================================
// 3. GET /api/recycler/items/:id
// Comprehensive inspection manifest, history, dismantling, and material yields
// ============================================================================
router.get(
  '/items/:id',
  authenticateToken,
  requireRole(ROLES.RECYCLER, ROLES.ADMIN),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const recyclerId = await resolveCallerRecyclerId(req);
      const isAdmin = req.user.role === ROLES.ADMIN;

      if (db.isConfigured()) {
        const itemRes = await db.query(
          `SELECT ei.*, r.organization_name AS recycler_name
           FROM ewaste_items ei
           LEFT JOIN recyclers r ON ei.recycler_id = r.id
           WHERE ei.id = $1`,
          [id]
        );

        if (itemRes.rows.length === 0) {
          return res.status(404).json({ error: 'Not Found', message: 'E-Waste item not found.' });
        }

        const item = itemRes.rows[0];

        // Access check: Item must belong to caller's recycler facility
        if (!isAdmin && item.recycler_id && item.recycler_id !== recyclerId) {
          return res.status(403).json({
            error: 'Forbidden',
            message: 'Access denied: This item is under custody of another recycling facility.',
          });
        }

        // Parallel fetch for inspections, dismantling, recoveries, certificates, timeline
        const [inspRes, dismRes, recovRes, certRes, timelineRes] = await Promise.all([
          db.query(
            `SELECT ri.*, u.full_name AS inspector_name
             FROM recycling_inspections ri
             JOIN users u ON ri.inspector_id = u.id
             WHERE ri.ewaste_item_id = $1
             ORDER BY ri.created_at DESC`,
            [id]
          ),
          db.query(
            `SELECT dr.*, u.full_name AS dismantled_by_name
             FROM dismantling_records dr
             JOIN users u ON dr.dismantled_by = u.id
             WHERE dr.ewaste_item_id = $1
             ORDER BY dr.created_at DESC`,
            [id]
          ),
          db.query(
            `SELECT mr.*, u.full_name AS recorded_by_name
             FROM material_recoveries mr
             JOIN users u ON mr.recorded_by = u.id
             WHERE mr.ewaste_item_id = $1
             ORDER BY mr.created_at ASC`,
            [id]
          ),
          db.query(
            `SELECT rc.*, r.organization_name AS recycler_name
             FROM recycling_certificates rc
             JOIN recyclers r ON rc.recycler_id = r.id
             WHERE rc.ewaste_item_id = $1`,
            [id]
          ),
          db.query(
            `SELECT je.*, u.full_name AS actor_name
             FROM journey_events je
             LEFT JOIN users u ON je.actor_id = u.id
             WHERE je.ewaste_item_id = $1
             ORDER BY je.occurred_at ASC`,
            [id]
          ),
        ]);

        return res.status(200).json({
          success: true,
          item: {
            id: item.id,
            wasteCode: item.waste_code,
            deviceType: item.device_type,
            brand: item.brand,
            model: item.model,
            serialNumber: item.serial_number,
            condition: item.condition,
            description: item.description,
            weightGrams: item.approximate_weight_grams,
            currentStatus: item.current_status,
            recyclerId: item.recycler_id,
            recyclerName: item.recycler_name,
            createdAt: item.created_at,
          },
          inspections: inspRes.rows,
          dismantling: dismRes.rows[0] || null,
          recoveredMaterials: recovRes.rows,
          certificate: certRes.rows[0] || null,
          timeline: timelineRes.rows,
        });
      } else {
        const item = mockRecyclerItems.find((i) => i.id === id);
        if (!item) return res.status(404).json({ error: 'Not Found', message: 'Item not found.' });

        const inspections = mockInspections.filter((i) => i.ewaste_item_id === id);
        const dismantling = mockDismantling.find((d) => d.ewaste_item_id === id) || null;
        const recoveredMaterials = mockRecoveries.filter((r) => r.ewaste_item_id === id);
        const certificate = mockCertificates.find((c) => c.ewaste_item_id === id) || null;

        return res.status(200).json({
          success: true,
          item: {
            id: item.id,
            wasteCode: item.waste_code,
            deviceType: item.device_type,
            brand: item.brand,
            model: item.model,
            condition: item.condition,
            weightGrams: item.approximate_weight_grams,
            currentStatus: item.current_status,
            createdAt: item.created_at,
          },
          inspections,
          dismantling,
          recoveredMaterials,
          certificate,
          timeline: [],
        });
      }
    } catch (err) {
      next(err);
    }
  }
);

// ============================================================================
// 4. POST /api/recycler/items/:id/inspect
// Formal device condition, weight measurement, and reusable components inspection
// Transitions item from 'received_by_recycler' -> 'inspected'
// ============================================================================
router.post(
  '/items/:id/inspect',
  authenticateToken,
  requireRole(ROLES.RECYCLER, ROLES.ADMIN),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const {
        inspectionResult,
        deviceCondition,
        deviceCategory,
        measuredWeightGrams,
        reusableComponents = [],
        notes,
        evidenceReference,
      } = req.body;

      const userId = req.user.id;
      const recyclerId = await resolveCallerRecyclerId(req);
      const isAdmin = req.user.role === ROLES.ADMIN;

      // Validation
      if (!inspectionResult || !['accepted', 'rejected', 'requires_review'].includes(inspectionResult)) {
        return res.status(400).json({
          error: 'Bad Request',
          message: 'Valid inspectionResult is required: accepted, rejected, or requires_review.',
        });
      }

      if (!deviceCondition || typeof deviceCondition !== 'string' || deviceCondition.trim().length === 0) {
        return res.status(400).json({
          error: 'Bad Request',
          message: 'deviceCondition assessment is required.',
        });
      }

      if (!deviceCategory || !['laptop', 'mobile_phone'].includes(deviceCategory)) {
        return res.status(400).json({
          error: 'Bad Request',
          message: 'deviceCategory must be laptop or mobile_phone.',
        });
      }

      if (measuredWeightGrams !== undefined && measuredWeightGrams !== null) {
        const wt = parseInt(measuredWeightGrams, 10);
        if (isNaN(wt) || wt <= 0 || wt > 50000) {
          return res.status(400).json({
            error: 'Bad Request',
            message: 'measuredWeightGrams must be a positive integer under 50,000g.',
          });
        }
      }

      if (db.isConfigured()) {
        const result = await db.withTransaction(async (client) => {
          // Lock row with FOR UPDATE
          const check = await client.query(
            `SELECT ei.*, r.organization_name AS recycler_name
             FROM ewaste_items ei
             LEFT JOIN recyclers r ON ei.recycler_id = r.id
             WHERE ei.id = $1 FOR UPDATE OF ei`,
            [id]
          );

          if (check.rows.length === 0) {
            throw { status: 404, message: 'E-Waste item not found.' };
          }

          const existing = check.rows[0];

          // Check custody
          if (!isAdmin && existing.recycler_id && existing.recycler_id !== recyclerId) {
            throw {
              status: 403,
              message: 'Access denied: You do not have custody of this device.',
            };
          }

          // Strict lifecycle transition: Must be 'received_by_recycler'
          if (existing.current_status !== 'received_by_recycler') {
            throw {
              status: 400,
              message: `Cannot inspect item in "${existing.current_status}" status. Item must be in "received_by_recycler" status.`,
            };
          }

          const newStatus = inspectionResult === 'accepted' ? 'inspected' : (inspectionResult === 'rejected' ? 'cancelled' : 'received_by_recycler');
          const inspectedTimestamp = new Date();

          // 1. Insert into recycling_inspections
          const inspRes = await client.query(
            `INSERT INTO recycling_inspections (
               ewaste_item_id, recycler_id, inspector_id, inspection_result,
               device_condition, device_category, measured_weight_grams,
               reusable_components, notes, evidence_reference, inspected_at
             ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
             RETURNING *`,
            [
              id,
              recyclerId,
              userId,
              inspectionResult,
              deviceCondition.trim(),
              deviceCategory,
              measuredWeightGrams ? parseInt(measuredWeightGrams, 10) : null,
              JSON.stringify(Array.isArray(reusableComponents) ? reusableComponents : []),
              notes ? notes.trim() : null,
              evidenceReference || null,
              inspectedTimestamp,
            ]
          );

          // 2. Update ewaste_items status & measured weight
          await client.query(
            `UPDATE ewaste_items
             SET current_status = $1,
                 approximate_weight_grams = COALESCE($2, approximate_weight_grams),
                 recycler_id = $3,
                 updated_at = CURRENT_TIMESTAMP
             WHERE id = $4`,
            [newStatus, measuredWeightGrams ? parseInt(measuredWeightGrams, 10) : null, recyclerId, id]
          );

          // 3. Append immutable INSPECTION journey event
          const dataHash = computeEventHash({
            event: 'INSPECTION',
            waste_code: existing.waste_code,
            inspection_result: inspectionResult,
            inspector_id: userId,
            timestamp: inspectedTimestamp.toISOString(),
          });

          const desc = `QA intake inspection completed. Decision: ${inspectionResult.toUpperCase()}. Reusable components identified: ${Array.isArray(reusableComponents) && reusableComponents.length > 0 ? reusableComponents.join(', ') : 'None'}. ${notes || ''}`.trim();

          await client.query(
            `INSERT INTO journey_events (
               ewaste_item_id, event_type, previous_status, new_status,
               actor_id, recycler_id, location_description,
               event_description, evidence_reference, data_hash, blockchain_status, occurred_at
             ) VALUES ($1, 'INSPECTION', 'received_by_recycler', $2, $3, $4, $5, $6, $7, $8, 'not_submitted', $9)`,
            [
              id,
              newStatus,
              userId,
              recyclerId,
              existing.recycler_name || 'QA Inspection Bay',
              desc,
              evidenceReference || 'INSPECT-QA',
              dataHash,
              inspectedTimestamp,
            ]
          );

          return inspRes.rows[0];
        });

        return res.status(200).json({
          success: true,
          message: `Inspection recorded. Result: ${inspectionResult}.`,
          inspection: result,
        });
      } else {
        const item = mockRecyclerItems.find((i) => i.id === id);
        if (!item) return res.status(404).json({ error: 'Not Found', message: 'Item not found.' });

        if (item.current_status !== 'received_by_recycler') {
          return res.status(400).json({ error: 'Bad Request', message: `Item cannot be inspected in "${item.current_status}" status.` });
        }

        const newStatus = inspectionResult === 'accepted' ? 'inspected' : 'cancelled';
        item.current_status = newStatus;
        if (measuredWeightGrams) item.approximate_weight_grams = parseInt(measuredWeightGrams, 10);

        const newInspection = {
          id: crypto.randomUUID(),
          ewaste_item_id: id,
          recycler_id: recyclerId,
          inspector_id: userId,
          inspection_result: inspectionResult,
          device_condition: deviceCondition,
          device_category: deviceCategory,
          measured_weight_grams: measuredWeightGrams,
          reusable_components: reusableComponents,
          notes,
          inspected_at: new Date().toISOString(),
        };

        mockInspections.unshift(newInspection);
        return res.status(200).json({ success: true, message: 'Inspection recorded.', inspection: newInspection });
      }
    } catch (err) {
      if (err.status) return res.status(err.status).json({ error: 'Error', message: err.message });
      next(err);
    }
  }
);

// ============================================================================
// 5. POST /api/recycler/items/:id/dismantle
// Component disassembly & hazardous materials safety isolation
// Transitions item from 'inspected' -> 'dismantled'
// ============================================================================
router.post(
  '/items/:id/dismantle',
  authenticateToken,
  requireRole(ROLES.RECYCLER, ROLES.ADMIN),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const {
        componentsSeparated = [],
        hazardousMaterialsSafeguarded = true,
        notes,
      } = req.body;

      const userId = req.user.id;
      const recyclerId = await resolveCallerRecyclerId(req);
      const isAdmin = req.user.role === ROLES.ADMIN;

      if (!Array.isArray(componentsSeparated) || componentsSeparated.length === 0) {
        return res.status(400).json({
          error: 'Bad Request',
          message: 'At least one separated component must be specified (e.g. PCB, Battery, Chassis).',
        });
      }

      if (!hazardousMaterialsSafeguarded) {
        return res.status(400).json({
          error: 'Bad Request',
          message: 'Hazardous materials safeguarding confirmation is mandatory.',
        });
      }

      if (db.isConfigured()) {
        const result = await db.withTransaction(async (client) => {
          const check = await client.query(
            `SELECT ei.*, r.organization_name AS recycler_name
             FROM ewaste_items ei
             LEFT JOIN recyclers r ON ei.recycler_id = r.id
             WHERE ei.id = $1 FOR UPDATE OF ei`,
            [id]
          );

          if (check.rows.length === 0) {
            throw { status: 404, message: 'E-Waste item not found.' };
          }

          const existing = check.rows[0];

          if (!isAdmin && existing.recycler_id && existing.recycler_id !== recyclerId) {
            throw { status: 403, message: 'Access denied: Item not in your facility custody.' };
          }

          // Strict lifecycle transition: MUST be 'inspected' before dismantling
          if (existing.current_status !== 'inspected') {
            throw {
              status: 400,
              message: `Cannot dismantle item in "${existing.current_status}" status. Device must undergo QA inspection first.`,
            };
          }

          const dismantledTimestamp = new Date();

          // 1. Insert into dismantling_records
          const dismRes = await client.query(
            `INSERT INTO dismantling_records (
               ewaste_item_id, recycler_id, dismantled_by, components_separated,
               hazardous_materials_safeguarded, notes, dismantled_at
             ) VALUES ($1, $2, $3, $4, $5, $6, $7)
             RETURNING *`,
            [
              id,
              recyclerId,
              userId,
              JSON.stringify(componentsSeparated),
              hazardousMaterialsSafeguarded,
              notes ? notes.trim() : null,
              dismantledTimestamp,
            ]
          );

          // 2. Update ewaste_items status to 'dismantled'
          await client.query(
            `UPDATE ewaste_items
             SET current_status = 'dismantled',
                 updated_at = CURRENT_TIMESTAMP
             WHERE id = $1`,
            [id]
          );

          // 3. Append DISMANTLING journey event
          const dataHash = computeEventHash({
            event: 'DISMANTLING',
            waste_code: existing.waste_code,
            dismantled_by: userId,
            components_count: componentsSeparated.length,
            timestamp: dismantledTimestamp.toISOString(),
          });

          const desc = `Mechanical disassembly and manual component separation complete. Separated fractions: ${componentsSeparated.join(', ')}. Hazardous fractions isolated safely. ${notes || ''}`.trim();

          await client.query(
            `INSERT INTO journey_events (
               ewaste_item_id, event_type, previous_status, new_status,
               actor_id, recycler_id, location_description,
               event_description, data_hash, blockchain_status, occurred_at
             ) VALUES ($1, 'DISMANTLING', 'inspected', 'dismantled', $2, $3, $4, $5, $6, 'not_submitted', $7)`,
            [
              id,
              userId,
              recyclerId,
              existing.recycler_name || 'Mechanical Disassembly Bay',
              desc,
              dataHash,
              dismantledTimestamp,
            ]
          );

          return dismRes.rows[0];
        });

        return res.status(200).json({
          success: true,
          message: 'Dismantling successfully recorded. Item transitioned to dismantled.',
          dismantling: result,
        });
      } else {
        const item = mockRecyclerItems.find((i) => i.id === id);
        if (!item) return res.status(404).json({ error: 'Not Found', message: 'Item not found.' });

        if (item.current_status !== 'inspected') {
          return res.status(400).json({ error: 'Bad Request', message: `Item must be inspected first.` });
        }

        item.current_status = 'dismantled';
        const newRecord = {
          id: crypto.randomUUID(),
          ewaste_item_id: id,
          recycler_id: recyclerId,
          dismantled_by: userId,
          components_separated: componentsSeparated,
          hazardous_materials_safeguarded: true,
          notes,
          dismantled_at: new Date().toISOString(),
        };

        mockDismantling.unshift(newRecord);
        return res.status(200).json({ success: true, message: 'Dismantling recorded.', dismantling: newRecord });
      }
    } catch (err) {
      if (err.status) return res.status(err.status).json({ error: 'Error', message: err.message });
      next(err);
    }
  }
);

// ============================================================================
// 6. POST /api/recycler/items/:id/recover-materials
// Quantified material yields logging (Copper, Aluminum, Gold, Cobalt, Plastics, etc.)
// Transitions item from 'dismantled' -> 'materials_recovered'
// ============================================================================
router.post(
  '/items/:id/recover-materials',
  authenticateToken,
  requireRole(ROLES.RECYCLER, ROLES.ADMIN),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const { materials } = req.body;
      const userId = req.user.id;
      const recyclerId = await resolveCallerRecyclerId(req);
      const isAdmin = req.user.role === ROLES.ADMIN;

      if (!Array.isArray(materials) || materials.length === 0) {
        return res.status(400).json({
          error: 'Bad Request',
          message: 'materials array is required and must contain at least one recovered material yield.',
        });
      }

      const validMaterials = ['copper', 'aluminum', 'gold', 'cobalt', 'plastics', 'rare_earths', 'steel', 'lithium', 'silver'];

      for (const m of materials) {
        if (!m.materialType || !validMaterials.includes(m.materialType.toLowerCase())) {
          return res.status(400).json({
            error: 'Bad Request',
            message: `Invalid materialType: "${m.materialType}". Permitted: ${validMaterials.join(', ')}.`,
          });
        }
        const qty = parseInt(m.quantityGrams, 10);
        if (isNaN(qty) || qty <= 0 || qty > 50000) {
          return res.status(400).json({
            error: 'Bad Request',
            message: `quantityGrams for ${m.materialType} must be a positive integer under 50,000g.`,
          });
        }
      }

      if (db.isConfigured()) {
        const result = await db.withTransaction(async (client) => {
          const check = await client.query(
            `SELECT ei.*, r.organization_name AS recycler_name
             FROM ewaste_items ei
             LEFT JOIN recyclers r ON ei.recycler_id = r.id
             WHERE ei.id = $1 FOR UPDATE OF ei`,
            [id]
          );

          if (check.rows.length === 0) {
            throw { status: 404, message: 'E-Waste item not found.' };
          }

          const existing = check.rows[0];

          if (!isAdmin && existing.recycler_id && existing.recycler_id !== recyclerId) {
            throw { status: 403, message: 'Access denied: Item not in your facility custody.' };
          }

          // Strict lifecycle transition: Must be 'dismantled'
          if (existing.current_status !== 'dismantled') {
            throw {
              status: 400,
              message: `Cannot record material recovery for item in "${existing.current_status}" status. Item must be in "dismantled" status.`,
            };
          }

          // Mass-balance validation: total recovered material weight cannot exceed recorded device input weight
          const totalRecoveredGrams = materials.reduce((sum, m) => sum + parseInt(m.quantityGrams, 10), 0);
          const inputWeightGrams = existing.approximate_weight_grams ? parseInt(existing.approximate_weight_grams, 10) : null;
          if (inputWeightGrams && totalRecoveredGrams > inputWeightGrams) {
            throw {
              status: 400,
              message: `Mass balance exceeded: total recovered weight (${totalRecoveredGrams}g) exceeds device input weight (${inputWeightGrams}g).`,
            };
          }

          const recoveryTimestamp = new Date();
          const insertedRecoveries = [];

          // 1. Insert each material recovery record
          for (const m of materials) {
            const ins = await client.query(
              `INSERT INTO material_recoveries (
                 ewaste_item_id, recycler_id, material_type, quantity_grams, recorded_by
               ) VALUES ($1, $2, $3, $4, $5)
               RETURNING *`,
              [id, recyclerId, m.materialType.toLowerCase(), parseInt(m.quantityGrams, 10), userId]
            );
            insertedRecoveries.push(ins.rows[0]);
          }

          // 2. Update ewaste_items status to 'materials_recovered'
          await client.query(
            `UPDATE ewaste_items
             SET current_status = 'materials_recovered',
                 updated_at = CURRENT_TIMESTAMP
             WHERE id = $1`,
            [id]
          );

          // 3. Append MATERIAL_RECOVERY journey event
          const dataHash = computeEventHash({
            event: 'MATERIAL_RECOVERY',
            waste_code: existing.waste_code,
            materials_count: materials.length,
            timestamp: recoveryTimestamp.toISOString(),
          });

          const breakdownStr = materials
            .map((m) => `${m.materialType}: ${m.quantityGrams}g`)
            .join(', ');

          const desc = `Material fractions refined and quantified. Fractions yield: ${breakdownStr}.`;

          await client.query(
            `INSERT INTO journey_events (
               ewaste_item_id, event_type, previous_status, new_status,
               actor_id, recycler_id, location_description,
               event_description, data_hash, blockchain_status, occurred_at
             ) VALUES ($1, 'MATERIAL_RECOVERY', 'dismantled', 'materials_recovered', $2, $3, $4, $5, $6, 'not_submitted', $7)`,
            [
              id,
              userId,
              recyclerId,
              existing.recycler_name || 'Hydrometallurgy Division',
              desc,
              dataHash,
              recoveryTimestamp,
            ]
          );

          return insertedRecoveries;
        });

        return res.status(200).json({
          success: true,
          message: 'Material recovery yields successfully recorded.',
          recoveries: result,
        });
      } else {
        const item = mockRecyclerItems.find((i) => i.id === id);
        if (!item) return res.status(404).json({ error: 'Not Found', message: 'Item not found.' });

        if (item.current_status !== 'dismantled') {
          return res.status(400).json({ error: 'Bad Request', message: 'Item must be dismantled first.' });
        }

        item.current_status = 'materials_recovered';
        const inserted = materials.map((m) => {
          const rec = {
            id: crypto.randomUUID(),
            ewaste_item_id: id,
            recycler_id: recyclerId,
            material_type: m.materialType.toLowerCase(),
            quantity_grams: parseInt(m.quantityGrams, 10),
            recorded_by: userId,
          };
          mockRecoveries.push(rec);
          return rec;
        });

        return res.status(200).json({ success: true, message: 'Material recoveries recorded.', recoveries: inserted });
      }
    } catch (err) {
      if (err.status) return res.status(err.status).json({ error: 'Error', message: err.message });
      next(err);
    }
  }
);

// ============================================================================
// 7. POST /api/recycler/items/:id/complete-recycling
// Final lifecycle completion & official recycling certificate minting
// Transitions item from 'materials_recovered' -> 'recycled' (Stage 9)
// ============================================================================
router.post(
  '/items/:id/complete-recycling',
  authenticateToken,
  requireRole(ROLES.RECYCLER, ROLES.ADMIN),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const { totalProcessedWeightGrams, certificateNotes } = req.body;
      const userId = req.user.id;
      const recyclerId = await resolveCallerRecyclerId(req);
      const isAdmin = req.user.role === ROLES.ADMIN;

      if (db.isConfigured()) {
        const result = await db.withTransaction(async (client) => {
          const check = await client.query(
            `SELECT ei.*, r.organization_name AS recycler_name, r.registration_or_license_reference
             FROM ewaste_items ei
             LEFT JOIN recyclers r ON ei.recycler_id = r.id
             WHERE ei.id = $1 FOR UPDATE OF ei`,
            [id]
          );

          if (check.rows.length === 0) {
            throw { status: 404, message: 'E-Waste item not found.' };
          }

          const existing = check.rows[0];

          if (!isAdmin && existing.recycler_id && existing.recycler_id !== recyclerId) {
            throw { status: 403, message: 'Access denied: Item not in your facility custody.' };
          }

          // Prevent duplicate certificate first
          const existingCert = await client.query(
            'SELECT id, certificate_number FROM recycling_certificates WHERE ewaste_item_id = $1',
            [id]
          );
          if (existingCert.rows.length > 0) {
            throw {
              status: 409,
              message: `Recycling certificate (${existingCert.rows[0].certificate_number}) has already been issued for this item.`,
            };
          }

          // Strict transition: Must be 'materials_recovered'
          if (existing.current_status !== 'materials_recovered') {
            throw {
              status: 400,
              message: `Cannot issue certificate for item in "${existing.current_status}" status. Materials must be recovered and quantified first.`,
            };
          }

          const completionTimestamp = new Date();
          const certNumber = generateCertificateNumber();
          const finalWeight = totalProcessedWeightGrams
            ? parseInt(totalProcessedWeightGrams, 10)
            : existing.approximate_weight_grams || 1000;

          // Compute cryptographic verification digest
          const verificationHash = crypto
            .createHash('sha256')
            .update(
              JSON.stringify({
                certificate_number: certNumber,
                item_code: existing.waste_code,
                recycler: existing.registration_or_license_reference,
                weight_grams: finalWeight,
                timestamp: completionTimestamp.toISOString(),
              })
            )
            .digest('hex');

          // 1. Insert recycling certificate
          const certRes = await client.query(
            `INSERT INTO recycling_certificates (
               ewaste_item_id, recycler_id, certificate_number, completion_date,
               total_processed_weight_grams, verification_hash
             ) VALUES ($1, $2, $3, CURRENT_DATE, $4, $5)
             RETURNING *`,
            [id, recyclerId, certNumber, finalWeight, verificationHash]
          );

          // 2. Update ewaste_items status to 'recycled'
          await client.query(
            `UPDATE ewaste_items
             SET current_status = 'recycled',
                 updated_at = CURRENT_TIMESTAMP
             WHERE id = $1`,
            [id]
          );

          // 3. Append RECYCLING_COMPLETION journey event
          const eventDataHash = computeEventHash({
            event: 'RECYCLING_COMPLETION',
            certificate_number: certNumber,
            verification_hash: verificationHash,
            timestamp: completionTimestamp.toISOString(),
          });

          const desc = `Recycling completion recorded on the platform (not a government-issued certificate). Certificate Number: ${certNumber}. Processed weight: ${finalWeight}g. ${certificateNotes || ''}`.trim();

          const journeyRes = await client.query(
            `INSERT INTO journey_events (
               ewaste_item_id, event_type, previous_status, new_status,
               actor_id, recycler_id, location_description,
               event_description, evidence_reference, data_hash, blockchain_status, occurred_at
             ) VALUES ($1, 'RECYCLING_COMPLETION', 'materials_recovered', 'recycled', $2, $3, $4, $5, $6, $7, 'not_submitted', $8)
             RETURNING *`,
            [
              id,
              userId,
              recyclerId,
              existing.recycler_name || 'Certified Recycling Plant',
              desc,
              certNumber,
              eventDataHash,
              completionTimestamp,
            ]
          );

          await enqueueOutboxJob({
            jobType: 'anchor_event',
            ewasteItemId: id,
            journeyEventId: journeyRes.rows[0].id,
            client,
          });

          return { certificate: certRes.rows[0], event: journeyRes.rows[0] };
        });

        if (result?.event) {
          anchorJourneyEvent(result.event).catch((err) =>
            console.warn(`[Recycling Completion Blockchain Anchor]: ${err.message}`)
          );
        }

        return res.status(201).json({
          success: true,
          message: 'Recycling completion confirmed and official certificate issued.',
          certificate: result.certificate || result,
        });
      } else {
        const item = mockRecyclerItems.find((i) => i.id === id);
        if (!item) return res.status(404).json({ error: 'Not Found', message: 'Item not found.' });

        const existingCert = mockCertificates.find((c) => c.ewaste_item_id === id);
        if (existingCert) {
          return res.status(409).json({
            error: 'Conflict',
            message: `Recycling certificate (${existingCert.certificate_number}) has already been issued for this item.`,
          });
        }

        if (item.current_status !== 'materials_recovered') {
          return res.status(400).json({
            error: 'Bad Request',
            message: `Cannot issue certificate for item in "${item.current_status}" status. Materials must be recovered first.`,
          });
        }

        item.current_status = 'recycled';
        const certNumber = generateCertificateNumber();
        const verificationHash = crypto.createHash('sha256').update(certNumber).digest('hex');

        const newCert = {
          id: crypto.randomUUID(),
          ewaste_item_id: id,
          recycler_id: recyclerId,
          certificate_number: certNumber,
          completion_date: new Date().toISOString().split('T')[0],
          total_processed_weight_grams: totalProcessedWeightGrams || item.approximate_weight_grams || 1000,
          verification_hash: verificationHash,
          created_at: new Date().toISOString(),
        };

        mockCertificates.unshift(newCert);

        const recEvent = {
          id: crypto.randomUUID(),
          ewaste_item_id: id,
          event_type: 'RECYCLING_COMPLETED',
          previous_status: 'materials_recovered',
          new_status: 'recycled',
          location_description: 'Certified Recycling Plant',
          event_description: `Final circular recycling completed and certified. Certificate: ${certNumber}`,
          evidence_reference: certNumber,
          data_hash: verificationHash,
          blockchain_transaction_hash: null,
          blockchain_network: null,
          blockchain_status: 'pending',
          occurred_at: newCert.created_at,
        };
        anchorJourneyEvent(recEvent).catch((err) =>
          console.warn(`[Recycling Completion Blockchain Anchor]: ${err.message}`)
        );

        return res.status(201).json({ success: true, message: 'Certificate issued.', certificate: newCert });
      }
    } catch (err) {
      if (err.status) return res.status(err.status).json({ error: 'Error', message: err.message });
      next(err);
    }
  }
);

// ============================================================================
// 8. GET /api/recycler/certificates/:id
// Get official certificate details & verification hash
// Object-level authorization: Enforces that customers only view certificates for their own items,
// and restricts unauthorized roles from reading internal certificates.
// ============================================================================
router.get(
  '/certificates/:id',
  authenticateToken,
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const callerRole = req.user.role;
      const callerId = req.user.id;

      // Collectors and Transporters cannot access internal recycling certificates
      if (callerRole === ROLES.COLLECTOR || callerRole === ROLES.TRANSPORTER) {
        return res.status(403).json({
          error: 'Forbidden',
          message: 'Access denied: Role lacks permission to inspect internal recycling certificates.',
        });
      }

      if (db.isConfigured()) {
        const query = `
          SELECT rc.*,
                 ei.waste_code, ei.device_type, ei.brand, ei.model, ei.owner_id,
                 r.organization_name AS recycler_name, r.registration_or_license_reference, r.address AS recycler_address
          FROM recycling_certificates rc
          JOIN ewaste_items ei ON rc.ewaste_item_id = ei.id
          JOIN recyclers r ON rc.recycler_id = r.id
          WHERE rc.id::text = $1 OR rc.certificate_number = $1 OR rc.ewaste_item_id::text = $1
        `;

        const certRes = await db.query(query, [id]);
        if (certRes.rows.length === 0) {
          return res.status(404).json({ error: 'Not Found', message: 'Certificate not found.' });
        }

        const cert = certRes.rows[0];

        // Object-level authorization: Customer can ONLY view certificates for items they own
        if (callerRole === ROLES.CUSTOMER && cert.owner_id !== callerId) {
          return res.status(403).json({
            error: 'Forbidden',
            message: 'Access denied: You can only view certificates for items you own.',
          });
        }

        // Also fetch recovered materials for this item
        const matRes = await db.query(
          `SELECT material_type, quantity_grams
           FROM material_recoveries
           WHERE ewaste_item_id = $1`,
          [cert.ewaste_item_id]
        );

        return res.status(200).json({
          success: true,
          certificate: {
            ...cert,
            recoveredMaterials: matRes.rows,
          },
        });
      } else {
        const cert = mockCertificates.find((c) => c.id === id || c.certificate_number === id || c.ewaste_item_id === id);
        if (!cert) return res.status(404).json({ error: 'Not Found', message: 'Certificate not found.' });

        // Object-level authorization check for mock items
        const item = mockRecyclerItems.find((i) => i.id === cert.ewaste_item_id);
        const ownerId = item?.owner_id || 'a1111111-1111-1111-1111-111111111111';
        if (callerRole === ROLES.CUSTOMER && ownerId !== callerId) {
          return res.status(403).json({
            error: 'Forbidden',
            message: 'Access denied: You can only view certificates for items you own.',
          });
        }

        const recoveredMaterials = mockRecoveries.filter((r) => r.ewaste_item_id === cert.ewaste_item_id);

        return res.status(200).json({
          success: true,
          certificate: {
            ...cert,
            waste_code: item?.waste_code || 'EW-2025-LAP-0891',
            brand: item?.brand || 'ThinkPad',
            model: item?.model || 'X1 Carbon Gen 8',
            device_type: item?.device_type || 'laptop',
            recycler_name: 'EcoTech Recyclers Pvt Ltd (Plant #4)',
            registration_or_license_reference: 'CPCB/E-WASTE/2021/KA-0492',
            recoveredMaterials,
          },
        });
      }
    } catch (err) {
      next(err);
    }
  }
);

// ============================================================================
// 9. GET /api/recycler/organizations
// Helper for admin to view authorized recycler facilities
// ============================================================================
router.get(
  '/organizations',
  authenticateToken,
  async (req, res, next) => {
    try {
      if (db.isConfigured()) {
        const result = await db.query(
          `SELECT id, organization_name, registration_or_license_reference, address, verification_status, is_active
           FROM recyclers
           WHERE is_active = true
           ORDER BY organization_name ASC`
        );
        return res.status(200).json({ success: true, recyclers: result.rows });
      } else if (process.env.NODE_ENV === 'test') {
        return res.status(200).json({ success: true, recyclers: [mockRecyclerOrg] });
      } else {
        return res.status(503).json({ error: 'Service Unavailable', message: 'PostgreSQL is required.' });
      }
    } catch (err) {
      next(err);
    }
  }
);

// ============================================================================
// 10. RECYCLER PICKUPS MANAGEMENT (Doorstep Queue, Agent Assignment, Collection)
// ============================================================================
router.get(
  '/pickups',
  authenticateToken,
  requireRole(ROLES.RECYCLER, ROLES.ADMIN),
  async (req, res, next) => {
    try {
      if (db.isConfigured()) {
        const query = `
          SELECT pr.*, ei.waste_code, ei.brand, ei.model, ei.device_type, ei.current_status as item_status,
                 u.full_name as customer_name, u.email as customer_email, u.phone as customer_phone
          FROM pickup_requests pr
          JOIN ewaste_items ei ON pr.ewaste_item_id = ei.id
          JOIN users u ON pr.customer_id = u.id
          ORDER BY pr.created_at DESC
        `;
        const result = await db.query(query);
        return res.status(200).json({ success: true, pickups: result.rows });
      } else if (process.env.NODE_ENV === 'test') {
        const list = mockPickups.map((p) => {
          const item = mockItems.find((i) => i.id === p.ewaste_item_id);
          return {
            id: p.id,
            ewaste_item_id: p.ewaste_item_id,
            waste_code: item?.waste_code || 'EW-DEVICE',
            brand: item?.brand || 'Standard',
            model: item?.model || '',
            device_type: item?.device_type || 'electronics',
            item_status: item?.current_status || 'pickup_requested',
            pickup_address: p.pickup_address,
            requested_pickup_date: p.requested_pickup_date,
            status: p.status,
            notes: p.notes,
            collector_name: p.collector_name || null,
            created_at: p.created_at,
          };
        });
        return res.status(200).json({ success: true, pickups: list });
      } else {
        return res.status(503).json({ error: 'Service Unavailable', message: 'PostgreSQL is required.' });
      }
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/pickups/:id/assign',
  authenticateToken,
  requireRole(ROLES.RECYCLER, ROLES.ADMIN),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const { agentName, vehicleNumber, scheduledDate } = req.body;

      const assignedAgent = (agentName && agentName.trim()) || 'Ramesh Kumar (Fleet Agent #12)';
      const assignedVehicle = (vehicleNumber && vehicleNumber.trim()) || 'KA-04-TR-8821';

      if (db.isConfigured()) {
        const updateRes = await db.query(
          `UPDATE pickup_requests 
           SET status = 'assigned',
               requested_pickup_date = COALESCE($1, requested_pickup_date),
               updated_at = CURRENT_TIMESTAMP
           WHERE id = $2
           RETURNING *`,
          [scheduledDate || null, id]
        );
        return res.status(200).json({ success: true, message: 'Collection agent assigned.', pickup: updateRes.rows[0] });
      } else if (process.env.NODE_ENV === 'test') {
        const pickup = mockPickups.find((p) => p.id === id);
        if (!pickup) return res.status(404).json({ error: 'Not Found', message: 'Pickup request not found.' });

        pickup.status = 'assigned';
        pickup.collector_name = assignedAgent;
        pickup.vehicle_number = assignedVehicle;
        if (scheduledDate) pickup.requested_pickup_date = scheduledDate;

        return res.status(200).json({
          success: true,
          message: 'Collection agent assigned.',
          pickup: {
            ...pickup,
            collector_name: assignedAgent,
            vehicle_number: assignedVehicle,
          },
        });
      } else {
        return res.status(503).json({ error: 'Service Unavailable', message: 'PostgreSQL is required.' });
      }
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/pickups/:id/collect',
  authenticateToken,
  requireRole(ROLES.RECYCLER, ROLES.ADMIN),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const { verifiedWeightGrams, collectionNotes } = req.body;

      if (db.isConfigured()) {
        const updateRes = await db.query(
          `UPDATE pickup_requests SET status = 'collected', updated_at = CURRENT_TIMESTAMP WHERE id = $1 RETURNING *`,
          [id]
        );
        const p = updateRes.rows[0];
        if (p) {
          await db.query(
            `UPDATE ewaste_items SET current_status = 'collected', updated_at = CURRENT_TIMESTAMP WHERE id = $1`,
            [p.ewaste_item_id]
          );
        }
        return res.status(200).json({ success: true, message: 'Pickup collected successfully.' });
      } else if (process.env.NODE_ENV === 'test') {
        const pickup = mockPickups.find((p) => p.id === id);
        if (!pickup) return res.status(404).json({ error: 'Not Found', message: 'Pickup request not found.' });

        pickup.status = 'collected';

        const item = mockItems.find((i) => i.id === pickup.ewaste_item_id);
        if (item) {
          item.current_status = 'collected';
          if (verifiedWeightGrams) item.approximate_weight_grams = parseInt(verifiedWeightGrams, 10);

          // Append journey event with canonical hashing
          const eventId = crypto.randomUUID();
          const occurredAt = new Date().toISOString();
          const canonical = computeCanonicalEventHash({
            eventId,
            ewasteItemId: item.id,
            eventType: 'COLLECTION',
            previousStatus: 'pickup_requested',
            newStatus: 'collected',
            occurredAt,
            locationDescription: pickup.pickup_address,
            evidenceReference: null,
            metadata: { pickupId: pickup.id },
          });

          const colEvent = {
            id: eventId,
            ewaste_item_id: item.id,
            event_type: 'COLLECTION',
            previous_status: 'pickup_requested',
            new_status: 'collected',
            location_description: pickup.pickup_address,
            event_description: collectionNotes?.trim() || 'Physical device collected from customer doorstep and custody transferred',
            data_hash: canonical.dataHash,
            blockchain_transaction_hash: null,
            blockchain_block_number: null,
            blockchain_network: 'localhost',
            blockchain_status: 'pending',
            occurred_at: occurredAt,
          };
          mockJourneyEvents.unshift(colEvent);

          anchorJourneyEvent(colEvent).catch((err) =>
            console.warn(`[Recycler Collection Blockchain Anchor]: ${err.message}`)
          );

          // Create delivered incoming shipment to recycler dock
          const newShipment = {
            id: crypto.randomUUID(),
            shipment_reference: `SHP-${new Date().getFullYear()}-REC-${crypto.randomInt(1000, 9999)}`,
            ewaste_item_id: item.id,
            waste_code: item.waste_code,
            device_type: item.device_type,
            brand: item.brand,
            model: item.model,
            origin_collection_center_id: 'b1111111-1111-1111-1111-111111111111',
            origin_center_name: pickup.pickup_address,
            destination_recycler_id: mockRecyclerOrg.id,
            destination_recycler_name: mockRecyclerOrg.organization_name,
            destination_collection_center_id: null,
            assigned_transporter_id: 'a5555555-5555-5555-5555-555555555555',
            transporter_name: pickup.collector_name || 'Ramesh Kumar (Fleet Agent #12)',
            vehicle_number: pickup.vehicle_number || 'KA-04-TR-8821',
            status: 'delivered',
            dispatched_at: new Date().toISOString(),
            delivered_at: new Date().toISOString(),
            received_at: null,
            received_by: null,
            handoff_notes: 'Transit from doorstep collection',
            created_at: new Date().toISOString(),
          };

          mockShipments.unshift(newShipment);
        }

        return res.status(200).json({
          success: true,
          message: 'Doorstep pickup collected successfully. Item has arrived at Gate Intake.',
          pickup,
        });
      } else {
        return res.status(503).json({ error: 'Service Unavailable', message: 'PostgreSQL is required.' });
      }
    } catch (err) {
      next(err);
    }
  }
);

export default router;
