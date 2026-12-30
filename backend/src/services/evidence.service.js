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
 * Returns the configured private local storage root for off-chain evidence files.
 */
export function getEvidenceStorageRoot() {
  return path.resolve(
    process.env.EVIDENCE_STORAGE_DIR || path.join(process.cwd(), '.local-storage', 'evidence')
  );
}

/**
 * Detects real file MIME type from leading magic bytes to prevent extension/MIME spoofing.
 * @param {Buffer} buffer
 * @returns {string|null}
 */
export function detectMimeFromBytes(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) {
    return null;
  }
  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'image/png';
  }
  // WebP: RIFF....WEBP
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }
  // PDF: %PDF-
  if (buffer.subarray(0, 5).toString('ascii') === '%PDF-') {
    return 'application/pdf';
  }
  return null;
}

/**
 * Validates evidence file metadata before storage.
 * @param {object} file
 * @param {string} file.originalName
 * @param {string} file.mimeType
 * @param {number} file.sizeBytes
 * @returns {{ valid: boolean, error?: string, safeExtension?: string }}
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
 * @param {Buffer} buffer
 * @returns {string}
 */
export function computeEvidenceHash(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw new Error('Non-empty Buffer is required to hash evidence.');
  }
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

/**
 * Builds an unpredictable, path-traversal-safe off-chain storage key.
 * @param {string} scope - e.g. 'event', 'complaint', 'certificate'
 * @param {string} safeExtension - e.g. '.pdf', '.jpg'
 */
export function generateEvidenceStorageKey(scope, safeExtension) {
  const safeScope = String(scope || 'general').toLowerCase().replace(/[^a-z0-9_-]/g, '');
  const datePrefix = new Date().toISOString().slice(0, 10).replace(/-/g, '/');
  const randomId = crypto.randomUUID();
  const ext = String(safeExtension || '.bin').startsWith('.') ? safeExtension : `.${safeExtension}`;
  return `${safeScope}/${datePrefix}/${randomId}${ext}`;
}

/**
 * Safely resolves a storage key within the storage root and rejects path traversal.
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
 * Persists a validated evidence Buffer to private local storage and returns metadata.
 */
export async function saveEvidenceFile({ buffer, scope, originalName, mimeType, storageRoot = getEvidenceStorageRoot() }) {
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
  const storageKey = generateEvidenceStorageKey(scope, metaCheck.safeExtension);
  const absolutePath = resolveStoragePath(storageKey, storageRoot);

  await fs.mkdir(path.dirname(absolutePath), { recursive: true });
  await fs.writeFile(absolutePath, buffer, { mode: 0o600 });

  return {
    storageKey,
    sha256Hash,
    sizeBytes: buffer.length,
    mimeType: detectedMime,
  };
}

/**
 * Reads an evidence file from private local storage and verifies its SHA-256 digest.
 */
export async function readAndVerifyEvidenceFile({ storageKey, expectedHash, storageRoot = getEvidenceStorageRoot() }) {
  const absolutePath = resolveStoragePath(storageKey, storageRoot);
  const buffer = await fs.readFile(absolutePath);
  const actualHash = computeEvidenceHash(buffer);
  const integrityValid = expectedHash ? actualHash === String(expectedHash).trim().toLowerCase() : true;
  return {
    buffer,
    actualHash,
    integrityValid,
  };
}

export default {
  MAX_EVIDENCE_SIZE_BYTES,
  ALLOWED_EVIDENCE_MIME_TYPES,
  getEvidenceStorageRoot,
  detectMimeFromBytes,
  validateEvidenceMetadata,
  computeEvidenceHash,
  generateEvidenceStorageKey,
  resolveStoragePath,
  saveEvidenceFile,
  readAndVerifyEvidenceFile,
};
