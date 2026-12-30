import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  LIFECYCLE_STATES,
  validateTransition,
  getAvailableActions,
} from '../src/domain/lifecycle.js';
import {
  validateEvidenceMetadata,
  computeEvidenceHash,
  generateEvidenceStorageKey,
  MAX_EVIDENCE_SIZE_BYTES,
} from '../src/services/evidence.service.js';

describe('Shared Lifecycle State Machine (domain/lifecycle.js)', () => {
  it('allows valid normal transitions for authorized roles', () => {
    assert.equal(validateTransition(LIFECYCLE_STATES.REGISTERED, LIFECYCLE_STATES.PICKUP_REQUESTED, 'customer').allowed, true);
    assert.equal(validateTransition(LIFECYCLE_STATES.PICKUP_REQUESTED, LIFECYCLE_STATES.COLLECTED, 'collector').allowed, true);
    assert.equal(validateTransition(LIFECYCLE_STATES.COLLECTED, LIFECYCLE_STATES.IN_TRANSIT, 'transporter').allowed, true);
    assert.equal(validateTransition(LIFECYCLE_STATES.IN_TRANSIT, LIFECYCLE_STATES.RECEIVED_BY_RECYCLER, 'recycler').allowed, true);
    assert.equal(validateTransition(LIFECYCLE_STATES.RECEIVED_BY_RECYCLER, LIFECYCLE_STATES.INSPECTED, 'recycler').allowed, true);
    assert.equal(validateTransition(LIFECYCLE_STATES.INSPECTED, LIFECYCLE_STATES.DISMANTLED, 'recycler').allowed, true);
    assert.equal(validateTransition(LIFECYCLE_STATES.DISMANTLED, LIFECYCLE_STATES.MATERIALS_RECOVERED, 'recycler').allowed, true);
    assert.equal(validateTransition(LIFECYCLE_STATES.MATERIALS_RECOVERED, LIFECYCLE_STATES.RECYCLED, 'recycler').allowed, true);
  });

  it('rejects skipping stages and unauthorized roles', () => {
    assert.equal(validateTransition(LIFECYCLE_STATES.REGISTERED, LIFECYCLE_STATES.RECYCLED, 'admin').allowed, false);
    assert.equal(validateTransition(LIFECYCLE_STATES.INSPECTED, LIFECYCLE_STATES.DISMANTLED, 'customer').allowed, false);
    assert.equal(validateTransition(LIFECYCLE_STATES.RECYCLED, LIFECYCLE_STATES.CERTIFICATE_REVOKED, 'recycler').allowed, false);
    assert.equal(validateTransition(LIFECYCLE_STATES.RECYCLED, LIFECYCLE_STATES.CERTIFICATE_REVOKED, 'authority').allowed, true);
  });

  it('supports realistic exception and recovery transitions', () => {
    assert.equal(validateTransition(LIFECYCLE_STATES.PICKUP_REQUESTED, LIFECYCLE_STATES.PICKUP_CANCELLED, 'customer').allowed, true);
    assert.equal(validateTransition(LIFECYCLE_STATES.PICKUP_CANCELLED, LIFECYCLE_STATES.PICKUP_REQUESTED, 'customer').allowed, true);
    assert.equal(validateTransition(LIFECYCLE_STATES.PICKUP_REQUESTED, LIFECYCLE_STATES.COLLECTION_FAILED, 'collector').allowed, true);
    assert.equal(validateTransition(LIFECYCLE_STATES.IN_TRANSIT, LIFECYCLE_STATES.DELIVERY_REJECTED, 'recycler').allowed, true);
    assert.equal(validateTransition(LIFECYCLE_STATES.DISPUTED, LIFECYCLE_STATES.CERTIFICATE_REVOKED, 'authority').allowed, true);
  });

  it('computes contextual next actions for a given role', () => {
    const customerActions = getAvailableActions(LIFECYCLE_STATES.PICKUP_REQUESTED, 'customer');
    assert.ok(customerActions.includes(LIFECYCLE_STATES.PICKUP_CANCELLED));
    assert.ok(customerActions.includes(LIFECYCLE_STATES.DISPUTED));
    assert.equal(customerActions.includes(LIFECYCLE_STATES.COLLECTED), false);
  });
});

describe('Protected Evidence Service (services/evidence.service.js)', () => {
  it('accepts valid MIME types and sizes', () => {
    const res = validateEvidenceMetadata({
      originalName: 'receipt.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 1024,
    });
    assert.equal(res.valid, true);
    assert.equal(res.safeExtension, '.pdf');
  });

  it('rejects unsupported MIME types and oversized files', () => {
    assert.equal(
      validateEvidenceMetadata({ originalName: 'bad.exe', mimeType: 'application/x-msdownload', sizeBytes: 500 }).valid,
      false
    );
    assert.equal(
      validateEvidenceMetadata({ originalName: 'huge.png', mimeType: 'image/png', sizeBytes: MAX_EVIDENCE_SIZE_BYTES + 1 }).valid,
      false
    );
  });

  it('computes deterministic SHA-256 hash and safe storage key', () => {
    const hashA = computeEvidenceHash(Buffer.from('evidence-bytes'));
    const hashB = computeEvidenceHash(Buffer.from('evidence-bytes'));
    assert.equal(hashA, hashB);
    assert.equal(hashA.length, 64);

    const key = generateEvidenceStorageKey('complaint', '.pdf');
    assert.match(key, /^complaint\/\d{4}\/\d{2}\/\d{2}\/[0-9a-f-]{36}\.pdf$/);
  });
});
