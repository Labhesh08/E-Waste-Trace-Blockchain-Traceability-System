<div align="center">
  <img src="assets/readme/header.svg" alt="E-Waste Trace — End-to-End Electronic Waste Traceability &amp; Verification" width="100%" />

  <p>
    <img src="https://img.shields.io/badge/React-19-087F8C?style=for-the-badge&logo=react&logoColor=white" alt="React 19" />
    <img src="https://img.shields.io/badge/Vite-SPA-164E57?style=for-the-badge&logo=vite&logoColor=white" alt="Vite" />
    <img src="https://img.shields.io/badge/Node.js-Express-334155?style=for-the-badge&logo=nodedotjs&logoColor=white" alt="Node.js Express" />
    <img src="https://img.shields.io/badge/PostgreSQL-18.7-164E57?style=for-the-badge&logo=postgresql&logoColor=white" alt="PostgreSQL 18.7" />
    <img src="https://img.shields.io/badge/Solidity-0.8.24-087F8C?style=for-the-badge&logo=solidity&logoColor=white" alt="Solidity 0.8.24" />
    <img src="https://img.shields.io/badge/Hardhat-Local_31337-334155?style=for-the-badge&logo=ethereum&logoColor=white" alt="Hardhat Local 31337" />
    <img src="https://img.shields.io/badge/Status-Local_Verified-D99A25?style=for-the-badge" alt="Status Local Verified" />
  </p>

  <p>
    <a href="#-table-of-contents">Contents</a> •
    <a href="#-interactive-demo--user-handbook">Demo &amp; PDF Guide</a> •
    <a href="#-system-architecture">Architecture</a> •
    <a href="#-local-installation--setup">Local Setup</a> •
    <a href="#-testing-methodology--actual-results">Test Results</a> •
    <a href="#-current-limitations">Limitations</a>
  </p>
</div>

> **Status &amp; Trust Boundary Notice:** E-Waste Trace is **verified on local development infrastructure** (WSL 2 PostgreSQL 18.7 + ephemeral local Hardhat RPC `chainId: 31337`). Public testnet deployment (Sepolia) and hosted cloud staging are **not yet configured**. Platform certificates are operational tracking records — **not** government, CPCB, R2, or statutory regulatory certifications. Source repository visibility is intended to remain **private** until pre-cloud security items (`SEC-02`–`SEC-05`) are closed.

---

## 📑 Table of Contents

