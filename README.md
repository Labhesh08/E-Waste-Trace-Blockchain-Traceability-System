# E-Waste Trace

An operational electronic-waste traceability and tamper-evident verification platform built with **React + Vite**, **Node.js + Express**, **PostgreSQL 18.7**, **Solidity (`EWasteTracker.sol`) + Hardhat**, and **ethers.js**.

E-Waste Trace follows retired electronic devices (laptops and mobile phones) across **six role-based workspaces** and **nine lifecycle stages** — from consumer registration through pickup, collection hub intake, inter-facility transport, recycler inspection, dismantling, mass-balanced material recovery, print-to-PDF certificate issuance, and zero-PII public QR passport verification.

> **Status notice:** All verified checks below were executed on **local development infrastructure** (WSL 2 PostgreSQL 18.7 + ephemeral local Hardhat RPC `chainId: 31337`). Public testnet deployment (Sepolia) and cloud hosting are **not yet configured**. Platform certificates are operational records only — **not** government, CPCB, or regulatory certifications.

---

## Problem Statement & Objective

Electronic waste flows frequently lose visibility after collection, making it difficult for consumers, facilities, and dispute reviewers to verify whether retired hardware was safely dismantled and processed. E-Waste Trace addresses this with:

1. **Structured custody tracking** across six separated operational roles and a shared 9-stage state machine.
2. **Server-side authorization and transaction locking** (`FOR UPDATE`) to prevent duplicate or unauthorized handoffs.
3. **Protected off-chain evidence storage** with magic-byte validation, SHA-256 digests, and live tamper detection (`409 Conflict`).
4. **Honest blockchain receipt verification** that checks live chain receipts directly instead of trusting database flags alone.
5. **Zero-PII public QR passports** allowing anyone to inspect device milestones and certificate status without exposing personal information or residential addresses.

---

## Application Screenshots

Captured live via Playwright Chromium against PostgreSQL 18.7 and local Hardhat (`chainId: 31337`):

| Editorial Hero & Animated Traceability Schematic | Consumer Workspace (De-Boxed Above-the-Fold View) |
|---|---|
| ![Landing Hero](screenshots/phase3/landing-hero-1440.png) | ![Consumer Dashboard](screenshots/phase3/consumer-1440.png) |

| Zero-PII Public Device Passport (9-Stage Rail + Live Proof) | Print-to-PDF Recycling Certificate (Embedded QR) |
|---|---|
| ![Public Passport](screenshots/phase2/public-passport-desktop.png) | ![Recycling Certificate](screenshots/phase2/certificate-desktop.png) |

| Collector Dispatch Table | Transporter Manifest Table |
|---|---|
| ![Collector Dashboard](screenshots/phase3/collector-1440.png) | ![Transporter Dashboard](screenshots/phase4/transporter-1440.png) |

| Recycler Operations Strip | Admin Live Receipt Verification & Governance |
|---|---|
| ![Recycler Dashboard](screenshots/phase4/recycler-1440.png) | ![Admin Dashboard](screenshots/phase4/admin-1440.png) |

---

## Six Role-Based Workspaces

| Role | Default Route | Primary Responsibilities |
|---|---|---|
| **Consumer** | `/dashboard/customer` | Register devices, request doorstep pickups, attach evidence, inspect 9-stage device passports, download print-to-PDF certificates, file complaints. |
| **Collector** | `/dashboard/collector` | Manage assigned pickups, schedule windows, confirm physical handover, log hub intake. |
| **Transporter** | `/dashboard/transporter` | Track inter-facility manifests, dispatch secured consignments, mark deliveries. |
| **Recycler** | `/dashboard/recycler` | Confirm facility intake, inspect, dismantle with hazard isolation check, log mass-balanced material yields, issue platform certificates. |
| **Authority** | `/dashboard/authority` | Independent platform dispute & integrity review: review complaints, request evidence, record resolutions, inspect hash mismatches. |
| **Administrator** | `/dashboard/admin` | Inspect live on-chain receipt verification, manage users & account status (last-admin protection), onboard organizations, monitor outbox health. |

---

## Nine-Stage Lifecycle

Aligned across `docs/PRD.md`, `backend/src/domain/lifecycle.js`, `LandingPage.jsx`, `TrackPage.jsx`, and `ItemDetailsPage.jsx`:

`1. Registration` → `2. Pickup Request` → `3. Collection` → `4. Transportation` → `5. Intake` → `6. Inspect` → `7. Dismantle` → `8. Recover` → `9. Complete`

Material recovery totals cannot exceed the recorded device input weight. Exception transitions (`pickup_cancelled`, `collection_failed`, `delivery_rejected`, `disputed`, `certificate_revoked`) are supported in the domain state machine.

---

## Architecture & Technology Stack

```mermaid
flowchart LR
  Browser["React 19 + Vite (Industrial Teal UI)"] -->|JSON + HttpOnly JWT| API["Express API (12 modules, 78 endpoints)"]
  API --> DB[("PostgreSQL 18.7 (Migrations 001–013)")]
  API --> Outbox["Durable Outbox Table + Worker"]
  Outbox -->|ethers.js RPC| Chain["EWasteTracker.sol (Local Hardhat 31337)"]
  API --> Evidence["Private Evidence Storage (SHA-256)"]
```

