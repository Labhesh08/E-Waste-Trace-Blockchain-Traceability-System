import crypto from 'node:crypto';

/**
 * Hash Specification Version
 * Version 'v1' specifies canonical JSON serialization with deterministic key ordering,
 * ISO 8601 UTC timestamp formatting, and SHA-256 digest conversion to bytes32.
 */
export const HASH_VERSION = 'v1';

/**
 * Recursively canonicalizes an object by sorting keys alphabetically,
 * normalizing strings (trimmed), and standardizing date formats.
 * Strictly guarantees deterministic JSON serialization across platforms.
 * 
 * @param {any} value
 * @returns {any}
 */
export function canonicalize(value) {
  if (value === null || value === undefined) {
    return null;
  }

  if (value instanceof Date) {
    return value.toISOString();
  }

  if (Array.isArray(value)) {
    return value.map(canonicalize);
  }

  if (typeof value === 'object') {
    const sortedKeys = Object.keys(value).sort();
    const result = {};
    for (const key of sortedKeys) {
      const v = value[key];
      if (v !== undefined) {
        result[key] = canonicalize(v);
      }
    }
    return result;
  }

  if (typeof value === 'string') {
    return value.trim();
  }

  return value;
}

/**
 * Deterministically serializes an object into a canonical JSON string.
 * @param {object} obj
 * @returns {string}
 */
export function deterministicStringify(obj) {
  return JSON.stringify(canonicalize(obj));
}

/**
 * Computes a SHA-256 digest of a string or canonical object
 * @param {string|object} input
 * @returns {string} 64-character lowercase hexadecimal string
 */
export function sha256Hex(input) {
  const str = typeof input === 'string' ? input : deterministicStringify(input);
  return crypto.createHash('sha256').update(str, 'utf8').digest('hex');
}

/**
 * Converts a 64-character hex string or text into a valid bytes32 hex string (0x...)
 * @param {string} hexStr
 * @returns {string} 0x prefixed 66-character string
 */
export function toBytes32(hexStr) {
  if (!hexStr) {
    throw new Error('Cannot convert empty or undefined string to bytes32');
  }

  let clean = String(hexStr).trim();
  if (clean.startsWith('0x')) {
    clean = clean.slice(2);
  }

  if (clean.length === 64 && /^[0-9a-fA-F]+$/.test(clean)) {
    return `0x${clean.toLowerCase()}`;
  }

  // If input is not a 64-char hex, hash it first to get a 32-byte digest
  return `0x${sha256Hex(hexStr)}`;
}

/**
 * Hashes an opaque entity identifier (e.g. UUID) into bytes32.
 * Safely avoids double-hashing if already a 32-byte hex.
 * @param {string} id
 * @returns {string} 0x prefixed bytes32
 */
export function hashIdentifier(id) {
  if (!id) throw new Error('Identifier cannot be empty');
  const str = String(id).trim();

  // If already 0x prefixed 66-character hex bytes32, return lowercase normalized
  if (str.startsWith('0x') && str.length === 66 && /^[0-9a-fA-F]+$/.test(str.slice(2))) {
    return str.toLowerCase();
  }
  // If 64-character raw hex, format as 0x bytes32
  if (!str.startsWith('0x') && str.length === 64 && /^[0-9a-fA-F]+$/.test(str)) {
    return `0x${str.toLowerCase()}`;
  }

  return `0x${crypto.createHash('sha256').update(str, 'utf8').digest('hex')}`;
}

/**
 * Hashes an event type string (e.g. REGISTRATION, COLLECTION, DISMANTLING) into bytes32
 * @param {string} eventType
 * @returns {string} 0x prefixed bytes32
 */
export function hashEventType(eventType) {
  if (!eventType) throw new Error('Event type cannot be empty');
  const normalized = String(eventType).trim().toUpperCase();
  return `0x${crypto.createHash('sha256').update(normalized, 'utf8').digest('hex')}`;
}

/**
 * Constructs the canonical event payload and calculates its deterministic SHA-256 data hash.
 * 
 * Excludes sensitive personally identifiable information (PII) like names, phone numbers,
 * email addresses, and detailed home addresses.
 * 
 * @param {object} params
 * @param {string} params.eventId Unique journey event UUID
 * @param {string} params.ewasteItemId E-waste item UUID
 * @param {string} params.eventType Type code (e.g. 'REGISTRATION', 'COLLECTION', 'INSPECTION')
 * @param {string} [params.previousStatus]
 * @param {string} params.newStatus
 * @param {string|Date} params.occurredAt
 * @param {string} [params.locationDescription] Non-private facility / city description
 * @param {string} [params.evidenceReference] Optional public docket or certificate number
 * @param {object} [params.metadata] Additional non-sensitive operational parameters
 * @returns {{ canonicalPayload: object, canonicalString: string, dataHash: string, dataHashBytes32: string, hashVersion: string }}
 */
export function computeCanonicalEventHash(params) {
  const {
    eventId,
    ewasteItemId,
    eventType,
    previousStatus = null,
    newStatus,
    occurredAt,
    locationDescription = null,
    evidenceReference = null,
    metadata = {},
  } = params;

  if (!eventId || !ewasteItemId || !eventType || !newStatus || !occurredAt) {
    throw new Error('Missing required fields for canonical event hash calculation');
  }

  // Standardize occurredAt to ISO string
  const normalizedOccurredAt = new Date(occurredAt).toISOString();

  // Canonical payload definition
  const canonicalPayload = {
    eventId: String(eventId).trim(),
    ewasteItemId: String(ewasteItemId).trim(),
    eventType: String(eventType).trim().toUpperCase(),
    previousStatus: previousStatus ? String(previousStatus).trim() : null,
    newStatus: String(newStatus).trim(),
    occurredAt: normalizedOccurredAt,
    locationDescription: locationDescription ? String(locationDescription).trim() : null,
    evidenceReference: evidenceReference ? String(evidenceReference).trim() : null,
    metadata: metadata || {},
    hashVersion: HASH_VERSION,
  };

  const canonicalString = deterministicStringify(canonicalPayload);
  const dataHash = sha256Hex(canonicalString);
  const dataHashBytes32 = toBytes32(dataHash);

  return {
    canonicalPayload,
    canonicalString,
    dataHash,
    dataHashBytes32,
    hashVersion: HASH_VERSION,
  };
}

export default {
  HASH_VERSION,
  canonicalize,
  deterministicStringify,
  sha256Hex,
  toBytes32,
  hashIdentifier,
  hashEventType,
  computeCanonicalEventHash,
};
