import crypto from 'crypto';
import QRCode from 'qrcode';

/**
 * QR Code & Public Tracking Token Service
 * Provides cryptographically random token generation, canonical URL construction,
 * QR code SVG and PNG data URL generation, and URL validation against SSRF / malicious redirects.
 */

// Format: 'trk_' followed by 32 hex characters (128 bits of entropy)
const TRACKING_TOKEN_REGEX = /^trk_[0-9a-f]{32}$/i;
// Backward-compatible human-readable code: e.g. EW-2025-LAP-0891
const WASTE_CODE_REGEX = /^EW-\d{4}-(LAP|PHN)-\d{4}$/i;

/**
 * Generates a cryptographically secure random tracking token.
 * Contains 128 bits of cryptographic entropy.
 * @returns {string} e.g. 'trk_a8f93b4c12d5e6f709123456789abcde'
 */
export function generatePublicTrackingToken() {
  const randomHex = crypto.randomBytes(16).toString('hex');
  return `trk_${randomHex}`;
}

/**
 * Validates tracking token syntax.
 * @param {string} token
 * @returns {boolean}
 */
export function isValidTrackingToken(token) {
  if (typeof token !== 'string') return false;
  return TRACKING_TOKEN_REGEX.test(token.trim());
}

/**
 * Validates tracking token or legacy waste code syntax.
 * @param {string} identifier
 * @returns {boolean}
 */
export function isValidPublicIdentifier(identifier) {
  if (typeof identifier !== 'string') return false;
  const trimmed = identifier.trim();
  return TRACKING_TOKEN_REGEX.test(trimmed) || WASTE_CODE_REGEX.test(trimmed);
}

/**
 * Returns the configured base public application URL.
 * Strictly uses validated environment variables rather than untrusted request headers.
 * @returns {string}
 */
export function getBaseAppUrl() {
  const url = process.env.PUBLIC_APP_URL || process.env.FRONTEND_URL || 'http://127.0.0.1:5188';
  return url.replace(/\/+$/, ''); // Remove trailing slashes
}

/**
 * Constructs the canonical public tracking URL for a given token.
 * Never includes private parameters or internal database identifiers.
 * @param {string} token
 * @returns {string}
 */
export function getPublicTrackingUrl(token) {
  if (!token) throw new Error('Tracking token is required to build tracking URL');
  const baseUrl = getBaseAppUrl();
  return `${baseUrl}/track/${encodeURIComponent(token.trim())}`;
}

/**
 * Validates a scanned QR URL or string to prevent open redirect and malicious payloads.
 * Must match either:
 * 1. The canonical tracking URL of this application
 * 2. A direct tracking token (`trk_...`)
 * 3. A legacy human-readable waste code (`EW-...`)
 *
 * @param {string} input - Scanned QR code payload
 * @returns {{ valid: boolean, token?: string, error?: string }}
 */
export function validateScannedQrContent(input) {
  if (!input || typeof input !== 'string') {
    return { valid: false, error: 'Empty or invalid QR content.' };
  }

  const trimmed = input.trim();

  // 1. Direct token check
  if (TRACKING_TOKEN_REGEX.test(trimmed)) {
    return { valid: true, token: trimmed };
  }

  // 2. Direct waste code check
  if (WASTE_CODE_REGEX.test(trimmed)) {
    return { valid: true, token: trimmed.toUpperCase() };
  }

  // 3. URL check
  try {
    const parsedUrl = new URL(trimmed);
    const expectedBase = new URL(getBaseAppUrl());

    // Protocol must match http or https
    if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
      return { valid: false, error: 'Unsupported URL protocol in QR code.' };
    }

    // Hostname must match the configured application domain (or localhost for development)
    if (parsedUrl.hostname !== expectedBase.hostname && parsedUrl.hostname !== 'localhost' && parsedUrl.hostname !== '127.0.0.1') {
      return { valid: false, error: 'QR code points to an external, untrusted domain.' };
    }

    // Path must start with /track/
    const trackMatch = parsedUrl.pathname.match(/^\/track\/([^/?#]+)/i);
    if (trackMatch && trackMatch[1]) {
      const extractedToken = decodeURIComponent(trackMatch[1]).trim();
      if (isValidPublicIdentifier(extractedToken)) {
        return { valid: true, token: extractedToken };
      }
    }

    // Search param fallback: /track?id=...
    const idParam = parsedUrl.searchParams.get('id');
    if (idParam && isValidPublicIdentifier(idParam.trim())) {
      return { valid: true, token: idParam.trim() };
    }

    return { valid: false, error: 'QR code does not contain a recognized e-waste tracking path.' };
  } catch {
    return { valid: false, error: 'Scanned content is neither a valid tracking token nor a recognized URL.' };
  }
}

/**
 * Generates QR code representations for an e-waste item.
 * @param {string} trackingUrl - The canonical tracking URL
 * @param {object} [options]
 * @returns {Promise<{ dataUrl: string, svg: string }>}
 */
export async function generateQrAssets(trackingUrl, options = {}) {
  const qrOptions = {
    errorCorrectionLevel: 'M',
    margin: 2,
    color: {
      dark: '#0f172a',  // Slate-900 high contrast
      light: '#ffffff', // White quiet zone
    },
    width: options.width || 360,
  };

  const [dataUrl, svg] = await Promise.all([
    QRCode.toDataURL(trackingUrl, qrOptions),
    QRCode.toString(trackingUrl, { ...qrOptions, type: 'svg' }),
  ]);

  return { dataUrl, svg };
}
