import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

export const MAX_EVIDENCE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

export const ALLOWED_EVIDENCE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
]);

/**
 * Returns the active evidence storage driver: 'local' (default), 'postgres' (BYTEA), or 's3' (AWS S3 / Cloudflare R2).
 */
export function getEvidenceStorageDriver() {
  const raw = String(process.env.EVIDENCE_STORAGE_DRIVER || 'local').trim().toLowerCase();
  if (raw === 'r2' || raw === 's3') return 's3';
  if (raw === 'postgres' || raw === 'postgresql' || raw === 'pg') return 'postgres';
  return 'local';
}

/**
 * Returns the configured private local storage root for off-chain evidence files.
 */
export function getEvidenceStorageRoot() {
  return path.resolve(
    process.env.EVIDENCE_STORAGE_DIR || path.join(process.cwd(), '.local-storage', 'evidence')
  );
}

/**
 * Reads S3 / Cloudflare R2 configuration from environment without logging secret values.
 */
export function getS3Config() {
  const endpoint = String(process.env.EVIDENCE_S3_ENDPOINT || '').trim().replace(/\/+$/, '');
  const bucket = String(process.env.EVIDENCE_S3_BUCKET || '').trim();
  const region = String(process.env.EVIDENCE_S3_REGION || 'auto').trim();
  const accessKeyId = String(process.env.EVIDENCE_S3_ACCESS_KEY_ID || '').trim();
  const secretAccessKey = String(process.env.EVIDENCE_S3_SECRET_ACCESS_KEY || '').trim();
  const forcePathStyle = process.env.EVIDENCE_S3_FORCE_PATH_STYLE !== 'false';

  if (!endpoint || !bucket || !accessKeyId || !secretAccessKey) {
    throw new Error(
      'S3/R2 evidence driver requires EVIDENCE_S3_ENDPOINT, EVIDENCE_S3_BUCKET, EVIDENCE_S3_ACCESS_KEY_ID, and EVIDENCE_S3_SECRET_ACCESS_KEY.'
    );
  }
  return { endpoint, bucket, region, accessKeyId, secretAccessKey, forcePathStyle };
}

function hmacSha256(key, data) {
  return crypto.createHmac('sha256', key).update(data, 'utf8').digest();
}

function sha256Hex(data) {
  return crypto.createHash('sha256').update(data).digest('hex');
}

