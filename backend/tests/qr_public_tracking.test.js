import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import app from '../src/app.js';
import { ROLES } from '../src/constants/roles.js';
import {
  generatePublicTrackingToken,
  isValidTrackingToken,
  isValidPublicIdentifier,
  getPublicTrackingUrl,
  validateScannedQrContent,
  generateQrAssets,
} from '../src/services/qr.service.js';

// Reusable mock auth tokens
const MOCK_CUSTOMER_USER = {
  id: '00000000-0000-0000-0000-000000000001',
  email: 'customer@example.com',
  name: 'Aditi Sharma',
  role: ROLES.CUSTOMER,
};

const MOCK_OTHER_CUSTOMER = {
  id: '00000000-0000-0000-0000-000000000002',
  email: 'other@example.com',
  name: 'Rohan Mehta',
  role: ROLES.CUSTOMER,
};

const MOCK_ADMIN_USER = {
  id: '00000000-0000-0000-0000-000000000099',
  email: 'admin@ewaste.gov.in',
  name: 'Lead Auditor',
  role: ROLES.ADMIN,
};

// Helper to sign JWTs for testing
import jwt from 'jsonwebtoken';
import { COOKIE_NAME } from '../src/middleware/auth.js';
const JWT_SECRET = process.env.JWT_SECRET;

function createAuthCookie(user) {
  const token = jwt.sign(
    { sub: user.id, email: user.email, fullName: user.name, role: user.role },
    JWT_SECRET,
    { expiresIn: '1h' }
  );
  return `${COOKIE_NAME}=${token}`;
}

describe('QR Tracking Tokens & Canonical URL Generation', () => {
  test('should generate unguessable, cryptographically secure 128-bit tracking tokens', () => {
    const token1 = generatePublicTrackingToken();
    const token2 = generatePublicTrackingToken();

    assert.notEqual(token1, token2, 'Generated tokens must be unique');
    assert.match(token1, /^trk_[0-9a-f]{32}$/, 'Token must match trk_ prefix + 32 hex chars');
    assert.equal(token1.length, 36, 'Token length must be exactly 36 characters');
    assert.equal(isValidTrackingToken(token1), true);
    assert.equal(isValidTrackingToken('invalid_token'), false);
    assert.equal(isValidTrackingToken(''), false);
    assert.equal(isValidTrackingToken(null), false);
  });

  test('should recognize legacy waste codes for backward-compatible lookups', () => {
    assert.equal(isValidPublicIdentifier('EW-2025-LAP-0891'), true);
    assert.equal(isValidPublicIdentifier('EW-2026-PHN-5120'), true);
    assert.equal(isValidPublicIdentifier('EW-INVALID-CODE'), false);
  });

  test('should construct canonical public tracking URL using configured base URL', () => {
    const token = 'trk_7f8a9b2c3d4e5f60718293a4b5c6d7e8';
    const url = getPublicTrackingUrl(token);

    assert.ok(url.endsWith(`/track/${token}`), 'URL must contain canonical /track/:token path');
    assert.ok(url.startsWith('http://') || url.startsWith('https://'), 'URL must have valid scheme');
    assert.doesNotThrow(() => new URL(url), 'URL must be a valid URL string');
  });

  test('should generate high-contrast QR code PNG data URL and SVG vector', async () => {
    const url = 'http://127.0.0.1:5188/track/trk_7f8a9b2c3d4e5f60718293a4b5c6d7e8';
    const assets = await generateQrAssets(url);

    assert.ok(assets.dataUrl.startsWith('data:image/png;base64,'), 'dataUrl must be a base64 PNG');
    assert.ok(assets.svg.includes('<svg'), 'svg must contain valid SVG XML markup');
    assert.ok(assets.svg.includes('</svg>'), 'svg must be properly closed');
  });
});

describe('QR Scanner Content Validation & Anti-Phishing Defense', () => {
  test('should accept direct tracking tokens', () => {
    const token = 'trk_7f8a9b2c3d4e5f60718293a4b5c6d7e8';
    const result = validateScannedQrContent(token);
    assert.equal(result.valid, true);
    assert.equal(result.token, token);
  });

  test('should accept canonical tracking URLs on configured domain', () => {
    const token = 'trk_7f8a9b2c3d4e5f60718293a4b5c6d7e8';
    const result = validateScannedQrContent(`http://127.0.0.1:5188/track/${token}`);
    assert.equal(result.valid, true);
    assert.equal(result.token, token);
  });

  test('should reject external malicious URLs pointing to phishing domains', () => {
    const result = validateScannedQrContent('https://phishing-site.example/track/trk_7f8a9b2c3d4e5f60718293a4b5c6d7e8');
    assert.equal(result.valid, false);
    assert.match(result.error, /external, untrusted domain/i);
  });

  test('should reject dangerous javascript: schemes and non-HTTP protocols', () => {
    const result = validateScannedQrContent('javascript:alert(document.cookie)');
    assert.equal(result.valid, false);
  });

  test('should reject arbitrary random strings that are not valid tracking paths', () => {
    const result = validateScannedQrContent('https://127.0.0.1:5188/admin/secret-settings');
    assert.equal(result.valid, false);
    assert.match(result.error, /not contain a recognized e-waste tracking path/i);
  });
});

