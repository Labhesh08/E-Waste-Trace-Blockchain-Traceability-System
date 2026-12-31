import express from 'express';
import crypto from 'node:crypto';
import db from '../db/index.js';
import { ROLES } from '../constants/roles.js';
import { authenticateToken, requireRole } from '../middleware/auth.js';
import { computeEventHash, mockPickups } from './ewaste.routes.js';
import { computeCanonicalEventHash } from '../services/hashing.service.js';
import { anchorJourneyEvent } from '../services/anchoring.service.js';
import { enqueueOutboxJob } from '../services/outbox.service.js';

const router = express.Router();

// ============================================================================
// IN-MEMORY FIXTURES (For offline dev & unit tests when db.isConfigured() is false)
// ============================================================================


let mockCollectors = [
  {
    id: 'a4444444-4444-4444-4444-444444444444',
    full_name: 'Vikram M. (Collector #14)',
    email: 'vikram.collector@greenroute.example',
    phone: '+91 96333 44556',
    city: 'Bengaluru',
    is_active: true,
  },
  {
    id: 'a4444444-4444-4444-4444-444444444445',
    full_name: 'Sunil Verma (Collector #22)',
    email: 'sunil.collector@greenroute.example',
    phone: '+91 96111 22334',
    city: 'Mumbai',
    is_active: true,
  },
];

let mockCenters = [
  {
    id: 'b1111111-1111-1111-1111-111111111111',
    name: 'Bengaluru Urban E-Waste Hub #1',
    address: '12 Industrial Suburb, Yeshwanthpur',
    city: 'Bengaluru',
    state: 'Karnataka',
    postal_code: '560022',
  },
  {
    id: 'b2222222-2222-2222-2222-222222222222',
    name: 'Mumbai Western Transit Hub',
    address: 'B-Wing, MIDC Andheri East',
    city: 'Mumbai',
    state: 'Maharashtra',
    postal_code: '400093',
  },
];

