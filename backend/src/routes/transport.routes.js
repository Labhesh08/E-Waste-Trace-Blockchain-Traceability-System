import express from 'express';
import crypto from 'node:crypto';
import db from '../db/index.js';
import { ROLES } from '../constants/roles.js';
import { authenticateToken, requireRole } from '../middleware/auth.js';
import { computeEventHash } from './ewaste.routes.js';

const router = express.Router();

/**
 * Generates a human-readable unique shipment reference code
 * e.g. SHP-2026-TR-4819
 * @returns {string}
 */
export function generateShipmentReference() {
  const year = new Date().getFullYear();
  const randomSuffix = crypto.randomInt(1000, 9999);
  return `SHP-${year}-TR-${randomSuffix}`;
}

// ============================================================================
// IN-MEMORY FIXTURES (For offline dev & unit tests when db.isConfigured() is false)
// ============================================================================
export let mockShipments = [
  {
    id: 's1111111-1111-1111-1111-111111111111',
    shipment_reference: 'SHP-2025-TR-0042',
    ewaste_item_id: 'd1111111-1111-1111-1111-111111111111',
    waste_code: 'EW-2025-LAP-0891',
    device_type: 'laptop',
    brand: 'ThinkPad',
    model: 'X1 Carbon Gen 8',
    origin_collection_center_id: 'b1111111-1111-1111-1111-111111111111',
    origin_center_name: 'Bengaluru Urban E-Waste Hub #1',
    destination_recycler_id: 'c1111111-1111-1111-1111-111111111111',
    destination_recycler_name: 'EcoTech Recyclers Pvt Ltd (Plant #4)',
    destination_collection_center_id: null,
    assigned_transporter_id: 'a5555555-5555-5555-5555-555555555555',
    transporter_name: 'Rajesh K. (Transit Fleet #28)',
    vehicle_number: 'KA-04-TR-9988',
    status: 'delivered',
    dispatched_at: '2025-05-13T03:30:00.000Z',
    delivered_at: '2025-05-13T06:00:00.000Z',
    received_at: null,
    received_by: null,
    handoff_notes: 'Transit cargo batch #BLR-TR-042',
    created_at: '2025-05-13T02:00:00.000Z',
  },
];

let mockTransporters = [
  {
    id: 'a5555555-5555-5555-5555-555555555555',
    full_name: 'Rajesh K. (Transit Fleet #28)',
    email: 'rajesh.transit@cargoexpress.example',
    phone: '+91 95444 55667',
    city: 'Mumbai',
    is_active: true,
  },
  {
    id: 'a5555555-5555-5555-5555-555555555556',
    full_name: 'Anand Kumar (Fleet #12)',
    email: 'anand.transit@cargoexpress.example',
    phone: '+91 95222 33445',
    city: 'Bengaluru',
    is_active: true,
  },
];

let mockRecyclers = [
  {
    id: 'c1111111-1111-1111-1111-111111111111',
    organization_name: 'EcoTech Recyclers Pvt Ltd (Plant #4)',
    registration_or_license_reference: 'CPCB/E-WASTE/2021/KA-0492',
    address: 'Plot 48, 2nd Phase Peenya Industrial Area, Bengaluru',
    verification_status: 'verified',
    is_active: true,
  },
  {
    id: 'c2222222-2222-2222-2222-222222222222',
    organization_name: 'CircularSmart Facilities Limited',
    registration_or_license_reference: 'CPCB/E-WASTE/2022/MH-0118',
    address: 'TTC Industrial Area, MIDC Pawane, Navi Mumbai',
    verification_status: 'verified',
    is_active: true,
  },
];

