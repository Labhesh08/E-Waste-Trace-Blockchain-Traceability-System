import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import app from '../src/app.js';
import { ROLES } from '../src/constants/roles.js';
import {
  canonicalize,
  deterministicStringify,
  sha256Hex,
  toBytes32,
  hashIdentifier,
  hashEventType,
  computeCanonicalEventHash,
} from '../src/services/hashing.service.js';
import { blockchainService } from '../src/services/blockchain.service.js';
import { anchorJourneyEvent } from '../src/services/anchoring.service.js';

const JWT_SECRET = process.env.JWT_SECRET;

function createToken(userId, role, name, email) {
  return jwt.sign(
    {
      sub: userId,
      email: email || `${role}@platform.example`,
      role,
      fullName: name || `${role.toUpperCase()} User`,
    },
    JWT_SECRET,
    { expiresIn: '1h' }
  );
}

const adminToken = createToken('00000000-0000-0000-0000-000000000099', ROLES.ADMIN, 'System Administrator');
const customerToken = createToken('00000000-0000-0000-0000-000000000001', ROLES.CUSTOMER, 'Alice Customer');
const otherCustomerToken = createToken('00000000-0000-0000-0000-000000000002', ROLES.CUSTOMER, 'Bob Stranger');

describe('Canonical Hashing & Determinism (hashing.service.js)', () => {
  it('should canonicalize objects by sorting keys alphabetically regardless of insertion order', () => {
    const objA = { z: 1, a: 'test', m: { b: 2, a: 1 } };
    const objB = { a: 'test', m: { a: 1, b: 2 }, z: 1 };

    const strA = deterministicStringify(objA);
    const strB = deterministicStringify(objB);

    assert.equal(strA, strB);
    assert.equal(sha256Hex(objA), sha256Hex(objB));
  });

  it('should trim string whitespace and format dates to ISO strings', () => {
    const d = new Date('2026-10-25T14:00:00.000Z');
    const input = { text: '  padded string  ', date: d };
    const result = canonicalize(input);

    assert.equal(result.text, 'padded string');
    assert.equal(result.date, '2026-10-25T14:00:00.000Z');
  });

  it('should convert 64-char hex strings deterministically into bytes32 format', () => {
    const hex = '9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08';
    const b32 = toBytes32(hex);

    assert.equal(b32, `0x${hex}`);
    assert.equal(b32.length, 66); // 0x + 64 hex characters
  });

  it('should compute deterministic event hashes with version tagging', () => {
    const eventParams = {
      eventId: 'e1111111-1111-1111-1111-111111111111',
      ewasteItemId: 'd1111111-1111-1111-1111-111111111111',
      eventType: 'DISMANTLING',
      previousStatus: 'inspected',
      newStatus: 'dismantled',
      occurredAt: '2026-10-25T14:00:00.000Z',
      locationDescription: 'Bengaluru Facility',
    };

    const res1 = computeCanonicalEventHash(eventParams);
    const res2 = computeCanonicalEventHash(eventParams);

    assert.equal(res1.dataHash, res2.dataHash);
    assert.equal(res1.dataHashBytes32, res2.dataHashBytes32);
    assert.equal(res1.hashVersion, 'v1');
    assert.equal(res1.dataHashBytes32.startsWith('0x'), true);
  });
});

describe('Blockchain Backend API Endpoints (blockchain.routes.js)', () => {
  it('GET /api/blockchain/status should return node and deployment status', async () => {
    const res = await request(app)
      .get('/api/blockchain/status')
      .expect(200);

    assert.equal(res.body.success, true);
    assert.ok(res.body.blockchain);
    assert.equal(typeof res.body.blockchain.isAvailable, 'boolean');
    assert.equal(res.body.metrics, null);
    // Ensure no private key or secrets are exposed
    assert.equal(res.body.blockchain.privateKey, undefined);
    assert.equal(res.body.blockchain.signerKey, undefined);
  });

  it('GET /api/blockchain/events/:eventId should return event verification data', async () => {
    const res = await request(app)
      .get('/api/blockchain/events/f1111111-1111-1111-1111-111111111111')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    assert.equal(res.body.success, true);
    assert.ok(res.body.event);
    assert.equal(res.body.event.id, 'f1111111-1111-1111-1111-111111111111');
    assert.ok(res.body.event.canonicalDataHash);
    assert.ok(res.body.verification);
  });

  it('GET /api/blockchain/events/:eventId should return 404 for unknown event', async () => {
    await request(app)
      .get('/api/blockchain/events/00000000-0000-0000-0000-000000000404')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(404);
  });

  it('POST /api/blockchain/events/:eventId/submit should reject unauthenticated requests (401)', async () => {
    await request(app)
      .post('/api/blockchain/events/f1111111-1111-1111-1111-111111111111/submit')
      .expect(401);
  });

  it('POST /api/blockchain/events/:eventId/submit should reject customer role (403 Forbidden)', async () => {
    const res = await request(app)
      .post('/api/blockchain/events/f1111111-1111-1111-1111-111111111111/submit')
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(403);

    assert.match(res.body.message, /access denied|permission/i);
  });

  it('POST /api/blockchain/events/:eventId/submit should allow admin to anchor or retry an event proof', async () => {
    const res = await request(app)
      .post('/api/blockchain/events/f1111111-1111-1111-1111-111111111111/submit')
      .set('Authorization', `Bearer ${adminToken}`);

    // If local hardhat node is running, returns 200; if offline, returns 502 with structured failure
    assert.ok([200, 502].includes(res.status));
    assert.ok(res.body.result);
  });
});

describe('Public Item On-Chain Verification (GET /api/ewaste/:id/verification)', () => {
  it('GET /api/ewaste/:id/verification should return verification report for valid waste code', async () => {
    const res = await request(app)
      .get('/api/ewaste/EW-2025-LAP-0891/verification')
      .expect(200);

    assert.equal(res.body.success, true);
    assert.ok(res.body.item);
    assert.equal(res.body.item.wasteCode, 'EW-2025-LAP-0891');
    assert.ok(res.body.blockchain);
    assert.ok(Array.isArray(res.body.events));

    // Ensure private customer details (serial numbers, addresses) are NOT exposed in public verification
    assert.equal(res.body.item.serialNumber, undefined);
    assert.equal(res.body.item.pickupAddress, undefined);
  });

  it('GET /api/ewaste/:id/verification should return 404 for unknown item', async () => {
    await request(app)
      .get('/api/ewaste/EW-UNKNOWN-9999/verification')
      .expect(404);
  });
});

describe('Durable Anchoring & Partial Failure Handling (anchoring.service.js)', () => {
  it('should handle offline blockchain node gracefully without corrupting operational event', async () => {
    const testEvent = {
      id: 'e3333333-3333-3333-3333-333333333333',
      ewaste_item_id: 'd1111111-1111-1111-1111-111111111111',
      event_type: 'MATERIAL_RECOVERY',
      previous_status: 'dismantled',
      new_status: 'materials_recovered',
      occurred_at: '2026-10-25T14:30:00.000Z',
    };

    const result = await anchorJourneyEvent(testEvent);

    assert.ok(result);
    assert.ok(['confirmed', 'failed'].includes(result.status));
    // Operational data must not throw unhandled exception
  });
});