// ============================================================================
// 1. GET /api/collection/pickups
// Staff & Admin queue: Collector sees assigned pickups, Admin sees all
// ============================================================================
router.get(
  '/pickups',
  authenticateToken,
  requireRole(ROLES.COLLECTOR, ROLES.ADMIN),
  async (req, res, next) => {
    try {
      const userId = req.user.id;
      const isAdmin = req.user.role === ROLES.ADMIN;
      const { status, search, collector_id, page = 1, limit = 20 } = req.query;

      const pageNum = Math.max(1, parseInt(page, 10) || 1);
      const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));
      const offset = (pageNum - 1) * limitNum;

      if (db.isConfigured()) {
        const conditions = [];
        const params = [];
        let paramIndex = 1;

        // Role restriction: Collectors ONLY see jobs assigned to them
        if (!isAdmin) {
          conditions.push(`pr.assigned_collector_id = $${paramIndex++}`);
          params.push(userId);
        } else if (collector_id) {
          conditions.push(`pr.assigned_collector_id = $${paramIndex++}`);
          params.push(collector_id);
        }

        if (status) {
          conditions.push(`pr.status = $${paramIndex++}`);
          params.push(status);
        }

        if (search) {
          const q = `%${search.trim().toLowerCase()}%`;
          conditions.push(
            `(LOWER(ei.waste_code) LIKE $${paramIndex} OR LOWER(ei.brand) LIKE $${paramIndex} OR LOWER(u.full_name) LIKE $${paramIndex} OR LOWER(pr.pickup_address) LIKE $${paramIndex})`
          );
          params.push(q);
          paramIndex++;
        }

        const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

        // Count total
        const countRes = await db.query(
          `SELECT COUNT(*)::int AS total
           FROM pickup_requests pr
           JOIN ewaste_items ei ON pr.ewaste_item_id = ei.id
           JOIN users u ON pr.customer_id = u.id
           ${whereClause}`,
          params
        );
        const total = countRes.rows[0]?.total || 0;

        // Fetch records
        const selectQuery = `
          SELECT 
            pr.id,
            pr.ewaste_item_id,
            pr.customer_id,
            pr.collection_center_id,
            pr.assigned_collector_id,
            pr.requested_pickup_date,
            pr.pickup_address,
            pr.operational_details,
            pr.status,
            pr.notes,
            pr.collected_at,
            pr.received_at_hub_at,
            pr.reassignment_reason,
            pr.created_at,
            pr.updated_at,
            ei.waste_code,
            ei.device_type,
            ei.brand,
            ei.model,
            ei.condition,
            ei.approximate_weight_grams,
            ei.current_status AS item_status,
            u.full_name AS customer_name,
            u.email AS customer_email,
            u.phone AS customer_phone,
            cc.name AS collection_center_name,
            col.full_name AS collector_name
          FROM pickup_requests pr
          JOIN ewaste_items ei ON pr.ewaste_item_id = ei.id
          JOIN users u ON pr.customer_id = u.id
          LEFT JOIN collection_centers cc ON pr.collection_center_id = cc.id
          LEFT JOIN users col ON pr.assigned_collector_id = col.id
          ${whereClause}
          ORDER BY pr.created_at DESC
          LIMIT $${paramIndex++} OFFSET $${paramIndex++}
        `;

        params.push(limitNum, offset);
        const result = await db.query(selectQuery, params);

        return res.status(200).json({
          success: true,
          pickups: result.rows.map((r) => ({
            id: r.id,
            ewasteItemId: r.ewaste_item_id,
            wasteCode: r.waste_code,
            deviceType: r.device_type,
            brand: r.brand,
            model: r.model,
            condition: r.condition,
            weightGrams: r.approximate_weight_grams,
            itemStatus: r.item_status,
            customerId: r.customer_id,
            customerName: r.customer_name,
            customerPhone: r.customer_phone,
            pickupAddress: r.pickup_address,
            requestedPickupDate: r.requested_pickup_date,
            collectionCenterId: r.collection_center_id,
            collectionCenterName: r.collection_center_name,
            assignedCollectorId: r.assigned_collector_id,
            collectorName: r.collector_name,
            status: r.status,
            collectedAt: r.collected_at,
            reassignmentReason: r.reassignment_reason,
            notes: r.notes,
            operationalDetails: r.operational_details,
            createdAt: r.created_at,
          })),
          pagination: {
            total,
            page: pageNum,
            limit: limitNum,
            totalPages: Math.ceil(total / limitNum) || 1,
          },
        });
      } else {
        // In-memory test fallback
        let list = isAdmin ? [...mockPickups] : mockPickups.filter((p) => p.assigned_collector_id === userId);

        if (status) list = list.filter((p) => p.status === status);
        if (collector_id) list = list.filter((p) => p.assigned_collector_id === collector_id);
        if (search) {
          const q = search.trim().toLowerCase();
          list = list.filter(
            (p) =>
              p.waste_code.toLowerCase().includes(q) ||
              p.brand.toLowerCase().includes(q) ||
              p.customer_name.toLowerCase().includes(q)
          );
        }

        const total = list.length;
        const paginated = list.slice(offset, offset + limitNum);

        return res.status(200).json({
          success: true,
          pickups: paginated.map((r) => ({
            id: r.id,
            ewasteItemId: r.ewaste_item_id,
            wasteCode: r.waste_code,
            deviceType: r.device_type,
            brand: r.brand,
            model: r.model,
            itemStatus: r.item_status,
            customerName: r.customer_name,
            customerPhone: r.customer_phone,
            pickupAddress: r.pickup_address,
            requestedPickupDate: r.requested_pickup_date,
            collectionCenterId: r.collection_center_id,
            collectionCenterName: r.center_name,
            assignedCollectorId: r.assigned_collector_id,
            collectorName: r.collector_name,
            status: r.status,
            collectedAt: r.collected_at,
            reassignmentReason: r.reassignment_reason,
            notes: r.notes,
            operationalDetails: r.operational_details,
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
// 2. GET /api/collection/pickups/:id
// Detailed view with address & customer notes. Enforces assignment check for collectors.
// ============================================================================
router.get(
  '/pickups/:id',
  authenticateToken,
  requireRole(ROLES.COLLECTOR, ROLES.ADMIN),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const userId = req.user.id;
      const isAdmin = req.user.role === ROLES.ADMIN;

      if (db.isConfigured()) {
        const query = `
          SELECT 
            pr.*,
            ei.waste_code, ei.device_type, ei.brand, ei.model, ei.condition,
            ei.approximate_weight_grams, ei.description AS item_description,
            ei.current_status AS item_status,
            u.full_name AS customer_name, u.email AS customer_email, u.phone AS customer_phone,
            cc.name AS collection_center_name,
            col.full_name AS collector_name
          FROM pickup_requests pr
          JOIN ewaste_items ei ON pr.ewaste_item_id = ei.id
          JOIN users u ON pr.customer_id = u.id
          LEFT JOIN collection_centers cc ON pr.collection_center_id = cc.id
          LEFT JOIN users col ON pr.assigned_collector_id = col.id
          WHERE pr.id = $1
        `;

        const resItem = await db.query(query, [id]);
        if (resItem.rows.length === 0) {
          return res.status(404).json({ error: 'Not Found', message: 'Pickup request not found.' });
        }

        const pickup = resItem.rows[0];

        // Authorization: Collector can ONLY view jobs assigned to them
        if (!isAdmin && pickup.assigned_collector_id !== userId) {
          return res.status(403).json({
            error: 'Forbidden',
            message: 'Access denied: You are not assigned to this collection job.',
          });
        }

        return res.status(200).json({
          success: true,
          pickup: {
            id: pickup.id,
            ewasteItemId: pickup.ewaste_item_id,
            wasteCode: pickup.waste_code,
            deviceType: pickup.device_type,
            brand: pickup.brand,
            model: pickup.model,
            condition: pickup.condition,
            weightGrams: pickup.approximate_weight_grams,
            itemDescription: pickup.item_description,
            itemStatus: pickup.item_status,
            customerName: pickup.customer_name,
            customerEmail: pickup.customer_email,
            customerPhone: pickup.customer_phone,
            pickupAddress: pickup.pickup_address,
            requestedPickupDate: pickup.requested_pickup_date,
            collectionCenterId: pickup.collection_center_id,
            collectionCenterName: pickup.collection_center_name,
            assignedCollectorId: pickup.assigned_collector_id,
            collectorName: pickup.collector_name,
            status: pickup.status,
            collectedAt: pickup.collected_at,
            receivedAtHubAt: pickup.received_at_hub_at,
            reassignmentReason: pickup.reassignment_reason,
            notes: pickup.notes,
            operationalDetails: pickup.operational_details,
            createdAt: pickup.created_at,
          },
        });
      } else {
        // In-memory fallback
        const pickup = mockPickups.find((p) => p.id === id);
        if (!pickup) {
          return res.status(404).json({ error: 'Not Found', message: 'Pickup request not found.' });
        }

        if (!isAdmin && pickup.assigned_collector_id !== userId) {
          return res.status(403).json({
            error: 'Forbidden',
            message: 'Access denied: You are not assigned to this collection job.',
          });
        }

        return res.status(200).json({
          success: true,
          pickup,
        });
      }
    } catch (err) {
      next(err);
    }
  }
);

// ============================================================================
// 3. POST /api/collection/pickups/:id/assign
// Admin only: Assign eligible active collector and collection center
// ============================================================================
router.post(
  '/pickups/:id/assign',
  authenticateToken,
  requireRole(ROLES.ADMIN),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const { collectorId, collectionCenterId, scheduledDate, reassignmentReason } = req.body;

      if (!collectorId) {
        return res.status(400).json({ error: 'Bad Request', message: 'collectorId is required.' });
      }

      if (db.isConfigured()) {
        // 1. Verify collector exists, is active, and has role 'collector'
        const collectorRes = await db.query(
          `SELECT id, full_name, email, role, is_active FROM users WHERE id = $1`,
          [collectorId]
        );

        if (collectorRes.rows.length === 0) {
          return res.status(404).json({ error: 'Not Found', message: 'Assigned collector user not found.' });
        }

        const collector = collectorRes.rows[0];
        if (!collector.is_active || collector.role !== ROLES.COLLECTOR) {
          return res.status(400).json({
            error: 'Bad Request',
            message: `User ${collector.full_name} is not an active collector.`,
          });
        }

        // 2. Verify collection center if provided
        if (collectionCenterId) {
          const centerRes = await db.query(
            `SELECT id, name, is_active FROM collection_centers WHERE id = $1`,
            [collectionCenterId]
          );
          if (centerRes.rows.length === 0 || !centerRes.rows[0].is_active) {
            return res.status(400).json({
              error: 'Bad Request',
              message: 'Invalid or inactive collection center selected.',
            });
          }
        }

        // 3. Execute transaction with row locking FOR UPDATE
        const updatedPickup = await db.withTransaction(async (client) => {
          const selectRes = await client.query(
            `SELECT pr.*, ei.waste_code, ei.device_type, ei.brand 
             FROM pickup_requests pr
             JOIN ewaste_items ei ON pr.ewaste_item_id = ei.id
             WHERE pr.id = $1 FOR UPDATE OF pr`,
            [id]
          );

          if (selectRes.rows.length === 0) {
            throw { status: 404, message: 'Pickup request not found.' };
          }

          const existing = selectRes.rows[0];

          // Check if already completed
          if (['collected', 'received_at_hub', 'cancelled'].includes(existing.status)) {
            throw {
              status: 400,
              message: `Cannot reassign pickup in terminal state "${existing.status}".`,
            };
          }

          const isReassignment = Boolean(existing.assigned_collector_id && existing.assigned_collector_id !== collectorId);
          const newStatus = scheduledDate ? 'scheduled' : 'assigned';

          const updateRes = await client.query(
            `UPDATE pickup_requests 
             SET assigned_collector_id = $1,
                 collection_center_id = COALESCE($2, collection_center_id),
                 requested_pickup_date = COALESCE($3, requested_pickup_date),
                 status = $4,
                 reassignment_reason = $5,
                 updated_at = CURRENT_TIMESTAMP
             WHERE id = $6
             RETURNING *`,
            [
              collectorId,
              collectionCenterId || null,
              scheduledDate || null,
              newStatus,
              isReassignment ? reassignmentReason || 'Administrative reassignment' : null,
              id,
            ]
          );

          // Append audit journey event
          const eventType = isReassignment ? 'COLLECTOR_REASSIGNED' : 'COLLECTOR_ASSIGNED';
          const description = isReassignment
            ? `Pickup reassigned to ${collector.full_name}. Reason: ${reassignmentReason || 'Reassigned by Admin'}`
            : `Assigned to collector ${collector.full_name} for doorstep collection`;

          const dataHash = computeEventHash({
            event: eventType,
            pickup_id: id,
            collector_id: collectorId,
            timestamp: new Date().toISOString(),
          });

          await client.query(
            `INSERT INTO journey_events (
               ewaste_item_id, event_type, previous_status, new_status,
               actor_id, collection_center_id, location_description,
               event_description, data_hash, blockchain_status
             ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'not_submitted')`,
            [
              existing.ewaste_item_id,
              eventType,
              existing.status,
              newStatus,
              req.user.id,
              collectionCenterId || existing.collection_center_id,
              existing.pickup_address,
              description,
              dataHash,
            ]
          );

          return updateRes.rows[0];
        });

        return res.status(200).json({
          success: true,
          message: 'Collector assigned successfully.',
          pickup: updatedPickup,
        });
      } else {
        // In-memory fallback
        const pickup = mockPickups.find((p) => p.id === id);
        if (!pickup) return res.status(404).json({ error: 'Not Found', message: 'Pickup request not found.' });

        const collector = mockCollectors.find((c) => c.id === collectorId);
        if (!collector || !collector.is_active) {
          return res.status(400).json({ error: 'Bad Request', message: 'Collector not found or inactive.' });
        }

        pickup.assigned_collector_id = collectorId;
        pickup.collector_name = collector.full_name;
        if (collectionCenterId) pickup.collection_center_id = collectionCenterId;
        if (scheduledDate) pickup.requested_pickup_date = scheduledDate;
        pickup.status = scheduledDate ? 'scheduled' : 'assigned';
        pickup.reassignment_reason = reassignmentReason || null;

        return res.status(200).json({
          success: true,
          message: 'Collector assigned successfully.',
          pickup,
        });
      }
    } catch (err) {
      if (err.status) {
        return res.status(err.status).json({ error: 'Error', message: err.message });
      }
      next(err);
    }
  }
);

// ============================================================================
// 4. POST /api/collection/pickups/:id/schedule
// Set or update confirmed collection date
// ============================================================================
router.post(
  '/pickups/:id/schedule',
  authenticateToken,
  requireRole(ROLES.COLLECTOR, ROLES.ADMIN),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const { scheduledDate, slotNotes } = req.body;
      const userId = req.user.id;
      const isAdmin = req.user.role === ROLES.ADMIN;

      if (!scheduledDate) {
        return res.status(400).json({ error: 'Bad Request', message: 'scheduledDate is required.' });
      }

      if (db.isConfigured()) {
        const updated = await db.withTransaction(async (client) => {
          const check = await client.query(
            `SELECT * FROM pickup_requests WHERE id = $1 FOR UPDATE`,
            [id]
          );

          if (check.rows.length === 0) {
            throw { status: 404, message: 'Pickup request not found.' };
          }

          const existing = check.rows[0];

          // Authorization: collector must be assigned
          if (!isAdmin && existing.assigned_collector_id !== userId) {
            throw { status: 403, message: 'You are not assigned to this pickup job.' };
          }

          if (['collected', 'received_at_hub', 'cancelled'].includes(existing.status)) {
            throw { status: 400, message: `Cannot schedule job in status "${existing.status}".` };
          }

          const updateRes = await client.query(
            `UPDATE pickup_requests
             SET requested_pickup_date = $1,
                 status = 'scheduled',
                 notes = COALESCE($2, notes),
                 updated_at = CURRENT_TIMESTAMP
             WHERE id = $3
             RETURNING *`,
            [scheduledDate, slotNotes || null, id]
          );

          // Append journey event
          const dataHash = computeEventHash({
            event: 'PICKUP_SCHEDULED',
            pickup_id: id,
            scheduled_date: scheduledDate,
            timestamp: new Date().toISOString(),
          });

          await client.query(
            `INSERT INTO journey_events (
               ewaste_item_id, event_type, previous_status, new_status,
               actor_id, location_description, event_description, data_hash, blockchain_status
             ) VALUES ($1, 'PICKUP_SCHEDULED', $2, 'scheduled', $3, $4, $5, $6, 'not_submitted')`,
            [
              existing.ewaste_item_id,
              existing.status,
              userId,
              existing.pickup_address,
              `Doorstep pickup scheduled for ${scheduledDate}. ${slotNotes || ''}`.trim(),
              dataHash,
            ]
          );

          return updateRes.rows[0];
        });

        return res.status(200).json({
          success: true,
          message: 'Pickup scheduled successfully.',
          pickup: updated,
        });
      } else {
        const pickup = mockPickups.find((p) => p.id === id);
        if (!pickup) return res.status(404).json({ error: 'Not Found', message: 'Pickup request not found.' });

        if (!isAdmin && pickup.assigned_collector_id !== userId) {
          return res.status(403).json({ error: 'Forbidden', message: 'You are not assigned to this pickup.' });
        }

        pickup.requested_pickup_date = scheduledDate;
        pickup.status = 'scheduled';
        if (slotNotes) pickup.notes = slotNotes;

        return res.status(200).json({ success: true, message: 'Pickup scheduled successfully.', pickup });
      }
    } catch (err) {
      if (err.status) return res.status(err.status).json({ error: 'Error', message: err.message });
      next(err);
    }
  }
);

// ============================================================================
// 5. POST /api/collection/pickups/:id/confirm-collection
// Physical doorstep handover confirmation: collector verifies physical device
// ============================================================================
router.post(
  '/pickups/:id/confirm-collection',
  authenticateToken,
  requireRole(ROLES.COLLECTOR, ROLES.ADMIN),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const { notes, verifiedSerial } = req.body;
      const userId = req.user.id;
      const isAdmin = req.user.role === ROLES.ADMIN;

      if (db.isConfigured()) {
        const result = await db.withTransaction(async (client) => {
          // Concurrency protection: Lock row with FOR UPDATE
          const lockRes = await client.query(
            `SELECT pr.*, ei.waste_code, ei.device_type, ei.brand, ei.model
             FROM pickup_requests pr
             JOIN ewaste_items ei ON pr.ewaste_item_id = ei.id
             WHERE pr.id = $1 FOR UPDATE OF pr`,
            [id]
          );

          if (lockRes.rows.length === 0) {
            throw { status: 404, message: 'Pickup request not found.' };
          }

          const pickup = lockRes.rows[0];

          // 1. Authorization: Must be assigned collector (or admin)
          if (!isAdmin && pickup.assigned_collector_id !== userId) {
            throw {
              status: 403,
              message: 'Access denied: You are not authorized to collect this item.',
            };
          }

          // 2. Prevent duplicate completions or invalid transitions
          if (pickup.status === 'collected' || pickup.status === 'received_at_hub') {
            throw {
              status: 409,
              message: 'This pickup has already been marked as collected.',
            };
          }

          if (!['assigned', 'scheduled', 'requested'].includes(pickup.status)) {
            throw {
              status: 400,
              message: `Cannot confirm collection for request in "${pickup.status}" state.`,
            };
          }

          const collectedTimestamp = new Date();

          // 3. Update pickup request
          const updatedPickupRes = await client.query(
            `UPDATE pickup_requests
             SET status = 'collected',
                 collected_at = $1,
                 notes = COALESCE($2, notes),
                 updated_at = CURRENT_TIMESTAMP
             WHERE id = $3
             RETURNING *`,
            [collectedTimestamp, notes || null, id]
          );

          // 4. Update e-waste item status
          await client.query(
            `UPDATE ewaste_items
             SET current_status = 'collected',
                 updated_at = CURRENT_TIMESTAMP
             WHERE id = $1`,
            [pickup.ewaste_item_id]
          );

          // 5. Append immutable COLLECTION journey event with canonical hash
          const eventId = crypto.randomUUID();
          const eventDescription = `Doorstep physical collection completed by verified agent. ${notes || ''}`.trim();
          const canonical = computeCanonicalEventHash({
            eventId,
            ewasteItemId: pickup.ewaste_item_id,
            eventType: 'COLLECTION',
            previousStatus: 'pickup_requested',
            newStatus: 'collected',
            occurredAt: collectedTimestamp.toISOString(),
            locationDescription: pickup.pickup_address,
            evidenceReference: null,
            metadata: { pickupId: id, collectorId: userId },
          });

          const journeyRes = await client.query(
            `INSERT INTO journey_events (
               id, ewaste_item_id, event_type, previous_status, new_status,
               actor_id, collection_center_id, location_description,
               event_description, data_hash, blockchain_status, occurred_at
             ) VALUES ($1, $2, 'COLLECTION', 'pickup_requested', 'collected', $3, $4, $5, $6, $7, 'not_submitted', $8)
             RETURNING *`,
            [
              eventId,
              pickup.ewaste_item_id,
              userId,
              pickup.collection_center_id,
              pickup.pickup_address,
              eventDescription,
              canonical.dataHash,
              collectedTimestamp,
            ]
          );

          await enqueueOutboxJob({
            jobType: 'anchor_event',
            ewasteItemId: pickup.ewaste_item_id,
            journeyEventId: journeyRes.rows[0].id,
            client,
          });

          return { pickup: updatedPickupRes.rows[0], event: journeyRes.rows[0] };
        });

        if (result?.event) {
          anchorJourneyEvent(result.event).catch((err) =>
            console.warn(`[Collection Blockchain Anchor]: ${err.message}`)
          );
        }

        return res.status(200).json({
          success: true,
          message: 'Doorstep pickup successfully confirmed and recorded.',
          pickup: result.pickup || result,
        });
      } else {
        // In-memory test fallback
        const pickup = mockPickups.find((p) => p.id === id);
        if (!pickup) return res.status(404).json({ error: 'Not Found', message: 'Pickup request not found.' });

        if (!isAdmin && pickup.assigned_collector_id !== userId) {
          return res.status(403).json({ error: 'Forbidden', message: 'Access denied: You are not authorized.' });
        }

        if (pickup.status === 'collected' || pickup.status === 'received_at_hub') {
          return res.status(409).json({ error: 'Conflict', message: 'This pickup has already been marked as collected.' });
        }

        pickup.status = 'collected';
        pickup.collected_at = new Date().toISOString();
        pickup.item_status = 'collected';
        if (notes) pickup.notes = notes;

        const colEventId = crypto.randomUUID();
        const eventDescription = `Doorstep physical collection completed by verified agent. ${notes || ''}`.trim();
        const canonical = computeCanonicalEventHash({
          eventId: colEventId,
          ewasteItemId: pickup.ewaste_item_id,
          eventType: 'COLLECTION',
          previousStatus: 'pickup_requested',
          newStatus: 'collected',
          occurredAt: pickup.collected_at,
          locationDescription: pickup.pickup_address,
          evidenceReference: null,
          metadata: { pickupId: id },
        });

        const colEvent = {
          id: colEventId,
          ewaste_item_id: pickup.ewaste_item_id,
          event_type: 'COLLECTION',
          previous_status: 'pickup_requested',
          new_status: 'collected',
          location_description: pickup.pickup_address,
          event_description: eventDescription,
          data_hash: canonical.dataHash,
          blockchain_transaction_hash: null,
          blockchain_network: null,
          blockchain_status: 'pending',
          occurred_at: pickup.collected_at,
        };

        const { mockJourneyEvents } = await import('./ewaste.routes.js');
        if (mockJourneyEvents) {
          mockJourneyEvents.unshift(colEvent);
        }

        anchorJourneyEvent(colEvent).catch((err) =>
          console.warn(`[Collection Blockchain Anchor]: ${err.message}`)
        );

        return res.status(200).json({
          success: true,
          message: 'Doorstep pickup successfully confirmed.',
          pickup,
        });
      }
    } catch (err) {
      if (err.status) return res.status(err.status).json({ error: 'Error', message: err.message });
      next(err);
    }
  }
);

