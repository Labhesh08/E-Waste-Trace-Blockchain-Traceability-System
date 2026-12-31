import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import dotenv from 'dotenv';
import {
  buildSigV4Request,
  generateEvidenceStorageKey,
  resolveStoragePath,
  getEvidenceStorageDriver,
} from '../src/services/evidence.service.js';
import request from 'supertest';
import app from '../src/app.js';
import db from '../src/db/index.js';
import { enqueueOutboxJob } from '../src/services/outbox.service.js';
import { issueTokenAndCookie, getCookieOptions } from '../src/middleware/auth.js';

dotenv.config();

const ORIGINAL_ENV = {
  EVIDENCE_STORAGE_DRIVER: process.env.EVIDENCE_STORAGE_DRIVER,
  COOKIE_SAMESITE: process.env.COOKIE_SAMESITE,
  NODE_ENV: process.env.NODE_ENV,
};

afterEach(() => {
  for (const [k, v] of Object.entries(ORIGINAL_ENV)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
});

describe('S3 / Cloudflare R2 Private Evidence Storage Adapter (SEC-03)', () => {
  const sampleConfig = {
    endpoint: 'https://example-account.r2.cloudflarestorage.com',
    bucket: 'ewaste-evidence-staging',
    region: 'auto',
    accessKeyId: 'TEST_KEY_ID_PLACEHOLDER',
    secretAccessKey: 'TEST_SECRET_PLACEHOLDER_VALUE',
    forcePathStyle: true,
  };

  it('builds a valid AWS SigV4 signed PUT request for Cloudflare R2', () => {
    const body = Buffer.from('%PDF-1.4 sample evidence');
    const req = buildSigV4Request({
      method: 'PUT',
      storageKey: 'demo/11111111-1111-1111-1111-111111111111/event/2026/12/31/test.pdf',
      body,
      contentType: 'application/pdf',
      config: sampleConfig,
      now: new Date('2026-12-31T06:00:00.000Z'),
    });

    assert.equal(
      req.url,
      'https://example-account.r2.cloudflarestorage.com/ewaste-evidence-staging/demo/11111111-1111-1111-1111-111111111111/event/2026/12/31/test.pdf'
    );
    assert.match(req.headers.Authorization, /^AWS4-HMAC-SHA256 Credential=TEST_KEY_ID_PLACEHOLDER\/20261231\/auto\/s3\/aws4_request, SignedHeaders=content-type;host;x-amz-content-sha256;x-amz-date, Signature=[a-f0-9]{64}$/);
    assert.equal(req.headers['x-amz-date'], '20261231T060000Z');
    assert.equal(req.headers['content-type'], 'application/pdf');
    assert.match(req.headers['x-amz-content-sha256'], /^[a-f0-9]{64}$/);
  });

  it('supports virtual-host style URLs when forcePathStyle is false', () => {
    const req = buildSigV4Request({
      method: 'GET',
      storageKey: 'event/2026/12/31/a.png',
      config: { ...sampleConfig, forcePathStyle: false },
      now: new Date('2026-12-31T06:00:00.000Z'),
    });
    assert.equal(req.url, 'https://ewaste-evidence-staging.example-account.r2.cloudflarestorage.com/event/2026/12/31/a.png');
  });

  it('scopes demo evidence keys under demo/<workspaceId>/', () => {
    const key = generateEvidenceStorageKey('event', '.pdf', 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee');
    assert.match(key, /^demo\/aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee\/event\/\d{4}\/\d{2}\/\d{2}\/[a-f0-9-]+\.pdf$/);
  });

  it('rejects path traversal in storage keys', () => {
    assert.throws(() => resolveStoragePath('../../etc/passwd'), /Path traversal/);
  });

  it('maps EVIDENCE_STORAGE_DRIVER=r2 to s3 driver', () => {
    process.env.EVIDENCE_STORAGE_DRIVER = 'r2';
    assert.equal(getEvidenceStorageDriver(), 's3');
    process.env.EVIDENCE_STORAGE_DRIVER = 'local';
    assert.equal(getEvidenceStorageDriver(), 'local');
  });
});

describe('JWT jti Revocation Claims & Staging Cookie Options (SEC-05)', () => {
  it('issues unique jti and workspaceId claims for isolated demo sessions', () => {
    const cookies = [];
    const mockRes = { cookie: (name, value, opts) => cookies.push({ name, value, opts }) };
    const wsId = '11111111-2222-3333-4444-555555555555';

    const t1 = issueTokenAndCookie(
      mockRes,
      { id: 'u1', email: 'customer+ws1@demo.internal', role: 'customer', full_name: 'Demo 1' },
      { isDemo: true, workspaceId: wsId, workspaceCode: 'WS111111' }
    );
    const t2 = issueTokenAndCookie(
      mockRes,
      { id: 'u1', email: 'customer+ws1@demo.internal', role: 'customer', full_name: 'Demo 1' },
      { isDemo: true, workspaceId: wsId, workspaceCode: 'WS111111' }
    );

    const d1 = jwt.verify(t1, process.env.JWT_SECRET.trim());
    const d2 = jwt.verify(t2, process.env.JWT_SECRET.trim());

    assert.ok(d1.jti && d2.jti);
    assert.notEqual(d1.jti, d2.jti);
    assert.equal(d1.workspaceId, wsId);
    assert.equal(d1.workspaceCode, 'WS111111');
    assert.equal(d1.isDemo, true);
    assert.equal(d1.exp - d1.iat, 30 * 60);
  });

  it('forces secure=true when COOKIE_SAMESITE=none', () => {
    process.env.COOKIE_SAMESITE = 'none';
    const opts = getCookieOptions();
    assert.equal(opts.sameSite, 'none');
    assert.equal(opts.secure, true);
    assert.equal(opts.httpOnly, true);
  });
});

describe('Demo Resource Limits & Fail-Closed DB Gate (SEC-04)', () => {
  it('skips queueing outbox jobs inside an active demo workspace RLS context', async () => {
    const out = await db.runWithRlsContext(
      { userId: 'u-demo', role: 'customer', workspaceId: '11111111-2222-3333-4444-555555555555', bypassRls: false },
      () => enqueueOutboxJob({ jobType: 'register_item', ewasteItemId: 'item-demo-1' })
    );
    assert.equal(out.created, false);
    assert.equal(out.skippedDemo, true);
    assert.equal(out.job, null);
  });

  it('blocks demo admin from triggering POST /api/blockchain/events/:id/submit and /outbox/process', async () => {
    const token = jwt.sign(
      {
        jti: '00000000-0000-0000-0000-000000000077',
        sub: '00000000-0000-0000-0000-000000000078',
        email: 'admin+ws@demo.internal',
        role: 'admin',
        fullName: 'Demo Admin',
        isDemo: true,
        workspaceId: '11111111-2222-3333-4444-555555555555',
      },
      process.env.JWT_SECRET.trim(),
      { expiresIn: '30m' }
    );
    const r1 = await request(app)
      .post('/api/blockchain/events/00000000-0000-0000-0000-000000000001/submit')
      .set('Authorization', `Bearer ${token}`);
    assert.equal(r1.status, 403);
    assert.equal(r1.body.error, 'Demo Mode Read-Only');

    const r2 = await request(app)
      .post('/api/blockchain/outbox/process')
      .set('Authorization', `Bearer ${token}`);
    assert.equal(r2.status, 403);
    assert.equal(r2.body.error, 'Demo Mode Read-Only');
  });

  it('fails closed with HTTP 503 outside NODE_ENV=test when PostgreSQL is unconfigured', async () => {
    const prevNodeEnv = process.env.NODE_ENV;
    const prevDbUrl = process.env.DATABASE_URL;
    process.env.NODE_ENV = 'production';
    delete process.env.DATABASE_URL;
    try {
      for (const path of ['/api/ewaste', '/api/complaints', '/api/collection/pickups', '/api/transport/shipments', '/api/recycler/items', '/api/authority/alerts', '/api/admin/users']) {
        const res = await request(app).get(path);
        assert.equal(res.status, 503, `Expected 503 for ${path} when DB unconfigured in production`);
      }
    } finally {
      if (prevNodeEnv === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = prevNodeEnv;
      if (prevDbUrl === undefined) delete process.env.DATABASE_URL;
      else process.env.DATABASE_URL = prevDbUrl;
    }
  });

  it('fails closed (503) if PostgreSQL throws AFTER the initial /api SELECT 1 health gate', async () => {
    const prevNodeEnv = process.env.NODE_ENV;
    const prevIsConfigured = db.isConfigured;
    const prevQuery = db.query;
    let callCount = 0;
    process.env.NODE_ENV = 'production';
    db.isConfigured = () => true;
    db.query = async () => {
      callCount += 1;
      if (callCount === 1) return { rows: [{ '?column?': 1 }] }; // initial app.js health gate succeeds
      const err = new Error('Connection terminated unexpectedly');
      err.code = 'ECONNRESET';
      throw err; // mid-request failure!
    };
    try {
      const token = jwt.sign(
        { jti: '00000000-0000-0000-0000-000000000091', sub: '00000000-0000-0000-0000-000000000092', email: 'u@test.local', role: 'customer', fullName: 'Test' },
        process.env.JWT_SECRET.trim(),
        { expiresIn: '1h' }
      );
      const res = await request(app)
        .get('/api/ewaste')
        .set('Authorization', `Bearer ${token}`);
      assert.ok(res.status >= 500, `Expected 500/503 fail-closed status, got ${res.status}`);
      assert.equal(JSON.stringify(res.body).includes('ThinkPad'), false, 'Must never return mock ThinkPad fixture');
    } finally {
      process.env.NODE_ENV = prevNodeEnv;
      db.isConfigured = prevIsConfigured;
      db.query = prevQuery;
    }
  });
});