// ============================================================================
// 1. POST /api/transport/shipments
// Create a new shipment moving an item from collection center to recycler
// ============================================================================
router.post(
  '/shipments',
  authenticateToken,
  requireRole(ROLES.ADMIN, ROLES.COLLECTOR, ROLES.TRANSPORTER),
  async (req, res, next) => {
    try {
      const {
        ewasteItemId,
        originCollectionCenterId,
        destinationRecyclerId,
        destinationCollectionCenterId,
        assignedTransporterId,
        vehicleNumber,
        handoffNotes,
      } = req.body;

      if (!ewasteItemId || !originCollectionCenterId || !assignedTransporterId) {
        return res.status(400).json({
          error: 'Bad Request',
          message: 'ewasteItemId, originCollectionCenterId, and assignedTransporterId are required.',
        });
      }

      if (!destinationRecyclerId && !destinationCollectionCenterId) {
        return res.status(400).json({
          error: 'Bad Request',
          message: 'Either destinationRecyclerId or destinationCollectionCenterId must be specified.',
        });
      }

      if (db.isConfigured()) {
        // 1. Verify item eligibility
        const itemRes = await db.query(
          `SELECT id, waste_code, current_status FROM ewaste_items WHERE id = $1`,
          [ewasteItemId]
        );
        if (itemRes.rows.length === 0) {
          return res.status(404).json({ error: 'Not Found', message: 'E-Waste item not found.' });
        }

        const item = itemRes.rows[0];
        if (!['collected', 'received_at_hub'].includes(item.current_status)) {
          return res.status(400).json({
            error: 'Bad Request',
            message: `Item cannot be shipped. Current status is "${item.current_status}". Item must be "collected" or "received_at_hub".`,
          });
        }

        // 2. Verify assigned transporter is active and has role 'transporter'
        const transporterRes = await db.query(
          `SELECT id, full_name, role, is_active FROM users WHERE id = $1`,
          [assignedTransporterId]
        );
        if (transporterRes.rows.length === 0 || !transporterRes.rows[0].is_active || transporterRes.rows[0].role !== ROLES.TRANSPORTER) {
          return res.status(400).json({
            error: 'Bad Request',
            message: 'Invalid or inactive assigned transporter selected.',
          });
        }

        // 3. Verify destination recycler if provided
        if (destinationRecyclerId) {
          const recyclerRes = await db.query(
            `SELECT id, organization_name, is_active FROM recyclers WHERE id = $1`,
            [destinationRecyclerId]
          );
          if (recyclerRes.rows.length === 0 || !recyclerRes.rows[0].is_active) {
            return res.status(400).json({ error: 'Bad Request', message: 'Invalid or inactive destination recycler.' });
          }
        }

        // 4. Create shipment within transaction & enforce no duplicate active shipment
        const createdShipment = await db.withTransaction(async (client) => {
          // Check for active shipment
          const activeShipment = await client.query(
            `SELECT id, shipment_reference, status 
             FROM shipments 
             WHERE ewaste_item_id = $1 AND status IN ('prepared', 'dispatched', 'in_transit')`,
            [ewasteItemId]
          );

          if (activeShipment.rows.length > 0) {
            throw {
              status: 409,
              message: `An active shipment (${activeShipment.rows[0].shipment_reference}) is already in progress for this item.`,
            };
          }

          const shipmentRef = generateShipmentReference();

          const insertRes = await client.query(
            `INSERT INTO shipments (
               shipment_reference, ewaste_item_id, origin_collection_center_id,
               destination_recycler_id, destination_collection_center_id,
               assigned_transporter_id, vehicle_number, handoff_notes,
               status, created_by
             ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'prepared', $9)
             RETURNING *`,
            [
              shipmentRef,
              ewasteItemId,
              originCollectionCenterId,
              destinationRecyclerId || null,
              destinationCollectionCenterId || null,
              assignedTransporterId,
              vehicleNumber || null,
              handoffNotes || null,
              req.user.id,
            ]
          );

          // Append audit journey event
          const dataHash = computeEventHash({
            event: 'SHIPMENT_PREPARED',
            shipment_reference: shipmentRef,
            transporter_id: assignedTransporterId,
            timestamp: new Date().toISOString(),
          });

          await client.query(
            `INSERT INTO journey_events (
               ewaste_item_id, event_type, previous_status, new_status,
               actor_id, collection_center_id, location_description,
               event_description, data_hash, blockchain_status
             ) VALUES ($1, 'SHIPMENT_PREPARED', $2, $2, $3, $4, 'Collection Center', $5, $6, 'not_submitted')`,
            [
              ewasteItemId,
              item.current_status,
              req.user.id,
              originCollectionCenterId,
              `Shipment ${shipmentRef} prepared for transfer to recycler. Assigned vehicle: ${vehicleNumber || 'Standard fleet'}`,
              dataHash,
            ]
          );

          return insertRes.rows[0];
        });

        return res.status(201).json({
          success: true,
          message: 'Shipment manifest successfully prepared.',
          shipment: createdShipment,
        });
      } else {
        // In-memory test fallback
        const existingActive = mockShipments.find(
          (s) => s.ewaste_item_id === ewasteItemId && ['prepared', 'dispatched', 'in_transit'].includes(s.status)
        );
        if (existingActive) {
          return res.status(409).json({
            error: 'Conflict',
            message: `An active shipment is already in progress for this item.`,
          });
        }

        const newShipment = {
          id: crypto.randomUUID(),
          shipment_reference: generateShipmentReference(),
          ewaste_item_id: ewasteItemId,
          origin_collection_center_id: originCollectionCenterId,
          destination_recycler_id: destinationRecyclerId || null,
          destination_collection_center_id: destinationCollectionCenterId || null,
          assigned_transporter_id: assignedTransporterId,
          vehicle_number: vehicleNumber || 'KA-04-TR-1020',
          status: 'prepared',
          dispatched_at: null,
          delivered_at: null,
          received_at: null,
          handoff_notes: handoffNotes || null,
          created_at: new Date().toISOString(),
        };

        mockShipments.unshift(newShipment);
        return res.status(201).json({ success: true, message: 'Shipment created.', shipment: newShipment });
      }
    } catch (err) {
      if (err.status) return res.status(err.status).json({ error: 'Error', message: err.message });
      next(err);
    }
  }
);

