import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import app from '../src/app.js';
import {
  detectMimeFromBytes,
  resolveStoragePath,
  saveEvidenceFile,
  readAndVerifyEvidenceFile,
} from '../src/services/evidence.service.js';

const FAKE_PDF = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF');
const FAKE_PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
const FAKE_JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]);
const FAKE_WEBP = Buffer.from('RIFF\x24\x00\x00\x00WEBPxxxxxxxx');

describe('Evidence Storage Integrity & Security (evidence.service.js)', () => {
  it('detects MIME types from real magic bytes', () => {
    assert.equal(detectMimeFromBytes(FAKE_PDF), 'application/pdf');
    assert.equal(detectMimeFromBytes(FAKE_PNG), 'image/png');
    assert.equal(detectMimeFromBytes(FAKE_JPEG), 'image/jpeg');
    assert.equal(detectMimeFromBytes(FAKE_WEBP), 'image/webp');
    assert.equal(detectMimeFromBytes(Buffer.from('not a valid file signature')), null);
  });

  it('rejects spoofed MIME type mismatches', async () => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'ewaste-ev-'));
    try {
      await assert.rejects(
        () =>
          saveEvidenceFile({
            buffer: Buffer.from('MZ executable bytes masquerading as pdf'),
            scope: 'complaint',
            originalName: 'receipt.pdf',
            mimeType: 'application/pdf',
            storageRoot: tmpDir,
          }),
        /signature/i
      );
    } finally {
      await fs.rm(tmpDir, { recursive: true, force: true });
    }
  });

  it('saves privately, reads cleanly, and detects file tampering', async () => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'ewaste-ev-'));
    try {
      const saved = await saveEvidenceFile({
        buffer: FAKE_PDF,
        scope: 'inspection',
        originalName: 'intake.pdf',
        mimeType: 'application/pdf',
        storageRoot: tmpDir,
      });

      assert.equal(saved.mimeType, 'application/pdf');
      assert.equal(saved.sha256Hash.length, 64);

      const ok = await readAndVerifyEvidenceFile({
        storageKey: saved.storageKey,
        expectedHash: saved.sha256Hash,
        storageRoot: tmpDir,
      });
      assert.equal(ok.integrityValid, true);

      // Tamper with stored file on disk
      const absPath = resolveStoragePath(saved.storageKey, tmpDir);
      await fs.writeFile(absPath, Buffer.concat([FAKE_PDF, Buffer.from('TAMPER')]));

      const tampered = await readAndVerifyEvidenceFile({
        storageKey: saved.storageKey,
        expectedHash: saved.sha256Hash,
        storageRoot: tmpDir,
      });
      assert.equal(tampered.integrityValid, false);
    } finally {
      await fs.rm(tmpDir, { recursive: true, force: true });
    }
  });

  it('rejects path traversal storage keys', () => {
    assert.throws(() => resolveStoragePath('../../etc/passwd'), /traversal/i);
  });

  it('fails closed with HTTP 503 for /api/evidence/upload outside test mode when DB unconfigured', async () => {
    const prevEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'development';
    try {
      const res = await request(app).post('/api/evidence/upload').send({});
      assert.equal(res.status, 503);
    } finally {
      process.env.NODE_ENV = prevEnv;
    }
  });
});