// ============================================================================
// 6. POST /api/collection/pickups/:id/confirm-receipt
// Collector or Hub Manager checks in item at collection center facility
// ============================================================================
router.post(
  '/pickups/:id/confirm-receipt',
  authenticateToken,
  requireRole(ROLES.COLLECTOR, ROLES.ADMIN),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const { hubId, intakeNotes } = req.body;
      const userId = req.user.id;
      const isAdmin = req.user.role === ROLES.ADMIN;

      if (db.isConfigured()) {
        const result = await db.withTransaction(async (client) => {
          const lockRes = await client.query(
            `SELECT pr.*, ei.waste_code, cc.name AS center_name
             FROM pickup_requests pr
             JOIN ewaste_items ei ON pr.ewaste_item_id = ei.id
             LEFT JOIN collection_centers cc ON pr.collection_center_id = cc.id
             WHERE pr.id = $1 FOR UPDATE OF pr`,
            [id]
          );

          if (lockRes.rows.length === 0) {
            throw { status: 404, message: 'Pickup request not found.' };
          }

          const pickup = lockRes.rows[0];

          if (pickup.status !== 'collected') {
            throw {
              status: 400,
              message: `Cannot confirm hub receipt for item in "${pickup.status}" state. Must be "collected" first.`,
            };
          }

          const centerId = hubId || pickup.collection_center_id;

          // Update pickup request status
          const updateRes = await client.query(
            `UPDATE pickup_requests
             SET status = 'received_at_hub',
                 received_at_hub_at = CURRENT_TIMESTAMP,
                 collection_center_id = COALESCE($1, collection_center_id),
                 notes = COALESCE($2, notes),
                 updated_at = CURRENT_TIMESTAMP
             WHERE id = $3
             RETURNING *`,
            [centerId, intakeNotes || null, id]
          );

          // Append audit journey event
          const dataHash = computeEventHash({
            event: 'RECEIVED_AT_HUB',
            pickup_id: id,
            center_id: centerId,
            timestamp: new Date().toISOString(),
          });

          await client.query(
            `INSERT INTO journey_events (
               ewaste_item_id, event_type, previous_status, new_status,
               actor_id, collection_center_id, location_description,
               event_description, data_hash, blockchain_status
             ) VALUES ($1, 'RECEIVED_AT_HUB', 'collected', 'collected', $2, $3, $4, $5, $6, 'not_submitted')`,
            [
              pickup.ewaste_item_id,
              userId,
              centerId,
              pickup.center_name || 'Collection Center Hub',
              `Item safely checked in and secured at collection center hub. ${intakeNotes || ''}`.trim(),
              dataHash,
            ]
          );

          return updateRes.rows[0];
        });

        return res.status(200).json({
          success: true,
          message: 'Item check-in at collection center confirmed.',
          pickup: result,
        });
      } else {
        const pickup = mockPickups.find((p) => p.id === id);
        if (!pickup) return res.status(404).json({ error: 'Not Found', message: 'Pickup request not found.' });

        if (pickup.status !== 'collected') {
          return res.status(400).json({ error: 'Bad Request', message: 'Item must be collected first.' });
        }

        pickup.status = 'received_at_hub';
        return res.status(200).json({ success: true, message: 'Item check-in confirmed.', pickup });
      }
    } catch (err) {
      if (err.status) return res.status(err.status).json({ error: 'Error', message: err.message });
      next(err);
    }
  }
);

