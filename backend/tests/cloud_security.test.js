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