- **Frontend:** React 19, Vite, React Router 7, Tailwind CSS, Zod, `lucide-react`, `qrcode`, `html5-qrcode`, zero-dependency SVG/CSS animations (`HeroTraceVisual`, `JourneySequence`, `ProofPipeline`, `MaterialFlow`) with `prefers-reduced-motion`.
- **Backend:** Node.js ES modules, Express, `pg` PostgreSQL client, `bcryptjs`, `jsonwebtoken`, `helmet`, `express-rate-limit`, `ethers.js`.
- **Database:** 13 ordered SQL migrations (`001`–`013`), transactional `FOR UPDATE OF <table>` concurrency locking, and `blockchain_outbox` (`FOR UPDATE SKIP LOCKED` safe claiming + exponential retry backoff + stale-lock recovery).
- **Smart Contract:** Solidity `EWasteTracker.sol` (9 functions, role-based `ANCHOR_ROLE`, duplicate proof rejection, pause/unpause).
- **Honest trust boundary:** A confirmed blockchain receipt verifies that a canonical SHA-256 event digest was anchored on the configured EVM chain at a point in time. It **cannot** independently prove that a physical pickup, transport, or recycling step took place.

---

## Local Development Setup

### Prerequisites
- Node.js 20+ and npm 10+
- PostgreSQL (tested on **PostgreSQL 18.7** in WSL 2 Ubuntu)

### Dedicated Local Ports
- **Frontend (Vite, strictPort):** `http://127.0.0.1:5188`
- **Backend (Express API):** `http://127.0.0.1:5088`
- **Hardhat RPC (ephemeral local chain):** `http://127.0.0.1:8588` (`chainId: 31337`)

### 1. Install Dependencies
```powershell
npm.cmd ci --prefix backend
npm.cmd ci --prefix frontend
npm.cmd ci --prefix blockchain
```

### 2. Configure PostgreSQL & Environment
On Windows with WSL 2 Ubuntu:
```powershell
wsl -d Ubuntu -- bash "/mnt/c/Users/labhe/OneDrive/Desktop/Blockchain Cp/scripts/setup-wsl-postgres.sh"
```
This creates the `ewaste_app` role, isolated `ewaste_dev` and `ewaste_test` databases, and writes `DATABASE_URL` into `backend/.env` without printing credentials.

Configure `JWT_SECRET` (32+ random characters) in `backend/.env` and `VITE_ENABLE_MOCK_DATA=false` in `frontend/.env`.

### 3. Apply Migrations (`001`–`013`)
```powershell
npm.cmd run migrate:dry --prefix backend
npm.cmd run migrate --prefix backend
```
Do **not** execute `database/seed.sql` (contains fictional legacy hashes).

### 4. Provision Local Demo Accounts (No Hardcoded Passwords)
```powershell
Push-Location backend; node scripts/provision-demo-accounts.js; Pop-Location
```
This creates six local demonstration accounts (`consumer@demo.local`, `collector@demo.local`, `transporter@demo.local`, `recycler@demo.local`, `authority@demo.local`, `admin@demo.local`) and stores a generated random password strictly in the gitignored file `.local-run/demo-password.txt`. **Passwords are never embedded in source code or client bundles.**

### 5. Start & Stop
- **Start:** Double-click `START-BLOCKCHAIN-CP.bat` (or run `START-BLOCKCHAIN-CP.ps1`).
- **Stop:** Run `STOP-BLOCKCHAIN-CP.bat`.

---

## Verified Local Test Results

| Suite | Command | Result |
|---|---|---|
| **Backend unit tests** | `npm.cmd run test:unit --prefix backend` | **208 passed, 0 failed** (40 suites) |
| **Solidity contract tests** | `npm.cmd test --prefix blockchain` | **20 passed, 0 failed** |
| **Frontend production build** | `npm.cmd run build --prefix frontend` | **Passed** (`1.70s`, zero warnings) |
| **Live PostgreSQL integration (`ewaste_test`)** | `npm.cmd run test:integration --prefix backend` | **2 passed, 0 failed** (13/13 migrations verified) |
| **Live acceptance suite** | `node scripts/acceptance-live.mjs` | **15 / 15 passed** (auth, complaint lifecycle, Chromium `EvidencePanel` upload/SHA-256/reload/download `200`) |
| **Phase 2 honesty, passport & PDF suite** | `node scripts/verify-phase2.mjs` | **13 / 13 passed** (`piiLeaked=false`, `consoleErrors=[]`, real `%PDF-` `136,777` bytes, Admin CRUD + `409`) |
| **Phase 3 & 4 multi-viewport suite** | `node scripts/verify-phase3.mjs` / `verify-phase4.mjs` | **0 overflow across all 6 viewports** (`1440`–`360px`), all 6 login redirects PASS, cross-role `403` PASS |

---

## Known Limitations & Cloud Deployment Requirements

1. **Local Hardhat ephemerality:** Restarting the local Hardhat node clears prior block history. Database rows referencing earlier local transactions are accurately flagged as `Historical (Missing on Chain)` — they are never misrepresented as verified or silently re-anchored.
2. **Evidence storage (`SEC-03`):** Currently uses local disk (`.local-storage/evidence`). Deploying to stateless cloud hosts requires an S3 or Cloudflare R2 private bucket adapter.
3. **Standalone PostgreSQL RLS (`SEC-02`):** Table owner `ewaste_app` bypasses RLS by default; authorization is currently enforced at the Express API layer. Multi-tenant cloud production requires separate least-privilege runtime DB roles and `FORCE ROW LEVEL SECURITY`.
4. **Authentication lifecycle (`SEC-05`):** Forgot-password, email verification, and JWT revocation lists are not yet implemented.
5. **Inline test fixtures (`SEC-04`):** Route modules still retain unit-test fixture branches (gated at runtime by the `503` PostgreSQL availability check outside `NODE_ENV=test`).
6. **Environmental impact metrics:** `CO₂` offset estimates are intentionally displayed as *"Not currently calculated"* rather than applying unverified emission factors.
7. **Public testnet:** Sepolia deployment and hosted cloud infrastructure are **not yet configured**.