// ============================================================================
// 7. GET /api/collection/stats
// Operational metrics for the Collection Dashboard
// ============================================================================
router.get(
  '/stats',
  authenticateToken,
  requireRole(ROLES.COLLECTOR, ROLES.ADMIN),
  async (req, res, next) => {
    try {
      const userId = req.user.id;
      const isAdmin = req.user.role === ROLES.ADMIN;

      if (db.isConfigured()) {
        const filterClause = isAdmin ? '' : 'WHERE assigned_collector_id = $1';
        const params = isAdmin ? [] : [userId];

        const statsQuery = `
          SELECT 
            COUNT(*)::int AS total,
            COUNT(CASE WHEN status = 'requested' THEN 1 END)::int AS pending_assignment,
            COUNT(CASE WHEN status = 'assigned' THEN 1 END)::int AS assigned,
            COUNT(CASE WHEN status = 'scheduled' THEN 1 END)::int AS scheduled,
            COUNT(CASE WHEN status = 'collected' THEN 1 END)::int AS collected,
            COUNT(CASE WHEN status = 'received_at_hub' THEN 1 END)::int AS received_at_hub,
            COUNT(CASE WHEN status = 'cancelled' THEN 1 END)::int AS cancelled
          FROM pickup_requests
          ${filterClause}
        `;

        const result = await db.query(statsQuery, params);
        return res.status(200).json({
          success: true,
          stats: result.rows[0],
        });
      } else {
        const list = isAdmin ? mockPickups : mockPickups.filter((p) => p.assigned_collector_id === userId);
        return res.status(200).json({
          success: true,
          stats: {
            total: list.length,
            pending_assignment: list.filter((p) => p.status === 'requested').length,
            assigned: list.filter((p) => p.status === 'assigned').length,
            scheduled: list.filter((p) => p.status === 'scheduled').length,
            collected: list.filter((p) => p.status === 'collected').length,
            received_at_hub: list.filter((p) => p.status === 'received_at_hub').length,
            cancelled: list.filter((p) => p.status === 'cancelled').length,
          },
        });
      }
    } catch (err) {
      next(err);
    }
  }
);

