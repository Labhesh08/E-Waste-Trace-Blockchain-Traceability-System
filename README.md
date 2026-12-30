# E-Waste Trace (Blockchain CP)

An operational e-waste lifecycle tracking and tamper-evident verification platform built with **React + Vite**, **Node.js + Express**, **PostgreSQL 18.7**, **Solidity (`EWasteTracker.sol`) + Hardhat**, and **ethers.js**.

Six role-specific workspaces track retired electronic devices from consumer registration through pickup, collection hub intake, inter-facility transport, recycler inspection, dismantling, material recovery, completion certificate issuance, and zero-PII public QR verification.

---

## Application Screenshots

Captured live via Playwright Chromium against PostgreSQL 18.7 and a local Hardhat node (`chainId: 31337`):

| Public Landing Page | Admin Blockchain Observability (8 Confirmed Proofs) |
|---|---|
| ![Landing Page](screenshots/phase5c/landing-desktop.png) | ![Admin Dashboard](screenshots/phase5c1/admin-desktop.png) |

| Authenticated Device Passport & QR Code | Public Zero-PII Device Passport |
|---|---|
| ![Authenticated Passport](screenshots/phase5c1/passport-auth-desktop.png) | ![Public Passport](screenshots/phase5c1/passport-public-desktop.png) |

---

## Architecture Overview

```mermaid
flowchart LR
  Browser["React + Vite (Industrial Teal UI)"] -->|HTTPS / JSON + HttpOnly JWT| API["Express API"]
  API --> DB[("PostgreSQL 18.7 (001-013)")]
  API --> Outbox["Durable Outbox Table + Worker"]
  Outbox -->|ethers.js RPC| Chain["EWasteTracker.sol (EVM)"]
  API --> Storage["Private Off-Chain Evidence Storage (SHA-256)"]
```

- **PostgreSQL** is the authoritative store for accounts, organizations, devices, custody transfers, evidence metadata, complaints, certificates, and the durable anchoring outbox (`blockchain_outbox`).
- **Solidity (`EWasteTracker.sol`)** stores compact SHA-256 canonical event digests so later edits to recorded data can be detected.
- **Honest trust boundary:** A blockchain proof verifies the integrity of recorded event data. It **cannot** independently prove that a physical pickup, transfer, or recycling action occurred. Platform-issued certificates are **not** government or regulatory certifications.

---

## Six Role Workspaces

| Role | Primary Responsibilities |
|---|---|
| **Consumer** | Register devices, request pickups, inspect device passports, download certificates, submit complaints. |
| **Collector** | Manage assigned pickups, confirm physical collection & hub intake, create inter-facility shipments. |
| **Transporter** | Dispatch assigned shipments and record delivery confirmation. |
| **Recycler** | Confirm intake, inspect, dismantle, record material yields (mass-balance validated), issue certificates. |
| **Authority** | Review complaints, audit operational milestones, investigate alerts, inspect tamper checks. |
| **Administrator** | Monitor blockchain contract status, proof records, outbox queue, users, and organizations. |

---

## Key Engineering Highlights

- **Shared lifecycle state machine** (`backend/src/domain/lifecycle.js`): explicit normal and exception/recovery transitions (`pickup_cancelled`, `collection_failed`, `delivery_rejected`, `disputed`, `certificate_revoked`).
- **Durable PostgreSQL blockchain outbox** (`database/migrations/011_blockchain_outbox.sql`, `backend/src/services/outbox.service.js`): transactional job enqueueing, `FOR UPDATE SKIP LOCKED` safe claiming, exponential retry backoff (capped at 300s), dead-letter handling, and stale-lock crash recovery.
- **Protected off-chain evidence storage** (`database/migrations/012_evidence_attachments.sql`, `backend/src/services/evidence.service.js`, `backend/src/routes/evidence.routes.js`): MIME allowlist, 10 MB limit, magic-byte content signature checks, path-traversal protection, orphan-file cleanup on DB failure, and live SHA-256 tamper detection (`409 Conflict`).
- **Server-side authorization & fail-closed runtime**: HttpOnly JWT cookies with startup secret enforcement, active user/role reload from PostgreSQL, `FOR UPDATE OF <table>` concurrency locking, and HTTP `503` fail-closed gate when PostgreSQL is unavailable.
- **Zero-PII public QR passport**: resolves via unpredictable `trk_...` tokens without exposing personal emails, names, phone numbers, or private evidence.

---

## Local Development Setup

### Prerequisites
- Node.js 20+ (tested on `v24.18.1`) and npm 10+
- PostgreSQL (tested on **`PostgreSQL 18.7`** in WSL 2 Ubuntu)

### Dedicated Local Ports
- **Frontend (Vite, strictPort):** `http://127.0.0.1:5188`
- **Backend (Express API):** `http://127.0.0.1:5088`
- **Hardhat RPC:** `http://127.0.0.1:8588` (`chainId: 31337`)

### 1. Install Dependencies
```powershell
npm.cmd ci --prefix backend
npm.cmd ci --prefix frontend
npm.cmd ci --prefix blockchain
```

