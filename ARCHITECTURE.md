# Architecture — E-Waste Trace

Updated: 2026-12-31.

## Runtime Architecture

```mermaid
flowchart LR
  U["Browser (Desktop / Tablet / Mobile)"] --> F["React 19 + Vite (Port 5188)"]
  F -->|JSON + HttpOnly JWT| A["Express API (Port 5088)"]
  A --> D[("PostgreSQL 18.7 (Port 5432)")]
  A --> O["Durable Outbox Table + Worker"]
  O -->|ethers.js RPC| C["EWasteTracker.sol (Local Hardhat Port 8588)"]
  A --> E["Private Local Evidence Storage (.local-storage/evidence)"]
```

- **Frontend:** React 19, Vite (`strictPort: true`), React Router 7, Tailwind CSS, Zod, `qrcode`, `html5-qrcode`, zero-dependency SVG/CSS animations (`HeroTraceVisual`, `JourneySequence`, `ProofPipeline`, `MaterialFlow`) and scroll reveals (`Reveal.jsx`) with `prefers-reduced-motion`.
- **Backend:** Node.js ES modules, Express, `pg`, `bcryptjs`, `jsonwebtoken`, `helmet`, `express-rate-limit`, `ethers.js`.
- **Database:** 13 ordered migrations (`001`–`013`), transactional `FOR UPDATE OF <table>` locking, `blockchain_outbox`, `evidence_attachments`, and user-organization links (`users.collection_center_id`, `users.recycler_id`).
- **Smart Contract:** Solidity `EWasteTracker.sol` (9 functions, role-gated `ANCHOR_ROLE`, duplicate prevention, emergency pause).

## API Modules (`78` endpoints across `12` route modules)

| Prefix | Responsibility |
|---|---|
| `/api/auth` | Registration (consumer only), login, logout, session check (`/me`) |
| `/api/ewaste` | Device registration, ownership-scoped inventory, QR token rotation, live-verified `GET /:id` |
| `/api/pickup-requests` | Consumer pickup request listings |
| `/api/collection` | Collector assignment, scheduling, doorstep confirmation, hub intake |
| `/api/transport` | Shipment manifests, dispatch, delivery confirmation |
| `/api/recycler` | Facility intake, inspection, dismantling, mass-balance recovery, certificate issuance |
| `/api/authority` | Independent platform complaint oversight, investigation cases, alerts, audit trail |
| `/api/complaints` | Consumer complaint submission, evidence requests, recycler response, resolution |
| `/api/evidence` | Multipart upload, magic-byte check, SHA-256 hash, authorized download, `409` tamper detection |
| `/api/blockchain` | Node status, live receipt verification (`GET /transactions`, `GET /events/:eventId`), outbox admin |
| `/api/admin` | Admin-only user management, account status (last-admin `409` guard), organization onboarding |
| `/api/public` | Zero-PII public tracking (with server-side address/name redaction) and live certificate lookup |

## Shared Lifecycle State Machine

`backend/src/domain/lifecycle.js` enforces the 9-stage core lifecycle matching `docs/PRD.md`, `LandingPage.jsx`, `TrackPage.jsx`, and `ItemDetailsPage.jsx`:

`registered` → `pickup_requested` → `collected` → `in_transit` → `received_by_recycler` → `inspected` → `dismantled` → `materials_recovered` → `recycled`

## Trust Boundaries & Verification Policy

- **PostgreSQL** is the authoritative record store for users, devices, custody transfers, complaints, evidence metadata, and certificates.
- **On-chain proof verification** (`verifyTransactionReceipt`) queries the active RPC chain directly with bounded concurrency (`5`) and distinguishes `verified_on_chain`, `historical_receipt_missing`, `failed_on_chain`, `rpc_unavailable`, `pending`, and `not_submitted`.
- **Zero-PII public projection:** `public.routes.js` applies an explicit field allowlist and redacts doorstep pickup addresses (`Pickup Location (Address Redacted)`) and collector names on public responses.
- **Blockchain limitation:** Proofs verify data integrity at anchoring time and **cannot** independently prove that a physical pickup, transport, or recycling step occurred.
