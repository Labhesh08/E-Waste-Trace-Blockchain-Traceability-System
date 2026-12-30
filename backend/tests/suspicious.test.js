import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import app from '../src/app.js';
import { ROLES } from '../src/constants/roles.js';
import {
  evaluateDeviceRules,
  evaluateBlockchainIntegrity,
  SEVERITY,
  ALERT_STATUS,
  addMockAlert,
} from '../src/services/suspicious.service.js';

const JWT_SECRET = process.env.JWT_SECRET;

function createToken(user) {
  return jwt.sign(
    {
      sub: user.id,
      email: user.email,
      role: user.role,
      fullName: user.full_name,
    },
    JWT_SECRET,
    { expiresIn: '1h' }
  );
}

describe('Suspicious Activity Detection Rules & Forensic Verification', () => {
  it('should generate DUP_IMEI_ACTIVE alert when active items share primary IMEI', () => {
    const existing = [
      {
        id: 'item-1',
        waste_code: 'EW-2025-PHN-1001',
        imei_1: '490154203237518',
        current_status: 'collected',
      },
    ];

    const newItem = {
      id: 'item-2',
      waste_code: 'EW-2026-PHN-2002',
      imei_1: '49-015420-323751-8',
      current_status: 'registered',
    };

    const alerts = evaluateDeviceRules({ item: newItem, existingItems: existing });
    assert.equal(alerts.length, 1);
    assert.equal(alerts[0].rule_code, 'DUP_IMEI_ACTIVE');
    assert.equal(alerts[0].severity, SEVERITY.HIGH);
    assert.match(alerts[0].title, /Duplicate Active IMEI/);
  });

  it('should detect HASH_INTEGRITY_MISMATCH when on-chain proof diverges from DB canonical hash', () => {
    const dbEvent = {
      id: 'ev-101',
      ewaste_item_id: 'item-99',
      event_type: 'COLLECTION',
    };

    const onChainProof = {
      dataHash: '0x1111111111111111111111111111111111111111111111111111111111111111',
      blockTimestamp: 1716500000,
    };

    const canonicalHash = '0x2222222222222222222222222222222222222222222222222222222222222222';

    const alert = evaluateBlockchainIntegrity(dbEvent, onChainProof, canonicalHash);
    assert.ok(alert);
    assert.equal(alert.rule_code, 'HASH_INTEGRITY_MISMATCH');
    assert.equal(alert.severity, SEVERITY.CRITICAL);
    assert.match(alert.description, /immutable hash anchored on the smart contract/);
  });

  it('should return null when on-chain proof perfectly matches canonical hash', () => {
    const dbEvent = { id: 'ev-102', ewaste_item_id: 'item-99', event_type: 'COLLECTION' };
    const matchingHash = '0x3333333333333333333333333333333333333333333333333333333333333333';
    const onChainProof = { dataHash: matchingHash, blockTimestamp: 1716500000 };

    const alert = evaluateBlockchainIntegrity(dbEvent, onChainProof, matchingHash);
    assert.equal(alert, null);
  });
});

describe('Authority Dashboard API & Least-Privilege RBAC', () => {
  const authorityUser = {
    id: '00000000-0000-0000-0000-000000000005',
    email: 'investigator@regulatory.gov',
    role: ROLES.AUTHORITY,
    full_name: 'Lead Forensics Investigator',
  };

  const customerUser = {
    id: '00000000-0000-0000-0000-000000000001',
    email: 'customer@example.com',
    role: ROLES.CUSTOMER,
    full_name: 'Aarav Patel',
  };

  const authorityToken = createToken(authorityUser);
  const customerToken = createToken(customerUser);

  it('GET /api/authority/dashboard-stats should reject unauthenticated requests (401)', async () => {
    const res = await request(app).get('/api/authority/dashboard-stats');
    assert.equal(res.status, 401);
  });

  it('GET /api/authority/dashboard-stats should reject unauthorized customer role (403)', async () => {
    const res = await request(app)
      .get('/api/authority/dashboard-stats')
      .set('Authorization', `Bearer ${customerToken}`);
    assert.equal(res.status, 403);
  });

  it('GET /api/authority/dashboard-stats should grant access to authority role', async () => {
    const res = await request(app)
      .get('/api/authority/dashboard-stats')
      .set('Authorization', `Bearer ${authorityToken}`);
    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.ok(typeof res.body.stats.newAlerts === 'number');
    assert.ok(typeof res.body.stats.openCases === 'number');
  });

  it('GET /api/authority/alerts should list alerts with filters', async () => {
    const res = await request(app)
      .get('/api/authority/alerts?severity=critical')
      .set('Authorization', `Bearer ${authorityToken}`);
    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.ok(Array.isArray(res.body.alerts));
  });

  it('PATCH /api/authority/alerts/:id should update alert status and record audit log', async () => {
    const targetAlert = addMockAlert({
      id: 'test-alert-0001',
      alert_code: 'ALT-TEST-00001',
      ewaste_item_id: 'test-item-0001',
      rule_code: 'DUP_IMEI_ACTIVE',
      severity: SEVERITY.HIGH,
      title: 'Test duplicate identifier alert',
      description: 'Isolated test fixture.',
      evidence_data: {},
      status: ALERT_STATUS.NEW,
      created_at: new Date().toISOString(),
    });

    const res = await request(app)
      .patch(`/api/authority/alerts/${targetAlert.id}`)
      .set('Authorization', `Bearer ${authorityToken}`)
      .send({
        status: ALERT_STATUS.UNDER_REVIEW,
        resolutionNotes: 'Investigator reviewing dispatch manifest and carrier telemetry logs.',
      });

    assert.equal(res.status, 200);
    assert.equal(res.body.alert.status, ALERT_STATUS.UNDER_REVIEW);
  });

  it('does not expose the removed simulated external activity endpoint', async () => {
    const res = await request(app)
      .post('/api/authority/simulate-external-activity')
      .set('Authorization', `Bearer ${authorityToken}`)
      .send({ ewasteItemId: 'test-item-0001' });

    assert.equal(res.status, 404);
  });

  it('POST /api/authority/unmask-identifier should reject request lacking formal justification reason', async () => {
    const res = await request(app)
      .post('/api/authority/unmask-identifier')
      .set('Authorization', `Bearer ${authorityToken}`)
      .send({
        itemId: 'd2222222-2222-2222-2222-222222222222',
        identifierType: 'imei',
        justificationReason: 'short', // less than 10 chars
      });

    assert.equal(res.status, 400);
    assert.match(res.body.message, /minimum 10 characters/);
  });

  it('POST /api/authority/unmask-identifier should securely unmask and log audit entry when justified', async () => {
    const res = await request(app)
      .post('/api/authority/unmask-identifier')
      .set('Authorization', `Bearer ${authorityToken}`)
      .send({
        itemId: 'd2222222-2222-2222-2222-222222222222',
        identifierType: 'imei',
        justificationReason: 'Regulatory compliance audit on suspected post-disposal cellular activity.',
      });

    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.ok(res.body.unmaskedValue);
    assert.match(res.body.auditNote, /regulatory compliance audit trail/i);
  });
});