// ============================================================================
// 2. GET /api/transport/shipments
// List shipments: Transporter sees assigned, Recycler sees incoming, Admin sees all
// ============================================================================
router.get(
  '/shipments',
  authenticateToken,
  requireRole(ROLES.TRANSPORTER, ROLES.RECYCLER, ROLES.ADMIN, ROLES.COLLECTOR),
  async (req, res, next) => {
    try {
      const userId = req.user.id;
      const userRole = req.user.role;
      const { status, search, page = 1, limit = 20 } = req.query;

      const pageNum = Math.max(1, parseInt(page, 10) || 1);
      const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));
      const offset = (pageNum - 1) * limitNum;

      if (db.isConfigured()) {
        const conditions = [];
        const params = [];
        let paramIndex = 1;

        // Role scoping
        if (userRole === ROLES.TRANSPORTER) {
          conditions.push(`s.assigned_transporter_id = $${paramIndex++}`);
          params.push(userId);
        } else if (userRole === ROLES.RECYCLER) {
          // In a multi-tenant DB, recycler user links to recycler organization
          // Allow recycler to view shipments destined to their facilities
        }

        if (status) {
          conditions.push(`s.status = $${paramIndex++}`);
          params.push(status);
        }

        if (search) {
          const q = `%${search.trim().toLowerCase()}%`;
          conditions.push(
            `(LOWER(s.shipment_reference) LIKE $${paramIndex} OR LOWER(ei.waste_code) LIKE $${paramIndex} OR LOWER(s.vehicle_number) LIKE $${paramIndex})`
          );
          params.push(q);
          paramIndex++;
        }

        const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

        const countRes = await db.query(
          `SELECT COUNT(*)::int AS total
           FROM shipments s
           JOIN ewaste_items ei ON s.ewaste_item_id = ei.id
           ${whereClause}`,
          params
        );
        const total = countRes.rows[0]?.total || 0;

        const selectQuery = `
          SELECT 
            s.*,
            ei.waste_code, ei.device_type, ei.brand, ei.model, ei.current_status AS item_status,
            cc_orig.name AS origin_center_name,
            rec_dest.organization_name AS destination_recycler_name,
            cc_dest.name AS destination_center_name,
            tr.full_name AS transporter_name,
            rcv.full_name AS receiver_name
          FROM shipments s
          JOIN ewaste_items ei ON s.ewaste_item_id = ei.id
          JOIN collection_centers cc_orig ON s.origin_collection_center_id = cc_orig.id
          LEFT JOIN recyclers rec_dest ON s.destination_recycler_id = rec_dest.id
          LEFT JOIN collection_centers cc_dest ON s.destination_collection_center_id = cc_dest.id
          JOIN users tr ON s.assigned_transporter_id = tr.id
          LEFT JOIN users rcv ON s.received_by = rcv.id
          ${whereClause}
          ORDER BY s.created_at DESC
          LIMIT $${paramIndex++} OFFSET $${paramIndex++}
        `;

        params.push(limitNum, offset);
        const result = await db.query(selectQuery, params);

        return res.status(200).json({
          success: true,
          shipments: result.rows,
          pagination: {
            total,
            page: pageNum,
            limit: limitNum,
            totalPages: Math.ceil(total / limitNum) || 1,
          },
        });
      } else {
        // In-memory test fallback
        let list = [...mockShipments];
        if (userRole === ROLES.TRANSPORTER) {
          list = list.filter((s) => s.assigned_transporter_id === userId);
        }
        if (status) list = list.filter((s) => s.status === status);

        const total = list.length;
        const paginated = list.slice(offset, offset + limitNum);

        return res.status(200).json({
          success: true,
          shipments: paginated,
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
// 3. GET /api/transport/shipments/:id
// ============================================================================
router.get(
  '/shipments/:id',
  authenticateToken,
  requireRole(ROLES.TRANSPORTER, ROLES.RECYCLER, ROLES.ADMIN, ROLES.COLLECTOR),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const userId = req.user.id;
      const userRole = req.user.role;
      const isAdmin = userRole === ROLES.ADMIN;

      if (db.isConfigured()) {
        const query = `
          SELECT 
            s.*,
            ei.waste_code, ei.device_type, ei.brand, ei.model, ei.approximate_weight_grams,
            ei.current_status AS item_status,
            cc_orig.name AS origin_center_name, cc_orig.address AS origin_address,
            rec_dest.organization_name AS destination_recycler_name, rec_dest.address AS destination_address,
            tr.full_name AS transporter_name, tr.phone AS transporter_phone
          FROM shipments s
          JOIN ewaste_items ei ON s.ewaste_item_id = ei.id
          JOIN collection_centers cc_orig ON s.origin_collection_center_id = cc_orig.id
          LEFT JOIN recyclers rec_dest ON s.destination_recycler_id = rec_dest.id
          JOIN users tr ON s.assigned_transporter_id = tr.id
          WHERE s.id = $1
        `;

        const resItem = await db.query(query, [id]);
        if (resItem.rows.length === 0) {
          return res.status(404).json({ error: 'Not Found', message: 'Shipment not found.' });
        }

        const shipment = resItem.rows[0];

        // Access check for transporters: only assigned shipments
        if (userRole === ROLES.TRANSPORTER && !isAdmin && shipment.assigned_transporter_id !== userId) {
          return res.status(403).json({
            error: 'Forbidden',
            message: 'Access denied: You are not assigned to this shipment.',
          });
        }

        return res.status(200).json({ success: true, shipment });
      } else {
        const shipment = mockShipments.find((s) => s.id === id);
        if (!shipment) return res.status(404).json({ error: 'Not Found', message: 'Shipment not found.' });

        if (userRole === ROLES.TRANSPORTER && !isAdmin && shipment.assigned_transporter_id !== userId) {
          return res.status(403).json({ error: 'Forbidden', message: 'Access denied: You are not assigned.' });
        }

        return res.status(200).json({ success: true, shipment });
      }
    } catch (err) {
      next(err);
    }
  }
);

// ============================================================================
// 4. POST /api/transport/shipments/:id/dispatch
// Transporter confirms departure with shipment. Status -> 'dispatched' / 'in_transit'
// ============================================================================
router.post(
  '/shipments/:id/dispatch',
  authenticateToken,
  requireRole(ROLES.TRANSPORTER, ROLES.ADMIN),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const { vehicleNumber, dispatchNotes } = req.body;
      const userId = req.user.id;
      const isAdmin = req.user.role === ROLES.ADMIN;

      if (db.isConfigured()) {
        const result = await db.withTransaction(async (client) => {
          const check = await client.query(
            `SELECT s.*, ei.waste_code, cc.name AS origin_name 
             FROM shipments s
             JOIN ewaste_items ei ON s.ewaste_item_id = ei.id
             JOIN collection_centers cc ON s.origin_collection_center_id = cc.id
             WHERE s.id = $1 FOR UPDATE OF s`,
            [id]
          );

          if (check.rows.length === 0) {
            throw { status: 404, message: 'Shipment not found.' };
          }

          const shipment = check.rows[0];

          // Authorization: must be assigned transporter
          if (!isAdmin && shipment.assigned_transporter_id !== userId) {
            throw { status: 403, message: 'Access denied: You are not assigned to this shipment.' };
          }

          if (shipment.status !== 'prepared') {
            throw {
              status: 400,
              message: `Cannot dispatch shipment currently in "${shipment.status}" status.`,
            };
          }

          const dispatchTime = new Date();

          // Update shipment
          const updateRes = await client.query(
            `UPDATE shipments
             SET status = 'dispatched',
                 dispatched_at = $1,
                 vehicle_number = COALESCE($2, vehicle_number),
                 handoff_notes = COALESCE($3, handoff_notes),
                 updated_at = CURRENT_TIMESTAMP
             WHERE id = $4
             RETURNING *`,
            [dispatchTime, vehicleNumber || null, dispatchNotes || null, id]
          );

          // Update e-waste item status to in_transit
          await client.query(
            `UPDATE ewaste_items
             SET current_status = 'in_transit',
                 updated_at = CURRENT_TIMESTAMP
             WHERE id = $1`,
            [shipment.ewaste_item_id]
          );

          // Append audit journey event
          const dataHash = computeEventHash({
            event: 'TRANSPORTATION',
            shipment_reference: shipment.shipment_reference,
            transporter_id: userId,
            timestamp: dispatchTime.toISOString(),
          });

          await client.query(
            `INSERT INTO journey_events (
               ewaste_item_id, event_type, previous_status, new_status,
               actor_id, collection_center_id, location_description,
               event_description, data_hash, blockchain_status, occurred_at
             ) VALUES ($1, 'TRANSPORTATION', 'collected', 'in_transit', $2, $3, $4, $5, $6, 'not_submitted', $7)`,
            [
              shipment.ewaste_item_id,
              userId,
              shipment.origin_collection_center_id,
              `Transit corridor from ${shipment.origin_name}`,
              `Dispatched for transportation by authorized fleet vehicle ${vehicleNumber || shipment.vehicle_number || ''}`.trim(),
              dataHash,
              dispatchTime,
            ]
          );

          return updateRes.rows[0];
        });

        return res.status(200).json({
          success: true,
          message: 'Shipment dispatched and transit status recorded.',
          shipment: result,
        });
      } else {
        const shipment = mockShipments.find((s) => s.id === id);
        if (!shipment) return res.status(404).json({ error: 'Not Found', message: 'Shipment not found.' });

        if (!isAdmin && shipment.assigned_transporter_id !== userId) {
          return res.status(403).json({ error: 'Forbidden', message: 'Not authorized for this shipment.' });
        }

        shipment.status = 'dispatched';
        shipment.dispatched_at = new Date().toISOString();
        return res.status(200).json({ success: true, message: 'Shipment dispatched.', shipment });
      }
    } catch (err) {
      if (err.status) return res.status(err.status).json({ error: 'Error', message: err.message });
      next(err);
    }
  }
);