function encodeRfc3986(str) {
  return encodeURIComponent(str).replace(/[!'()*]/g, (ch) => `%${ch.charCodeAt(0).toString(16).toUpperCase()}`);
}

/**
 * Builds signed AWS Signature Version 4 request headers + URL for S3 / Cloudflare R2.
 * Pure Node.js crypto — zero external SDK required.
 */
export function buildSigV4Request({ method, storageKey, body = Buffer.alloc(0), contentType = null, config = getS3Config(), now = new Date() }) {
  const endpointUrl = new URL(config.endpoint);
  const safeKeyPath = storageKey.split('/').map(encodeRfc3986).join('/');
  const canonicalUri = config.forcePathStyle
    ? `/${encodeRfc3986(config.bucket)}/${safeKeyPath}`
    : `/${safeKeyPath}`;
  const host = config.forcePathStyle
    ? endpointUrl.host
    : `${config.bucket}.${endpointUrl.host}`;
  const url = `${endpointUrl.protocol}//${host}${canonicalUri}`;

  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const payloadHash = sha256Hex(body);

  const headerMap = {
    host,
    'x-amz-content-sha256': payloadHash,
    'x-amz-date': amzDate,
  };
  if (contentType) {
    headerMap['content-type'] = contentType;
  }

  const sortedNames = Object.keys(headerMap).sort();
  const canonicalHeaders = sortedNames.map((k) => `${k}:${headerMap[k]}\n`).join('');
  const signedHeaders = sortedNames.join(';');

  const canonicalRequest = [
    method.toUpperCase(),
    canonicalUri,
    '',
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join('\n');

  const credentialScope = `${dateStamp}/${config.region}/s3/aws4_request`;
  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join('\n');

  const kDate = hmacSha256(`AWS4${config.secretAccessKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, config.region);
  const kService = hmacSha256(kRegion, 's3');
  const kSigning = hmacSha256(kService, 'aws4_request');
  const signature = crypto.createHmac('sha256', kSigning).update(stringToSign, 'utf8').digest('hex');

  const headers = {
    'x-amz-content-sha256': payloadHash,
    'x-amz-date': amzDate,
    Authorization: `AWS4-HMAC-SHA256 Credential=${config.accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
  };
  if (contentType) headers['content-type'] = contentType;

  return { url, headers };
}

/**
 * Detects real file MIME type from leading magic bytes to prevent extension/MIME spoofing.
 */
export function detectMimeFromBytes(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) {
    return null;
  }
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'image/jpeg';
  if (
    buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47 &&
    buffer[4] === 0x0d && buffer[5] === 0x0a && buffer[6] === 0x1a && buffer[7] === 0x0a
  ) return 'image/png';
  if (buffer.subarray(0, 4).toString('ascii') === 'RIFF' && buffer.subarray(8, 12).toString('ascii') === 'WEBP') {
    return 'image/webp';
  }
  if (buffer.subarray(0, 5).toString('ascii') === '%PDF-') return 'application/pdf';
  return null;
}

/**
 * Validates evidence file metadata before storage.
 */
export function validateEvidenceMetadata(file) {
  if (!file || typeof file !== 'object') {
    return { valid: false, error: 'Evidence file metadata is required.' };
  }

  const mimeType = String(file.mimeType || '').trim().toLowerCase();
  if (!ALLOWED_EVIDENCE_MIME_TYPES.has(mimeType)) {
    return {
      valid: false,
      error: `Unsupported evidence MIME type '${mimeType}'. Allowed: JPEG, PNG, WebP, PDF.`,
    };
  }

  const sizeBytes = Number(file.sizeBytes);
  if (!Number.isFinite(sizeBytes) || sizeBytes <= 0) {
    return { valid: false, error: 'Evidence file size must be a positive number.' };
  }
  if (sizeBytes > MAX_EVIDENCE_SIZE_BYTES) {
    return {
      valid: false,
      error: `Evidence file exceeds maximum size of ${MAX_EVIDENCE_SIZE_BYTES / (1024 * 1024)} MB.`,
    };
  }

  const ext = path.extname(String(file.originalName || '')).toLowerCase().replace(/[^a-z0-9.]/g, '');
  const safeExtension =
    ext && ext.length <= 8
      ? ext
      : mimeType === 'application/pdf'
        ? '.pdf'
        : mimeType === 'image/png'
          ? '.png'
          : mimeType === 'image/webp'
            ? '.webp'
            : '.jpg';

  return { valid: true, safeExtension };
}

/**
 * Computes a deterministic SHA-256 digest of a file Buffer (stored off-chain).
 */
export function computeEvidenceHash(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw new Error('Non-empty Buffer is required to hash evidence.');
  }
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

/**
 * Builds an unpredictable, path-traversal-safe off-chain storage key.
 * Demo workspace uploads are isolated under `demo/<workspaceId>/...`.
 */
export function generateEvidenceStorageKey(scope, safeExtension, workspaceId = null) {
  const safeScope = String(scope || 'general').toLowerCase().replace(/[^a-z0-9_-]/g, '');
  const datePrefix = new Date().toISOString().slice(0, 10).replace(/-/g, '/');
  const randomId = crypto.randomUUID();
  const ext = String(safeExtension || '.bin').startsWith('.') ? safeExtension : `.${safeExtension}`;
  const prefix = workspaceId
    ? `demo/${String(workspaceId).replace(/[^a-f0-9-]/gi, '')}/`
    : '';
  return `${prefix}${safeScope}/${datePrefix}/${randomId}${ext}`;
}

/**
 * Safely resolves a storage key within the local storage root and rejects path traversal.
 */
export function resolveStoragePath(storageKey, storageRoot = getEvidenceStorageRoot()) {
  if (!storageKey || typeof storageKey !== 'string') {
    throw new Error('Invalid storage key.');
  }
  const normalizedRoot = path.resolve(storageRoot);
  const resolved = path.resolve(normalizedRoot, storageKey);
  if (!resolved.startsWith(normalizedRoot + path.sep)) {
    throw new Error('Path traversal rejected in evidence storage key.');
  }
  return resolved;
}

/**
 * Persists a validated evidence Buffer to local disk or S3/Cloudflare R2 private storage.
 */
export async function saveEvidenceFile({
  buffer,
  scope,
  originalName,
  mimeType,
  workspaceId = null,
  storageRoot = getEvidenceStorageRoot(),
  driver = getEvidenceStorageDriver(),
}) {
  const metaCheck = validateEvidenceMetadata({
    originalName,
    mimeType,
    sizeBytes: buffer?.length || 0,
  });
  if (!metaCheck.valid) {
    throw new Error(metaCheck.error);
  }

  const detectedMime = detectMimeFromBytes(buffer);
  if (!detectedMime || detectedMime !== String(mimeType).trim().toLowerCase()) {
    throw new Error(
      `File content signature (${detectedMime || 'unknown'}) does not match declared MIME type (${mimeType}).`
    );
  }

  const sha256Hash = computeEvidenceHash(buffer);
  const storageKey = generateEvidenceStorageKey(scope, metaCheck.safeExtension, workspaceId);

  if (driver === 'postgres') {
    // Binary is persisted transactionally inside `evidence_blobs` by the caller
    // alongside `evidence_attachments` metadata (zero orphan risk).
  } else if (driver === 's3') {
    const signed = buildSigV4Request({
      method: 'PUT',
      storageKey,
      body: buffer,
      contentType: detectedMime,
    });
    const resp = await fetch(signed.url, {
      method: 'PUT',
      headers: signed.headers,
      body: buffer,
    });
    if (!resp.ok) {
      throw new Error(`Private object storage PUT failed (HTTP ${resp.status}).`);
    }
  } else {
    const absolutePath = resolveStoragePath(storageKey, storageRoot);
    await fs.mkdir(path.dirname(absolutePath), { recursive: true });
    await fs.writeFile(absolutePath, buffer, { mode: 0o600 });
  }

  return {
    storageKey,
    sha256Hash,
    sizeBytes: buffer.length,
    mimeType: detectedMime,
    storageDriver: driver,
  };
}

/**
 * Reads an evidence file from local disk or S3/R2 and verifies its SHA-256 digest.
 */
export async function readAndVerifyEvidenceFile({
  storageKey,
  expectedHash,
  storageRoot = getEvidenceStorageRoot(),
  driver = getEvidenceStorageDriver(),
  bufferOverride = null,
}) {
  let buffer;
  if (driver === 'postgres' || Buffer.isBuffer(bufferOverride)) {
    if (!Buffer.isBuffer(bufferOverride) || bufferOverride.length === 0) {
      throw new Error('Stored PostgreSQL evidence blob is missing or empty.');
    }
    buffer = bufferOverride;
  } else if (driver === 's3') {
    const signed = buildSigV4Request({
      method: 'GET',
      storageKey,
    });
    const resp = await fetch(signed.url, {
      method: 'GET',
      headers: signed.headers,
    });
    if (!resp.ok) {
      throw new Error(`Private object storage GET failed (HTTP ${resp.status}).`);
    }
    buffer = Buffer.from(await resp.arrayBuffer());
  } else {
    const absolutePath = resolveStoragePath(storageKey, storageRoot);
    buffer = await fs.readFile(absolutePath);
  }

  const actualHash = computeEvidenceHash(buffer);
  const integrityValid = expectedHash ? actualHash === String(expectedHash).trim().toLowerCase() : true;
  return {
    buffer,
    actualHash,
    integrityValid,
  };
}

/**
 * Deletes a single evidence object (rollback on failed DB write or demo workspace purge).
 */
export async function deleteEvidenceFile(storageKey, { storageRoot = getEvidenceStorageRoot(), driver = getEvidenceStorageDriver() } = {}) {
  if (!storageKey || driver === 'postgres') return;
  if (driver === 's3') {
    const signed = buildSigV4Request({ method: 'DELETE', storageKey });
    await fetch(signed.url, { method: 'DELETE', headers: signed.headers }).catch(() => {});
  } else {
    const absolutePath = resolveStoragePath(storageKey, storageRoot);
    await fs.unlink(absolutePath).catch(() => {});
  }
}

/**
 * Deletes all evidence files owned by an expired/reset demo workspace.
 */
export async function deleteWorkspaceEvidenceFiles(storageKeys = [], opts = {}) {
  for (const key of storageKeys) {
    await deleteEvidenceFile(key, opts);
  }
}

export default {
  MAX_EVIDENCE_SIZE_BYTES,
  ALLOWED_EVIDENCE_MIME_TYPES,
  getEvidenceStorageDriver,
  getEvidenceStorageRoot,
  getS3Config,
  buildSigV4Request,
  detectMimeFromBytes,
  validateEvidenceMetadata,
  computeEvidenceHash,
  generateEvidenceStorageKey,
  resolveStoragePath,
  saveEvidenceFile,
  readAndVerifyEvidenceFile,
  deleteEvidenceFile,
  deleteWorkspaceEvidenceFiles,
};
