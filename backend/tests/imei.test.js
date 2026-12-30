import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeImei,
  validateImeiChecksum,
  maskIdentifier,
  findDuplicateImei,
} from '../src/utils/imei.js';

describe('IMEI Validation and Masking Utilities', () => {
  it('should normalize formatted IMEI with hyphens and spaces', () => {
    assert.equal(normalizeImei('35-693803-123456-7'), '356938031234567');
    assert.equal(normalizeImei(' 35 6938 031234 56 7 '), '356938031234567');
    assert.equal(normalizeImei(null), '');
  });

  it('should validate a genuine 15-digit IMEI with valid Luhn checksum', () => {
    // Standard test IMEI: 356938035643803 -> valid check digit 3
    // Luhn calculation for 356938035643803:
    // Positions: 3, (5*2=10->1), 6, (9*2=18->9), 3, (8*2=16->7), 0, (3*2=6), 5, (6*2=12->3), 4, (3*2=6), 8, (0*2=0), 3
    // Sum: 3+1+6+9+3+7+0+6+5+3+4+6+8+0+3 = 64 (not valid)
    // Let's test a mathematically valid Luhn IMEI: 490154203237518
    // 4 + (9*2=9) + 0 + (1*2=2) + 5 + (4*2=8) + 2 + (0*2=0) + 3 + (2*2=4) + 3 + (7*2=5) + 5 + (1*2=2) + 8 = 60 (divisible by 10)
    const result = validateImeiChecksum('490154203237518');
    assert.equal(result.isValid, true);
    assert.equal(result.normalized, '490154203237518');
  });

  it('should reject an IMEI with an invalid Luhn check digit', () => {
    // 490154203237519 differs in the last digit (sum = 61)
    const result = validateImeiChecksum('490154203237519');
    assert.equal(result.isValid, false);
    assert.match(result.error, /Invalid IMEI checksum/);
  });

  it('should reject repeating test digits', () => {
    const result = validateImeiChecksum('000000000000000');
    assert.equal(result.isValid, false);
    assert.match(result.error, /repeating test characters/);
  });

  it('should reject IMEIs of invalid length', () => {
    const short = validateImeiChecksum('1234567890');
    assert.equal(short.isValid, false);
    assert.match(short.error, /must be 14 or 15 digits/);
  });

  it('should mask sensitive IMEI properly', () => {
    const masked = maskIdentifier('490154203237518', 'imei');
    assert.equal(masked, '490154******518');
  });

  it('should mask serial numbers properly', () => {
    const masked = maskIdentifier('R58M30T82Y', 'serial');
    assert.equal(masked, 'R58****82Y');
  });

  it('should detect duplicate IMEIs across active items', () => {
    const items = [
      { id: '1', imei_1: '490154203237518', imei_2: null },
      { id: '2', imei_1: '356938035643803', imei_2: '862093041234560' },
    ];

    const dup = findDuplicateImei('49-015420-323751-8', '999', items);
    assert.ok(dup);
    assert.equal(dup.id, '1');

    const selfMatch = findDuplicateImei('49-015420-323751-8', '1', items);
    assert.equal(selfMatch, null);
  });
});