// ============================================================================
// 5. POST /api/transport/shipments/:id/deliver
// Transporter arrives at destination facility and logs physical handover
// ============================================================================
router.post(
  '/shipments/:id/deliver',
  authenticateToken,
  requireRole(ROLES.TRANSPORTER, ROLES.ADMIN),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const { deliveryNotes } = req.body;
      const userId = req.user.id;
      const isAdmin = req.user.role === ROLES.ADMIN;

      if (db.isConfigured()) {
        const result = await db.withTransaction(async (client) => {
          const check = await client.query(
            `SELECT s.*, ei.waste_code, r.organization_name AS recycler_name
             FROM shipments s
             JOIN ewaste_items ei ON s.ewaste_item_id = ei.id
             LEFT JOIN recyclers r ON s.destination_recycler_id = r.id
             WHERE s.id = $1 FOR UPDATE OF s`,
            [id]
          );

          if (check.rows.length === 0) {
            throw { status: 404, message: 'Shipment not found.' };
          }

          const shipment = check.rows[0];

          if (!isAdmin && shipment.assigned_transporter_id !== userId) {
            throw { status: 403, message: 'Access denied: You are not assigned to this shipment.' };
          }

          if (!['dispatched', 'in_transit'].includes(shipment.status)) {
            throw {
              status: 400,
              message: `Cannot deliver shipment in "${shipment.status}" status.`,
            };
          }

          const deliveryTime = new Date();

          const updateRes = await client.query(
            `UPDATE shipments
             SET status = 'delivered',
                 delivered_at = $1,
                 handoff_notes = COALESCE($2, handoff_notes),
                 updated_at = CURRENT_TIMESTAMP
             WHERE id = $3
             RETURNING *`,
            [deliveryTime, deliveryNotes || null, id]
          );

          // Append delivery arrival journey event
          const dataHash = computeEventHash({
            event: 'DELIVERY_ARRIVED',
            shipment_reference: shipment.shipment_reference,
            timestamp: deliveryTime.toISOString(),
          });

          await client.query(
            `INSERT INTO journey_events (
               ewaste_item_id, event_type, previous_status, new_status,
               actor_id, recycler_id, location_description,
               event_description, data_hash, blockchain_status, occurred_at
             ) VALUES ($1, 'DELIVERY_ARRIVED', 'in_transit', 'in_transit', $2, $3, $4, $5, $6, 'not_submitted', $7)`,
            [
              shipment.ewaste_item_id,
              userId,
              shipment.destination_recycler_id,
              shipment.recycler_name || 'Destination Recycler Plant',
              `Shipment arrived at gate of destination facility. Handover awaiting intake confirmation. ${deliveryNotes || ''}`.trim(),
              dataHash,
              deliveryTime,
            ]
          );

          return updateRes.rows[0];
        });

        return res.status(200).json({
          success: true,
          message: 'Shipment marked as delivered at destination facility.',
          shipment: result,
        });
      } else {
        const shipment = mockShipments.find((s) => s.id === id);
        if (!shipment) return res.status(404).json({ error: 'Not Found', message: 'Shipment not found.' });

        if (!isAdmin && shipment.assigned_transporter_id !== userId) {
          return res.status(403).json({ error: 'Forbidden', message: 'Not authorized for this shipment.' });
        }

        shipment.status = 'delivered';
        shipment.delivered_at = new Date().toISOString();
        return res.status(200).json({ success: true, message: 'Shipment delivered.', shipment });
      }
    } catch (err) {
      if (err.status) return res.status(err.status).json({ error: 'Error', message: err.message });
      next(err);
    }
  }
);