// ============================================================================
// 8. GET /api/collection/collectors & GET /api/collection/centers
// Helper endpoints for Admin assignment interface
// ============================================================================
router.get(
  '/collectors',
  authenticateToken,
  requireRole(ROLES.ADMIN, ROLES.COLLECTOR),
  async (req, res, next) => {
    try {
      if (db.isConfigured()) {
        const result = await db.query(
          `SELECT id, full_name, email, phone, city, is_active 
           FROM users 
           WHERE role = $1 AND is_active = true 
           ORDER BY full_name ASC`,
          [ROLES.COLLECTOR]
        );
        return res.status(200).json({ success: true, collectors: result.rows });
      } else if (process.env.NODE_ENV === 'test') {
        return res.status(200).json({ success: true, collectors: mockCollectors });
      } else {
        return res.status(503).json({ error: 'Service Unavailable', message: 'PostgreSQL is required.' });
      }
    } catch (err) {
      next(err);
    }
  }
);

router.get('/centers', authenticateToken, async (req, res, next) => {
  try {
    if (db.isConfigured()) {
      const result = await db.query(
        `SELECT id, name, address, city, state, postal_code, is_active 
         FROM collection_centers 
         WHERE is_active = true 
         ORDER BY name ASC`
      );
      return res.status(200).json({ success: true, centers: result.rows });
    } else if (process.env.NODE_ENV === 'test') {
      return res.status(200).json({ success: true, centers: mockCenters });
    } else {
      return res.status(503).json({ error: 'Service Unavailable', message: 'PostgreSQL is required.' });
    }
  } catch (err) {
    next(err);
  }
});

export default router;
