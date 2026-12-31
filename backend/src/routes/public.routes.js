import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import db from '../db/index.js';
import { isValidPublicIdentifier } from '../services/qr.service.js';
import { blockchainService } from '../services/blockchain.service.js';
import { computeCanonicalEventHash } from '../services/hashing.service.js';

const router = Router();

async function mapWithConcurrency(items, concurrency, fn) {
  const results = new Array(items.length);
  let nextIndex = 0;
  const worker = async () => {
    while (nextIndex < items.length) {
      const current = nextIndex++;
      results[current] = await fn(items[current], current);
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, worker));
  return results;
}

// Rate limiter for public endpoints (100 requests per 15 minutes per IP)
const publicTrackingLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'Too Many Requests',
    message: 'Too many public tracking requests from this IP. Please try again later.',
  },
});

// Helper for generic 404 response
function sendNotFound(res) {
  return res.status(404).json({
    error: 'Not Found',
    message: 'No verified e-waste record found matching the provided tracking reference.',
  });
}

// In-memory test fixtures for offline development / unit tests
const MOCK_ITEMS = [
  {
    id: 'd1111111-1111-1111-1111-111111111111',
    waste_code: 'EW-2025-LAP-0891',
    public_tracking_token: 'trk_d1111111111111111111111111111111',
    tracking_token_revoked: false,
    device_type: 'laptop',
    brand: 'ThinkPad',
    model: 'X1 Carbon Gen 8',
    condition: 'working',
    approximate_weight_grams: 1200,
    current_status: 'materials_recovered',
    created_at: new Date('2025-05-10T04:45:00Z').toISOString(),
  },
  {
    id: 'd4444444-4444-4444-4444-444444444444',
    waste_code: 'EW-2025-PHN-5120',
    public_tracking_token: 'trk_d4444444444444444444444444444444',
    tracking_token_revoked: false,
    device_type: 'mobile_phone',
    brand: 'Samsung',
    model: 'Galaxy S20 FE',
    condition: 'damaged',
    approximate_weight_grams: 190,
    current_status: 'registered',
    created_at: new Date('2025-05-24T08:00:00Z').toISOString(),
  },
  {
    id: 'd2222222-2222-2222-2222-222222222222',
    waste_code: 'EW-2025-PHN-4312',
    public_tracking_token: 'trk_d2222222222222222222222222222222',
    tracking_token_revoked: false,
    device_type: 'mobile_phone',
    brand: 'Apple',
    model: 'iPhone 11 Pro 64GB',
    condition: 'damaged',
    approximate_weight_grams: 188,
    current_status: 'recycled',
    created_at: new Date('2025-05-08T04:00:00Z').toISOString(),
  },
];