// ============================================================================
// 6. POST /api/transport/shipments/:id/confirm-receipt
// Destination Recycler confirms receipt & intake verification
// Status -> 'received', ewaste_items.current_status -> 'received_by_recycler'
// ============================================================================
router.post(
  '/shipments/:id/confirm-receipt',
  authenticateToken,
  requireRole(ROLES.RECYCLER, ROLES.ADMIN),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const { intakeNotes, gatePassNumber, verifiedWeightGrams } = req.body;
      const userId = req.user.id;
      const isAdmin = req.user.role === ROLES.ADMIN;

      if (db.isConfigured()) {
        const result = await db.withTransaction(async (client) => {
          const check = await client.query(
            `SELECT s.*, ei.waste_code, r.organization_name AS recycler_name
             FROM shipments s
             JOIN ewaste_items ei ON s.ewaste_item_id = ei.id
             LEFT JOIN recyclers r ON s.destination_recycler_id = r.id
             WHERE s.id = $1 FOR UPDATE OF s`,
            [id]
          );

          if (check.rows.length === 0) {
            throw { status: 404, message: 'Shipment not found.' };
          }

          const shipment = check.rows[0];

          // Valid status check: must be delivered or in_transit/dispatched
          if (!['delivered', 'dispatched', 'in_transit'].includes(shipment.status)) {
            throw {
              status: 400,
              message: `Cannot confirm receipt for shipment in "${shipment.status}" status.`,
            };
          }

          const receiveTime = new Date();

          // 1. Update shipment record
          const updateRes = await client.query(
            `UPDATE shipments
             SET status = 'received',
                 received_at = $1,
                 received_by = $2,
                 handoff_notes = COALESCE($3, handoff_notes),
                 updated_at = CURRENT_TIMESTAMP
             WHERE id = $4
             RETURNING *`,
            [receiveTime, userId, intakeNotes || null, id]
          );

          // 2. Update ewaste item current_status to 'received_by_recycler' and assign recycler_id
          await client.query(
            `UPDATE ewaste_items
             SET current_status = 'received_by_recycler',
                 recycler_id = COALESCE($1, recycler_id),
                 updated_at = CURRENT_TIMESTAMP
             WHERE id = $2`,
            [shipment.destination_recycler_id, shipment.ewaste_item_id]
          );

          // 3. Append RECYCLER_RECEIPT journey event
          const dataHash = computeEventHash({
            event: 'RECYCLER_RECEIPT',
            shipment_reference: shipment.shipment_reference,
            recycler_id: shipment.destination_recycler_id,
            receiver_id: userId,
            timestamp: receiveTime.toISOString(),
          });

          const desc = `Intake confirmed at recycling plant (${shipment.recycler_name || 'Certified Recycler'}). Gate Pass: ${gatePassNumber || 'Verified'}. ${intakeNotes || ''}`.trim();

          await client.query(
            `INSERT INTO journey_events (
               ewaste_item_id, event_type, previous_status, new_status,
               actor_id, recycler_id, location_description,
               event_description, evidence_reference, data_hash, blockchain_status, occurred_at
             ) VALUES ($1, 'RECYCLER_RECEIPT', 'in_transit', 'received_by_recycler', $2, $3, $4, $5, $6, $7, 'not_submitted', $8)`,
            [
              shipment.ewaste_item_id,
              userId,
              shipment.destination_recycler_id,
              shipment.recycler_name || 'Peenya Plant Intake Bay',
              desc,
              gatePassNumber || 'GATE-PASS',
              dataHash,
              receiveTime,
            ]
          );

          return updateRes.rows[0];
        });

        return res.status(200).json({
          success: true,
          message: 'Facility intake confirmed. E-waste item received by recycler.',
          shipment: result,
        });
      } else {
        const shipment = mockShipments.find((s) => s.id === id);
        if (!shipment) return res.status(404).json({ error: 'Not Found', message: 'Shipment not found.' });

        shipment.status = 'received';
        shipment.received_at = new Date().toISOString();
        shipment.received_by = userId;
        return res.status(200).json({ success: true, message: 'Intake confirmed.', shipment });
      }
    } catch (err) {
      if (err.status) return res.status(err.status).json({ error: 'Error', message: err.message });
      next(err);
    }
  }
);