describe('Public Journey Tracking Endpoint (GET /api/public/tracking/:publicToken)', () => {
  test('should return public journey timeline with strict privacy allowlist', async () => {
    const res = await request(app)
      .get('/api/public/tracking/trk_d1111111111111111111111111111111')
      .expect(200);

    assert.equal(res.body.success, true);
    const item = res.body.item;

    // Allowed public fields
    assert.ok(item.deviceCategory, 'Must include device category');
    assert.ok(item.brand, 'Must include brand');
    assert.ok(item.currentStatus, 'Must include current status');
    assert.ok(item.registeredAt, 'Must include registration timestamp');

    // STRICT PRIVACY ALLOWLIST CHECKS: Zero personal data leaked!
    assert.equal(item.serialNumber, undefined, 'Serial number MUST NOT be exposed in public endpoint');
    assert.equal(item.ownerId, undefined, 'Owner ID MUST NOT be exposed in public endpoint');
    assert.equal(item.customerName, undefined, 'Customer name MUST NOT be exposed in public endpoint');
    assert.equal(item.email, undefined, 'Email MUST NOT be exposed in public endpoint');
    assert.equal(item.phone, undefined, 'Phone MUST NOT be exposed in public endpoint');
    assert.equal(item.pickupAddress, undefined, 'Pickup address MUST NOT be exposed in public endpoint');

    // Events checks
    assert.ok(Array.isArray(res.body.events), 'Events must be an array');
    if (res.body.events.length > 0) {
      const ev = res.body.events[0];
      assert.ok(ev.eventType, 'Event must have eventType');
      assert.equal(ev.actorId, undefined, 'Actor ID must not be leaked');
      assert.equal(ev.actorName, undefined, 'Actor name must not be leaked');
    }
  });

  test('should return 404 for unknown or invalid tracking tokens', async () => {
    const res = await request(app)
      .get('/api/public/tracking/trk_00000000000000000000000000000000')
      .expect(404);

    assert.equal(res.body.error, 'Not Found');
    assert.match(res.body.message, /No verified e-waste record found/i);
  });

  test('should return 404 for malformed tracking tokens', async () => {
    const res = await request(app)
      .get('/api/public/tracking/not_a_valid_token')
      .expect(404);

    assert.equal(res.body.error, 'Not Found');
  });
});

describe('Public Blockchain Verification Endpoint (GET /api/public/tracking/:publicToken/verification)', () => {
  test('should return honest verification report and node connectivity status', async () => {
    const res = await request(app)
      .get('/api/public/tracking/trk_d1111111111111111111111111111111/verification')
      .expect(200);

    assert.equal(res.body.success, true);
    assert.ok(res.body.overallStatus, 'Must report overallStatus');
    assert.ok(['fully_verified', 'partially_verified', 'pending', 'unanchored', 'unavailable', 'mismatch', 'failed'].includes(res.body.overallStatus));
    assert.ok(typeof res.body.verifiedCount === 'number');
    assert.ok(Array.isArray(res.body.proofs));
  });

  test('should return 404 verification for unknown tokens', async () => {
    const res = await request(app)
      .get('/api/public/tracking/trk_99999999999999999999999999999999/verification')
      .expect(404);

    assert.equal(res.body.error, 'Not Found');
  });
});

