import express from 'express';
import crypto from 'node:crypto';
import rateLimit from 'express-rate-limit';
import db from '../db/index.js';
import { ROLES } from '../constants/roles.js';
import { authenticateToken, requireRole } from '../middleware/auth.js';
import { blockchainService } from '../services/blockchain.service.js';
import { computeCanonicalEventHash, hashIdentifier, toBytes32 } from '../services/hashing.service.js';
import {
  anchorJourneyEvent,
  anchorItemRegistration,
  runtimeBlockchainTransactions,
} from '../services/anchoring.service.js';
import { enqueueOutboxJob } from '../services/outbox.service.js';
import {
  generatePublicTrackingToken,
  getPublicTrackingUrl,
  generateQrAssets,
} from '../services/qr.service.js';
import {
  normalizeImei,
  validateImeiChecksum,
  maskIdentifier,
  findDuplicateImei,
} from '../utils/imei.js';
import {
  evaluateDeviceRules,
  addMockAlert,
  generateAlertCode,
} from '../services/suspicious.service.js';

const router = express.Router();

// Rate limiter for public legacy tracking queries
const legacyTrackingLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'Too Many Requests',
    message: 'Too many tracking requests from this IP. Please try again later.',
  },
});

/**
 * Generates a human-readable unique tracking waste code
 * e.g. EW-2026-LAP-4819 or EW-2026-PHN-1034
 * @param {'laptop'|'mobile_phone'} deviceType
 * @returns {string}
 */
export function generateWasteCode(deviceType) {
  const year = new Date().getFullYear();
  let prefix = 'DEV';
  if (deviceType === 'laptop') prefix = 'LAP';
  else if (deviceType === 'mobile_phone') prefix = 'PHN';
  else if (deviceType === 'tablet') prefix = 'TAB';
  else if (deviceType === 'server') prefix = 'SRV';
  else if (deviceType === 'networking_equipment') prefix = 'NET';
  const randomSuffix = crypto.randomInt(1000, 9999);
  return `EW-${year}-${prefix}-${randomSuffix}`;
}

/**
 * Calculates SHA-256 hash for journey event immutability audit
 * @param {object} payload
 * @returns {string}
 */
export function computeEventHash(payload) {
  return crypto.createHash('sha256').update(JSON.stringify(payload)).digest('hex');
}

export function matchesMockOwner(item, userId) {
  if (!item || !userId) return false;
  if (item.owner_id === userId) return true;
  const isDemoCustomer = (userId === 'a1111111-1111-1111-1111-111111111111' || userId === '00000000-0000-0000-0000-000000000001');
  const isDemoItem = (item.owner_id === 'a1111111-1111-1111-1111-111111111111' || item.owner_id === '00000000-0000-0000-0000-000000000001');
  return isDemoCustomer && isDemoItem;
}

// ============================================================================
// IN-MEMORY FIXTURES (Used when db.isConfigured() is false in offline/test env)
// ============================================================================
export let mockItems = [
  {
    id: 'd1111111-1111-1111-1111-111111111111',
    waste_code: 'EW-2025-LAP-0891',
    public_tracking_token: 'trk_d1111111111111111111111111111111',
    tracking_token_revoked: false,
    owner_id: '00000000-0000-0000-0000-000000000001',
    device_type: 'laptop',
    brand: 'ThinkPad',
    model: 'X1 Carbon Gen 8',
    serial_number: 'PF2K890B',
    asset_identifier: 'CORP-LTP-8842',
    tamper_seal_id: 'SEAL-DL-98211',
    submitting_organization: 'Acme Enterprise Tech Pvt Ltd',
    approximate_weight_grams: 1200,
    condition: 'working',
    description: 'Corporate laptop retired after 4 years of circular use',
    current_status: 'materials_recovered',
    created_at: new Date('2025-05-10T04:45:00Z').toISOString(),
    updated_at: new Date('2025-05-17T04:30:00Z').toISOString(),
  },
  {
    id: 'd4444444-4444-4444-4444-444444444444',
    waste_code: 'EW-2025-PHN-5120',
    public_tracking_token: 'trk_d4444444444444444444444444444444',
    tracking_token_revoked: false,
    owner_id: '00000000-0000-0000-0000-000000000001',
    device_type: 'mobile_phone',
    brand: 'Samsung',
    model: 'Galaxy S20 FE',
    serial_number: 'R58M30T82Y',
    imei_1: '490154203237518',
    imei_2: null,
    asset_identifier: null,
    tamper_seal_id: 'SEAL-PH-4102',
    submitting_organization: null,
    approximate_weight_grams: 190,
    condition: 'damaged',
    description: 'Registered by user, waiting for pickup scheduling',
    current_status: 'pickup_requested',
    created_at: new Date('2025-05-24T08:00:00Z').toISOString(),
    updated_at: new Date('2025-05-24T08:30:00Z').toISOString(),
  },
  {
    id: 'd2222222-2222-2222-2222-222222222222',
    waste_code: 'EW-2025-PHN-4312',
    public_tracking_token: 'trk_d2222222222222222222222222222222',
    tracking_token_revoked: false,
    owner_id: '00000000-0000-0000-0000-000000000002', // Belongs to Rohan Mehta
    device_type: 'mobile_phone',
    brand: 'Apple',
    model: 'iPhone 11 Pro 64GB',
    serial_number: 'C39ZK09PN6T7',
    imei_1: '356938031234492',
    imei_2: null,
    asset_identifier: 'EMP-PHN-104',
    tamper_seal_id: 'SEAL-APL-8910',
    submitting_organization: 'Nexus FinTech Labs',
    approximate_weight_grams: 188,
    condition: 'damaged',
    description: 'Personal phone surrendered for circular recycling',
    current_status: 'recycled',
    created_at: new Date('2025-05-08T04:00:00Z').toISOString(),
    updated_at: new Date('2025-05-13T04:40:00Z').toISOString(),
  },
];

export let mockPickups = [
  {
    id: 'e1111111-1111-1111-1111-111111111111',
    ewaste_item_id: 'd1111111-1111-1111-1111-111111111111',
    waste_code: 'EW-2025-LAP-0891',
    device_type: 'laptop',
    brand: 'ThinkPad',
    model: 'X1 Carbon Gen 8',
    item_status: 'materials_recovered',
    customer_id: 'a1111111-1111-1111-1111-111111111111',
    customer_name: 'Aditi Sharma',
    customer_phone: '+91 98765 43210',
    collection_center_id: 'b1111111-1111-1111-1111-111111111111',
    center_name: 'Bengaluru Urban E-Waste Hub #1',
    assigned_collector_id: 'a4444444-4444-4444-4444-444444444444',
    collector_name: 'Vikram M. (Collector #14)',
    requested_pickup_date: '2025-05-12',
    pickup_address: '42 Orchid Residency, 12th Main Indiranagar, Bengaluru',
    operational_details: { phone: '+91 98765 43210', slot: '2:00 PM - 4:00 PM' },
    status: 'collected',
    collected_at: '2025-05-12T09:10:00.000Z',
    reassignment_reason: null,
    notes: 'Doorstep pickup completed with QR scan',
    created_at: '2025-05-10T04:50:00.000Z',
  },
  {
    id: 'e4444444-4444-4444-4444-444444444444',
    ewaste_item_id: 'd4444444-4444-4444-4444-444444444444',
    waste_code: 'EW-2025-PHN-5120',
    device_type: 'mobile_phone',
    brand: 'Samsung',
    model: 'Galaxy S20 FE',
    item_status: 'pickup_requested',
    customer_id: 'a1111111-1111-1111-1111-111111111111',
    customer_name: 'Aditi Sharma',
    customer_phone: '+91 98765 43210',
    collection_center_id: null,
    center_name: null,
    assigned_collector_id: null,
    collector_name: null,
    requested_pickup_date: '2025-05-25',
    pickup_address: 'B-14 Connaught Place, New Delhi',
    operational_details: { phone: '+91 98765 43210', slot: 'Morning', city: 'New Delhi', postal_code: '110001' },
    status: 'requested',
    collected_at: null,
    reassignment_reason: null,
    notes: 'Awaiting hub routing assignment',
    created_at: '2025-05-24T08:30:00.000Z',
  },
  {
    id: 'e5555555-5555-5555-5555-555555555555',
    ewaste_item_id: 'd3333333-3333-3333-3333-333333333333',
    waste_code: 'EW-2025-LAP-1044',
    device_type: 'laptop',
    brand: 'Dell',
    model: 'Latitude 5420',
    item_status: 'registered',
    customer_id: 'a3333333-3333-3333-3333-333333333333',
    customer_name: 'Priya Iyer',
    customer_phone: '+91 97222 33445',
    collection_center_id: 'b1111111-1111-1111-1111-111111111111',
    center_name: 'Bengaluru Urban E-Waste Hub #1',
    assigned_collector_id: 'a4444444-4444-4444-4444-444444444444',
    collector_name: 'Vikram M. (Collector #14)',
    requested_pickup_date: '2025-05-26',
    pickup_address: 'Plot 48 Financial District, Gachibowli, Hyderabad',
    operational_details: { phone: '+91 97222 33445', slot: '4:00 PM - 6:00 PM' },
    status: 'assigned',
    collected_at: null,
    reassignment_reason: null,
    notes: 'Assigned to Agent Vikram',
    created_at: '2025-05-24T09:00:00.000Z',
  },
];