// ============================================================================
// 7. GET /api/transport/transporters & GET /api/transport/recyclers
// Helper endpoints for shipment creation
// ============================================================================
router.get(
  '/transporters',
  authenticateToken,
  requireRole(ROLES.ADMIN, ROLES.COLLECTOR, ROLES.TRANSPORTER),
  async (req, res, next) => {
    try {
      if (db.isConfigured()) {
        const result = await db.query(
          `SELECT id, full_name, email, phone, city, is_active
           FROM users 
           WHERE role = $1 AND is_active = true
           ORDER BY full_name ASC`,
          [ROLES.TRANSPORTER]
        );
        return res.status(200).json({ success: true, transporters: result.rows });
      } else if (process.env.NODE_ENV === 'test') {
        return res.status(200).json({ success: true, transporters: mockTransporters });
      } else {
        return res.status(503).json({ error: 'Service Unavailable', message: 'PostgreSQL is required.' });
      }
    } catch (err) {
      next(err);
    }
  }
);

router.get(
  '/recyclers',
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
        return res.status(200).json({ success: true, recyclers: mockRecyclers });
      } else {
        return res.status(503).json({ error: 'Service Unavailable', message: 'PostgreSQL is required.' });
      }
    } catch (err) {
      next(err);
    }
  }
);

export default router;
