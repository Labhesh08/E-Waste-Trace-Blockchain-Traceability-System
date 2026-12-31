<div align="center">
  <img src="assets/readme/header.svg" alt="E-Waste Trace — End-to-End Electronic Waste Traceability &amp; Verification" width="100%" />

  <p>
    <img src="https://img.shields.io/badge/React-19-087F8C?style=for-the-badge&logo=react&logoColor=white" alt="React 19" />
    <img src="https://img.shields.io/badge/Vite-SPA-164E57?style=for-the-badge&logo=vite&logoColor=white" alt="Vite" />
    <img src="https://img.shields.io/badge/Node.js-Express-334155?style=for-the-badge&logo=nodedotjs&logoColor=white" alt="Node.js Express" />
    <img src="https://img.shields.io/badge/PostgreSQL-18.7-164E57?style=for-the-badge&logo=postgresql&logoColor=white" alt="PostgreSQL 18.7" />
    <img src="https://img.shields.io/badge/Solidity-0.8.24-087F8C?style=for-the-badge&logo=solidity&logoColor=white" alt="Solidity 0.8.24" />
    <img src="https://img.shields.io/badge/Hardhat-Local_31337-334155?style=for-the-badge&logo=ethereum&logoColor=white" alt="Hardhat Local 31337" />
    <img src="https://img.shields.io/badge/Playwright-E2E_Verified-087F8C?style=for-the-badge&logo=playwright&logoColor=white" alt="Playwright Verified" />
  </p>

  <p>
    <a href="#-walkthrough">Walkthrough</a> •
    <a href="#-abstract--problem-statement">Overview</a> •
    <a href="#-six-role-feature-overview">Six Roles</a> •
    <a href="#-nine-stage-lifecycle">Lifecycle</a> •
    <a href="#-architecture">Architecture</a> •
    <a href="#-application-screenshots">Screenshots</a> •
    <a href="#-local-installation--startup">Local Setup</a> •
    <a href="#-automated-test-results">Tests</a>
  </p>
</div>

> **Live Demo Status:** **Local application available. Public deployment planned for a future release.**
> All verified results below were executed locally against PostgreSQL 18.7 and an ephemeral Hardhat EVM node (`chainId: 31337`). Platform recycling certificates are operational records only — **not** government, CPCB, R2, or statutory regulatory certifications.

---

## 📑 Table of Contents

