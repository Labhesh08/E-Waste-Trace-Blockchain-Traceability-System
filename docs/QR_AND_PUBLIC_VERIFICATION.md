> **Legacy note (2026-12-28):** This document was written against an earlier project state and may overstate implemented behavior. Use the current [README](../README.md), [project audit](../PROJECT_AUDIT.md), [implementation progress](../IMPLEMENTATION_PROGRESS.md), and the current root-level architecture/security/API notes as the source of truth.

# QR Code Generation, Scanning, Public Journey Tracking & Blockchain Verification

This document specifies the technical architecture, security policies, token design, camera integration, and cryptographic verification mechanisms implemented for **Step 8: QR Code Generation, QR Scanning, Public Journey Tracking, and Blockchain Verification**.

---

## 1. Tracking Token Design & Entropy

### 1.1 The Limitations of Predictable Waste Codes
The application historically assigned human-readable identifiers such as `EW-2025-LAP-0891`. While user-friendly for verbal communication, 4-digit sequential or pseudo-random suffixes can be brute-forced or scraped by automated actors.

### 1.2 Cryptographically Random Public Tracking Tokens
To eliminate enumeration attacks while protecting privacy, Step 8 introduces cryptographically random, unguessable public tracking tokens:

- **Format**: `trk_` prefix followed by 32 lowercase hexadecimal characters (16 bytes = 128 bits of cryptographic entropy).
- **Generator**: Uses Node.js `crypto.randomBytes(16).toString('hex')`.
- **Entropy Space**: $2^{128} \approx 3.4 \times 10^{38}$ possible combinations, making guessing mathematically infeasible.
- **Syntax Validation**: Regex `/^trk_[0-9a-f]{32}$/i`.
- **Database Indexing**: Unique index `idx_ewaste_items_public_tracking_token` and composite index `idx_ewaste_items_token_revocation` on `(public_tracking_token, tracking_token_revoked)` (`database/migrations/007_public_tracking_tokens.sql`).

```text
Item Registration
       │
       ▼
crypto.randomBytes(16) ──▶ trk_7f8a9b2c3d4e5f60718293a4b5c6d7e8
       │
       ├─▶ Persisted to ewaste_items.public_tracking_token
       └─▶ Encoded into Canonical Public Tracking URL
```

### 1.3 Token Rotation & Revocation
In the event a physical label is copied, misplaced, or compromised:
- **Token Rotation (`POST /api/ewaste/:id/regenerate-token`)**: Immediately invalidates the previous tracking token and issues a fresh 128-bit random token. All previously printed QR codes return a generic 404.
- **Emergency Revocation (`POST /api/ewaste/:id/revoke-token`)**: Sets `tracking_token_revoked = true`, permanently removing the item from public visibility without destroying the internal operational audit trail.

---

## 2. QR Code URL Format & Canonical Generation

### 2.1 Canonical Public URL Format
The QR code encodes strictly the canonical public tracking URL:

```text
${PUBLIC_APP_URL}/track/${public_tracking_token}
```
*Example:* `https://ewaste.example.gov.in/track/trk_7f8a9b2c3d4e5f60718293a4b5c6d7e8`

### 2.2 Security Rules
1. **No Untrusted Host Headers**: The backend strictly derives the base URL from the validated configuration variable `PUBLIC_APP_URL` (or `FRONTEND_URL`). It never trusts raw client `Host` or `X-Forwarded-Host` headers to prevent HTTP Host Header Poisoning.
2. **Zero PII in URL**: The tracking URL contains solely the opaque token. No customer IDs, item database UUIDs, phone numbers, or hardware serial numbers are ever included in the URL or QR data payload.
3. **Contrast & Quiet Zone**: Rendered using standard error correction level `M` (15% redundancy) with a 2-module quiet zone margin and high-contrast dark `#0f172a` foreground on pure white `#ffffff` background.

---

## 3. Strict Server-Side Public Data Policy (Privacy Invariant)

To guarantee that possession of a public tracking link does not compromise donor confidentiality, the backend applies an **explicit server-side field allowlist** in `public.routes.js`.

### 3.1 Data Exposure Matrix
| Field Category | Public Endpoint (`/api/public/tracking/:token`) | Authenticated Owner (`/api/ewaste/:id`) | Internal Compliance Staff |
| :--- | :---: | :---: | :---: |
| **Tracking Reference / Token** | **Yes** | **Yes** | **Yes** |
| **Device Category (Laptop/Phone)** | **Yes** | **Yes** | **Yes** |
| **Device Brand & Model** | **Yes** | **Yes** | **Yes** |
| **Condition & Weight** | **Yes** | **Yes** | **Yes** |
| **Current Lifecycle Status** | **Yes** | **Yes** | **Yes** |
| **Registration Disclosed Date** | **Yes** | **Yes** | **Yes** |
| **Public Milestones (Location Hub)**| **Yes** | **Yes** | **Yes** |
| **Material Recovery Yields** | **Yes** | **Yes** | **Yes** |
| **Recycling Certificate Number** | **Yes** | **Yes** | **Yes** |
| **Blockchain Tx & Data Hashes** | **Yes** | **Yes** | **Yes** |
| **Hardware Serial Number** | ❌ **FORBIDDEN** | **Yes** (Owner Only) | **Yes** (Compliance Only) |
| **Customer Name & Email** | ❌ **FORBIDDEN** | **Yes** (Self) | **Yes** (Logistics Dispatch) |
| **Customer Contact Phone** | ❌ **FORBIDDEN** | **Yes** (Self) | **Yes** (Doorstep Handover) |
| **Pickup Street Address** | ❌ **FORBIDDEN** | **Yes** (Self) | **Yes** (Doorstep Handover) |
| **Internal Inspection Notes** | ❌ **FORBIDDEN** | ❌ No | **Yes** (Recycler Only) |
| **Internal Database UUIDs** | ❌ **FORBIDDEN** | **Yes** | **Yes** |