// ============================================================================
// 1. GET /api/public/tracking/:publicToken
// Public Journey Tracking Endpoint
// Enforces strict server-side allowlist: NEVER exposes customer names, email,
// phone, home addresses, serial numbers, internal notes, or staff IDs.
// ============================================================================
router.get('/tracking/:publicToken', publicTrackingLimiter, async (req, res, next) => {
  try {
    const { publicToken } = req.params;
    if (!publicToken || !isValidPublicIdentifier(publicToken)) {
      return sendNotFound(res);
    }

    const normalizedToken = publicToken.trim();

    if (db.isConfigured()) {
      // Exact-token read inside explicit RLS bypass scope (never enumerates demo items; strips all PII)
      const publicData = await db.withRlsContext({ bypassRls: true }, async (client) => {
        const itemRes = await client.query(
          `SELECT id, waste_code, public_tracking_token, tracking_token_revoked,
                  device_type, brand, model, condition, approximate_weight_grams,
                  current_status, created_at
           FROM ewaste_items
           WHERE (public_tracking_token = $1 OR UPPER(waste_code) = UPPER($1))
           LIMIT 1`,
          [normalizedToken]
        );
        if (itemRes.rows.length === 0) return null;
        const item = itemRes.rows[0];
        if (item.tracking_token_revoked) return null;

        const eventsRes = await client.query(
          `SELECT id, event_type, previous_status, new_status, location_description,
                  event_description, occurred_at, data_hash,
                  blockchain_status, blockchain_network, blockchain_transaction_hash
           FROM journey_events
           WHERE ewaste_item_id = $1
           ORDER BY occurred_at ASC`,
          [item.id]
        );

        let materialYields = [];
        if (['materials_recovered', 'recycled'].includes(item.current_status)) {
          const yieldsRes = await client.query(
            `SELECT material_type, quantity_grams
             FROM material_recoveries
             WHERE ewaste_item_id = $1
             ORDER BY quantity_grams DESC`,
            [item.id]
          );
          materialYields = yieldsRes.rows.map((row) => ({
            materialType: row.material_type,
            quantityGrams: row.quantity_grams,
            purityPercentage: null,
          }));
        }

        let certificate = null;
        if (item.current_status === 'recycled') {
          const certRes = await client.query(
            `SELECT rc.certificate_number, rc.completion_date, rc.total_processed_weight_grams,
                    rc.created_at AS issued_at, rc.verification_hash,
                    r.organization_name AS recycler_facility,
                    r.registration_or_license_reference AS license_reference
             FROM recycling_certificates rc
             LEFT JOIN recyclers r ON rc.recycler_id = r.id
             WHERE rc.ewaste_item_id = $1
             LIMIT 1`,
            [item.id]
          );
          if (certRes.rows.length > 0) {
            const c = certRes.rows[0];
            certificate = {
              certificateNumber: c.certificate_number,
              completionDate: c.completion_date,
              totalProcessedWeightGrams: c.total_processed_weight_grams,
              issuedAt: c.issued_at,
              verificationHash: c.verification_hash,
              recyclerFacility: c.recycler_facility || 'Registered Recycling Facility',
              licenseReference: c.license_reference || null,
            };
          }
        }
        return { item, eventsRes, materialYields, certificate };
      });

      if (!publicData) {
        return sendNotFound(res);
      }
      const { item, eventsRes, materialYields, certificate } = publicData;

      // 5. Live on-chain receipt verification (never trust DB 'confirmed' alone)
      const blockchainSummary = {
        totalMilestones: eventsRes.rows.length,
        verifiedOnChain: 0,
        historicalReceiptMissing: 0,
        failedOnChain: 0,
        rpcUnavailable: 0,
        pending: 0,
        notSubmitted: 0,
        hasOnChainProofs: false,
      };

      const verifiedEvents = await mapWithConcurrency(eventsRes.rows, 5, async (e) => {
        if (e.blockchain_status === 'pending' && !e.blockchain_transaction_hash) {
          blockchainSummary.pending += 1;
          return {
            ...e,
            liveVerificationStatus: 'pending',
            liveBlockNumber: null,
            liveContractMatch: null,
          };
        }
        const receipt = await blockchainService.verifyTransactionReceipt(e.blockchain_transaction_hash);
        if (receipt.status === 'verified_on_chain') {
          blockchainSummary.verifiedOnChain += 1;
        } else if (receipt.status === 'historical_receipt_missing') {
          blockchainSummary.historicalReceiptMissing += 1;
        } else if (receipt.status === 'failed_on_chain') {
          blockchainSummary.failedOnChain += 1;
        } else if (receipt.status === 'rpc_unavailable') {
          blockchainSummary.rpcUnavailable += 1;
        } else if (e.blockchain_status === 'pending') {
          blockchainSummary.pending += 1;
        } else {
          blockchainSummary.notSubmitted += 1;
        }
        return {
          ...e,
          liveVerificationStatus: receipt.status,
          liveBlockNumber: receipt.blockNumber,
          liveContractMatch: receipt.contractMatch,
        };
      });

      blockchainSummary.hasOnChainProofs = blockchainSummary.verifiedOnChain > 0;
      blockchainSummary.confirmedProofs = blockchainSummary.verifiedOnChain;
      blockchainSummary.pendingProofs = blockchainSummary.pending;

      // Server-side Public Field Allowlist + PII Redaction for doorstep events
      const sanitizePublicLocation = (eventType, rawLocation) => {
        if (['COLLECTOR_ASSIGNED', 'COLLECTOR_REASSIGNED', 'PICKUP_SCHEDULED', 'COLLECTION', 'COLLECTION_CONFIRMED'].includes(eventType)) {
          return 'Pickup Location (Address Redacted)';
        }
        return rawLocation || 'Custody Hub';
      };

      const sanitizePublicDescription = (eventType, rawDesc) => {
        if (!rawDesc) return 'Operational milestone recorded.';
        if (['COLLECTOR_ASSIGNED', 'COLLECTOR_REASSIGNED'].includes(eventType)) {
          return 'Pickup assigned to an authorized collector.';
        }
        return rawDesc;
      };

      return res.status(200).json({
        success: true,
        item: {
          publicTrackingToken: item.public_tracking_token,
          trackingReference: item.waste_code,
          deviceCategory: item.device_type,
          brand: item.brand,
          model: item.model || 'Standard',
          condition: item.condition,
          approximateWeightGrams: item.approximate_weight_grams,
          currentStatus: item.current_status,
          registeredAt: item.created_at,
        },
        events: verifiedEvents.map((e) => ({
          id: e.id,
          eventType: e.event_type,
          previousStatus: e.previous_status,
          newStatus: e.new_status,
          locationDescription: sanitizePublicLocation(e.event_type, e.location_description),
          eventDescription: sanitizePublicDescription(e.event_type, e.event_description),
          occurredAt: e.occurred_at,
          dataHash: e.data_hash,
          blockchainStatus: e.blockchain_status,
          blockchainNetwork: e.blockchain_network,
          blockchainTransactionHash: e.blockchain_transaction_hash,
          liveVerificationStatus: e.liveVerificationStatus,
          liveBlockNumber: e.liveBlockNumber,
          liveContractMatch: e.liveContractMatch,
        })),
        materialYields,
        certificate,
        blockchainSummary,
      });
    } else {
      // In-memory test mock fallback
      const item = MOCK_ITEMS.find(
        (i) => i.public_tracking_token === normalizedToken || i.waste_code.toUpperCase() === normalizedToken.toUpperCase()
      );

      if (!item || item.tracking_token_revoked) {
        return sendNotFound(res);
      }

      return res.status(200).json({
        success: true,
        item: {
          publicTrackingToken: item.public_tracking_token,
          trackingReference: item.waste_code,
          deviceCategory: item.device_type,
          brand: item.brand,
          model: item.model || 'Standard',
          condition: item.condition,
          approximateWeightGrams: item.approximate_weight_grams,
          currentStatus: item.current_status,
          registeredAt: item.created_at,
        },
        events: [
          {
            id: 'mock-ev-1',
            eventType: 'REGISTRATION',
            previousStatus: null,
            newStatus: 'registered',
            locationDescription: 'Customer Portal',
            eventDescription: 'Device registered for circular recycling',
            occurredAt: item.created_at,
            blockchainStatus: 'confirmed',
            blockchainNetwork: 'hardhat-local',
            blockchainTransactionHash: '0x1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef',
            dataHash: '0xabcdef1234567890abcdef1234567890abcdef1234567890abcdef1234567890',
          },
        ],
        materialYields: [
          { materialType: 'copper', quantityGrams: 150, purityPercentage: 99.2 },
          { materialType: 'aluminum', quantityGrams: 420, purityPercentage: 98.5 },
        ],
        certificate: null,
        blockchainSummary: {
          totalMilestones: 1,
          confirmedProofs: 1,
          pendingProofs: 0,
          hasOnChainProofs: true,
        },
      });
    }
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// 2. GET /api/public/tracking/:publicToken/verification
// Public Blockchain Verification Endpoint
// Cryptographically checks stored event data hashes against on-chain smart contract proofs.
// ============================================================================
router.get('/tracking/:publicToken/verification', publicTrackingLimiter, async (req, res, next) => {
  try {
    const { publicToken } = req.params;
    if (!publicToken || !isValidPublicIdentifier(publicToken)) {
      return sendNotFound(res);
    }

    const normalizedToken = publicToken.trim();

    let itemId = null;
    let events = [];

    if (db.isConfigured()) {
      const itemRes = await db.query(
        `SELECT id, public_tracking_token, tracking_token_revoked FROM ewaste_items
         WHERE (public_tracking_token = $1 OR UPPER(waste_code) = UPPER($1))
         LIMIT 1`,
        [normalizedToken]
      );

      if (itemRes.rows.length === 0 || itemRes.rows[0].tracking_token_revoked) {
        return sendNotFound(res);
      }

      itemId = itemRes.rows[0].id;

      const eventsRes = await db.query(
        `SELECT id, ewaste_item_id, event_type, previous_status, new_status,
                occurred_at, data_hash, blockchain_status, blockchain_transaction_hash,
                evidence_reference
         FROM journey_events
         WHERE ewaste_item_id = $1
         ORDER BY occurred_at ASC`,
        [itemId]
      );
      events = eventsRes.rows;
    } else {
      const { mockItems, mockJourneyEvents } = await import('./ewaste.routes.js');
      const item = (mockItems || MOCK_ITEMS).find(
        (i) => i.public_tracking_token === normalizedToken || i.waste_code.toUpperCase() === normalizedToken.toUpperCase()
      );

      if (!item || item.tracking_token_revoked) {
        return sendNotFound(res);
      }

      itemId = item.id;
      events = (mockJourneyEvents || []).filter((e) => e.ewaste_item_id === itemId);
    }

    // Verify blockchain node status first
    const nodeStatus = await blockchainService.getStatus();
    const isNodeAvailable = Boolean(nodeStatus.isAvailable && nodeStatus.isContractDeployed);

    let isItemRegisteredOnChain = false;
    if (isNodeAvailable) {
      try {
        isItemRegisteredOnChain = await blockchainService.isItemRegistered(itemId);
      } catch {
        isItemRegisteredOnChain = false;
      }
    }

    // Check proof for each journey event
    const proofVerifications = [];
    let verifiedCount = 0;
    let pendingCount = 0;
    let failedCount = 0;
    let mismatchCount = 0;

    for (const event of events) {
      if (!isNodeAvailable) {
        proofVerifications.push({
          eventId: event.id,
          eventType: event.event_type,
          occurredAt: event.occurred_at,
          verificationStatus: 'unavailable',
          reason: 'Blockchain RPC provider or contract is temporarily unreachable.',
          transactionHash: event.blockchain_transaction_hash || null,
        });
        continue;
      }

      if (event.blockchain_status === 'pending') {
        pendingCount++;
        proofVerifications.push({
          eventId: event.id,
          eventType: event.event_type,
          occurredAt: event.occurred_at,
          verificationStatus: 'pending',
          reason: 'Proof submission is pending block confirmation.',
          transactionHash: event.blockchain_transaction_hash || null,
        });
        continue;
      }

      if (event.blockchain_status === 'failed') {
        failedCount++;
        proofVerifications.push({
          eventId: event.id,
          eventType: event.event_type,
          occurredAt: event.occurred_at,
          verificationStatus: 'failed',
          reason: 'Transaction failed or reverted on chain.',
          transactionHash: event.blockchain_transaction_hash || null,
        });
        continue;
      }

      // Compute canonical hash and verify on-chain proof
      const canonical = computeCanonicalEventHash({
        eventId: event.id,
        ewasteItemId: event.ewaste_item_id,
        eventType: event.event_type,
        previousStatus: event.previous_status,
        newStatus: event.new_status,
        occurredAt: event.occurred_at,
        locationDescription: event.location_description,
        evidenceReference: event.evidence_reference,
      });

      const proofResult = await blockchainService.verifyEventProof(
        event.id,
        canonical.dataHash,
        itemId,
        event.event_type
      );

      if (proofResult.isVerified) {
        verifiedCount++;
        proofVerifications.push({
          eventId: event.id,
          eventType: event.event_type,
          occurredAt: event.occurred_at,
          verificationStatus: 'verified',
          blockTimestamp: proofResult.details?.blockTimestamp || null,
          dataHashMatch: true,
          dataHash: proofResult.details?.onChainDataHash || canonical.dataHash,
          transactionHash: event.blockchain_transaction_hash || null,
          contractAddress: nodeStatus.contractAddress,
          chainId: nodeStatus.chainId,
        });
      } else if (proofResult.status === 'DATA_MISMATCH') {
        mismatchCount++;
        proofVerifications.push({
          eventId: event.id,
          eventType: event.event_type,
          occurredAt: event.occurred_at,
          verificationStatus: 'mismatch',
          reason: 'Cryptographic hash mismatch: local event data digest conflicts with on-chain proof.',
          onChainHash: proofResult.details?.onChainDataHash,
          localHash: canonical.dataHash,
          transactionHash: event.blockchain_transaction_hash || null,
        });
      } else if (proofResult.status === 'NOT_RECORDED') {
        proofVerifications.push({
          eventId: event.id,
          eventType: event.event_type,
          occurredAt: event.occurred_at,
          verificationStatus: 'not_recorded',
          reason: 'No cryptographic proof has been recorded on-chain for this event.',
        });
      } else {
        proofVerifications.push({
          eventId: event.id,
          eventType: event.event_type,
          occurredAt: event.occurred_at,
          verificationStatus: 'unavailable',
          reason: proofResult.message || 'Unable to query on-chain proof at this time.',
        });
      }
    }

    // Determine honest aggregate journey status
    let overallStatus = 'unanchored';
    if (!isNodeAvailable) {
      overallStatus = 'unavailable';
    } else if (mismatchCount > 0) {
      overallStatus = 'mismatch';
    } else if (failedCount > 0 && verifiedCount === 0) {
      overallStatus = 'failed';
    } else if (verifiedCount === events.length && events.length > 0) {
      overallStatus = 'fully_verified';
    } else if (verifiedCount > 0) {
      overallStatus = 'pending';
    }

    return res.status(200).json({
      success: true,
      overallStatus,
      isItemRegisteredOnChain,
      verifiedCount,
      totalEvents: events.length,
      nodeStatus: {
        connected: Boolean(nodeStatus.isAvailable && nodeStatus.isContractDeployed),
        network: nodeStatus.networkName,
        chainId: nodeStatus.chainId,
        contractAddress: nodeStatus.contractAddress,
      },
      proofs: proofVerifications,
    });
  } catch (err) {
    next(err);
  }
});

// Mock certificates fixture for offline testing
const MOCK_CERTIFICATES = [
  {
    id: 'h2222222-2222-2222-2222-222222222222',
    certificate_number: 'CERT-EWASTE-2025-99812',
    verification_hash: '3a92ef88147dca89021e90b7654a32cd18f990ac77eb401923184cdfe0179a3b',
    completion_date: '2025-05-13',
    total_processed_weight_grams: 188,
    created_at: '2025-05-13T04:40:00.000Z',
    waste_code: 'EW-2025-PHN-4312',
    device_type: 'mobile_phone',
    brand: 'Apple',
    model: 'iPhone 11 Pro 64GB',
    recycler_name: 'EcoTech Recyclers Pvt Ltd (Plant #4)',
    registration_or_license_reference: 'CPCB/E-WASTE/2021/KA-0492',
    recovered_materials: [
      { materialType: 'copper', quantityGrams: 18, purityPercentage: 99.1 },
      { materialType: 'cobalt', quantityGrams: 10, purityPercentage: 98.4 },
    ],
  },
];

// ============================================================================
// 3. GET /api/public/certificates/:identifier
// Public Recycling Certificate Verification Endpoint
// Checks certificate authenticity and returns official EPR recycling evidence.
// Strictly strips customer personal data (zero PII: no name, address, phone).
// ============================================================================
router.get('/certificates/:identifier', publicTrackingLimiter, async (req, res, next) => {
  try {
    const { identifier } = req.params;
    if (!identifier || typeof identifier !== 'string' || identifier.trim().length === 0) {
      return res.status(404).json({
        error: 'Not Found',
        message: 'No verified recycling certificate found matching the provided reference.',
      });
    }

    const normalized = identifier.trim();

    if (db.isConfigured()) {
      const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(normalized);
      const query = isUuid
        ? `SELECT rc.id, rc.certificate_number, rc.completion_date, rc.total_processed_weight_grams,
                  rc.verification_hash, rc.created_at,
                  ei.id AS ewaste_item_id, ei.waste_code, ei.device_type, ei.brand, ei.model, ei.current_status,
                  r.organization_name AS recycler_name, r.registration_or_license_reference, r.address AS recycler_address
           FROM recycling_certificates rc
           JOIN ewaste_items ei ON rc.ewaste_item_id = ei.id
           JOIN recyclers r ON rc.recycler_id = r.id
           WHERE rc.id = $1 OR UPPER(rc.certificate_number) = UPPER($1) OR rc.verification_hash = $1
           LIMIT 1`
        : `SELECT rc.id, rc.certificate_number, rc.completion_date, rc.total_processed_weight_grams,
                  rc.verification_hash, rc.created_at,
                  ei.id AS ewaste_item_id, ei.waste_code, ei.device_type, ei.brand, ei.model, ei.current_status,
                  r.organization_name AS recycler_name, r.registration_or_license_reference, r.address AS recycler_address
           FROM recycling_certificates rc
           JOIN ewaste_items ei ON rc.ewaste_item_id = ei.id
           JOIN recyclers r ON rc.recycler_id = r.id
           WHERE UPPER(rc.certificate_number) = UPPER($1) OR rc.verification_hash = $1
           LIMIT 1`;

      const certRes = await db.query(query, [normalized]);
      if (certRes.rows.length === 0) {
        return res.status(404).json({
          error: 'Not Found',
          message: 'No verified recycling certificate found matching the provided reference.',
        });
      }

      const cert = certRes.rows[0];

      // Fetch recovered materials
      const matRes = await db.query(
        `SELECT material_type, quantity_grams
         FROM material_recoveries
         WHERE ewaste_item_id = $1
         ORDER BY quantity_grams DESC`,
        [cert.ewaste_item_id]
      );

      // Fetch terminal journey event for on-chain integrity check
      const eventRes = await db.query(
        `SELECT id, data_hash, blockchain_status, blockchain_network, blockchain_transaction_hash
         FROM journey_events
         WHERE ewaste_item_id = $1 AND new_status = 'recycled'
         LIMIT 1`,
        [cert.ewaste_item_id]
      );
      const terminalEvent = eventRes.rows[0] || null;
      const receipt = await blockchainService.verifyTransactionReceipt(terminalEvent?.blockchain_transaction_hash);

      return res.status(200).json({
        success: true,
        verified: true,
        certificate: {
          certificateNumber: cert.certificate_number,
          completionDate: cert.completion_date,
          totalProcessedWeightGrams: cert.total_processed_weight_grams,
          verificationHash: cert.verification_hash,
          issuedAt: cert.created_at,
          wasteCode: cert.waste_code,
          deviceCategory: cert.device_type,
          brand: cert.brand,
          model: cert.model || 'Standard',
          recyclerFacility: cert.recycler_name,
          licenseReference: cert.registration_or_license_reference,
          recoveredMaterials: matRes.rows.map((m) => ({
            materialType: m.material_type,
            quantityGrams: m.quantity_grams,
            purityPercentage: null,
          })),
        },
        integrityEvidence: {
          isCryptographicallySealed: Boolean(cert.verification_hash),
          hashAlgorithm: 'SHA-256',
          blockchainStatus: terminalEvent?.blockchain_status || 'not_submitted',
          liveVerificationStatus: receipt.status,
          liveBlockNumber: receipt.blockNumber,
          liveContractMatch: receipt.contractMatch,
          blockchainTransactionHash: terminalEvent?.blockchain_transaction_hash || null,
          blockchainNetwork: terminalEvent?.blockchain_network || 'Configured EVM network',
        },
      });
    } else {
      const cert = MOCK_CERTIFICATES.find(
        (c) =>
          c.id === normalized ||
          c.certificate_number.toUpperCase() === normalized.toUpperCase() ||
          c.verification_hash === normalized
      );

      if (!cert) {
        return res.status(404).json({
          error: 'Not Found',
          message: 'No verified recycling certificate found matching the provided reference.',
        });
      }

      return res.status(200).json({
        success: true,
        verified: true,
        certificate: {
          certificateNumber: cert.certificate_number,
          completionDate: cert.completion_date,
          totalProcessedWeightGrams: cert.total_processed_weight_grams,
          verificationHash: cert.verification_hash,
          issuedAt: cert.created_at,
          wasteCode: cert.waste_code,
          deviceCategory: cert.device_type,
          brand: cert.brand,
          model: cert.model,
          recyclerFacility: cert.recycler_name,
          licenseReference: cert.registration_or_license_reference,
          recoveredMaterials: cert.recovered_materials,
        },
        integrityEvidence: {
          isCryptographicallySealed: true,
          hashAlgorithm: 'SHA-256',
          blockchainStatus: 'confirmed',
          blockchainTransactionHash: '0x1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef',
          blockchainNetwork: 'hardhat-local',
        },
      });
    }
  } catch (err) {
    next(err);
  }
});

export default router;