- [🎬 Walkthrough](#-walkthrough)
- [🎯 Abstract &amp; Problem Statement](#-abstract--problem-statement)
- [🚀 Objectives &amp; Key Technical Contributions](#-objectives--key-technical-contributions)
- [👥 Six-Role Feature Overview](#-six-role-feature-overview)
- [🔄 Nine-Stage Lifecycle](#-nine-stage-lifecycle)
- [🏗️ Architecture](#-architecture)
- [🗄️ Database Architecture](#-database-architecture)
- [⛓️ Blockchain Verification Architecture](#-blockchain-verification-architecture)
- [📎 Evidence Integrity &amp; SHA-256 Hashing](#-evidence-integrity--sha-256-hashing)
- [📱 Digital Device Passports, QR Tracking &amp; Certificates](#-digital-device-passports-qr-tracking--certificates)
- [🔐 Security &amp; Privacy](#-security--privacy)
- [🎮 Interactive Demo Mode &amp; PDF Guide](#-interactive-demo-mode--pdf-guide)
- [📸 Application Screenshots](#-application-screenshots)
- [🖥️ Local Installation &amp; Startup](#-local-installation--startup)
- [🧪 Automated Test Results](#-automated-test-results)
- [⚠️ Current Limitations &amp; Roadmap](#-current-limitations--roadmap)

---

## 🎬 Walkthrough

<div align="center">
  <img src="assets/readme/demo-walkthrough.gif" alt="E-Waste Trace Animated Application Walkthrough" width="100%" />
  <br />
  <sub>Real screenshots captured via Playwright Chromium against PostgreSQL 18.7 and local Hardhat (`chainId: 31337`).</sub>
</div>

---

## 🎯 Abstract &amp; Problem Statement

**E-Waste Trace** is a full-stack electronic waste traceability and tamper-evident verification platform that tracks retired devices (laptops and mobile phones) across **six role-based workspaces** and **nine lifecycle stages**.

Electronic waste flows frequently lose visibility after doorstep handover: disconnected spreadsheets and paper manifests create custody blind spots, duplicate claims, weight discrepancies, and weak evidence controls. Meanwhile, many traceability prototypes either leak personal information on public tracking pages or falsely label database strings as "verified on-chain."

E-Waste Trace solves this with server-side RBAC, PostgreSQL `ENABLE + FORCE ROW LEVEL SECURITY`, tamper-evident off-chain/PostgreSQL `BYTEA` evidence hashing, a durable asynchronous blockchain outbox, live RPC receipt verification, and zero-PII QR device passports.

---

## 🚀 Objectives &amp; Key Technical Contributions

| Area | Engineering Contribution |
|---|---|
| **Lifecycle Engine** | Shared 17-state transition graph (9 core stages + exception/recovery states) enforcing role permissions per transition in `backend/src/domain/lifecycle.js` |
| **Multi-Tenant Demo Isolation** | Per-visitor synthetic sandboxes (`demo_workspaces`), 30-min JWT expiry, PostgreSQL **`ENABLE + FORCE ROW LEVEL SECURITY`**, transaction-local `set_config(..., true)` via `AsyncLocalStorage`, `Reset Sandbox`, capacity caps, and automatic expiry purge |
| **Honest Proof Verifier** | Live read-only receipt check verifying `chainId`, contract address, event logs, and canonical SHA-256 digest — distinguishing `verified_on_chain`, `pending`, `historical_receipt_missing`, `failed_on_chain`, `rpc_unavailable`, and integrity mismatches |
| **Durable Blockchain Outbox** | Transactional `blockchain_outbox` (`FOR UPDATE SKIP LOCKED`), exponential retry backoff, stale-lock recovery, and adaptive idle backoff (`skippedDemo: true` keeps synthetic demo events DB-only) |
| **Multi-Driver Evidence Vault** | Magic-byte validation (JPEG/PNG/WebP/PDF), SHA-256 digesting on upload &amp; download (`HTTP 409 Conflict` on single-byte tampering), atomic PostgreSQL `BYTEA` driver (`migration 015`, `pg_advisory_xact_lock` quota safety), local disk driver, and S3-compatible SigV4 adapter |
| **Zero-PII Passports &amp; PDFs** | Opaque `public_tracking_token` URLs with server-side PII redaction and genuine print-to-PDF operational certificates (no renamed HTML, no invented CO₂ offset claims) |
| **Industrial Teal Design System** | `#087F8C` / `#164E57` / `#F1F0EB` palette, `Manrope` / `IBM Plex Sans` / `IBM Plex Mono`, reduced-motion SVG animations, zero horizontal overflow across desktop/tablet/mobile |

---

## 👥 Six-Role Feature Overview

| Role | Default Route | Core Capabilities |
|---|---|---|
| **Consumer** (`customer`) | `/dashboard/customer` | Register devices, request doorstep pickups, attach evidence, inspect 9-stage passports, print certificates, submit complaints |
| **Collector** (`collector`) | `/dashboard/collector` | Manage assigned pickups, schedule windows, confirm physical handover/weight, log hub intake |
| **Transporter** (`transporter`) | `/dashboard/transporter` | Track inter-facility consignment manifests, dispatch shipments, confirm gate delivery or log rejections |
| **Recycler** (`recycler`) | `/dashboard/recycler` | Confirm intake, inspect, dismantle with hazard isolation checks, log mass-balanced material recovery (≤ input weight), issue certificates |
| **Authority** (`authority`) | `/dashboard/authority` | Independent platform dispute review: examine complaints, request evidence, review hash mismatches, record resolutions, revoke certificates |
| **Administrator** (`admin`) | `/dashboard/admin` | Inspect live blockchain receipts, search/provision/toggle users (last-active-admin `409` protection), onboard organizations *(read-only in demo mode)* |

---

## 🔄 Nine-Stage Lifecycle

```mermaid
stateDiagram-v2
  [*] --> Registration: 1. Consumer registers device
  Registration --> PickupRequest: 2. Doorstep pickup requested
  PickupRequest --> Collection: 3. Handover & hub intake
  Collection --> Transportation: 4. Inter-facility dispatch
  Transportation --> Intake: 5. Recycler gate intake
  Intake --> Inspect: 6. Triage & QA inspection
  Inspect --> Dismantle: 7. Hazard-safe dismantling
  Dismantle --> Recover: 8. Mass-balanced material recovery
  Recover --> Complete: 9. Certificate & QR passport update
  Complete --> [*]
```

Exception paths (`pickup_cancelled`, `collection_failed`, `delivery_rejected`, `disputed`, `certificate_revoked`) are supported alongside the nine core milestones.

---

## 🏗️ Architecture

```mermaid
flowchart LR
  User["Browser / QR Scanner"] --> UI["React 19 + Vite (Port 5188)"]
  UI -->|"/api/* proxy + HttpOnly JWT"| API["Express API (Port 5088)"]
  API --> PG[("PostgreSQL 18.7 (Migrations 001–015, FORCE RLS)")]
  API --> Vault["Evidence Vault (Local / Postgres BYTEA / S3 SigV4)"]
  API --> Outbox["Durable Outbox + Adaptive Worker"]
  Outbox -->|ethers.js v6| Chain["EWasteTracker.sol (Local Hardhat 8588, 31337)"]
  API -->|Read-Only Receipt Check| Chain
```

---

## 🗄️ Database Architecture

- **15 ordered SQL migrations** (`database/migrations/001`–`015`) managed by `backend/src/db/migrate.js` with SHA-256 checksums.
- **Core tables:** `users`, `collection_centers`, `recyclers`, `ewaste_items`, `pickup_requests`, `shipments`, `journey_events` (append-only audit trail), `material_recoveries`, `recycling_certificates`, `complaints`, `evidence_attachments`, `evidence_blobs` (`BYTEA`), `blockchain_transactions`, `blockchain_outbox`, `demo_workspaces`, and `revoked_tokens`.
- **Tenant isolation:** `workspace_id UUID DEFAULT auth.current_workspace_id()` with **`ENABLE + FORCE ROW LEVEL SECURITY`** (`AS RESTRICTIVE` policies) across all tenant-scoped tables, paired with transaction-local `set_config(..., true)` via `AsyncLocalStorage`.
- **Least-privilege role bootstrap:** `database/provision-runtime-role.sql` prepares `ewaste_runtime` (`NOSUPERUSER`, `NOBYPASSRLS`, no DDL).

---

## ⛓️ Blockchain Verification Architecture

`blockchain/contracts/EWasteTracker.sol` (Solidity `^0.8.24`, OpenZeppelin `AccessControl` &amp; `Pausable`) stores **only opaque `bytes32` digests** — zero personal data on-chain.

```mermaid
sequenceDiagram
  participant UI as Passport / Admin UI
  participant API as Verification Service
  participant DB as PostgreSQL
  participant RPC as Active EVM Node

  UI->>API: Inspect device / transaction proof
  API->>DB: Load recorded digest & tx hash
  API->>RPC: Verify chainId, contract, logs & receipt
  alt RPC unreachable
    API-->>UI: rpc_unavailable (never faked as failed)
  else Receipt missing on active chain
    API-->>UI: historical_receipt_missing
  else Log / digest mismatch
    API-->>UI: integrity_mismatch
  else Receipt & digest match
    API-->>UI: verified_on_chain
  end
```

> **Honest Trust Boundary:** A confirmed receipt proves an opaque SHA-256 event digest existed at a recorded block timestamp on the configured EVM chain. It **cannot** physically prove that an off-chain handover or recycling step took place honestly.

---

## 📎 Evidence Integrity &amp; SHA-256 Hashing

- **Supported formats:** JPEG, PNG, WebP, and PDF validated by **magic bytes** (not file extension).
- **Atomic PostgreSQL `BYTEA` driver (`migration 015`):** Stores metadata (`evidence_attachments`) and binary (`evidence_blobs`) inside a single database transaction — zero orphaned files, automatic cascade cleanup on workspace expiry/reset, `pg_advisory_xact_lock` concurrency-safe quota enforcement (`5` files/workspace, `1 MB`/file, `100 MB` aggregate demo cap).
- **Live tamper detection:** Every download recomputes SHA-256 from stored bytes and returns **`HTTP 409 Conflict`** if even 1 byte differs.
- **Pluggable storage:** Retains `local` disk and pure-`crypto` AWS SigV4 `s3`/`r2` drivers alongside `postgres`.

---

## 📱 Digital Device Passports, QR Tracking &amp; Certificates

- **Public tracking (`/track/:publicToken`):** Uses opaque random tokens, sanitizes addresses/actor names, renders the 9-stage horizontal rail with live receipt status, and never exposes private evidence or unauthenticated `401` console noise.
- **Authenticated passport (`/dashboard/customer/items/:id`):** Adds role-scoped custody actions, `EvidencePanel`, complaint links, and operational receipt summaries.
- **Print-to-PDF certificate:** Built strictly from persisted records with unique certificate ID, facility reference, mass-balanced recovery totals, embedded QR verification code, and explicit trust caveats (*CO₂ savings intentionally marked "Not currently calculated"*).

---

## 🔐 Security &amp; Privacy

- `bcryptjs` password hashing, HS256 HttpOnly JWT cookies with unique `jti` revocation ledger (`revoked_tokens`), `helmet` security headers, strict CORS + CSRF origin validation, rate limiting (`auth`, `demo`, `public`), and parameterized SQL queries.
- **Fail-closed DB gate:** Outside `NODE_ENV=test`, missing or failed PostgreSQL connections return `HTTP 503` — never simulated operational data.
- **Zero hardcoded credentials:** No passwords, API tokens, or private keys in source, README, PDF, or screenshots. Local demo accounts generated via `provision-demo-accounts.js` store random passwords solely in gitignored `.local-run/demo-password.txt`.
- **On-chain privacy:** Opaque `bytes32` digests only — zero names, emails, phones, serial numbers, or addresses.

---

## 🎮 Interactive Demo Mode &amp; PDF Guide

- **Local Guided Demo:** `http://127.0.0.1:5188/demo` *(requires `ENABLE_DEMO_MODE=true` in `backend/.env`)* — launch isolated 30-minute sandboxes across all **6 roles** with **no password**, persistent `DEMO MODE` banner, workspace badge, safe role switcher, `Reset Sandbox`, and `Quick Guide` modal.
- **Interactive PDF User Guide (14 pages, native bookmarks, 26 clickable links):**
  - **[📘 Download E-Waste Trace — Interactive User Guide (`PDF`, 1.51 MB)](frontend/public/E-Waste-Trace-Interactive-User-Guide.pdf)**

---

## 📸 Application Screenshots

All screenshots below were captured live via Playwright Chromium against PostgreSQL 18.7 using **synthetic data only** (`docs/screenshots/`).

### 1. Homepage &amp; Interactive Storytelling

| Hero &amp; Animated Schematic | Nine-Stage Lifecycle Sequence |
|---|---|
| [![Hero](docs/screenshots/01-landing/01-hero.png)](docs/screenshots/01-landing/01-hero.png) | [![Lifecycle Sequence](docs/screenshots/01-landing/02-lifecycle-sequence.png)](docs/screenshots/01-landing/02-lifecycle-sequence.png) |

| Proof Pipeline Verification | CTA &amp; Footer |
|---|---|
| [![Proof Pipeline](docs/screenshots/01-landing/03-proof-pipeline.png)](docs/screenshots/01-landing/03-proof-pipeline.png) | [![Footer](docs/screenshots/01-landing/04-cta-footer.png)](docs/screenshots/01-landing/04-cta-footer.png) |

### 2. Authentication, Guided Demo Portal &amp; Quick Guide

| Sign In (Credential-Free Form) | Consumer Self-Registration |
|---|---|
| [![Login](docs/screenshots/02-auth-demo/01-login.png)](docs/screenshots/02-auth-demo/01-login.png) | [![Register](docs/screenshots/02-auth-demo/02-register.png)](docs/screenshots/02-auth-demo/02-register.png) |

| Isolated 6-Role Demo Portal (`/demo`) | In-Workspace Quick Guide Modal |
|---|---|
| [![Demo Portal](docs/screenshots/02-auth-demo/03-demo-portal.png)](docs/screenshots/02-auth-demo/03-demo-portal.png) | [![Quick Guide](docs/screenshots/02-auth-demo/04-quick-guide-modal.png)](docs/screenshots/02-auth-demo/04-quick-guide-modal.png) |

<details>
<summary><b>3. Consumer Workspace (5 Screenshots)</b></summary>

| Consumer Dashboard (Isolated Demo) | Register Electronic Device |
|---|---|
| [![Consumer Dashboard](docs/screenshots/03-consumer/01-dashboard.png)](docs/screenshots/03-consumer/01-dashboard.png) | [![Register Device](docs/screenshots/03-consumer/02-register-device.png)](docs/screenshots/03-consumer/02-register-device.png) |

| My Registered Devices | Doorstep Pickup Requests |
|---|---|
| [![My Devices](docs/screenshots/03-consumer/03-my-devices.png)](docs/screenshots/03-consumer/03-my-devices.png) | [![Pickups](docs/screenshots/03-consumer/04-pickups.png)](docs/screenshots/03-consumer/04-pickups.png) |

| Complaints &amp; Grievances |
|---|
| [![Complaints](docs/screenshots/03-consumer/05-complaints.png)](docs/screenshots/03-consumer/05-complaints.png) |

</details>

<details>
<summary><b>4. Operational Role Workspaces — Collector, Transporter, Recycler &amp; Authority</b></summary>

| Collector Dispatch Workspace | Transporter Shipment Workspace |
|---|---|
| [![Collector](docs/screenshots/04-collector/01-dashboard.png)](docs/screenshots/04-collector/01-dashboard.png) | [![Transporter](docs/screenshots/05-transporter/01-dashboard.png)](docs/screenshots/05-transporter/01-dashboard.png) |

| Recycler Operations Workspace | Authority Investigation Queue |
|---|---|
| [![Recycler](docs/screenshots/06-recycler/01-dashboard.png)](docs/screenshots/06-recycler/01-dashboard.png) | [![Authority](docs/screenshots/07-authority/01-investigations.png)](docs/screenshots/07-authority/01-investigations.png) |

</details>

<details>
<summary><b>5. Administrator Governance — Proofs, Users &amp; Organizations</b></summary>

| Live Blockchain Proof Audit | Users &amp; Access (Isolated Workspace) |
|---|---|
| [![Admin Proofs](docs/screenshots/08-admin/01-blockchain-proofs.png)](docs/screenshots/08-admin/01-blockchain-proofs.png) | [![Admin Users](docs/screenshots/08-admin/02-users-access.png)](docs/screenshots/08-admin/02-users-access.png) |

| Organizations Directory |
|---|
| [![Admin Organizations](docs/screenshots/08-admin/03-organizations.png)](docs/screenshots/08-admin/03-organizations.png) |

</details>

<details>
<summary><b>6. Passports, Blockchain Verification &amp; Recycling Certificate</b></summary>

| Zero-PII Public Device Passport | Blockchain Verification Explorer |
|---|---|
| [![Public Passport](docs/screenshots/09-passports-verification/02-public-passport.png)](docs/screenshots/09-passports-verification/02-public-passport.png) | [![Blockchain Audit](docs/screenshots/09-passports-verification/03-blockchain-audit.png)](docs/screenshots/09-passports-verification/03-blockchain-audit.png) |

| Print-to-PDF Certificate View |
|---|
| [![Certificate View](docs/screenshots/09-passports-verification/04-certificate-view.png)](docs/screenshots/09-passports-verification/04-certificate-view.png) |

</details>

<details>
<summary><b>7. Responsive Mobile Views (390×844)</b></summary>

| Mobile Landing | Mobile Demo Portal | Mobile Public Passport |
|---|---|---|
| [![Mobile Landing](docs/screenshots/10-mobile/01-landing.png)](docs/screenshots/10-mobile/01-landing.png) | [![Mobile Demo](docs/screenshots/10-mobile/02-demo-portal.png)](docs/screenshots/10-mobile/02-demo-portal.png) | [![Mobile Passport](docs/screenshots/10-mobile/03-public-passport.png)](docs/screenshots/10-mobile/03-public-passport.png) |

</details>

---

## 🖥️ Local Installation &amp; Startup

### Prerequisites
- **Node.js 20+** and **npm 10+**
- **PostgreSQL 14+** (tested on **PostgreSQL 18.7** via WSL 2 Ubuntu on Windows)

### Dedicated Local Ports
- **Frontend (Vite):** `http://127.0.0.1:5188` (`strictPort: true`, proxies `/api` → `5088`)
- **Backend (Express):** `http://127.0.0.1:5088` (`/api/health`, `/api/health/db`)
- **Hardhat RPC:** `http://127.0.0.1:8588` (ephemeral local `chainId: 31337`)
- **PostgreSQL:** `127.0.0.1:5432` (`ewaste_dev` &amp; `ewaste_test`)

```powershell
# 1. Install dependencies
npm.cmd ci --prefix backend
npm.cmd ci --prefix frontend
npm.cmd ci --prefix blockchain

# 2. Configure PostgreSQL (WSL 2 Ubuntu — substitute your clone path for <PROJECT_PATH>)
wsl -d Ubuntu -- bash "/mnt/c/<PROJECT_PATH>/scripts/setup-wsl-postgres.sh"

# 3. Configure backend/.env & frontend/.env from .env.example
#    Set JWT_SECRET (32+ random chars), DATABASE_URL, ENABLE_DEMO_MODE=true, EVIDENCE_STORAGE_DRIVER=postgres

# 4. Apply migrations 001-015 (do NOT run legacy database/seed.sql)
npm.cmd run migrate:dry --prefix backend
npm.cmd run migrate --prefix backend

# 5. Optional: provision local password-based demo accounts (random password stored in gitignored .local-run/demo-password.txt)
Push-Location backend; node scripts/provision-demo-accounts.js; Pop-Location

# 6. Start / stop all services
.\START-BLOCKCHAIN-CP.bat
.\STOP-BLOCKCHAIN-CP.bat
```

---

## 🧪 Automated Test Results

| Suite | Command | Latest Verified Result |
|---|---|---|
| **Backend unit tests** | `npm.cmd run test:unit --prefix backend` | **229 / 229 PASS** (`44` suites, `0` failed) |
| **Solidity contract tests** | `npm.cmd test --prefix blockchain` | **20 / 20 PASS** |
| **Frontend production build** | `npm.cmd run build --prefix frontend` | **PASS** (`2.76s`, zero warnings) |
| **Live 6-role browser smoke** | Playwright Chromium (`/demo` → all 6 roles → `Quick Guide` → PDF → `Exit Demo`) | **PASS** (`CONSOLE_ERRORS: []`, `FAILED_REQUESTS: []`, `piiLeaked: false`) |
| **Dual-context `FORCE RLS` isolation** | `node scripts/verify-demo-isolation.mjs` | **21 / 21 PASS** |
| **PostgreSQL `BYTEA` evidence &amp; quotas** | `node scripts/verify-postgres-evidence.mjs` | **PASS** (tamper `409`, 6 concurrent → `4×201, 2×429`, `0` orphans) |
| **Live acceptance suite** | `node scripts/acceptance-live.mjs` | **15 / 15 PASS** |
| **Gitleaks `8.30.1` security scan** | `gitleaks git --staged --redact` | **`no leaks found`** |

---

## ⚠️ Current Limitations &amp; Roadmap

1. **Local deployment only:** Public cloud hosting is planned for a future release; no live public URL is configured yet.
2. **Ephemeral local Hardhat chain:** Restarting Hardhat wipes prior block state; earlier DB-confirmed rows are honestly flagged `Historical — Missing on Chain`.
3. **Environmental impact figures:** `CO₂` avoided metrics are intentionally marked *"Not currently calculated"* until backed by documented emission factors.
4. **Deferred items:** Email verification and password reset flows remain future enhancements (`JWT jti` revocation and 30-min demo expiry are active).

---

<div align="center">
  <sub><b>E-Waste Trace</b> • Local application available • Public deployment planned for a future release</sub>
</div>
