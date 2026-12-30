/**
 * Rule-Based Suspicious Activity Detection Engine & Forensics Case Service
 * 
 * Implements the current pure detection rules:
 * - DUP_IMEI_ACTIVE: duplicate active IMEI in supplied records
 * - HASH_INTEGRITY_MISMATCH: database digest differs from a supplied chain proof
 * Other detection rules are not implemented here. In-memory authority state is
 * test-only and is never preloaded with demonstration records.
 */

import crypto from 'node:crypto';
import db from '../db/index.js';
import { maskIdentifier } from '../utils/imei.js';

// Severity Levels
export const SEVERITY = Object.freeze({
  CRITICAL: 'critical',
  HIGH: 'high',
  MEDIUM: 'medium',
  LOW: 'low',
});

// Alert Statuses
export const ALERT_STATUS = Object.freeze({
  NEW: 'new',
  UNDER_REVIEW: 'under_review',
  ESCALATED: 'escalated',
  RESOLVED: 'resolved',
  FALSE_POSITIVE: 'false_positive',
});

// Case Statuses
export const CASE_STATUS = Object.freeze({
  OPEN: 'open',
  UNDER_INVESTIGATION: 'under_investigation',
  ESCALATED: 'escalated',
  CLOSED_RESOLVED: 'closed_resolved',
  CLOSED_DISMISSED: 'closed_dismissed',
});

// In-memory state is an isolated HTTP-test adapter only. Production requests
// must use PostgreSQL and must never return fabricated alerts or observations.
let mockAlerts = [];
let mockCases = [];
let mockObservations = [];
let mockAuditLogs = [];

function assertTestFixtureAccess() {
  if (process.env.NODE_ENV !== 'test') {
    throw new Error('In-memory authority fixtures are only available in test mode.');
  }
}

/**
 * Generates an alert code: ALT-YYYY-NNNNN
 */
export function generateAlertCode() {
  const year = new Date().getFullYear();
  const rand = crypto.randomInt(10000, 99999);
  return `ALT-${year}-${rand}`;
}

/**
 * Generates a case number: CASE-YYYY-NNNNN
 */
export function generateCaseNumber() {
  const year = new Date().getFullYear();
  const rand = crypto.randomInt(10000, 99999);
  return `CASE-${year}-${rand}`;
}

/**
 * Evaluates rule triggers against a newly registered or updated device
 * 
 * @param {object} params
 * @param {object} params.item Current e-waste item
 * @param {Array<object>} params.existingItems All items in scope
 * @returns {Array<object>} Generated alerts if any
 */
export function evaluateDeviceRules({ item, existingItems = [] }) {
  const alerts = [];

  // RULE 1: DUP_IMEI_ACTIVE
  if (item.imei_1) {
    const cleanImei = item.imei_1.replace(/\D/g, '');
    const duplicate = existingItems.find((existing) => {
      if (existing.id === item.id) return false;
      const ex1 = existing.imei_1 ? existing.imei_1.replace(/\D/g, '') : null;
      const ex2 = existing.imei_2 ? existing.imei_2.replace(/\D/g, '') : null;
      return (ex1 === cleanImei || ex2 === cleanImei) && existing.current_status !== 'cancelled';
    });

    if (duplicate) {
      alerts.push({
        alert_code: generateAlertCode(),
        ewaste_item_id: item.id,
        rule_code: 'DUP_IMEI_ACTIVE',
        severity: SEVERITY.HIGH,
        title: 'Duplicate Active IMEI Enrolled',
        description: `Primary IMEI ${maskIdentifier(item.imei_1, 'imei')} is already associated with an existing active manifest item (${duplicate.waste_code}).`,
        evidence_data: {
          conflictingItemId: duplicate.id,
          conflictingWasteCode: duplicate.waste_code,
          maskedImei: maskIdentifier(item.imei_1, 'imei'),
          reason: 'Potential cloned IMEI, device remarketing, or clerical error.',
        },
        evidence_quality: 'high',
        source_system: 'device_registry_rules',
        status: ALERT_STATUS.NEW,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });
    }
  }

  return alerts;
}

/**
 * Evaluates blockchain proof integrity against the authoritative database record.
 * 
 * @param {object} event Database journey event
 * @param {object|null} onChainProof Proof retrieved from smart contract
 * @param {string} canonicalHash Computed canonical SHA-256 hash
 * @returns {object|null} Alert if integrity violation detected
 */