describe('Customer QR Code Management & Token Rotation (GET /api/ewaste/:id/qr)', () => {
  test('should reject unauthenticated QR requests (401)', async () => {
    await request(app)
      .get('/api/ewaste/d1111111-1111-1111-1111-111111111111/qr')
      .expect(401);
  });

  test('should reject unauthorized customer attempting to view another customer\'s QR code (403)', async () => {
    // Item d1111111... belongs to MOCK_CUSTOMER_USER, so MOCK_OTHER_CUSTOMER must be rejected
    const cookie = createAuthCookie(MOCK_OTHER_CUSTOMER);
    const res = await request(app)
      .get('/api/ewaste/d1111111-1111-1111-1111-111111111111/qr')
      .set('Cookie', cookie)
      .expect(403);

    assert.equal(res.body.error, 'Forbidden');
    assert.match(res.body.message, /Access denied/i);
  });

  test('should allow item owner to fetch QR code with PNG data URL and SVG', async () => {
    const cookie = createAuthCookie(MOCK_CUSTOMER_USER);
    const res = await request(app)
      .get('/api/ewaste/d1111111-1111-1111-1111-111111111111/qr')
      .set('Cookie', cookie)
      .expect(200);

    assert.equal(res.body.success, true);
    assert.ok(res.body.publicTrackingToken, 'Must return publicTrackingToken');
    assert.ok(res.body.trackingUrl, 'Must return trackingUrl');
    assert.ok(res.body.qrDataUrl.startsWith('data:image/png;base64,'), 'Must return valid qrDataUrl');
    assert.ok(res.body.qrSvg.includes('<svg'), 'Must return valid qrSvg');
    assert.equal(res.body.wasteCode, 'EW-2025-LAP-0891');
  });

  test('should allow admin to inspect item QR code', async () => {
    const cookie = createAuthCookie(MOCK_ADMIN_USER);
    const res = await request(app)
      .get('/api/ewaste/d1111111-1111-1111-1111-111111111111/qr')
      .set('Cookie', cookie)
      .expect(200);

    assert.equal(res.body.success, true);
  });

  test('should allow staff roles (collector, transporter, recycler, authority) to inspect item QR code', async () => {
    const roles = [ROLES.COLLECTOR, ROLES.TRANSPORTER, ROLES.RECYCLER, ROLES.AUTHORITY];
    for (const role of roles) {
      const cookie = createAuthCookie({
        id: `00000000-0000-0000-0000-00000000000${role.length}`,
        email: `${role}@example.com`,
        name: `Staff ${role}`,
        role,
      });
      const res = await request(app)
        .get('/api/ewaste/d1111111-1111-1111-1111-111111111111/qr')
        .set('Cookie', cookie)
        .expect(200);

      assert.equal(res.body.success, true);
    }
  });

  test('should allow owner to rotate tracking token (POST /api/ewaste/:id/regenerate-token)', async () => {
    const cookie = createAuthCookie(MOCK_CUSTOMER_USER);
    const res = await request(app)
      .post('/api/ewaste/d1111111-1111-1111-1111-111111111111/regenerate-token')
      .set('Cookie', cookie)
      .expect(200);

    assert.equal(res.body.success, true);
    assert.ok(res.body.publicTrackingToken.startsWith('trk_'));
    assert.match(res.body.message, /rotated successfully/i);
  });

  test('should allow owner to revoke tracking token (POST /api/ewaste/:id/revoke-token)', async () => {
    const cookie = createAuthCookie(MOCK_CUSTOMER_USER);
    const res = await request(app)
      .post('/api/ewaste/d1111111-1111-1111-1111-111111111111/revoke-token')
      .set('Cookie', cookie)
      .expect(200);

    assert.equal(res.body.success, true);
    assert.match(res.body.message, /revoked/i);
  });
});

describe('Public Recycling Certificate Verification (GET /api/public/certificates/:identifier)', () => {
  test('should successfully verify a certificate by certificate number without exposing PII', async () => {
    const res = await request(app)
      .get('/api/public/certificates/CERT-EWASTE-2025-99812')
      .expect(200);

    assert.equal(res.body.success, true);
    assert.equal(res.body.verified, true);
    assert.ok(res.body.certificate);
    assert.equal(res.body.certificate.certificateNumber, 'CERT-EWASTE-2025-99812');
    assert.equal(res.body.certificate.wasteCode, 'EW-2025-PHN-4312');
    assert.ok(Array.isArray(res.body.certificate.recoveredMaterials));
    assert.ok(res.body.integrityEvidence);
    assert.equal(res.body.integrityEvidence.isCryptographicallySealed, true);

    // CRITICAL SECURITY: Strictly verify zero customer PII in public response
    assert.equal(res.body.customer, undefined, 'Must not expose customer object');
    assert.equal(res.body.customerName, undefined, 'Must not expose customerName');
    assert.equal(res.body.customerEmail, undefined, 'Must not expose customerEmail');
    assert.equal(res.body.customerPhone, undefined, 'Must not expose customerPhone');
    assert.equal(res.body.pickupAddress, undefined, 'Must not expose pickupAddress');
  });

  test('should verify a certificate by verification hash', async () => {
    const res = await request(app)
      .get('/api/public/certificates/3a92ef88147dca89021e90b7654a32cd18f990ac77eb401923184cdfe0179a3b')
      .expect(200);

    assert.equal(res.body.success, true);
    assert.equal(res.body.certificate.certificateNumber, 'CERT-EWASTE-2025-99812');
  });

  test('should return 404 for nonexistent or invalid certificate identifier', async () => {
    const res = await request(app)
      .get('/api/public/certificates/CERT-NONEXISTENT-99999')
      .expect(404);

    assert.equal(res.body.error, 'Not Found');
    assert.match(res.body.message, /No verified recycling certificate found/i);
  });
});