1. [Abstract](#-1-abstract)
2. [Problem Statement](#-2-problem-statement)
3. [Objectives](#-3-objectives)
4. [Engineering Contributions](#-4-engineering-contributions)
5. [Six-Role Feature Inventory](#-5-six-role-feature-inventory)
6. [Nine-Stage Lifecycle](#-6-nine-stage-lifecycle)
7. [System Architecture](#-7-system-architecture)
8. [Technology Stack](#-8-technology-stack)
9. [Database &amp; Lifecycle Design](#-9-database--lifecycle-design)
10. [Smart Contract Architecture](#-10-smart-contract-architecture)
11. [Blockchain Receipt Verification Model](#-11-blockchain-receipt-verification-model)
12. [Evidence Upload &amp; SHA-256 Integrity](#-12-evidence-upload--sha-256-integrity)
13. [QR-Based Zero-PII Public Passport](#-13-qr-based-zero-pii-public-passport)
14. [Print-to-PDF Recycling Certificate](#-14-print-to-pdf-recycling-certificate)
15. [Security &amp; RBAC Model](#-15-security--rbac-model)
16. [Visual Walkthrough &amp; Screenshot Gallery](#-16-visual-walkthrough--screenshot-gallery)
17. [Local Installation &amp; Setup](#-17-local-installation--setup)
18. [Environment Configuration](#-18-environment-configuration)
19. [Interactive Demo &amp; User Handbook](#-19-interactive-demo--user-handbook)
20. [Testing Methodology &amp; Actual Results](#-20-testing-methodology--actual-results)
21. [Current Limitations](#-21-current-limitations)
22. [Future Roadmap](#-22-future-roadmap)
23. [Acknowledgements &amp; References](#-23-acknowledgements--references)

---

## 🎯 1. Abstract

**E-Waste Trace** is a full-stack electronic waste traceability and tamper-evident verification platform designed around **six separated operational roles** and a **nine-stage custody lifecycle**. From initial consumer registration through pickup, hub collection, inter-facility transport, recycler intake, inspection, dismantling, mass-balanced material recovery, and completion, every custody handoff is governed by server-side authorization, transactional PostgreSQL locking, optional off-chain SHA-256 evidence attachments, and asynchronous anchoring of canonical event digests to an EVM smart contract (`EWasteTracker.sol`).

Anyone holding a device QR code or public tracking token can open a **zero-PII public device passport** to inspect milestone progress, live blockchain receipt status, and print-to-PDF operational certificates without exposing personal names, residential addresses, or private evidence files.

---

## 🧩 2. Problem Statement

Electronic waste flows regularly lose accountability after doorstep handover:

- **Custody blind spots:** Consumers rarely know whether a retired laptop or phone reached a dismantling line or entered informal disposal.
- **Unstructured handoffs:** Disconnected spreadsheets and paper manifests allow missing steps, duplicate claims, or unverified weight discrepancies.
- **Misleading "blockchain" claims:** Many prototypes mark records as "verified on-chain" solely from a stored database string or fabricated hash without checking live chain receipts.
- **Privacy vs. transparency conflict:** Public tracking pages often leak sensitive personal information (names, home addresses, private invoices) while attempting to prove custody.
- **Weak evidence controls:** Uploaded condition photos and weighbridge receipts frequently lack content validation, access control, or tamper detection.

---

## 🚀 3. Objectives

1. Enforce a **canonical nine-stage e-waste lifecycle** (with explicit exception and recovery paths) across a shared backend state machine.
2. Separate operational duties across **six distinct roles** (`customer`, `collector`, `transporter`, `recycler`, `authority`, `admin`) with server-side RBAC and organization checks.
3. Persist every operational record in **PostgreSQL** with transactional row locking (`FOR UPDATE`) and ordered SQL migrations (`001`–`013`).
4. Decouple blockchain writes from HTTP latency via a **durable PostgreSQL outbox** using safe job claiming (`FOR UPDATE SKIP LOCKED`) and exponential retry backoff.
5. Verify **actual live chain receipts** (`chainId`, contract address, event logs, and recorded digest) and report missing local Hardhat history **honestly**.
6. Provide **protected off-chain evidence storage** with magic-byte validation, SHA-256 digests, and HTTP `409 Conflict` tamper detection.
7. Publish a **zero-PII QR device passport** and genuine **print-to-PDF operational certificate** using persisted data only — never inventing CO₂ savings or regulatory stamps.

---

## 🛠️ 4. Engineering Contributions

| Layer | Contribution | Implementation Status |
|---|---|---|
| **Lifecycle Engine** | Shared 17-state transition graph (9 core stages + exception/recovery states) enforcing role permissions per edge | ✅ Implemented &amp; verified |
| **Durable Outbox** | Transactional `blockchain_outbox` table + background worker with `SKIP LOCKED`, exponential backoff, and stale-lock recovery | ✅ Implemented &amp; verified (local Hardhat) |
| **Honest Proof Verifier** | Live receipt verification distinguishing `verified_on_chain`, `pending`, `failed`, `missing_on_chain`, `service_unavailable`, and `integrity_mismatch` | ✅ Implemented &amp; verified |
| **Evidence Vault** | Authenticated multipart upload, magic-byte validation (JPEG/PNG/WebP/PDF), SHA-256 digesting, authorized download, live `409` tamper detection | ✅ Implemented &amp; verified (local disk) |
| **Zero-PII Passport** | Public token endpoint with location/description sanitization, 9-stage horizontal rail, live receipt badges, zero unauthenticated `401` console noise | ✅ Implemented &amp; verified |
| **Print-to-PDF Certificate** | Real Chromium/browser print-friendly `%PDF-` certificate with embedded QR verification code, recovery breakdown, and explicit trust caveats | ✅ Implemented &amp; verified |
| **Secure Demo Mode** | Opt-in (`ENABLE_DEMO_MODE=true`) 30-minute HttpOnly demo JWTs (`isDemo: true`), rate-limited, admin mutations blocked (`403`), zero hardcoded passwords | ✅ Implemented (unit-tested; pending live run) |
| **Visual System** | Industrial Teal (`#087F8C`), Deep Petroleum (`#164E57`), Warm Grey (`#F1F0EB`) interface with Manrope / IBM Plex Sans / IBM Plex Mono and reduced-motion SVG sequences | ✅ Implemented &amp; viewport-verified |

---

## 👥 5. Six-Role Feature Inventory

| Role | Default Route | Core Capabilities | Hard Restrictions |
|---|---|---|---|
| **Consumer** (`customer`) | `/dashboard/customer` | Register devices, request doorstep pickups, upload evidence, track 9-stage passports, download certificates, submit complaints | Cannot view other users' devices, mutate shipments, or access admin/authority tools |
| **Collector** (`collector`) | `/dashboard/collector` | View assigned pickups, schedule windows, confirm physical collection/weight, log collection hub intake, attach evidence | Cannot perform recycler dismantling, issue certificates, or manage users |
| **Transporter** (`transporter`) | `/dashboard/transporter` | Inspect assigned inter-facility manifests, dispatch secured consignments, confirm delivery to recycler | Cannot modify recycling yields, resolve complaints, or access unrelated consignments |
| **Recycler** (`recycler`) | `/dashboard/recycler` | Confirm facility intake, record inspection &amp; dismantling hazard checks, log mass-balanced material recovery, issue certificates, respond to authority requests | Recovery weight cannot exceed recorded input weight; no fabricated CO₂ or regulatory badges |
| **Authority** (`authority`) | `/dashboard/authority` | Independent platform dispute &amp; integrity review: review complaints, request evidence, inspect hash mismatches, record resolutions, revoke certificates | Platform dispute role only — **not** a government regulator; cannot alter immutable chain proofs |
| **Administrator** (`admin`) | `/dashboard/admin` | Inspect live blockchain receipt audits, view/search/filter users, provision staff accounts, toggle account status (last-active-admin `409` protection), create organizations | Mutations blocked (`403`) in demo mode; cannot silently rewrite historical custody events |

---

## 🔄 6. Nine-Stage Lifecycle

Aligned consistently across `docs/PRD.md`, `backend/src/domain/lifecycle.js`, `LandingPage.jsx`, `TrackPage.jsx`, and `ItemDetailsPage.jsx`:

```mermaid
stateDiagram-v2
  [*] --> registered: 1. Registration (Consumer)
  registered --> pickup_requested: 2. Pickup Request (Consumer)
  pickup_requested --> assigned: Collector Assignment
  assigned --> collected: 3. Collection (Collector)
  pickup_requested --> collected: Direct Collection
  collected --> received_at_collection_center: Hub Intake
  collected --> in_transit: 4. Transportation (Transporter)
  received_at_collection_center --> in_transit: Dispatch
  in_transit --> delivered_to_recycler: Delivery
  delivered_to_recycler --> received_by_recycler: 5. Intake (Recycler)
  in_transit --> received_by_recycler: Direct Intake
  received_by_recycler --> inspected: 6. Inspect (Recycler)
  inspected --> dismantled: 7. Dismantle (Recycler)
  dismantled --> materials_recovered: 8. Recover (Mass-Balanced)
  materials_recovered --> recycled: 9. Complete & Certificate
  recycled --> [*]

  pickup_requested --> pickup_cancelled: Cancelled
  pickup_requested --> collection_failed: Failed
  collection_failed --> pickup_requested: Retry
  in_transit --> delivery_rejected: Rejected
  registered --> disputed: Dispute Opened
  recycled --> certificate_revoked: Authority Revocation
```

<details>
<summary><b>Expand stage-by-stage ownership &amp; evidence summary</b></summary>

| # | Stage | Primary Role | Key Recorded Data | Optional Evidence |
|---|---|---|---|---|
| 1 | **Registration** | Consumer | Category, brand/model, serial hash, declared weight, safe tracking token | Device photo / invoice |
| 2 | **Pickup Request** | Consumer | Pickup address (private), preferred window, contact note | Pickup readiness photo |
| 3 | **Collection** | Collector | Actual condition, measured handover weight, collection timestamp | Handover receipt / photo |
| 4 | **Transportation** | Transporter | Consignment manifest, dispatch time, seal/vehicle ref, delivery confirm | Dispatch / delivery proof |
| 5 | **Intake** | Recycler | Facility intake weight, consignment match confirmation | Weighbridge / intake slip |
| 6 | **Inspect** | Recycler | Functional/hazard triage, battery/component screening | Inspection report |
| 7 | **Dismantle** | Recycler | Hazard isolation check, component separation log | Dismantling photo |
| 8 | **Recover** | Recycler | Material yields (plastic, metals, PCB, glass, residual) ≤ input weight | Recovery log |
| 9 | **Complete** | Recycler | Final operational status, certificate reference, QR passport update | Issued PDF certificate |

</details>

---

## 🏗️ 7. System Architecture

```mermaid
flowchart LR
  subgraph Client["React 19 + Vite (Port 5188)"]
    Public["Landing, /demo, /track/:token"]
    Workspaces["6 Role Workspaces + Quick Guide"]
  end

  subgraph API["Express API (Port 5088, 12 Route Modules)"]
    Auth["JWT HttpOnly Cookie + RBAC + Rate Limits"]
    Domain["Lifecycle State Machine + Mass Balance"]
    Verify["Live Receipt Verifier"]
    EvidenceSvc["Evidence Vault (SHA-256 + Magic Bytes)"]
  end

  subgraph Storage["Local Persistence"]
    PG[("PostgreSQL 18.7 (Migrations 001–013)")]
    Disk["Private Disk (.local-storage/evidence)"]
  end

  subgraph AsyncChain["Asynchronous Anchoring"]
    Outbox["blockchain_outbox (SKIP LOCKED)"]
    Worker["Outbox Worker + Exponential Backoff"]
    Chain["EWasteTracker.sol (Hardhat RPC 8588, 31337)"]
  end

  Client -->|JSON + HttpOnly Cookie| API
  Auth --> Domain
  Domain --> PG
  Domain -->|Same TX| Outbox
  Outbox --> Worker
  Worker -->|ethers.js| Chain
  Verify -->|Read-Only Receipt Check| Chain
  EvidenceSvc --> Disk
  EvidenceSvc --> PG
```

<details>
<summary><b>Expand backend route module map (12 modules)</b></summary>

| Module | Path Prefix / Purpose |
|---|---|
| `auth.routes.js` | Registration (consumer only), login, logout, `/me`, opt-in `/demo-status` &amp; `/demo-session` |
| `ewaste.routes.js` | Consumer device CRUD, passport retrieval with live blockchain verification summary |
| `pickup.routes.js` | Doorstep pickup creation, assignment, cancellation, rescheduling |
| `collection.routes.js` | Collector queue, collection confirmation, hub intake |
| `transport.routes.js` | Transporter manifests, dispatch, delivery confirmation/rejection |
| `recycler.routes.js` | Intake, inspection, dismantling, mass-balanced recovery, certificate issuance |
| `evidence.routes.js` | Authenticated multipart upload, SHA-256 verification, authorized download, `409` tamper check |
| `complaint.routes.js` | Consumer complaint submission, status tracking, recycler responses |
| `authority.routes.js` | Investigation queue, evidence requests, resolution recording, revocation |
| `admin.routes.js` | Live proof audit, user listing/creation/status toggle, organization onboarding (`isDemo` writes blocked) |
| `blockchain.routes.js` | Contract status, outbox inspection, reconciliation, individual transaction verification |
| `public.routes.js` | Zero-PII public passport lookup (`/track/:publicToken`) &amp; certificate verification |

</details>

---

## 💻 8. Technology Stack

| Layer | Technologies |
|---|---|
| **Frontend** | React 19, Vite (`strictPort: true`), React Router 7, Tailwind CSS, Zod, `lucide-react`, `qrcode`, `html5-qrcode`, custom CSS/SVG animations (`prefers-reduced-motion`) |
| **Backend** | Node.js (ES Modules), Express 4, `pg`, `bcryptjs`, `jsonwebtoken`, `cookie-parser`, `cors`, `helmet`, `express-rate-limit`, `ethers` v6, `dotenv` |
| **Database** | PostgreSQL 18.7 (WSL 2 Ubuntu in local dev), 13 ordered SQL migrations (`001`–`013`), transactional `FOR UPDATE` locking |
| **Blockchain** | Solidity `^0.8.24`, OpenZeppelin `AccessControl` &amp; `Pausable`, Hardhat local RPC (`chainId: 31337`, port `8588`) |
| **Testing &amp; Tooling** | Node.js built-in test runner (`node:test`) + Supertest, Hardhat/Chai contract tests, Playwright Chromium E2E &amp; PDF rendering, Python Pillow GIF builder |
| **Visual Palette** | Industrial Teal `#087F8C` • Deep Petroleum `#164E57` • Mist Blue `#E4F1F2` • Slate `#334155` • Warm Grey `#F1F0EB` • Amber `#D99A25` • Error `#B94C45` |
| **Typography** | `Manrope` (editorial display), `IBM Plex Sans` (operational UI), `IBM Plex Mono` (hashes, IDs, weights) |

---

## 🗄️ 9. Database &amp; Lifecycle Design

All schema changes are tracked across **13 ordered SQL migrations** in `database/migrations/`:

<details>
<summary><b>Expand migration ledger (001–013)</b></summary>

| # | Migration File | Purpose |
|---|---|---|
| `001` | `001_initial_schema.sql` | Core tables (`users`, `ewaste_items`, `journey_events`, `certificates`, `recyclers`, etc.) |
| `002` | `002_indexes_and_constraints.sql` | Foreign keys, lookup indexes, integrity constraints |
| `003` | `003_row_level_security.sql` | Baseline RLS policies (note `SEC-02` table-owner caveat below) |
| `004` | `004_customer_workflow_adjustments.sql` | Consumer registration and pickup fields |
| `005` | `005_collection_and_transport.sql` | Collection centers, pickups, inter-facility transport manifests |
| `006` | `006_recycler_workflow.sql` | Inspection, dismantling, mass-balanced material recovery records |
| `007` | `007_public_tracking_tokens.sql` | Opaque public QR tokens decoupled from internal primary keys |
| `008` | `008_device_registry_and_investigations.sql` | Extended device registry &amp; investigation records |
| `009` | `009_consumer_centric_platform_and_complaints.sql` | Consumer complaints, authority requests &amp; resolution workflow |
| `010` | `010_blockchain_enhancements.sql` | Chain metadata, event digests, contract references |
| `011` | `011_blockchain_outbox.sql` | Durable `blockchain_outbox` queue with locking &amp; retry metadata |
| `012` | `012_evidence_attachments.sql` | Evidence metadata, storage keys, SHA-256 digests, uploaders |
| `013` | `013_user_organization_links.sql` | Organization &amp; collection-center links for scoped staff access |

</details>

> **Important:** Do **not** run legacy `database/seed.sql` (contains fictional historical hashes). Always use `npm.cmd run migrate --prefix backend` and `provision-demo-accounts.js`.

---

## ⛓️ 10. Smart Contract Architecture

`blockchain/contracts/EWasteTracker.sol` inherits OpenZeppelin `AccessControl` and `Pausable`. **Only opaque `bytes32` digests** are ever stored on-chain — zero names, emails, phone numbers, serial numbers, or addresses.

| Function | Mutability / Access | Purpose |
|---|---|---|
| `registerItem(bytes32 itemIdHash)` | `ANCHOR_ROLE`, `whenNotPaused` | Registers an opaque item hash once (reverts on zero or duplicate hash) |
| `recordJourneyProof(eventIdHash, itemIdHash, dataHash, eventType)` | `ANCHOR_ROLE`, `whenNotPaused` | Anchors an immutable canonical digest for a registered item (idempotent per `eventIdHash`) |
| `getProof(bytes32 eventIdHash)` | `view` | Returns stored `JourneyProof` struct or reverts `EventNotFound` |
| `getItemProofs(bytes32 itemIdHash)` | `view` | Returns full chronological proof array for an item |
| `getItemProofCount(bytes32 itemIdHash)` | `view` | Returns anchored proof count for an item |
| `isItemRegistered(bytes32 itemIdHash)` | `view` | Checks item registration status |
| `getItemRegistration(bytes32 itemIdHash)` | `view` | Returns registration timestamp and submitter |
| `pause()` / `unpause()` | `DEFAULT_ADMIN_ROLE` | Emergency circuit-breaker for write operations |

---

## 🔍 11. Blockchain Receipt Verification Model

A database column saying `confirmed` is **never sufficient**. Every passport, certificate check, and admin audit performs **live read-only receipt verification** against the active RPC node:

```mermaid
sequenceDiagram
  participant UI as Passport / Admin UI
  participant API as Express Proof Verifier
  participant DB as PostgreSQL
  participant RPC as Active EVM RPC (8588)

  UI->>API: Request item or proof details
  API->>DB: Load journey_events + recorded tx_hash/digest
  API->>RPC: Fetch chainId & transaction receipt (bounded concurrency)
  alt RPC unreachable
    API-->>UI: service_unavailable (not marked failed)
  else Receipt missing on active chain
    API-->>UI: missing_on_chain (Historical — Missing on Chain)
  else Receipt status !== 1 or wrong contract/chain
    API-->>UI: failed / integrity_mismatch
  else Receipt, event log & digest all match
    API-->>UI: verified_on_chain
  end
```

| Verification Status | Meaning |
|---|---|
| `verified_on_chain` | Live receipt confirmed (`status === 1`), matching `chainId`, contract address, event log, and canonical SHA-256 digest |
| `pending` | Job queued in `blockchain_outbox` awaiting worker confirmation |
| `missing_on_chain` | Historical DB record whose tx receipt is absent on the current active chain (common after local Hardhat restart) |
| `service_unavailable` | RPC temporarily unreachable — **never** misrepresented as permanent failure |
| `failed` | Transaction reverted or exhausted retries |
| `integrity_mismatch` | Chain log, contract address, or event digest diverges from PostgreSQL record |

> **Honest trust boundary:** Blockchain anchoring proves that a specific canonical digest existed at a recorded block timestamp on the configured EVM chain. It **cannot** physically verify that a pickup, shipment, or dismantling event occurred honestly in the real world.

---

## 📎 12. Evidence Upload &amp; SHA-256 Integrity

- **Allowed formats:** JPEG, PNG, WebP, and PDF — validated by **magic bytes**, not file extension alone.
- **Storage path:** Private local directory (`.local-storage/evidence`) decoupled behind a storage interface (cloud migration requires an S3/R2 adapter — see `SEC-03`).
- **Hashing &amp; tamper check:** Server computes SHA-256 on upload and stores it in `evidence_attachments` (`012`). Every authenticated download recomputes the digest from disk; if even **1 byte** changes, the API returns **`HTTP 409 Conflict`** and `EvidencePanel` displays a tamper alert.
- **Access control:** Strictly authorized by role, device ownership, and organization assignment. Private evidence is **never** exposed on public tracking URLs.

---

## 📱 13. QR-Based Zero-PII Public Passport

Public URL pattern: `/track/:publicToken`

- Uses an opaque random `public_tracking_token` instead of internal UUIDs.
- Sanitizes locations and descriptions (`sanitizePublicLocation` / `sanitizePublicDescription`) so residential addresses, phone numbers, emails, and user names are stripped.
- Renders a **9-stage horizontal progress rail**, chronological event log, live blockchain receipt status per stage, and certificate summary.
- Unauthenticated visitors receive **zero `401` console errors** via a non-secret `ewaste_has_session` UI hint (protected routes always verify `/api/auth/me` server-side).

---

## 📜 14. Print-to-PDF Recycling Certificate

- Generated from **actual persisted PostgreSQL data** — no invented CO₂ offset figures (`CO₂` is explicitly noted as *"Not currently calculated"* until a defensible methodology is added).
- Includes unique certificate ID, device &amp; recycling record references, facility identity from DB, verified material recovery breakdown, issue date, embedded QR code pointing to `/track/:publicToken`, and explicit trust/limitation notice.
- Rendered as a genuine **print-to-PDF** `%PDF-` document (verified at `136,724` bytes), never a renamed HTML file.

---

## 🔐 15. Security &amp; RBAC Model

- **Authentication:** `bcryptjs` password hashing (cost 10), signed HS256 JWT stored in **HttpOnly** cookie (`SameSite=Lax` in dev, `Strict` + `Secure` in production), `JWT_SECRET` startup validation (≥32 non-placeholder chars).
- **Zero hardcoded credentials:** Login form contains zero embedded passwords or fake government placeholders. Local demo accounts use randomly generated passwords written only to gitignored `.local-run/demo-password.txt`.
- **Secure demo sessions:** `ENABLE_DEMO_MODE` defaults to **`false`**. When explicitly enabled, `POST /api/auth/demo-session` issues a **30-minute HttpOnly JWT (`isDemo: true`)**, enforces strict role allowlisting, applies rate limiting (15 req / 15 min), and blocks admin mutations (`POST /users`, `PATCH /users/:id/status`, `POST /organizations`) with **`403 Demo Mode Read-Only`**.
- **CSRF &amp; HTTP hardening:** `helmet` security headers, strict CORS allowlist, origin/referer validation on cookie-authenticated mutations, `express-rate-limit` on auth and demo routes, parameterized SQL queries throughout.
- **Privilege escalation defenses:** Public registration forces `customer` role; `admin` and `authority` creation is restricted to active administrators; deactivating the **last active administrator** returns `409 Conflict`.
- **Secret scan disclosure:** Earlier static pattern scan across tracked files, commit history, and staged diff found **0 real secrets** (`docs/AUTHENTICATION.md` example redacted). Dedicated scanners (`gitleaks`, `trufflehog`, `semgrep`) are **not currently installed** in this environment.

---

## 📸 16. Visual Walkthrough &amp; Screenshot Gallery

### Animated Product Walkthrough

<div align="center">
  <img src="assets/readme/demo-walkthrough.gif" alt="E-Waste Trace Real Application Walkthrough" width="100%" />
  <br />
  <sub>Real screenshots captured via Playwright Chromium against PostgreSQL 18.7 &amp; local Hardhat (`chainId: 31337`).</sub>
</div>

### Curated Screenshot Gallery (Click to Inspect Full Size)

| Landing Hero &amp; Animated Traceability Schematic | Consumer Workspace |
|---|---|
| [![Landing Hero](screenshots/phase3/landing-hero-1440.png)](screenshots/phase3/landing-hero-1440.png) | [![Consumer Dashboard](screenshots/phase3/consumer-1440.png)](screenshots/phase3/consumer-1440.png) |

| Zero-PII Public Device Passport (9-Stage Rail) | Print-to-PDF Operational Certificate (Embedded QR) |
|---|---|
| [![Public Passport](screenshots/phase2/public-passport-desktop.png)](screenshots/phase2/public-passport-desktop.png) | [![Recycling Certificate](screenshots/phase2/certificate-desktop.png)](screenshots/phase2/certificate-desktop.png) |

| Collector Dispatch Table | Transporter Manifest Table |
|---|---|
| [![Collector Dashboard](screenshots/phase3/collector-1440.png)](screenshots/phase3/collector-1440.png) | [![Transporter Dashboard](screenshots/phase4/transporter-1440.png)](screenshots/phase4/transporter-1440.png) |

| Recycler Operations Strip | Authority Investigation Queue |
|---|---|
| [![Recycler Dashboard](screenshots/phase4/recycler-1440.png)](screenshots/phase4/recycler-1440.png) | [![Authority Dashboard](screenshots/phase4/authority-1440.png)](screenshots/phase4/authority-1440.png) |

| Administrator Live Receipt Verification &amp; Governance |
|---|
| [![Admin Dashboard](screenshots/phase4/admin-1440.png)](screenshots/phase4/admin-1440.png) |

---

## 🖥️ 17. Local Installation &amp; Setup

### Prerequisites
- **Node.js 20+** and **npm 10+**
- **PostgreSQL** (tested on **PostgreSQL 18.7** via WSL 2 Ubuntu on Windows)

### Dedicated Local Ports
| Service | URL / Port | Notes |
|---|---|---|
| React Frontend (Vite) | `http://127.0.0.1:5188` | `strictPort: true` |
| Express API | `http://127.0.0.1:5088` | Health: `/api/health` &amp; `/api/health/db` |
| Hardhat Local RPC | `http://127.0.0.1:8588` | Ephemeral `chainId: 31337` |
| PostgreSQL | `127.0.0.1:5432` | Isolated `ewaste_dev` &amp; `ewaste_test` |

### Step-by-Step Setup

```powershell
# 1. Install dependencies
npm.cmd ci --prefix backend
npm.cmd ci --prefix frontend
npm.cmd ci --prefix blockchain

# 2. Configure PostgreSQL (Windows + WSL 2 Ubuntu)
wsl -d Ubuntu -- bash "/mnt/c/Users/labhe/OneDrive/Desktop/Blockchain Cp/scripts/setup-wsl-postgres.sh"

# 3. Apply migrations (dry run first, then apply 001-013)
npm.cmd run migrate:dry --prefix backend
npm.cmd run migrate --prefix backend

# 4. Provision local synthetic accounts (writes random password to gitignored .local-run/demo-password.txt)
Push-Location backend; node scripts/provision-demo-accounts.js; Pop-Location

# 5. Start all services cleanly
.\START-BLOCKCHAIN-CP.bat

# 6. Stop only project-owned services when finished
.\STOP-BLOCKCHAIN-CP.bat
```

---

## ⚙️ 18. Environment Configuration

Copy `.env.example` values into `backend/.env` and `frontend/.env` (both are gitignored). **Never commit real secrets.**

| Variable | Scope | Default / Example | Description |
|---|---|---|---|
| `PORT` | Backend | `5088` | Express listen port |
| `DATABASE_URL` | Backend | `postgresql://...` | PostgreSQL connection string (`ewaste_dev` locally) |
| `JWT_SECRET` | Backend | *(32+ random chars)* | Required startup secret for HS256 JWT signing |
| `JWT_EXPIRES_IN` | Backend | `7d` | Standard user session lifetime |
| `ENABLE_DEMO_MODE` | Backend | **`false`** | Opt-in flag enabling 30-min `/api/auth/demo-session` |
| `FRONTEND_URL` / `CORS_ORIGIN` | Backend | `http://127.0.0.1:5188` | Allowed browser origin for CORS &amp; CSRF checks |
| `BLOCKCHAIN_RPC_URL` | Backend | `http://127.0.0.1:8588` | Active EVM RPC endpoint |
| `BLOCKCHAIN_CHAIN_ID` | Backend | `31337` | Expected chain ID validated during verification |
| `BLOCKCHAIN_CONTRACT_ADDRESS` | Backend | `0x...` | Deployed `EWasteTracker.sol` address |
| `BLOCKCHAIN_PRIVATE_KEY` | Backend | *(optional)* | Signer for outbox anchoring (blank = read-only) |
| `VITE_API_BASE_URL` | Frontend | `http://127.0.0.1:5088/api` | Express API base URL |
| `VITE_ENABLE_MOCK_DATA` | Frontend | `false` | Keep `false` for genuine database operation |

---

## 🎮 19. Interactive Demo &amp; User Handbook

- **In-App Guided Demo (`/demo`):** Click **Explore demo** on the landing page or login screen to choose any of the **6 role workspaces**.
  - When `ENABLE_DEMO_MODE=true` on a local/staging backend, clicking a role launches a **30-minute HttpOnly demo session** with a persistent amber `DEMO MODE` banner, quick role switcher, and `Exit Demo` control. Admin write actions return `403`.
  - When `ENABLE_DEMO_MODE=false` (default), `/demo` transparently displays that one-click demo access is disabled and points to standard login.
- **Contextual `Quick Guide` Modal:** Inside every role workspace header, open **Quick Guide** for role-specific tasks, the blockchain verification status legend, and direct PDF download.
- **Downloadable Interactive PDF User Guide (14 pages, bookmarks &amp; clickable TOC):**
  - [📘 E-Waste Trace — Interactive User Guide (`PDF`, 1.51 MB)](frontend/public/E-Waste-Trace-Interactive-User-Guide.pdf)
  - Covers cover sheet, clickable TOC, native PDF bookmarks, all 9 lifecycle stages, 6 complete role tutorials with real screenshots, zero-PII public passport, blockchain status legend, evidence &amp; certificate guides, troubleshooting, and security/demo limitations. *(No passwords or misleading QR codes included.)*

> **Demo account safety:** No permanent passwords are published in this README, client bundle, or PDF handbook. For local password-based login testing, retrieve the randomly generated local password privately from your gitignored `.local-run/demo-password.txt` after running `provision-demo-accounts.js`.

---

## 🧪 20. Testing Methodology &amp; Actual Results

Only **freshly verified local test results** are reported below:

| Test Suite | Command | Result | Scope |
|---|---|---|---|
| **Backend unit tests** | `npm.cmd run test:unit --prefix backend` | **218 / 218 PASS** (41 suites, `58.4s`) | Auth, RBAC, lifecycle, mass balance, outbox, evidence, admin guards, demo mode |
| **Solidity contract tests** | `npm.cmd test --prefix blockchain` | **20 / 20 PASS** (`1s`) | AccessControl, duplicate/zero hash reverts, pause/unpause, event emission |
| **Frontend production build** | `npm.cmd run build --prefix frontend` | **PASS** (zero warnings) | Vite bundling, lazy route chunks, CSS &amp; asset resolution |
| **PostgreSQL integration** | `npm.cmd run test:integration --prefix backend` | **2 / 2 PASS** | Isolated `ewaste_test` database, all 13/13 migrations verified |
| **Live acceptance suite** | `node scripts/acceptance-live.mjs` | **15 / 15 PASS** | Multi-role auth, complaint lifecycle, Chromium `EvidencePanel` upload/SHA-256/download `200` |
| **Phase 2 honesty &amp; PDF suite** | `node scripts/verify-phase2.mjs` | **13 / 13 PASS** | `piiLeaked=false`, `consoleErrors=[]`, `%PDF-` (`136,724` bytes), Admin CRUD + last-admin `409` |
| **Multi-viewport audit** | `node scripts/verify-phase4.mjs` | **11 / 11 func, 36 / 36 viewport PASS** | 0 horizontal overflow across `1440`, `1280`, `1024`, `768`, `390`, `360px` × 6 roles |

| **Live demo-mode Playwright suite** | `node scripts/verify-demo-mode.mjs` | **12 / 12 PASS** (`0` unexpected console errors) | `/demo`, 30m `DEMO MODE` banner, `Quick Guide`, role switcher, admin mutation `403`, static PDF serving |

> *Note:* Demo-mode unit tests validate disabled default (`403`), invalid role (`400`), 30-min JWT expiry, credential-free `/demo-status`, and `blockDemoAdminMutation` (`403`). Live Playwright verification ran against WSL PostgreSQL 18.7 with temporary `ENABLE_DEMO_MODE=true` (never committed to `backend/.env`).

---

## ⚠️ 21. Current Limitations

1. **Local Hardhat ephemerality:** Restarting Hardhat wipes prior block state; earlier DB-confirmed rows accurately appear as `missing_on_chain` (`Historical — Missing on Chain`) rather than faking confirmation or silently re-anchoring.
2. **Evidence storage (`SEC-03`):** Currently writes to local disk (`.local-storage/evidence`). Stateless cloud hosting requires an S3 or Cloudflare R2 private bucket adapter.
3. **Database RLS (`SEC-02`):** In local dev, `ewaste_app` owns the tables and bypasses PostgreSQL RLS by default. Authorization is enforced in the Express API; cloud staging requires a separate least-privilege runtime DB role + `FORCE ROW LEVEL SECURITY`.
4. **Auth lifecycle (`SEC-05`):** Email verification, forgot-password reset, and server-side JWT revocation lists are not yet implemented.
5. **Inline route test fixtures (`SEC-04`):** Route modules still retain unit-test fallback branches (blocked at runtime when PostgreSQL is unconfigured).
6. **Shared demo accounts:** When `ENABLE_DEMO_MODE=true`, non-admin demo sessions currently share synthetic `@demo.local` records; multi-user public hosting should add isolated demo-tenant scoping and periodic resets.
7. **Environmental impact figures:** `CO₂` avoided metrics are intentionally marked *"Not currently calculated"* until backed by documented emission factors.
8. **Cloud &amp; testnet status:** Sepolia deployment, `app.set('trust proxy', 1)`, cross-origin cookie proxy config, and outbox polling tuning for Neon scale-to-zero are planned — not yet deployed.

---

## 🗺️ 22. Future Roadmap

- [ ] **Phase A (Pre-Cloud Security):** Close `SEC-02` (least-privilege DB role + `FORCE RLS`), `SEC-03` (Cloudflare R2 S3 adapter), `SEC-04` (extract test fixtures), and `SEC-05` (JWT revocation + password reset).
- [ ] **Phase B (Free-Tier Staging):** Deploy React SPA on Cloudflare Pages, Express API on Render Free (with `trust proxy` &amp; `/api/*` rewrite), PostgreSQL on Neon Free (tuned outbox polling), and private evidence on Cloudflare R2.
- [ ] **Phase C (Public Testnet):** Deploy `EWasteTracker.sol` to Ethereum Sepolia testnet and document immutable public explorer links alongside historical Hardhat notice.
- [ ] **Phase D (Dedicated Demo Isolation):** Per-visitor or auto-resetting sandboxed demo tenants before exposing `ENABLE_DEMO_MODE=true` to anonymous public traffic.
- [ ] **Phase E (Defensible Carbon Accounting):** Document peer-reviewed material recovery emission factors before enabling optional `CO₂` estimates.

---

## 📚 23. Acknowledgements &amp; References

- **OpenZeppelin Contracts** (`AccessControl`, `Pausable`) — smart contract security primitives.
- **Hardhat &amp; ethers.js v6** — local EVM development network and typed RPC verification.
- **Playwright Chromium** — headless E2E verification, screenshot capture, and tagged PDF handbook generation.
- **Project specifications:** Internal PRD and architecture documents located in `docs/` (`docs/PRD.md`, `docs/AUTHENTICATION.md`, `ARCHITECTURE.md`, `SECURITY.md`, `BLOCKCHAIN_INTEGRATION.md`).

---

<div align="center">
  <sub><b>E-Waste Trace</b> • Built with Industrial Teal &amp; Deep Petroleum clarity • Verified locally on PostgreSQL 18.7 &amp; Hardhat 31337 • Repository visibility: <b>Private</b></sub>
</div>
