/**
 * IMEI and Identifier Validation & Security Utility
 * 
 * Implements:
 * 1. Standard Luhn Checksum (Mod 10) algorithm for 14-15 digit IMEIs
 * 2. Normalization & Sanity Checks
 * 3. Privacy Masking for public and ordinary staff displays
 */

/**
 * Normalizes an IMEI string by stripping spaces, hyphens, and non-numeric characters.
 * @param {string|number} rawImei
 * @returns {string}
 */
export function normalizeImei(rawImei) {
  if (rawImei === null || rawImei === undefined) return '';
  return String(rawImei).replace(/\D/g, '').trim();
}

/**
 * Validates an IMEI using the standard Luhn algorithm (Mod 10).
 * Valid IMEIs are 15 digits (14 digits + 1 Luhn check digit).
 * Some formats (IMEISV) are 14 digits or 16 digits (SVN).
 * 
 * @param {string} rawImei
 * @returns {{ isValid: boolean, error?: string, normalized: string }}
 */
export function validateImeiChecksum(rawImei) {
  const normalized = normalizeImei(rawImei);

  if (!normalized) {
    return { isValid: false, error: 'IMEI is empty or contains no digits.', normalized: '' };
  }

  // IMEIs must be exactly 14 or 15 digits
  if (normalized.length !== 14 && normalized.length !== 15) {
    return {
      isValid: false,
      error: `IMEI must be 14 or 15 digits in length (received ${normalized.length} digits).`,
      normalized,
    };
  }

  // Reject obvious test dummy sequences
  if (/^0{14,15}$/.test(normalized) || /^1{14,15}$/.test(normalized) || /^9{14,15}$/.test(normalized)) {
    return {
      isValid: false,
      error: 'IMEI consists of repeating test characters.',
      normalized,
    };
  }

  // Standard Luhn Checksum Calculation (for 15-digit IMEI)
  if (normalized.length === 15) {
    let sum = 0;
    for (let i = 0; i < 15; i++) {
      let digit = parseInt(normalized.charAt(i), 10);
      // Double every second digit from the right (or odd index 0-based: 1, 3, 5, 7, 9, 11, 13)
      if (i % 2 === 1) {
        digit *= 2;
        if (digit > 9) {
          digit -= 9; // sum of digits, e.g. 14 -> 1+4=5
        }
      }
      sum += digit;
    }

    if (sum % 10 !== 0) {
      return {
        isValid: false,
        error: 'Invalid IMEI checksum (failed Luhn Mod-10 check). Check for transposition errors.',
        normalized,
      };
    }
  }

  return { isValid: true, normalized };
}

/**
 * Masks a sensitive device identifier (IMEI, Serial Number, MAC Address)
 * for ordinary user views, logs, and public journey tracking.
 * 
 * Example:
 * - 356938031234567 -> 356938******567
 * - ABC123XYZ99 -> ABC*****X99
 * 
 * @param {string} identifier
 * @param {'imei'|'serial'|'asset'} type
 * @returns {string}
 */
export function maskIdentifier(identifier, type = 'imei') {
  if (!identifier || typeof identifier !== 'string') return 'N/A';
  const clean = identifier.trim();
  if (clean.length <= 4) return '****';

  if (type === 'imei') {
    // Preserve first 6 digits (Type Allocation Code TAC prefix) and last 3 digits
    if (clean.length >= 14) {
      return `${clean.slice(0, 6)}******${clean.slice(-3)}`;
    }
    return `${clean.slice(0, 3)}****${clean.slice(-2)}`;
  }

  if (type === 'serial') {
    if (clean.length > 6) {
      return `${clean.slice(0, 3)}****${clean.slice(-3)}`;
    }
    return `${clean.slice(0, 2)}***${clean.slice(-1)}`;
  }

  // Asset Tag
  if (clean.length > 5) {
    return `${clean.slice(0, 3)}***${clean.slice(-2)}`;
  }
  return '***';
}

/**
 * Checks whether an IMEI already exists in active records.
 * 
 * @param {string} imei
 * @param {string|null} excludeItemId
 * @param {Array<object>} items
 * @returns {object|null} Conflicting item record if found
 */
export function findDuplicateImei(imei, excludeItemId, items = []) {
  if (!imei) return null;
  const normalized = normalizeImei(imei);
  if (!normalized) return null;

  return items.find((item) => {
    if (excludeItemId && item.id === excludeItemId) return false;
    const match1 = item.imei_1 && normalizeImei(item.imei_1) === normalized;
    const match2 = item.imei_2 && normalizeImei(item.imei_2) === normalized;
    return match1 || match2;
  }) || null;
}