export function evaluateBlockchainIntegrity(event, onChainProof, canonicalHash) {
  if (!onChainProof) {
    return null; // Not yet recorded or pending
  }

  const expectedBytes32 = canonicalHash.startsWith('0x')
    ? canonicalHash.toLowerCase()
    : `0x${canonicalHash.toLowerCase()}`;

  const recordedBytes32 = (onChainProof.dataHash || '').toLowerCase();

  if (recordedBytes32 && recordedBytes32 !== expectedBytes32) {
    return {
      alert_code: generateAlertCode(),
      ewaste_item_id: event.ewaste_item_id,
      rule_code: 'HASH_INTEGRITY_MISMATCH',
      severity: SEVERITY.CRITICAL,
      title: 'Cryptographic Event Hash Mismatch',
      description: `Authoritative database event hash does not match the immutable hash anchored on the smart contract for event ${event.event_type}.`,
      trigger_event_id: event.id,
      evidence_data: {
        eventId: event.id,
        eventType: event.event_type,
        databaseCanonicalHash: expectedBytes32,
        blockchainRecordedHash: recordedBytes32,
        blockTimestamp: onChainProof.blockTimestamp,
        discrepancyNote: 'Potential database record alteration or tampered off-chain payload detected.',
      },
      evidence_quality: 'cryptographic_proof',
      source_system: 'blockchain_reconciliation_engine',
      status: ALERT_STATUS.NEW,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
  }

  return null;
}

/**
 * Records an investigator audit log entry (immutable)
 * 
 * @param {object} params
 * @param {string} params.investigatorId
 * @param {string} params.action
 * @param {string} params.resourceType
 * @param {string} params.resourceId
 * @param {string} [params.unmaskedIdentifierViewed]
 * @param {string} [params.justificationReason]
 * @param {string} [params.ipAddress]
 */
export async function logInvestigatorAccess({
  investigatorId,
  action,
  resourceType,
  resourceId,
  unmaskedIdentifierViewed = null,
  justificationReason = null,
  ipAddress = '127.0.0.1',
}) {
  const logEntry = {
    id: crypto.randomUUID(),
    investigator_id: investigatorId,
    action,
    resource_type: resourceType,
    resource_id: resourceId,
    unmasked_identifier_viewed: unmaskedIdentifierViewed,
    justification_reason: justificationReason,
    ip_address: ipAddress,
    timestamp: new Date().toISOString(),
  };

  if (db.isConfigured()) {
    await db.query(
      `INSERT INTO investigator_audit_logs (
           id, investigator_id, action, resource_type, resource_id,
           unmasked_identifier_viewed, justification_reason, ip_address, timestamp
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [
          logEntry.id,
          logEntry.investigator_id,
          logEntry.action,
          logEntry.resource_type,
          logEntry.resource_id,
          logEntry.unmasked_identifier_viewed,
          logEntry.justification_reason,
          logEntry.ip_address,
          logEntry.timestamp,
      ]
    );
  } else {
    assertTestFixtureAccess();
    mockAuditLogs.push(logEntry);
  }
  return logEntry;
}

// In-memory data accessors
export function getMockAlerts() {
  assertTestFixtureAccess();
  return mockAlerts;
}

export function getMockCases() {
  assertTestFixtureAccess();
  return mockCases;
}

export function getMockObservations() {
  assertTestFixtureAccess();
  return mockObservations;
}

export function getMockAuditLogs() {
  assertTestFixtureAccess();
  return mockAuditLogs;
}

export function addMockAlert(alert) {
  assertTestFixtureAccess();
  mockAlerts.unshift(alert);
  return alert;
}

export function addMockObservation(obs) {
  assertTestFixtureAccess();
  mockObservations.unshift(obs);
  return obs;
}

export function addMockCase(caseObj) {
  assertTestFixtureAccess();
  mockCases.unshift(caseObj);
  return caseObj;
}

export default {
  SEVERITY,
  ALERT_STATUS,
  CASE_STATUS,
  generateAlertCode,
  generateCaseNumber,
  evaluateDeviceRules,
  evaluateBlockchainIntegrity,
  logInvestigatorAccess,
  getMockAlerts,
  getMockCases,
  getMockObservations,
  getMockAuditLogs,
  addMockAlert,
  addMockObservation,
  addMockCase,
};