> **Critical Architecture Rule:**
> Filtering is performed *on the server before serialization*. Private columns are never selected or returned to React. Merely hiding fields with CSS or client-side JSX is strictly rejected.

---

## 4. QR Scanner & Camera Integration

### 4.1 Browser Camera Requirements & Permissions
The scanner is built using `html5-qrcode` with conservative permission practices:
- **Explicit User Initiation**: The camera stream is never requested automatically on page load. The user must explicitly click **"Start QR Scanner"**.
- **Rear-Camera Preference**: Requests `{ facingMode: "environment" }` to prioritize the high-resolution rear camera on smartphones and tablets.
- **Strict Stream Cleanup**: When the scanner modal is closed or the user navigates away, `html5QrCode.stop()` and `html5QrCode.clear()` are invoked immediately, guaranteeing that the video stream is completely terminated and the device camera light turns off.
- **HTTPS Requirement**: Modern browsers restrict `navigator.mediaDevices.getUserMedia` to secure origins (`https://` or `http://localhost`).

### 4.2 Anti-Phishing & Malicious QR Validation
Physical QR stickers can be replaced or overlaid with malicious stickers pointing to external phishing domains. To defend against this:
1. When a QR code is scanned, `validateScannedQrText` parses the decoded content.
2. It validates that the host matches the application domain (or localhost during development).
3. Any attempt to scan external URLs (e.g. `https://evil-phishing.example/track/...`), dangerous URI schemes (`javascript:`, `data:`, `file:`), or non-tracking paths is immediately rejected with an explicit security warning.
4. If valid, the user is safely navigated to the internal route `/track/:publicToken`.

---

## 5. Blockchain Cryptographic Verification Pipeline

### 5.1 Verification Workflow (`/api/public/tracking/:publicToken/verification`)
When verifying an e-waste journey, the system executes a three-way consistency check:

```text
┌────────────────────────┐      ┌────────────────────────┐      ┌────────────────────────┐
│  PostgreSQL Event Row  │      │ Canonical Hashing (v1) │      │  Smart Contract Proof  │
│                        │      │                        │      │                        │
│ event_id, item_id,     │ ───▶ │ Computes deterministic │ ───▶ │ contract.getProof()    │
│ event_type, status,    │      │ SHA-256 digest         │      │ bytes32 dataHash       │
│ event_timestamp        │      │ (Zero PII included)    │      │ bytes32 itemIdHash     │
└────────────────────────┘      └────────────────────────┘      └────────────────────────┘
                                                                             │
                                                                   Cryptographic Equality?
                                                                             │
                                         ┌───────────────────────────────────┴───────────────────────────────────┐
                                         ▼                                                                       ▼
                             dataHash === onChainProof.dataHash                          dataHash !== onChainProof.dataHash
                                         │                                                                       │
                                  Status: "verified"                                                      Status: "mismatch"
```

### 5.2 Verification States
- **`verified`**: The on-chain proof exists and the recomputed canonical SHA-256 hash matches the on-chain `dataHash` byte-for-byte.
- **`pending`**: The event transaction has been broadcast and is awaiting required block confirmations.
- **`failed`**: The transaction reverted or failed on-chain.
- **`mismatch`**: An on-chain proof exists, but the local event data hash conflicts with it (indicating unauthorized local database tampering).
- **`not_recorded`**: The operational event exists in PostgreSQL but has not yet been submitted to the blockchain.
- **`unavailable`**: The blockchain RPC provider or smart contract is unreachable due to network outage (differentiated from tampering).

---

## 6. API Reference

### 6.1 Public Endpoints (Rate Limited)
- `GET /api/public/tracking/:publicToken`: Returns sanitized public item profile, chronological journey milestones, material yield summaries, and certificate details.
- `GET /api/public/tracking/:publicToken/verification`: Returns structured cryptographic on-chain verification report for all journey milestones.

### 6.2 Authenticated Customer Endpoints
- `GET /api/ewaste/:id/qr`: Returns PNG data URL, SVG vector markup, and canonical tracking URL for an owned item.
- `POST /api/ewaste/:id/regenerate-token`: Generates a fresh 128-bit random token, invalidating prior QR codes.
- `POST /api/ewaste/:id/revoke-token`: Permanently disables public lookup for the item.

---

## 7. How to Test QR Scanning on a Real Smartphone

1. **Local Network Testing**:
   - Find your computer's local IP address (e.g. `192.168.1.15`).
   - Start the frontend dev server bound to the local network:
     ```bash
     cd frontend
     npm run dev -- --host
     ```
2. **Accessing via Phone**:
   - Because modern mobile browsers require HTTPS for camera access, configure a local SSL proxy or use a secure tunnel:
     ```bash
     npx local-ssl-proxy --source 5188 --target 5188
     ```
   - Alternatively, open `http://localhost:5188/track` on your computer, click **"Scan QR"**, and display the QR code on a second screen or phone to scan with your laptop camera.
   - You can also test scanning using the built-in manual token entry (`trk_...`) which validates and navigates identically.

---

## 8. Known Limitations

1. **Camera Permissions on Mobile**: Browser camera access depends on user permission and operating system privacy controls. An accessible manual entry field is always provided as an alternative.
2. **Data Submission vs. Physical Reality**: A verified on-chain proof confirms mathematical integrity of recorded custodial events; it does not replace multi-party physical verification by licensed CPCB recycling facilities.