### 2. Configure PostgreSQL & Environment
On Windows + WSL Ubuntu, run the idempotent bootstrap script:
```powershell
wsl -d Ubuntu -- bash "/mnt/c/Users/labhe/OneDrive/Desktop/Blockchain Cp/scripts/setup-wsl-postgres.sh"
```
This creates dedicated role `ewaste_app`, databases `ewaste_dev` and `ewaste_test`, and writes `DATABASE_URL` into `backend/.env` without printing credentials.

Ensure `backend/.env` contains a random `JWT_SECRET` (32+ chars) and `frontend/.env` has `VITE_ENABLE_MOCK_DATA=false`.

### 3. Apply Migrations (`001`–`013`)
```powershell
npm.cmd run migrate:dry --prefix backend
npm.cmd run migrate --prefix backend
```
Do **not** run `database/seed.sql` (it contains fictional demo hashes). To create local demo accounts with a private random password stored in `.local-run/demo-password.txt`:
```powershell
Push-Location backend; node scripts/provision-demo-accounts.js; Pop-Location
```

### 4. Start Services
On Windows, double-click `START-BLOCKCHAIN-CP.bat` (or run `START-BLOCKCHAIN-CP.ps1`) to start Hardhat `8588`, deploy `EWasteTracker.sol`, start the backend `5088`, and launch Vite `5188`. Keep a WSL Ubuntu window open if PostgreSQL runs inside WSL.

Stop all project processes safely with `STOP-BLOCKCHAIN-CP.bat`.

---

## Verified Test Results

| Suite | Command | Result |
|---|---|---|
| **Backend unit suite** | `npm.cmd run test:unit --prefix backend` | **194 passed, 0 failed** (38 suites) |
| **Live PostgreSQL + 6-role HTTP lifecycle + Evidence + Hardhat `8588`** | `npm.cmd run test:integration --prefix backend` | **2 passed, 0 failed, 0 skipped** (confirmed txs on blocks `#4`, `#5`, `#6`) |
| **Solidity contract suite** | `npm.cmd test --prefix blockchain` | **20 passed, 0 failed** |
| **Frontend production build** | `npm.cmd run build --prefix frontend` | **Passed** (`3.61s`, zero warnings) |
| **Playwright Chromium audit (6 roles + passports, desktop & mobile)** | `node scripts/browser-audit.mjs` | **15 / 15 passed** (`0` overflow, `0` failed requests, `0` console errors on role workspaces) |

---

## Recommended Public Deployment Architecture

Do **not** use local Hardhat as a public blockchain or serverless functions (e.g. Vercel Functions) for the persistent backend/outbox worker/local disk evidence storage.

| Component | Recommended Option | Why |
|---|---|---|
| **Frontend** | Vercel or Cloudflare Pages (free tier) | Static Vite build (`frontend/dist`) |
| **Backend API + Outbox Worker** | Render Web Service or Railway (persistent Node process) | Keeps Express + `outbox.service.js` polling loop alive |
| **PostgreSQL** | Neon or Supabase PostgreSQL (free tier, TLS validated) | Managed Postgres with backups |
| **Evidence Storage** | Cloudflare R2 or S3-compatible private bucket (production) | Replaces local `.local-storage/evidence` disk |
| **Public Blockchain** | Ethereum Sepolia testnet (`chainId: 11155111`) | Persistent public proofs with faucet ETH |

### Required Production Environment Variables
- **Backend:** `DATABASE_URL`, `JWT_SECRET` (32+ random bytes), `NODE_ENV=production`, `FRONTEND_URL`, `CORS_ORIGIN`, `PUBLIC_APP_URL`, `BLOCKCHAIN_NETWORK=sepolia`, `BLOCKCHAIN_RPC_URL`, `BLOCKCHAIN_CHAIN_ID=11155111`, `BLOCKCHAIN_CONTRACT_ADDRESS`, `BLOCKCHAIN_PRIVATE_KEY` (dedicated testnet wallet with zero real funds).
- **Frontend:** `VITE_API_BASE_URL`, `VITE_ENABLE_MOCK_DATA=false`, `VITE_BLOCKCHAIN_NETWORK=sepolia`.

---

## Known Security & Scope Limitations

- **RLS on standalone PostgreSQL:** Migration `003_row_level_security.sql` includes an `auth.uid()` compatibility shim so it runs cleanly outside Supabase. Because `ewaste_app` owns the tables in local setups, PostgreSQL bypasses RLS unless `FORCE ROW LEVEL SECURITY` and per-request `SET LOCAL app.current_user_id` are enabled. Authorization and organization isolation are currently enforced at the **Express API layer**.
- **Public demo safety:** Never publish unrestricted admin credentials. Keep `provision-demo-accounts.js` strictly non-production (`NODE_ENV=production` is refused).
- **No government/regulatory affiliation:** Certificates generated by this platform document workflow records only.

---

## Project Documentation

- [Project audit](PROJECT_AUDIT.md)
- [Implementation progress](IMPLEMENTATION_PROGRESS.md)
- [Test report](TEST_REPORT.md)
- [Architecture](ARCHITECTURE.md)
- [Blockchain integration](BLOCKCHAIN_INTEGRATION.md)
- [Security notes](SECURITY.md)
- [API overview](API.md)