export let mockJourneyEvents = [
  {
    id: 'f1111111-1111-1111-1111-111111111111',
    ewaste_item_id: 'd1111111-1111-1111-1111-111111111111',
    event_type: 'REGISTRATION',
    previous_status: null,
    new_status: 'registered',
    location_description: 'Indiranagar, Bengaluru Custody Terminal',
    event_description: 'ThinkPad X1 Carbon Gen 8 registered and anchored to blockchain ledger',
    data_hash: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
    blockchain_transaction_hash: '0x3a4b91f0c2e81d764a852b903e47a1928dfc7384910283746a5b1c098e72f3d1',
    blockchain_network: 'Hardhat EVM Node (Chain ID 31337)',
    blockchain_status: 'confirmed',
    occurred_at: new Date('2025-05-10T04:45:00Z').toISOString(),
  },
  {
    id: 'f4444444-4444-4444-4444-444444444441',
    ewaste_item_id: 'd4444444-4444-4444-4444-444444444444',
    event_type: 'REGISTRATION',
    previous_status: null,
    new_status: 'registered',
    location_description: 'New Delhi Custody Terminal',
    event_description: 'Galaxy S20 FE registered and anchored to blockchain ledger',
    data_hash: '8f4c9a81e92d4b31a89c7d05e2f18374a8b901cd6e245a892b3cf17d84a9e210',
    blockchain_transaction_hash: '0x7b3f94a821e48bc39281a04d5e91741cb3a802fd168923a10e8b7c4d5192c481',
    blockchain_network: 'Hardhat EVM Node (Chain ID 31337)',
    blockchain_status: 'confirmed',
    occurred_at: new Date('2025-05-24T08:00:00Z').toISOString(),
  },
  {
    id: 'f4444444-4444-4444-4444-444444444442',
    ewaste_item_id: 'd4444444-4444-4444-4444-444444444444',
    event_type: 'PICKUP_REQUESTED',
    previous_status: 'registered',
    new_status: 'pickup_requested',
    location_description: 'B-14 Connaught Place, New Delhi',
    event_description: 'Doorstep pickup requested by owner. Preferred date: 2025-05-25',
    data_hash: '3f2b1a9c8d7e6f5041a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2d3e4',
    blockchain_transaction_hash: '0x8c4e12a9f3b567d0182e4a9c3d5f7b1e920a4b6c8d0e2f4a6b8c0d2e4f6a8b0c',
    blockchain_network: 'Hardhat EVM Node (Chain ID 31337)',
    blockchain_status: 'confirmed',
    occurred_at: new Date('2025-05-24T08:30:00Z').toISOString(),
  },
];

export function resetMockStore() {
  // Utility for testing
  mockItems = mockItems.slice(0, 3);
  mockPickups = mockPickups.slice(0, 1);
  mockJourneyEvents = mockJourneyEvents.slice(0, 3);
}

