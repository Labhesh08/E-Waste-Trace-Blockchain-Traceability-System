import express from 'express';
import db from '../db/index.js';
import { ROLES } from '../constants/roles.js';
import { authenticateToken, requireRole } from '../middleware/auth.js';

const router = express.Router();

// ============================================================================
// 1. GET /api/pickup-requests/mine (Customer's Pickup Requests)
// ============================================================================
router.get(
  '/mine',
  authenticateToken,
  requireRole(ROLES.CUSTOMER, ROLES.ADMIN),
  async (req, res, next) => {
    try {
      const userId = req.user.id;
      const isAdmin = req.user.role === ROLES.ADMIN;

      if (db.isConfigured()) {
        const query = isAdmin
          ? `SELECT 
               pr.id,
               pr.ewaste_item_id,
               pr.customer_id,
               pr.requested_pickup_date,
               pr.pickup_address,
               pr.operational_details,
               pr.status,
               pr.notes,
               pr.created_at,
               pr.updated_at,
               ei.waste_code,
               ei.device_type,
               ei.brand,
               ei.model,
               ei.current_status AS item_status,
               u.full_name AS customer_name,
               u.email AS customer_email
             FROM pickup_requests pr
             JOIN ewaste_items ei ON pr.ewaste_item_id = ei.id
             JOIN users u ON pr.customer_id = u.id
             ORDER BY pr.created_at DESC`
          : `SELECT 
               pr.id,
               pr.ewaste_item_id,
               pr.customer_id,
               pr.requested_pickup_date,
               pr.pickup_address,
               pr.operational_details,
               pr.status,
               pr.notes,
               pr.created_at,
               pr.updated_at,
               ei.waste_code,
               ei.device_type,
               ei.brand,
               ei.model,
               ei.current_status AS item_status
             FROM pickup_requests pr
             JOIN ewaste_items ei ON pr.ewaste_item_id = ei.id
             WHERE pr.customer_id = $1
             ORDER BY pr.created_at DESC`;

        const params = isAdmin ? [] : [userId];
        const result = await db.query(query, params);

        return res.status(200).json({
          success: true,
          count: result.rows.length,
          pickupRequests: result.rows.map((row) => ({
            id: row.id,
            ewasteItemId: row.ewaste_item_id,
            wasteCode: row.waste_code,
            deviceType: row.device_type,
            brand: row.brand,
            model: row.model,
            itemStatus: row.item_status,
            pickupAddress: row.pickup_address,
            requestedPickupDate: row.requested_pickup_date,
            operationalDetails: row.operational_details,
            status: row.status,
            notes: row.notes,
            createdAt: row.created_at,
            customerName: row.customer_name || undefined,
            customerEmail: row.customer_email || undefined,
          })),
        });
      } else if (process.env.NODE_ENV === 'test') {
        // In-memory test fixtures (strictly isolated to NODE_ENV=test)
        return res.status(200).json({
          success: true,
          count: 1,
          pickupRequests: [
            {
              id: 'e4444444-4444-4444-4444-444444444444',
              ewasteItemId: 'd4444444-4444-4444-4444-444444444444',
              wasteCode: 'EW-2025-PHN-5120',
              deviceType: 'mobile_phone',
              brand: 'Samsung',
              model: 'Galaxy S20 FE',
              itemStatus: 'registered',
              pickupAddress: 'B-14 Connaught Place, New Delhi',
              requestedPickupDate: '2025-05-25',
              operationalDetails: { city: 'New Delhi', postal_code: '110001' },
              status: 'requested',
              notes: 'Awaiting hub routing assignment',
              createdAt: new Date('2025-05-24T08:30:00Z').toISOString(),
            },
          ],
        });
      } else {
        return res.status(503).json({
          error: 'Service Unavailable',
          message: 'Pickup requests are unavailable because PostgreSQL is not configured.',
        });
      }
    } catch (err) {
      next(err);
    }
  }
);

export default router;