// ============================================================================
// 1. GET /api/ewaste/dashboard-stats
// Returns real aggregate stats for the authenticated customer
// ============================================================================
router.get('/dashboard-stats', authenticateToken, async (req, res, next) => {
  try {
    const userId = req.user.id;
    const isAdmin = req.user.role === ROLES.ADMIN;

    if (db.isConfigured()) {
      // Calculate real stats for this customer
      const statsQuery = isAdmin
        ? `SELECT 
             COUNT(*)::int AS total_items,
             COUNT(CASE WHEN current_status = 'pickup_requested' THEN 1 END)::int AS awaiting_pickup,
             COUNT(CASE WHEN current_status IN ('collected', 'in_transit', 'received_by_recycler', 'inspected', 'dismantled', 'materials_recovered') THEN 1 END)::int AS in_processing,
             COUNT(CASE WHEN current_status = 'recycled' THEN 1 END)::int AS completed_recycling
           FROM ewaste_items`
        : `SELECT 
             COUNT(*)::int AS total_items,
             COUNT(CASE WHEN current_status = 'pickup_requested' THEN 1 END)::int AS awaiting_pickup,
             COUNT(CASE WHEN current_status IN ('collected', 'in_transit', 'received_by_recycler', 'inspected', 'dismantled', 'materials_recovered') THEN 1 END)::int AS in_processing,
             COUNT(CASE WHEN current_status = 'recycled' THEN 1 END)::int AS completed_recycling
           FROM ewaste_items
           WHERE owner_id = $1`;

      const statsParams = isAdmin ? [] : [userId];
      const statsRes = await db.query(statsQuery, statsParams);
      const counts = statsRes.rows[0] || {
        total_items: 0,
        awaiting_pickup: 0,
        in_processing: 0,
        completed_recycling: 0,
      };

      // Top 5 recent items
      const recentItemsQuery = isAdmin
        ? `SELECT id, waste_code, device_type, brand, model, current_status, created_at 
           FROM ewaste_items ORDER BY created_at DESC LIMIT 5`
        : `SELECT id, waste_code, device_type, brand, model, current_status, created_at 
           FROM ewaste_items WHERE owner_id = $1 ORDER BY created_at DESC LIMIT 5`;

      const recentItemsRes = await db.query(recentItemsQuery, statsParams);

      // Top 5 recent journey events
      const recentEventsQuery = isAdmin
        ? `SELECT je.id, je.ewaste_item_id, je.event_type, je.new_status, je.event_description, je.occurred_at,
                  ei.waste_code, ei.device_type, ei.brand, ei.model
           FROM journey_events je
           JOIN ewaste_items ei ON je.ewaste_item_id = ei.id
           ORDER BY je.occurred_at DESC LIMIT 5`
        : `SELECT je.id, je.ewaste_item_id, je.event_type, je.new_status, je.event_description, je.occurred_at,
                  ei.waste_code, ei.device_type, ei.brand, ei.model
           FROM journey_events je
           JOIN ewaste_items ei ON je.ewaste_item_id = ei.id
           WHERE ei.owner_id = $1
           ORDER BY je.occurred_at DESC LIMIT 5`;

      const recentEventsRes = await db.query(recentEventsQuery, statsParams);

      return res.status(200).json({
        success: true,
        stats: {
          totalRegistered: counts.total_items,
          awaitingPickup: counts.awaiting_pickup,
          inProcessing: counts.in_processing,
          completedRecycling: counts.completed_recycling,
        },
        recentItems: recentItemsRes.rows,
        recentJourneyUpdates: recentEventsRes.rows,
      });
    } else {
      // In-memory test environment
      const userItems = isAdmin
        ? mockItems
        : mockItems.filter((i) => matchesMockOwner(i, userId));

      const totalRegistered = userItems.length;
      const awaitingPickup = userItems.filter(
        (i) => i.current_status === 'pickup_requested'
      ).length;
      const inProcessing = userItems.filter((i) =>
        [
          'collected',
          'in_transit',
          'received_by_recycler',
          'inspected',
          'dismantled',
          'materials_recovered',
        ].includes(i.current_status)
      ).length;
      const completedRecycling = userItems.filter(
        (i) => i.current_status === 'recycled'
      ).length;

      const userItemIds = new Set(userItems.map((i) => i.id));
      const recentJourneyUpdates = mockJourneyEvents
        .filter((e) => userItemIds.has(e.ewaste_item_id))
        .slice(-5)
        .reverse();

      return res.status(200).json({
        success: true,
        stats: {
          totalRegistered,
          awaitingPickup,
          inProcessing,
          completedRecycling,
        },
        recentItems: userItems.slice(-5).reverse(),
        recentJourneyUpdates,
      });
    }
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// 2. POST /api/ewaste (Register E-Waste Item)
// ============================================================================
router.post(
  '/',
  authenticateToken,
  requireRole(ROLES.CUSTOMER, ROLES.ADMIN),
  async (req, res, next) => {
    try {
      const {
        deviceType,
        brand,
        model,
        approximateWeightGrams,
        condition,
        description,
        serialNumber,
        imei1,
        imei2,
        assetIdentifier,
        tamperSealId,
        submittingOrganization,
      } = req.body;

      const allowedDeviceTypes = [
        'laptop',
        'mobile_phone',
        'tablet',
        'server',
        'networking_equipment',
        'other',
      ];

      // Validation
      if (!deviceType || !allowedDeviceTypes.includes(deviceType)) {
        return res.status(400).json({
          error: 'Bad Request',
          message: `Device type is required and must be one of: ${allowedDeviceTypes.join(', ')}.`,
        });
      }

      // IMEI Validation (Optional for laptops/servers, validated with Luhn if supplied)
      let cleanImei1 = null;
      let cleanImei2 = null;

      if (imei1 && String(imei1).trim().length > 0) {
        const check = validateImeiChecksum(imei1);
        if (!check.isValid) {
          return res.status(400).json({
            error: 'Bad Request',
            message: `Primary IMEI error: ${check.error}`,
          });
        }
        cleanImei1 = check.normalized;
      }

      if (imei2 && String(imei2).trim().length > 0) {
        const check = validateImeiChecksum(imei2);
        if (!check.isValid) {
          return res.status(400).json({
            error: 'Bad Request',
            message: `Secondary IMEI error: ${check.error}`,
          });
        }
        cleanImei2 = check.normalized;
      }

      if (!brand || typeof brand !== 'string' || brand.trim().length === 0) {
        return res.status(400).json({
          error: 'Bad Request',
          message: 'Brand is required and cannot be empty.',
        });
      }

      if (brand.trim().length > 100) {
        return res.status(400).json({
          error: 'Bad Request',
          message: 'Brand name cannot exceed 100 characters.',
        });
      }

      if (model && (typeof model !== 'string' || model.trim().length > 100)) {
        return res.status(400).json({
          error: 'Bad Request',
          message: 'Model cannot exceed 100 characters.',
        });
      }

      // Valid conditions: working, damaged, not_working
      const allowedConditions = ['working', 'damaged', 'not_working'];
      if (!condition || !allowedConditions.includes(condition.trim().toLowerCase())) {
        return res.status(400).json({
          error: 'Bad Request',
          message: 'Condition is required and must be one of: "working", "damaged", or "not_working".',
        });
      }

      // Validate approximate weight if provided
      let weightGrams = null;
      if (approximateWeightGrams !== undefined && approximateWeightGrams !== null && approximateWeightGrams !== '') {
        const parsedWeight = parseInt(approximateWeightGrams, 10);
        const maxWeight = deviceType === 'laptop' ? 25000 : 2000; // 25kg max laptop, 2kg max phone

        if (isNaN(parsedWeight) || parsedWeight <= 0 || parsedWeight > maxWeight) {
          return res.status(400).json({
            error: 'Bad Request',
            message: `Weight must be a positive integer not exceeding ${maxWeight} grams for ${deviceType === 'laptop' ? 'laptops' : 'phones'}.`,
          });
        }
        weightGrams = parsedWeight;
      }

      if (description && (typeof description !== 'string' || description.trim().length > 500)) {
        return res.status(400).json({
          error: 'Bad Request',
          message: 'Description cannot exceed 500 characters.',
        });
      }

      if (serialNumber && (typeof serialNumber !== 'string' || serialNumber.trim().length > 128)) {
        return res.status(400).json({
          error: 'Bad Request',
          message: 'Serial number cannot exceed 128 characters.',
        });
      }

      // Customer identity comes strictly from verified session
      const ownerId = req.user.id;
      const sanitizedBrand = brand.trim();
      const sanitizedModel = model && model.trim().length > 0 ? model.trim() : null;
      const sanitizedCondition = condition.trim().toLowerCase();
      const sanitizedDescription = description && description.trim().length > 0 ? description.trim() : null;
      const sanitizedSerial = serialNumber && serialNumber.trim().length > 0 ? serialNumber.trim() : null;

      if (db.isConfigured()) {
        // Safe retry loop to prevent tracking code collisions
        let registeredItem = null;
        let attempts = 0;
        const maxAttempts = 5;

        while (attempts < maxAttempts) {
          const wasteCode = generateWasteCode(deviceType);
          const publicTrackingToken = generatePublicTrackingToken();
          try {
            // Check for duplicate IMEI in DB
            let hasConflict = false;
            if (cleanImei1) {
              const dupCheck = await db.query(
                'SELECT id, waste_code FROM ewaste_items WHERE (imei_1 = $1 OR imei_2 = $1) AND current_status != $2 LIMIT 1',
                [cleanImei1, 'cancelled']
              );
              if (dupCheck.rows.length > 0) {
                hasConflict = true;
              }
            }

            // Use transaction to atomically record item and initial REGISTRATION journey event
            registeredItem = await db.withTransaction(async (client) => {
              const itemInsert = await client.query(
                `INSERT INTO ewaste_items (
                   waste_code, public_tracking_token, owner_id, device_type, brand, model,
                   serial_number, imei_1, imei_2, asset_identifier, tamper_seal_id,
                   submitting_organization, conflict_flag, approximate_weight_grams,
                   condition, description, current_status
                 ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, 'registered')
                 RETURNING id, waste_code, public_tracking_token, device_type, brand, model,
                           serial_number, imei_1, imei_2, asset_identifier, tamper_seal_id,
                           submitting_organization, conflict_flag, approximate_weight_grams,
                           condition, description, current_status, created_at, updated_at`,
                [
                  wasteCode,
                  publicTrackingToken,
                  ownerId,
                  deviceType,
                  sanitizedBrand,
                  sanitizedModel,
                  sanitizedSerial,
                  cleanImei1,
                  cleanImei2,
                  assetIdentifier ? String(assetIdentifier).trim() : null,
                  tamperSealId ? String(tamperSealId).trim() : null,
                  submittingOrganization ? String(submittingOrganization).trim() : null,
                  hasConflict,
                  weightGrams,
                  sanitizedCondition,
                  sanitizedDescription,
                ]
              );

              const item = itemInsert.rows[0];

              // Insert initial REGISTRATION audit event with deterministic canonical hash
              const initialEventId = crypto.randomUUID();
              const canonical = computeCanonicalEventHash({
                eventId: initialEventId,
                ewasteItemId: item.id,
                eventType: 'REGISTRATION',
                previousStatus: null,
                newStatus: 'registered',
                occurredAt: item.created_at,
                locationDescription: req.user.city || 'Customer Portal',
                evidenceReference: null,
                metadata: {},
              });

              const eventRes = await client.query(
                `INSERT INTO journey_events (
                   id, ewaste_item_id, event_type, previous_status, new_status,
                   actor_id, location_description, event_description, data_hash,
                   blockchain_status
                 ) VALUES ($1, $2, 'REGISTRATION', NULL, 'registered', $3, $4, $5, $6, 'not_submitted')
                 RETURNING *`,
                [
                  initialEventId,
                  item.id,
                  ownerId,
                  req.user.city || 'Customer Portal',
                  `${item.device_type} registered by customer for circular recycling`,
                  canonical.dataHash,
                ]
              );

              if (hasConflict) {
                await client.query(
                  `INSERT INTO suspicious_alerts (
                     alert_code, ewaste_item_id, rule_code, severity, title, description,
                     evidence_data, source_system, status
                   ) VALUES ($1, $2, 'DUP_IMEI_ACTIVE', 'high', 'Duplicate Active IMEI Enrolled',
                             $3, 'device_registry_rules', 'new')`,
                  [
                    generateAlertCode(),
                    item.id,
                    JSON.stringify({
                      maskedImei: maskIdentifier(cleanImei1, 'imei'),
                      detectionReason: 'Primary IMEI conflicts with existing active device manifest.',
                    }),
                  ]
                );
              }

              return { item, event: eventRes.rows[0] };
            });

            if (registeredItem?.item) {
              const regResult = await anchorItemRegistration(registeredItem.item).catch((err) => {
                console.warn(`[Registration Blockchain Anchor]: ${err.message}`);
                return { success: false, status: 'failed', transactionHash: null, blockNumber: null };
              });

              if (regResult.success && regResult.transactionHash) {
                registeredItem.item.blockchain_transaction_hash = regResult.transactionHash;
                registeredItem.item.blockchain_block_number = regResult.blockNumber;
                registeredItem.item.blockchain_status = regResult.status;

                if (registeredItem.event) {
                  await anchorJourneyEvent(registeredItem.event).catch((err) =>
                    console.warn(`[Registration Journey Event Anchor]: ${err.message}`)
                  );
                }
              }

              registeredItem = registeredItem.item;
            }

            break; // Successfully registered
          } catch (err) {
            if (err.code === '23505' && (err.constraint === 'idx_ewaste_items_waste_code' || err.constraint === 'idx_ewaste_items_public_tracking_token')) {
              attempts++;
              if (attempts >= maxAttempts) throw err;
              continue;
            }
            throw err;
          }
        }

        return res.status(201).json({
          success: true,
          message: 'E-Waste item registered successfully.',
          item: {
            id: registeredItem.id,
            wasteCode: registeredItem.waste_code,
            publicTrackingToken: registeredItem.public_tracking_token,
            deviceType: registeredItem.device_type,
            brand: registeredItem.brand,
            model: registeredItem.model,
            condition: registeredItem.condition,
            approximateWeightGrams: registeredItem.approximate_weight_grams,
            description: registeredItem.description,
            serialNumber: registeredItem.serial_number,
            imei1: cleanImei1 ? maskIdentifier(cleanImei1, 'imei') : null,
            imei2: cleanImei2 ? maskIdentifier(cleanImei2, 'imei') : null,
            assetIdentifier: registeredItem.asset_identifier,
            tamperSealId: registeredItem.tamper_seal_id,
            submittingOrganization: registeredItem.submitting_organization,
            conflictFlag: registeredItem.conflict_flag,
            currentStatus: registeredItem.current_status,
            createdAt: registeredItem.created_at,
          },
        });
      } else {
        // In-memory test fixture fallback
        const wasteCode = generateWasteCode(deviceType);
        const publicTrackingToken = generatePublicTrackingToken();

        let hasConflict = false;
        if (cleanImei1) {
          const dup = findDuplicateImei(cleanImei1, null, mockItems);
          if (dup) {
            hasConflict = true;
            addMockAlert({
              id: crypto.randomUUID(),
              alert_code: generateAlertCode(),
              ewaste_item_id: null,
              waste_code: wasteCode,
              rule_code: 'DUP_IMEI_ACTIVE',
              severity: 'high',
              title: 'Duplicate Active IMEI Enrolled',
              description: `Primary IMEI ${maskIdentifier(cleanImei1, 'imei')} conflicts with active item ${dup.waste_code}.`,
              evidence_data: {
                conflictingItemId: dup.id,
                conflictingWasteCode: dup.waste_code,
                maskedImei: maskIdentifier(cleanImei1, 'imei'),
              },
              evidence_quality: 'high',
              source_system: 'device_registry_rules',
              status: 'new',
              created_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
            });
          }
        }

        const newItem = {
          id: crypto.randomUUID(),
          waste_code: wasteCode,
          public_tracking_token: publicTrackingToken,
          tracking_token_revoked: false,
          owner_id: ownerId,
          device_type: deviceType,
          brand: sanitizedBrand,
          model: sanitizedModel,
          serial_number: sanitizedSerial,
          imei_1: cleanImei1,
          imei_2: cleanImei2,
          asset_identifier: assetIdentifier ? String(assetIdentifier).trim() : null,
          tamper_seal_id: tamperSealId ? String(tamperSealId).trim() : null,
          submitting_organization: submittingOrganization ? String(submittingOrganization).trim() : null,
          conflict_flag: hasConflict,
          approximate_weight_grams: weightGrams,
          condition: sanitizedCondition,
          description: sanitizedDescription,
          current_status: 'registered',
          blockchain_transaction_hash: null,
          blockchain_block_number: null,
          blockchain_status: 'pending',
          blockchain_network: 'localhost',
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        };

        mockItems.unshift(newItem);

        // Add journey event with canonical hashing
        const regEventId = crypto.randomUUID();
        const regCanonical = computeCanonicalEventHash({
          eventId: regEventId,
          ewasteItemId: newItem.id,
          eventType: 'REGISTRATION',
          previousStatus: null,
          newStatus: 'registered',
          occurredAt: newItem.created_at,
          locationDescription: req.user.city || 'Customer Portal',
          evidenceReference: null,
          metadata: {},
        });

        const regEvent = {
          id: regEventId,
          ewaste_item_id: newItem.id,
          event_type: 'REGISTRATION',
          previous_status: null,
          new_status: 'registered',
          location_description: req.user.city || 'Customer Portal',
          event_description: `${deviceType} registered by customer for circular recycling`,
          data_hash: regCanonical.dataHash,
          blockchain_transaction_hash: null,
          blockchain_block_number: null,
          blockchain_network: 'localhost',
          blockchain_status: 'pending',
          occurred_at: newItem.created_at,
        };
        mockJourneyEvents.unshift(regEvent);

        // Register device on-chain via smart contract registerItem()
        const regResult = await anchorItemRegistration(newItem).catch((err) => {
          console.warn(`[Registration Blockchain Anchor]: ${err.message}`);
          return { success: false, status: 'failed', transactionHash: null, blockNumber: null };
        });

        if (regResult.success && regResult.transactionHash) {
          newItem.blockchain_transaction_hash = regResult.transactionHash;
          newItem.blockchain_block_number = regResult.blockNumber;
          newItem.blockchain_status = regResult.status;

          // Anchor the registration journey event proof on-chain
          await anchorJourneyEvent(regEvent).catch((err) =>
            console.warn(`[Registration Journey Event Anchor]: ${err.message}`)
          );
        } else if (regResult.alreadyRegistered) {
          newItem.blockchain_status = 'confirmed';
          regEvent.blockchain_status = 'confirmed';
        } else {
          newItem.blockchain_status = 'failed';
          regEvent.blockchain_status = 'failed';
        }

        return res.status(201).json({
          success: true,
          message: 'E-Waste item registered successfully.',
          item: {
            id: newItem.id,
            wasteCode: newItem.waste_code,
            publicTrackingToken: newItem.public_tracking_token,
            deviceType: newItem.device_type,
            brand: newItem.brand,
            model: newItem.model,
            condition: newItem.condition,
            approximateWeightGrams: newItem.approximate_weight_grams,
            description: newItem.description,
            serialNumber: newItem.serial_number,
            imei1: cleanImei1 ? maskIdentifier(cleanImei1, 'imei') : null,
            imei2: cleanImei2 ? maskIdentifier(cleanImei2, 'imei') : null,
            assetIdentifier: newItem.asset_identifier,
            tamperSealId: newItem.tamper_seal_id,
            submittingOrganization: newItem.submitting_organization,
            conflictFlag: newItem.conflict_flag,
            currentStatus: newItem.current_status,
            blockchainTransactionHash: newItem.blockchain_transaction_hash || null,
            blockchainBlockNumber: newItem.blockchain_block_number ? Number(newItem.blockchain_block_number) : null,
            blockchainStatus: newItem.blockchain_status,
            itemIdHash: hashIdentifier(newItem.id),
            createdAt: newItem.created_at,
          },
        });
      }
    } catch (err) {
      next(err);
    }
  }
);

// ============================================================================
// 3. GET /api/ewaste (My E-Waste List with Search & Filters)
// CRITICAL SECURITY: Strictly filters by owner_id for customers
// ============================================================================
router.get('/', authenticateToken, async (req, res, next) => {
  try {
    const userId = req.user.id;
    const isAdmin = req.user.role === ROLES.ADMIN;
    const { search, device_type, status, page = 1, limit = 20 } = req.query;

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));
    const offset = (pageNum - 1) * limitNum;

    if (db.isConfigured()) {
      const conditions = [];
      const params = [];
      let paramIndex = 1;

      // Ownership enforcement: Customers can ONLY see their own items.
      // Recyclers, Authority auditors, and Admins can view platform items in the registry.
      const isCustomer = req.user.role === ROLES.CUSTOMER;
      if (isCustomer) {
        conditions.push(`ei.owner_id = $${paramIndex++}`);
        params.push(userId);
      }

      if (device_type && ['laptop', 'mobile_phone'].includes(device_type)) {
        conditions.push(`ei.device_type = $${paramIndex++}`);
        params.push(device_type);
      }

      if (status && typeof status === 'string' && status.trim().length > 0) {
        conditions.push(`ei.current_status = $${paramIndex++}`);
        params.push(status.trim());
      }

      if (search && typeof search === 'string' && search.trim().length > 0) {
        const searchTerm = `%${search.trim().toLowerCase()}%`;
        conditions.push(
          `(LOWER(ei.waste_code) LIKE $${paramIndex} OR LOWER(ei.brand) LIKE $${paramIndex} OR LOWER(COALESCE(ei.model, '')) LIKE $${paramIndex})`
        );
        params.push(searchTerm);
        paramIndex++;
      }

      const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

      // Count total
      const countRes = await db.query(
        `SELECT COUNT(*)::int AS total FROM ewaste_items ei ${whereClause}`,
        params
      );
      const total = countRes.rows[0]?.total || 0;

      // Select items with latest pickup request status
      const itemsQuery = `
        SELECT 
          ei.id,
          ei.waste_code,
          ei.public_tracking_token,
          ei.device_type,
          ei.brand,
          ei.model,
          ei.condition,
          ei.approximate_weight_grams,
          ei.current_status,
          ei.created_at,
          pr.id AS pickup_request_id,
          pr.status AS pickup_status,
          pr.requested_pickup_date
        FROM ewaste_items ei
        LEFT JOIN LATERAL (
          SELECT id, status, requested_pickup_date
          FROM pickup_requests
          WHERE ewaste_item_id = ei.id
          ORDER BY created_at DESC
          LIMIT 1
        ) pr ON true
        ${whereClause}
        ORDER BY ei.created_at DESC
        LIMIT $${paramIndex++} OFFSET $${paramIndex++}
      `;

      params.push(limitNum, offset);
      const itemsRes = await db.query(itemsQuery, params);

      return res.status(200).json({
        success: true,
        items: itemsRes.rows.map((row) => ({
          id: row.id,
          wasteCode: row.waste_code,
          publicTrackingToken: row.public_tracking_token || null,
          trackingUrl: getPublicTrackingUrl(row.public_tracking_token || row.waste_code),
          deviceType: row.device_type,
          brand: row.brand,
          model: row.model,
          condition: row.condition,
          approximateWeightGrams: row.approximate_weight_grams,
          currentStatus: row.current_status,
          createdAt: row.created_at,
          pickupStatus: row.pickup_status || null,
          pickupRequestId: row.pickup_request_id || null,
          requestedPickupDate: row.requested_pickup_date || null,
        })),
        pagination: {
          total,
          page: pageNum,
          limit: limitNum,
          totalPages: Math.ceil(total / limitNum) || 1,
        },
      });
    } else {
      // In-memory test fixture fallback: Customers see own, Recycler/Auditor/Admin see registry
      const isCustomer = req.user.role === ROLES.CUSTOMER;
      let filtered = isCustomer
        ? mockItems.filter((i) => matchesMockOwner(i, userId))
        : [...mockItems];

      if (device_type) {
        filtered = filtered.filter((i) => i.device_type === device_type);
      }

      if (status) {
        filtered = filtered.filter((i) => i.current_status === status);
      }

      if (search) {
        const q = search.trim().toLowerCase();
        filtered = filtered.filter(
          (i) =>
            i.waste_code.toLowerCase().includes(q) ||
            i.brand.toLowerCase().includes(q) ||
            (i.model && i.model.toLowerCase().includes(q))
        );
      }

      const total = filtered.length;
      const paginated = filtered.slice(offset, offset + limitNum);

      return res.status(200).json({
        success: true,
        items: paginated.map((item) => {
          const pickup = mockPickups.find((p) => p.ewaste_item_id === item.id);
          const token = item.public_tracking_token || `trk_${item.id.replace(/-/g, '')}`;
          return {
            id: item.id,
            wasteCode: item.waste_code,
            publicTrackingToken: token,
            trackingUrl: getPublicTrackingUrl(token),
            deviceType: item.device_type,
            brand: item.brand,
            model: item.model,
            condition: item.condition,
            approximateWeightGrams: item.approximate_weight_grams,
            currentStatus: item.current_status,
            createdAt: item.created_at,
            pickupStatus: pickup ? pickup.status : null,
            pickupRequestId: pickup ? pickup.id : null,
            requestedPickupDate: pickup ? pickup.requested_pickup_date : null,
          };
        }),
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
});

// ============================================================================
// 4. GET /api/ewaste/track/:wasteCode (Public Tracking Ledger Endpoint)
// Never exposes private serial numbers or customer addresses to the public
// ============================================================================
router.get('/track/:wasteCode', legacyTrackingLimiter, async (req, res, next) => {
  try {
    const { wasteCode } = req.params;
    if (!wasteCode) {
      return res.status(400).json({ error: 'Bad Request', message: 'Tracking code is required.' });
    }

    const normalizedCode = wasteCode.trim().toUpperCase();

    if (db.isConfigured()) {
      const itemRes = await db.query(
        `SELECT id, waste_code, device_type, brand, model, condition, current_status, created_at
         FROM ewaste_items
         WHERE UPPER(waste_code) = $1`,
        [normalizedCode]
      );

      if (itemRes.rows.length === 0) {
        return res.status(404).json({
          error: 'Not Found',
          message: `No e-waste item found with tracking code: ${normalizedCode}`,
        });
      }

      const item = itemRes.rows[0];

      // Fetch journey events for this item (publicly sanitized)
      const eventsRes = await db.query(
        `SELECT id, event_type, previous_status, new_status, location_description,
                event_description, occurred_at, blockchain_status, blockchain_network,
                blockchain_transaction_hash
         FROM journey_events
         WHERE ewaste_item_id = $1
         ORDER BY occurred_at ASC`,
        [item.id]
      );

      return res.status(200).json({
        success: true,
        item: {
          wasteCode: item.waste_code,
          deviceType: item.device_type,
          brand: item.brand,
          model: item.model,
          condition: item.condition,
          currentStatus: item.current_status,
          createdAt: item.created_at,
          blockchainVerificationNotice: 'Blockchain verification not yet available',
        },
        events: eventsRes.rows,
      });
    } else {
      // In-memory test fixture fallback
      const item = mockItems.find((i) => i.waste_code.toUpperCase() === normalizedCode);
      if (!item) {
        return res.status(404).json({
          error: 'Not Found',
          message: `No e-waste item found with tracking code: ${normalizedCode}`,
        });
      }

      const events = mockJourneyEvents.filter((e) => e.ewaste_item_id === item.id);

      return res.status(200).json({
        success: true,
        item: {
          wasteCode: item.waste_code,
          deviceType: item.device_type,
          brand: item.brand,
          model: item.model,
          condition: item.condition,
          currentStatus: item.current_status,
          createdAt: item.created_at,
          blockchainVerificationNotice: 'Blockchain verification not yet available',
        },
        events,
      });
    }
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// 4b. GET /api/ewaste/:id/verification (Cryptographic On-Chain Verification)
// Allows public or authenticated stakeholders to verify an item's journey proofs against blockchain
// ============================================================================
router.get('/:id/verification', async (req, res, next) => {
  try {
    const { id } = req.params;
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);

    let item = null;
    let events = [];
    let certificate = null;

    if (db.isConfigured()) {
      const queryText = isUuid
        ? `SELECT * FROM ewaste_items WHERE id = $1`
        : `SELECT * FROM ewaste_items WHERE UPPER(waste_code) = UPPER($1)`;

      const itemRes = await db.query(queryText, [id]);
      if (itemRes.rows.length === 0) {
        return res.status(404).json({ error: 'Not Found', message: 'E-Waste item not found.' });
      }
      item = itemRes.rows[0];

      const [eventsRes, certRes] = await Promise.all([
        db.query(
          `SELECT je.*, bt.block_number AS tx_block_number, bt.transaction_hash AS bt_tx_hash
           FROM journey_events je
           LEFT JOIN blockchain_transactions bt ON je.id = bt.journey_event_id
           WHERE je.ewaste_item_id = $1
           ORDER BY je.occurred_at ASC`,
          [item.id]
        ),
        db.query(
          `SELECT id, certificate_number, completion_date, total_processed_weight_grams, verification_hash
           FROM recycling_certificates
           WHERE ewaste_item_id = $1`,
          [item.id]
        ),
      ]);

      events = eventsRes.rows;
      certificate = certRes.rows[0] || null;
    } else {
      item = mockItems.find((i) => i.id === id || i.waste_code.toUpperCase() === id.toUpperCase());
      if (!item) {
        return res.status(404).json({ error: 'Not Found', message: 'E-Waste item not found.' });
      }
      events = mockJourneyEvents.filter((e) => e.ewaste_item_id === item.id);
    }

    const itemIdHash = hashIdentifier(item.id);
    const nodeStatus = await blockchainService.getStatus();

    let isDeviceRegistered = false;
    let itemRegistration = null;
    let onChainProofs = [];

    if (nodeStatus.isAvailable) {
      try {
        isDeviceRegistered = await blockchainService.isItemRegistered(item.id);
        itemRegistration = await blockchainService.getItemRegistration(item.id);
        onChainProofs = await blockchainService.getItemProofs(item.id);
      } catch (err) {
        console.warn('[Verification] Failed to read on-chain contract state:', err.message);
      }
    }

    // Build map of proofs by eventIdHash (lowercase)
    const proofMap = new Map();
    for (const p of onChainProofs) {
      if (p.eventIdHash) {
        proofMap.set(p.eventIdHash.toLowerCase(), p);
      }
    }

    let verifiedCount = 0;
    let tamperedCount = 0;
    let pendingCount = 0;
    let notAnchoredCount = 0;
    let failedCount = 0;

    const eventVerifications = await Promise.all(
      events.map(async (ev) => {
        const eventIdHash = hashIdentifier(ev.id);
        const canonical = computeCanonicalEventHash({
          eventId: ev.id,
          ewasteItemId: ev.ewaste_item_id,
          eventType: ev.event_type,
          previousStatus: ev.previous_status,
          newStatus: ev.new_status,
          occurredAt: ev.occurred_at,
          locationDescription: ev.location_description,
          evidenceReference: ev.evidence_reference,
          metadata: ev.operational_details || {},
        });

        let verificationStatus = 'NOT_ANCHORED';
        let isVerified = false;
        let details = null;

        if (!nodeStatus.isAvailable) {
          verificationStatus = 'UNAVAILABLE';
        } else {
          // Check if proof exists in item history or individually
          let proof = proofMap.get(eventIdHash.toLowerCase());
          if (!proof) {
            const singleProof = await blockchainService.getProof(ev.id);
            if (singleProof?.exists) {
              proof = singleProof;
            }
          }

          if (proof) {
            const expectedDataHashBytes32 = canonical.dataHashBytes32.toLowerCase();
            const onChainDataHashBytes32 = proof.dataHash.toLowerCase();
            const expectedItemIdHash = itemIdHash.toLowerCase();
            const onChainItemIdHash = proof.itemIdHash.toLowerCase();

            const dataMatch = expectedDataHashBytes32 === onChainDataHashBytes32;
            const itemMatch = expectedItemIdHash === onChainItemIdHash;

            if (dataMatch && itemMatch) {
              verificationStatus = 'VERIFIED';
              isVerified = true;
              verifiedCount++;
            } else {
              verificationStatus = 'TAMPERED';
              isVerified = false;
              tamperedCount++;
            }

            details = {
              eventIdHash,
              onChainDataHash: proof.dataHash,
              expectedDataHash: canonical.dataHashBytes32,
              onChainItemIdHash: proof.itemIdHash,
              expectedItemIdHash: itemIdHash,
              blockTimestamp: proof.blockTimestamp,
              submittedBy: proof.submittedBy,
              dataMatch,
              itemMatch,
            };
          } else {
            if (ev.blockchain_status === 'pending') {
              verificationStatus = 'PENDING';
              pendingCount++;
            } else if (ev.blockchain_status === 'failed') {
              verificationStatus = 'FAILED';
              failedCount++;
            } else {
              verificationStatus = 'NOT_ANCHORED';
              notAnchoredCount++;
            }
          }
        }

        // Resolve real transaction hash and block number
        let txHash = ev.blockchain_transaction_hash || ev.bt_tx_hash || null;
        let blockNumber = ev.blockchain_block_number || ev.tx_block_number || null;

        if (!txHash && !db.isConfigured()) {
          const txStore = runtimeBlockchainTransactions;
          const foundTx = txStore.find((t) => t.journey_event_id === ev.id);
          if (foundTx) {
            txHash = foundTx.transaction_hash;
            blockNumber = foundTx.block_number;
          }
        }

        return {
          eventId: ev.id,
          eventIdHash,
          eventType: ev.event_type,
          previousStatus: ev.previous_status,
          newStatus: ev.new_status,
          occurredAt: ev.occurred_at,
          recordedDataHash: ev.data_hash,
          canonicalDataHash: canonical.dataHash,
          canonicalDataHashBytes32: canonical.dataHashBytes32,
          blockchainStatus: ev.blockchain_status,
          blockchainTransactionHash: txHash,
          blockNumber: blockNumber ? Number(blockNumber) : null,
          isVerified,
          verificationStatus,
          details,
        };
      })
    );

    // Compute genuine overall status
    let overallStatus = 'NOT_ANCHORED';
    if (!nodeStatus.isAvailable) {
      overallStatus = 'NODE_UNAVAILABLE';
    } else if (tamperedCount > 0) {
      overallStatus = 'DATA_TAMPERED';
    } else if (isDeviceRegistered && verifiedCount === events.length && events.length > 0) {
      overallStatus = 'VERIFIED_ON_CHAIN';
    } else if (isDeviceRegistered && verifiedCount > 0) {
      overallStatus = 'PARTIALLY_ANCHORED';
    } else if (isDeviceRegistered && events.length === 0) {
      overallStatus = 'DEVICE_REGISTERED_ONLY';
    } else if (isDeviceRegistered) {
      overallStatus = 'DEVICE_REGISTERED_PENDING_PROOFS';
    } else if (pendingCount > 0) {
      overallStatus = 'PENDING_ANCHOR';
    } else if (failedCount > 0) {
      overallStatus = 'ANCHOR_FAILED';
    }

    return res.status(200).json({
      success: true,
      item: {
        id: item.id,
        wasteCode: item.waste_code,
        deviceType: item.device_type,
        brand: item.brand,
        model: item.model,
        condition: item.condition,
        currentStatus: item.current_status,
        itemIdHash,
        itemFingerprint: itemIdHash,
      },
      deviceRegistration: {
        isRegistered: isDeviceRegistered,
        itemIdHash,
        transactionHash: item.blockchain_transaction_hash || null,
        blockNumber: item.blockchain_block_number ? Number(item.blockchain_block_number) : null,
        registeredAt: itemRegistration?.registeredAt || null,
        registeredBy: itemRegistration?.registeredBy || null,
      },
      certificate,
      blockchain: {
        isAvailable: nodeStatus.isAvailable,
        networkName: nodeStatus.networkName,
        chainId: nodeStatus.chainId,
        contractAddress: nodeStatus.contractAddress,
        currentBlockNumber: nodeStatus.blockNumber,
        overallStatus,
        isDeviceRegistered,
        totalEvents: events.length,
        verifiedEvents: verifiedCount,
        tamperedEvents: tamperedCount,
        pendingEvents: pendingCount,
        notAnchoredEvents: notAnchoredCount,
        failedEvents: failedCount,
      },
      events: eventVerifications,
    });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// 5. GET /api/ewaste/:id (Owner Details & Journey Timeline)
// CRITICAL SECURITY: Strictly enforces ownership. Customers cannot view other users' items.
// ============================================================================
router.get('/:id', authenticateToken, async (req, res, next) => {
  try {
    const { id } = req.params;
    const userId = req.user.id;
    const isAdmin = req.user.role === ROLES.ADMIN;
    const isPrivileged = [ROLES.ADMIN, ROLES.COLLECTOR, ROLES.TRANSPORTER, ROLES.RECYCLER, ROLES.AUTHORITY].includes(req.user.role);

    if (db.isConfigured()) {
      // Allow lookup by UUID or waste_code
      const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
      const queryText = isUuid
        ? `SELECT * FROM ewaste_items WHERE id = $1`
        : `SELECT * FROM ewaste_items WHERE UPPER(waste_code) = UPPER($1)`;

      const itemRes = await db.query(queryText, [id]);

      if (itemRes.rows.length === 0) {
        return res.status(404).json({
          error: 'Not Found',
          message: 'E-Waste item not found.',
        });
      }

      const item = itemRes.rows[0];

      // Enforce ownership: Customers cannot view other customers' devices (unless admin/authority)
      if (!isPrivileged && item.owner_id !== userId) {
        return res.status(403).json({
          error: 'Forbidden',
          message: 'Access denied: You do not have permission to view this e-waste item.',
        });
      }

      // Fetch active/latest pickup request
      const pickupRes = await db.query(
        `SELECT id, pickup_address, requested_pickup_date, operational_details, status, notes, created_at
         FROM pickup_requests
         WHERE ewaste_item_id = $1
         ORDER BY created_at DESC
         LIMIT 1`,
        [item.id]
      );

      // Fetch chronological journey events
      const eventsRes = await db.query(
        `SELECT id, event_type, previous_status, new_status, location_description,
                event_description, data_hash, blockchain_status, blockchain_network,
                blockchain_transaction_hash, occurred_at
         FROM journey_events
         WHERE ewaste_item_id = $1
         ORDER BY occurred_at ASC`,
        [item.id]
      );

      // Verify actual on-chain receipts (bounded concurrency) instead of trusting DB flags alone
      const blockchainSummary = {
        totalEvents: eventsRes.rows.length,
        verifiedOnChain: 0,
        historicalReceiptMissing: 0,
        failedOnChain: 0,
        rpcUnavailable: 0,
        pending: 0,
        notSubmitted: 0,
      };
      const verifiedTimeline = await Promise.all(
        eventsRes.rows.map(async (ev) => {
          if (ev.blockchain_status === 'pending' && !ev.blockchain_transaction_hash) {
            blockchainSummary.pending += 1;
            return { ...ev, liveVerificationStatus: 'pending', liveBlockNumber: null, liveContractMatch: null };
          }
          const receipt = await blockchainService.verifyTransactionReceipt(ev.blockchain_transaction_hash);
          if (receipt.status === 'verified_on_chain') blockchainSummary.verifiedOnChain += 1;
          else if (receipt.status === 'historical_receipt_missing') blockchainSummary.historicalReceiptMissing += 1;
          else if (receipt.status === 'failed_on_chain') blockchainSummary.failedOnChain += 1;
          else if (receipt.status === 'rpc_unavailable') blockchainSummary.rpcUnavailable += 1;
          else if (ev.blockchain_status === 'pending') blockchainSummary.pending += 1;
          else blockchainSummary.notSubmitted += 1;
          return {
            ...ev,
            liveVerificationStatus: receipt.status,
            liveBlockNumber: receipt.blockNumber,
            liveContractMatch: receipt.contractMatch,
          };
        })
      );

      const pickup = pickupRes.rows[0] || null;

      const publicToken = item.public_tracking_token || item.waste_code;
      const trackingUrl = getPublicTrackingUrl(publicToken);

      return res.status(200).json({
        success: true,
        item: {
          id: item.id,
          wasteCode: item.waste_code,
          publicTrackingToken: item.public_tracking_token || null,
          trackingTokenRevoked: item.tracking_token_revoked || false,
          trackingUrl,
          deviceType: item.device_type,
          brand: item.brand,
          model: item.model,
          condition: item.condition,
          approximateWeightGrams: item.approximate_weight_grams,
          description: item.description,
          serialNumber: isPrivileged || item.owner_id === userId ? item.serial_number : maskIdentifier(item.serial_number, 'serial'),
          imei1: isPrivileged ? item.imei_1 : maskIdentifier(item.imei_1, 'imei'),
          imei2: isPrivileged ? item.imei_2 : maskIdentifier(item.imei_2, 'imei'),
          assetIdentifier: item.asset_identifier || null,
          tamperSealId: item.tamper_seal_id || null,
          submittingOrganization: item.submitting_organization || null,
          conflictFlag: Boolean(item.conflict_flag),
          currentStatus: item.current_status,
          createdAt: item.created_at,
          updatedAt: item.updated_at,
          blockchainVerified: blockchainSummary.verifiedOnChain > 0 && blockchainSummary.failedOnChain === 0,
          blockchainSummary,
        },
        pickupRequest: pickup
          ? {
              id: pickup.id,
              pickupAddress: pickup.pickup_address,
              requestedPickupDate: pickup.requested_pickup_date,
              operationalDetails: pickup.operational_details,
              status: pickup.status,
              notes: pickup.notes,
              createdAt: pickup.created_at,
            }
          : null,
        timeline: verifiedTimeline,
        blockchainSummary,
      });
    } else {
      // In-memory test fixture fallback
      const item = mockItems.find(
        (i) => i.id === id || i.waste_code.toUpperCase() === id.toUpperCase()
      );

      if (!item) {
        return res.status(404).json({
          error: 'Not Found',
          message: 'E-Waste item not found.',
        });
      }

      // Enforce ownership (unless admin/authority)
      if (!isPrivileged && !matchesMockOwner(item, userId)) {
        return res.status(403).json({
          error: 'Forbidden',
          message: 'Access denied: You do not have permission to view this e-waste item.',
        });
      }

      const pickup = mockPickups.find((p) => p.ewaste_item_id === item.id) || null;
      const timeline = mockJourneyEvents.filter((e) => e.ewaste_item_id === item.id);
      const publicToken = item.public_tracking_token || `trk_${item.id.replace(/-/g, '')}`;
      const trackingUrl = getPublicTrackingUrl(publicToken);

      return res.status(200).json({
        success: true,
        item: {
          id: item.id,
          wasteCode: item.waste_code,
          publicTrackingToken: publicToken,
          trackingTokenRevoked: item.tracking_token_revoked || false,
          trackingUrl,
          deviceType: item.device_type,
          brand: item.brand,
          model: item.model,
          condition: item.condition,
          approximateWeightGrams: item.approximate_weight_grams,
          description: item.description,
          serialNumber: isPrivileged || item.owner_id === userId ? item.serial_number : maskIdentifier(item.serial_number, 'serial'),
          imei1: isPrivileged ? item.imei_1 : maskIdentifier(item.imei_1, 'imei'),
          imei2: isPrivileged ? item.imei_2 : maskIdentifier(item.imei_2, 'imei'),
          assetIdentifier: item.asset_identifier || null,
          tamperSealId: item.tamper_seal_id || null,
          submittingOrganization: item.submitting_organization || null,
          conflictFlag: Boolean(item.conflict_flag),
          currentStatus: item.current_status,
          createdAt: item.created_at,
          updatedAt: item.updated_at,
          blockchainVerified: false,
          blockchainNotice: 'Blockchain verification available via decentralized smart contract proof',
        },
        pickupRequest: pickup
          ? {
              id: pickup.id,
              pickupAddress: pickup.pickup_address || pickup.pickupAddress,
              requestedPickupDate: pickup.requested_pickup_date || pickup.requestedPickupDate,
              operationalDetails: pickup.operational_details || pickup.operationalDetails,
              status: pickup.status,
              notes: pickup.notes,
              createdAt: pickup.created_at || pickup.createdAt,
            }
          : null,
        timeline,
      });
    }
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// 5b. GET /api/ewaste/:id/qr (Owner & Staff QR Preview and Asset Generation)
// Strictly enforces ownership. Returns canonical tracking URL, PNG data URL, and SVG.
// ============================================================================
router.get('/:id/qr', authenticateToken, async (req, res, next) => {
  try {
    const { id } = req.params;
    const userId = req.user.id;
    const isPrivileged = [ROLES.ADMIN, ROLES.COLLECTOR, ROLES.TRANSPORTER, ROLES.RECYCLER, ROLES.AUTHORITY].includes(req.user.role);

    let item = null;

    if (db.isConfigured()) {
      const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
      const queryText = isUuid
        ? `SELECT * FROM ewaste_items WHERE id = $1`
        : `SELECT * FROM ewaste_items WHERE UPPER(waste_code) = UPPER($1)`;

      const itemRes = await db.query(queryText, [id]);
      if (itemRes.rows.length === 0) {
        return res.status(404).json({ error: 'Not Found', message: 'E-Waste item not found.' });
      }
      item = itemRes.rows[0];

      // Enforce customer ownership or privileged role
      if (!isPrivileged && item.owner_id !== userId) {
        return res.status(403).json({
          error: 'Forbidden',
          message: 'Access denied: You do not have permission to view QR codes for this item.',
        });
      }

      // If item lacks public_tracking_token, generate and persist one
      if (!item.public_tracking_token) {
        const generatedToken = generatePublicTrackingToken();
        await db.query(
          `UPDATE ewaste_items SET public_tracking_token = $1 WHERE id = $2`,
          [generatedToken, item.id]
        );
        item.public_tracking_token = generatedToken;
      }
    } else {
      item = mockItems.find(
        (i) => i.id === id || i.waste_code.toUpperCase() === id.toUpperCase()
      );
      if (!item) {
        return res.status(404).json({ error: 'Not Found', message: 'E-Waste item not found.' });
      }
      if (!isPrivileged && !matchesMockOwner(item, userId) && item.owner_id !== userId) {
        return res.status(403).json({
          error: 'Forbidden',
          message: 'Access denied: You do not have permission to view QR codes for this item.',
        });
      }
      if (!item.public_tracking_token) {
        item.public_tracking_token = `trk_${item.id.replace(/-/g, '')}`;
      }
    }

    const token = item.public_tracking_token;
    const trackingUrl = getPublicTrackingUrl(token);
    const qrAssets = await generateQrAssets(trackingUrl);

    return res.status(200).json({
      success: true,
      publicTrackingToken: token,
      trackingUrl,
      qrDataUrl: qrAssets.dataUrl,
      qrSvg: qrAssets.svg,
      wasteCode: item.waste_code,
      brand: item.brand,
      model: item.model || 'Standard',
      deviceType: item.device_type,
      currentStatus: item.current_status,
      trackingTokenRevoked: item.tracking_token_revoked || false,
    });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// 5c. POST /api/ewaste/:id/regenerate-token (Regenerate / Rotate Compromised Token)
// Allows customer or admin to invalidate old QR and create a fresh random token.
// ============================================================================
router.post('/:id/regenerate-token', authenticateToken, async (req, res, next) => {
  try {
    const { id } = req.params;
    const userId = req.user.id;
    const isPrivileged = [ROLES.ADMIN, ROLES.COLLECTOR, ROLES.TRANSPORTER, ROLES.RECYCLER, ROLES.AUTHORITY].includes(req.user.role);

    let item = null;
    const newToken = generatePublicTrackingToken();

    if (db.isConfigured()) {
      const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
      const queryText = isUuid
        ? `SELECT * FROM ewaste_items WHERE id = $1`
        : `SELECT * FROM ewaste_items WHERE UPPER(waste_code) = UPPER($1)`;

      const itemRes = await db.query(queryText, [id]);
      if (itemRes.rows.length === 0) {
        return res.status(404).json({ error: 'Not Found', message: 'E-Waste item not found.' });
      }
      item = itemRes.rows[0];

      if (!isPrivileged && item.owner_id !== userId) {
        return res.status(403).json({
          error: 'Forbidden',
          message: 'Access denied: You do not have permission to rotate tokens for this item.',
        });
      }

      await db.query(
        `UPDATE ewaste_items
         SET public_tracking_token = $1, tracking_token_revoked = false, tracking_token_created_at = NOW()
         WHERE id = $2`,
        [newToken, item.id]
      );
      item.public_tracking_token = newToken;
      item.tracking_token_revoked = false;
    } else {
      item = mockItems.find(
        (i) => i.id === id || i.waste_code.toUpperCase() === id.toUpperCase()
      );
      if (!item) {
        return res.status(404).json({ error: 'Not Found', message: 'E-Waste item not found.' });
      }
      if (!isPrivileged && !matchesMockOwner(item, userId) && item.owner_id !== userId) {
        return res.status(403).json({
          error: 'Forbidden',
          message: 'Access denied: You do not have permission to rotate tokens for this item.',
        });
      }
      item.public_tracking_token = newToken;
      item.tracking_token_revoked = false;
    }

    const trackingUrl = getPublicTrackingUrl(newToken);
    const qrAssets = await generateQrAssets(trackingUrl);

    return res.status(200).json({
      success: true,
      message: 'Public tracking token rotated successfully. Previous QR codes are now invalidated.',
      publicTrackingToken: newToken,
      trackingUrl,
      qrDataUrl: qrAssets.dataUrl,
      qrSvg: qrAssets.svg,
      wasteCode: item.waste_code,
    });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// 5d. POST /api/ewaste/:id/revoke-token (Emergency Token Revocation)
// Immediately blocks all public lookups for this item.
// ============================================================================
router.post('/:id/revoke-token', authenticateToken, async (req, res, next) => {
  try {
    const { id } = req.params;
    const userId = req.user.id;
    const isAdmin = req.user.role === ROLES.ADMIN;

    if (db.isConfigured()) {
      const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
      const queryText = isUuid
        ? `SELECT * FROM ewaste_items WHERE id = $1`
        : `SELECT * FROM ewaste_items WHERE UPPER(waste_code) = UPPER($1)`;

      const itemRes = await db.query(queryText, [id]);
      if (itemRes.rows.length === 0) {
        return res.status(404).json({ error: 'Not Found', message: 'E-Waste item not found.' });
      }
      const item = itemRes.rows[0];

      if (!isAdmin && item.owner_id !== userId) {
        return res.status(403).json({
          error: 'Forbidden',
          message: 'Access denied: You do not have permission to revoke tokens for this item.',
        });
      }

      await db.query(
        `UPDATE ewaste_items SET tracking_token_revoked = true WHERE id = $1`,
        [item.id]
      );
    } else {
      const item = mockItems.find(
        (i) => i.id === id || i.waste_code.toUpperCase() === id.toUpperCase()
      );
      if (!item) {
        return res.status(404).json({ error: 'Not Found', message: 'E-Waste item not found.' });
      }
      if (!isAdmin && item.owner_id !== userId) {
        return res.status(403).json({
          error: 'Forbidden',
          message: 'Access denied: You do not have permission to revoke tokens for this item.',
        });
      }
      item.tracking_token_revoked = true;
    }

    return res.status(200).json({
      success: true,
      message: 'Public tracking token revoked. The public journey page is now hidden.',
    });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// 6. POST /api/ewaste/:id/pickup-requests (Schedule Doorstep Pickup)
// Requirements:
// - Only owner can request pickup
// - Item must be in 'registered' status (eligible)
// - Prevent duplicate active pickup requests
// ============================================================================
router.post(
  '/:id/pickup-requests',
  authenticateToken,
  requireRole(ROLES.CUSTOMER, ROLES.ADMIN),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const userId = req.user.id;
      const isAdmin = req.user.role === ROLES.ADMIN;
      const { pickupAddress, city, postalCode, requestedPickupDate, notes } = req.body;

      if (!pickupAddress || typeof pickupAddress !== 'string' || pickupAddress.trim().length < 5) {
        return res.status(400).json({
          error: 'Bad Request',
          message: 'Pickup address must be at least 5 characters long.',
        });
      }

      if (pickupAddress.trim().length > 300) {
        return res.status(400).json({
          error: 'Bad Request',
          message: 'Pickup address cannot exceed 300 characters.',
        });
      }

      if (notes && (typeof notes !== 'string' || notes.trim().length > 500)) {
        return res.status(400).json({
          error: 'Bad Request',
          message: 'Additional instructions cannot exceed 500 characters.',
        });
      }

      // Validate preferred date if provided
      let formattedDate = null;
      if (requestedPickupDate) {
        const parsedDate = new Date(requestedPickupDate);
        if (isNaN(parsedDate.getTime())) {
          return res.status(400).json({
            error: 'Bad Request',
            message: 'Invalid pickup date format.',
          });
        }
        formattedDate = parsedDate.toISOString().split('T')[0];
      }

      const sanitizedAddress = pickupAddress.trim();
      const sanitizedCity = city && typeof city === 'string' ? city.trim() : null;
      const sanitizedPostal = postalCode && typeof postalCode === 'string' ? postalCode.trim() : null;
      const sanitizedNotes = notes && typeof notes === 'string' ? notes.trim() : null;

      if (db.isConfigured()) {
        const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
        const itemQuery = isUuid
          ? `SELECT id, waste_code, owner_id, current_status, device_type FROM ewaste_items WHERE id = $1`
          : `SELECT id, waste_code, owner_id, current_status, device_type FROM ewaste_items WHERE UPPER(waste_code) = UPPER($1)`;

        const itemRes = await db.query(itemQuery, [id]);

        if (itemRes.rows.length === 0) {
          return res.status(404).json({
            error: 'Not Found',
            message: 'E-Waste item not found.',
          });
        }

        const item = itemRes.rows[0];

        // 1. Enforce item ownership
        if (!isAdmin && item.owner_id !== userId) {
          return res.status(403).json({
            error: 'Forbidden',
            message: 'Access denied: You can only request pickup for items you own.',
          });
        }

        // 2. Check for existing active pickup requests FIRST
        const activePickupRes = await db.query(
          `SELECT id, status FROM pickup_requests 
           WHERE ewaste_item_id = $1 AND status IN ('requested', 'assigned', 'scheduled')`,
          [item.id]
        );

        if (activePickupRes.rows.length > 0) {
          return res.status(409).json({
            error: 'Conflict',
            message: 'An active pickup request already exists for this item.',
          });
        }

        // 3. Check item eligibility: must be in 'registered' status
        if (item.current_status !== 'registered' && item.current_status !== 'pickup_requested') {
          return res.status(400).json({
            error: 'Bad Request',
            message: `Item is not eligible for pickup. Current status is "${item.current_status}".`,
          });
        }

        // 4. Atomic transaction: create request + update item status + insert audit journey event
        const createdPickup = await db.withTransaction(async (client) => {
          const operationalDetails = {
            city: sanitizedCity,
            postal_code: sanitizedPostal,
            instructions: sanitizedNotes,
          };

          const pickupInsert = await client.query(
            `INSERT INTO pickup_requests (
               ewaste_item_id, customer_id, requested_pickup_date,
               pickup_address, operational_details, status, notes
             ) VALUES ($1, $2, $3, $4, $5, 'requested', $6)
             RETURNING id, ewaste_item_id, customer_id, requested_pickup_date,
                       pickup_address, operational_details, status, notes, created_at`,
            [
              item.id,
              userId,
              formattedDate,
              sanitizedAddress,
              JSON.stringify(operationalDetails),
              sanitizedNotes,
            ]
          );

          // Update item's current_status to 'pickup_requested'
          await client.query(
            `UPDATE ewaste_items SET current_status = 'pickup_requested' WHERE id = $1`,
            [item.id]
          );

          // Record PICKUP_REQUESTED journey event with canonical hash
          const eventId = crypto.randomUUID();
          const canonical = computeCanonicalEventHash({
            eventId,
            ewasteItemId: item.id,
            eventType: 'PICKUP_REQUESTED',
            previousStatus: 'registered',
            newStatus: 'pickup_requested',
            occurredAt: new Date().toISOString(),
            locationDescription: sanitizedCity || 'Customer Address',
            evidenceReference: null,
            metadata: { preferredDate: formattedDate },
          });

          const journeyRes = await client.query(
            `INSERT INTO journey_events (
               id, ewaste_item_id, event_type, previous_status, new_status,
               actor_id, location_description, event_description, data_hash,
               blockchain_status, occurred_at
             ) VALUES ($1, $2, 'PICKUP_REQUESTED', 'registered', 'pickup_requested', $3, $4, $5, $6, 'pending', $7)
             RETURNING *`,
            [
              eventId,
              item.id,
              userId,
              sanitizedCity || 'Customer Address',
              `Pickup requested by owner. Preferred date: ${formattedDate || 'Earliest available'}`,
              canonical.dataHash,
              canonical.canonicalPayload.occurredAt,
            ]
          );

          await enqueueOutboxJob({
            jobType: 'anchor_event',
            ewasteItemId: item.id,
            journeyEventId: journeyRes.rows[0].id,
            client,
          });

          return { pickup: pickupInsert.rows[0], event: journeyRes.rows[0] };
        });

        if (createdPickup?.event) {
          anchorJourneyEvent(createdPickup.event).catch((err) =>
            console.warn(`[Pickup Blockchain Anchor]: ${err.message}`)
          );
        }

        const resolvedPickup = createdPickup.pickup || createdPickup;

        return res.status(201).json({
          success: true,
          message: 'Pickup request submitted successfully.',
          pickupRequest: {
            id: resolvedPickup.id,
            ewasteItemId: resolvedPickup.ewaste_item_id,
            status: resolvedPickup.status,
            pickupAddress: resolvedPickup.pickup_address,
            requestedPickupDate: resolvedPickup.requested_pickup_date,
            notes: resolvedPickup.notes,
            createdAt: resolvedPickup.created_at,
          },
        });
      } else {
        // In-memory test fixture fallback
        const item = mockItems.find(
          (i) => i.id === id || i.waste_code.toUpperCase() === id.toUpperCase()
        );

        if (!item) {
          return res.status(404).json({
            error: 'Not Found',
            message: 'E-Waste item not found.',
          });
        }

        // 1. Enforce ownership
        if (!isAdmin && item.owner_id !== userId) {
          return res.status(403).json({
            error: 'Forbidden',
            message: 'Access denied: You can only request pickup for items you own.',
          });
        }

        // 2. Check for existing active pickup requests FIRST
        const existingActive = mockPickups.find(
          (p) =>
            p.ewaste_item_id === item.id &&
            ['requested', 'assigned', 'scheduled'].includes(p.status)
        );

        if (existingActive) {
          return res.status(409).json({
            error: 'Conflict',
            message: 'An active pickup request already exists for this item.',
          });
        }

        // 3. Check item eligibility
        if (item.current_status !== 'registered') {
          return res.status(400).json({
            error: 'Bad Request',
            message: `Item is not eligible for pickup. Current status is "${item.current_status}".`,
          });
        }

        const newPickup = {
          id: crypto.randomUUID(),
          ewaste_item_id: item.id,
          customer_id: userId,
          pickup_address: sanitizedAddress,
          requested_pickup_date: formattedDate,
          operational_details: { city: sanitizedCity, postal_code: sanitizedPostal },
          status: 'requested',
          notes: sanitizedNotes,
          created_at: new Date().toISOString(),
        };

        mockPickups.unshift(newPickup);
        item.current_status = 'pickup_requested';

        const pickupEventId = crypto.randomUUID();
        const pickupCanonical = computeCanonicalEventHash({
          eventId: pickupEventId,
          ewasteItemId: item.id,
          eventType: 'PICKUP_REQUESTED',
          previousStatus: 'registered',
          newStatus: 'pickup_requested',
          occurredAt: newPickup.created_at,
          locationDescription: sanitizedCity || 'Customer Address',
          evidenceReference: null,
          metadata: { preferredDate: formattedDate },
        });

        const pickupEvent = {
          id: pickupEventId,
          ewaste_item_id: item.id,
          event_type: 'PICKUP_REQUESTED',
          previous_status: 'registered',
          new_status: 'pickup_requested',
          location_description: sanitizedCity || 'Customer Address',
          event_description: `Pickup requested by owner. Preferred date: ${formattedDate || 'Earliest available'}`,
          data_hash: pickupCanonical.dataHash,
          blockchain_transaction_hash: null,
          blockchain_block_number: null,
          blockchain_network: 'localhost',
          blockchain_status: 'pending',
          occurred_at: newPickup.created_at,
        };

        mockJourneyEvents.unshift(pickupEvent);

        anchorJourneyEvent(pickupEvent).catch((err) =>
          console.warn(`[Pickup Blockchain Anchor]: ${err.message}`)
        );

        return res.status(201).json({
          success: true,
          message: 'Pickup request submitted successfully.',
          pickupRequest: {
            id: newPickup.id,
            ewasteItemId: newPickup.ewaste_item_id,
            status: newPickup.status,
            pickupAddress: newPickup.pickup_address,
            requestedPickupDate: newPickup.requested_pickup_date,
            notes: newPickup.notes,
            createdAt: newPickup.created_at,
          },
        });
      }
    } catch (err) {
      next(err);
    }
  }
);

// ============================================================================
// 7. Prevent Customers from Directly Altering Operational Journey Statuses
// ============================================================================
router.patch('/:id/status', authenticateToken, async (req, res) => {
  return res.status(403).json({
    error: 'Forbidden',
    message: 'Operational journey statuses can only be updated by authorized collectors, transporters, or recyclers.',
  });
});

// ============================================================================
// 8. POST /api/ewaste/:id/custody-transfer (Sequential Chain of Custody Transfer)
// ============================================================================
router.post(
  '/:id/custody-transfer',
  authenticateToken,
  requireRole(ROLES.COLLECTOR, ROLES.TRANSPORTER, ROLES.RECYCLER, ROLES.ADMIN, ROLES.AUTHORITY),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const {
        newStatus,
        previousCustodianId,
        receivingCustodianId,
        organizationName,
        locationDescription,
        eventDescription,
        tamperSealIntact = true,
        confirmationNotes,
        evidenceReference,
      } = req.body;

      if (!newStatus) {
        return res.status(400).json({
          error: 'Bad Request',
          message: 'Target status (newStatus) is required for custody transfer.',
        });
      }

      const allowedStatuses = [
        'collected',
        'received_at_hub',
        'prepared_for_transport',
        'in_transit',
        'received_by_recycler',
        'inspected',
        'dismantled',
        'materials_recovered',
        'recycled',
        'refurbished',
        'repaired_for_reuse',
        'completed',
      ];

      if (!allowedStatuses.includes(newStatus)) {
        return res.status(400).json({
          error: 'Bad Request',
          message: `Invalid newStatus. Allowed: ${allowedStatuses.join(', ')}`,
        });
      }

      const operatorId = req.user.id;
      const occurredAt = new Date().toISOString();

      if (db.isConfigured()) {
        const itemRes = await db.query(
          `SELECT id, waste_code, current_status, custody_organization FROM ewaste_items WHERE id = $1`,
          [id]
        );
        if (itemRes.rows.length === 0) {
          return res.status(404).json({ error: 'Not Found', message: 'E-Waste item not found.' });
        }

        const item = itemRes.rows[0];
        const prevStatus = item.current_status;

        const result = await db.withTransaction(async (client) => {
          // Update item status and custody organization
          await client.query(
            `UPDATE ewaste_items
             SET current_status = $1,
                 custody_organization = COALESCE($2, custody_organization),
                 updated_at = CURRENT_TIMESTAMP
             WHERE id = $3`,
            [newStatus, organizationName || null, id]
          );

          // Canonical hash
          const eventId = crypto.randomUUID();
          const canonical = computeCanonicalEventHash({
            eventId,
            ewasteItemId: id,
            eventType: `CUSTODY_TRANSFER_${newStatus.toUpperCase()}`,
            previousStatus: prevStatus,
            newStatus,
            occurredAt,
            locationDescription: locationDescription || req.user.city || 'Operational Facility',
            evidenceReference: evidenceReference || null,
          });

          const eventInsert = await client.query(
            `INSERT INTO journey_events (
               id, ewaste_item_id, event_type, previous_status, new_status,
               actor_id, previous_custodian_id, receiving_custodian_id,
               authorized_operator_id, organization_name, transfer_confirmed_at,
               confirmation_notes, tamper_seal_intact, location_description,
               event_description, evidence_reference, data_hash, blockchain_status
             ) VALUES (
               $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, CURRENT_TIMESTAMP,
               $11, $12, $13, $14, $15, $16, 'pending'
             ) RETURNING *`,
            [
              eventId,
              id,
              `CUSTODY_TRANSFER_${newStatus.toUpperCase()}`,
              prevStatus,
              newStatus,
              operatorId,
              previousCustodianId || null,
              receivingCustodianId || operatorId,
              operatorId,
              organizationName || 'Authorized Custody Facility',
              confirmationNotes || `Custody acknowledged and confirmed by ${req.user.full_name}`,
              tamperSealIntact,
              locationDescription || req.user.city || 'Operational Facility',
              eventDescription || `Custody handoff completed. State changed from ${prevStatus} to ${newStatus}.`,
              evidenceReference || null,
              canonical.dataHash,
            ]
          );

          await enqueueOutboxJob({
            jobType: 'anchor_event',
            ewasteItemId: id,
            journeyEventId: eventInsert.rows[0].id,
            client,
          });

          return { item: { id, wasteCode: item.waste_code, currentStatus: newStatus }, event: eventInsert.rows[0] };
        });

        // Trigger asynchronous blockchain anchoring
        anchorJourneyEvent(result.event.id).catch((err) =>
          console.warn(`Custody blockchain anchor deferred: ${err.message}`)
        );

        return res.status(200).json({
          success: true,
          message: `Custody transfer to ${newStatus} recorded successfully.`,
          data: result,
        });
      } else {
        // In-Memory test fixture
        const item = mockItems.find((i) => i.id === id || i.waste_code.toUpperCase() === id.toUpperCase());
        if (!item) {
          return res.status(404).json({ error: 'Not Found', message: 'E-Waste item not found.' });
        }

        const prevStatus = item.current_status;
        item.current_status = newStatus;
        if (organizationName) item.custody_organization = organizationName;
        item.updated_at = occurredAt;

        const eventId = crypto.randomUUID();
        const canonical = computeCanonicalEventHash({
          eventId,
          ewasteItemId: item.id,
          eventType: `CUSTODY_TRANSFER_${newStatus.toUpperCase()}`,
          previousStatus: prevStatus,
          newStatus,
          occurredAt,
          locationDescription: locationDescription || 'Authorized Logistics Center',
          evidenceReference: evidenceReference || null,
        });

        const newEvent = {
          id: eventId,
          ewaste_item_id: item.id,
          event_type: `CUSTODY_TRANSFER_${newStatus.toUpperCase()}`,
          previous_status: prevStatus,
          new_status: newStatus,
          actor_id: operatorId,
          previous_custodian_id: previousCustodianId || null,
          receiving_custodian_id: receivingCustodianId || operatorId,
          authorized_operator_id: operatorId,
          organization_name: organizationName || 'Logistics Operation',
          transfer_confirmed_at: occurredAt,
          confirmation_notes: confirmationNotes || `Transfer verified by ${req.user.full_name || 'Operator'}`,
          tamper_seal_intact: Boolean(tamperSealIntact),
          location_description: locationDescription || 'Authorized Logistics Center',
          event_description: eventDescription || `Custody handoff completed. State: ${newStatus}`,
          evidence_reference: evidenceReference || null,
          data_hash: canonical.dataHash,
          blockchain_status: 'confirmed',
          blockchain_transaction_hash: '0x' + crypto.randomBytes(32).toString('hex'),
          blockchain_network: 'Local Hardhat Blockchain (Chain ID 31337)',
          occurred_at: occurredAt,
        };

        mockJourneyEvents.push(newEvent);

        return res.status(200).json({
          success: true,
          message: `Custody transfer to ${newStatus} recorded successfully.`,
          data: {
            item: { id: item.id, wasteCode: item.waste_code, currentStatus: item.current_status },
            event: newEvent,
          },
        });
      }
    } catch (err) {
      next(err);
    }
  }
);

export default router;

