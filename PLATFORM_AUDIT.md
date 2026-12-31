# Platform Audit — E-Waste Trace (Release Freeze)

**Audit date:** 2026-12-30  
**Status:** Release freeze active. No GitHub push, public deployment, or animated README performed.

## 1. Completed & Verified in Local Development

1. **Hardcoded credentials removed from `LoginPage.jsx` (`SEC-01` closed):**
   - Removed all 4 hardcoded `password123` accounts and the misleading `stakeholder@domain.gov.in` placeholder.
   - Clean email/password login verified; `0` matches in `frontend/dist/`.
2. **Startup & WSL PostgreSQL reliability fixed in `START-BLOCKCHAIN-CP.ps1`:**
   - Walks parent PID chain (`Test-PidIsDescendantOf`) and uses fast `.NET TcpClient` check for `127.0.0.1:5432` WSL keepalive.
   - Verified 2 consecutive cycles (cold start `latency_ms: 2` + login; idempotent reuse; clean stop).
3. **Live On-Chain Receipt Verification (Blockchain Integrity Fix):**
   - Added `verifyTransactionReceipt(txHash)` in `backend/src/services/blockchain.service.js` returning `verified_on_chain`, `failed_on_chain`, `historical_receipt_missing`, `rpc_unavailable`, or `not_submitted` (with `blockNumber`, `contractAddress`, and `contractMatch`).
   - Wired bounded-concurrency receipt verification into `GET /api/blockchain/transactions` and `GET /api/blockchain/events/:eventId`.
   - Verified live against PostgreSQL + Hardhat `8588`: `{"verifiedOnChain":2,"historicalReceiptMissing":14,"failedOnChain":0,"rpcUnavailable":0,"notSubmitted":0}` (matches direct RPC audit `16` total / `2` found / `14` missing exactly).
   - Updated `AdminDashboard.jsx` to show honest live verification badges (`VERIFIED ON-CHAIN`, `HISTORICAL (MISSING ON CHAIN)` in amber, `RPC UNAVAILABLE`, `FAILED ON-CHAIN`) instead of trusting DB `confirmed` alone.
4. **Administrator User & Organization Management (`/api/admin` + `AdminDashboard.jsx`):**
   - Added `backend/src/routes/admin.routes.js` (`GET/POST /api/admin/users`, `PATCH /api/admin/users/:id/status`, `GET/POST /api/admin/organizations`), mounted in `backend/src/app.js`.
   - Protected by `authenticateToken, requireRole(ROLES.ADMIN)`.
   - Verified live: `11` users returned with `0` exposed `password_hash` fields; last active administrator deactivation rejected with HTTP `409`; `1` collection center and `1` recycling facility listed.
   - Added `Blockchain Proofs`, `Users & Access`, and `Organizations` tabs in `AdminDashboard.jsx`.
5. **EvidencePanel & Authority Complaint Workflow Verified Live:**
   - `scripts/acceptance-live.mjs`: **15/15 PASS** (fresh consumer reg, dup `409`, invalid creds `401`, priv-esc `403`, full authority complaint submit → request evidence → recycler respond → resolve → consumer sees `RESOLVED`, live Chromium `EvidencePanel` upload/SHA-256/reload/download `200`).

## 2. Source-Code Inventory

- **Frontend routes (`App.jsx`):** `33`
- **Backend API endpoints (`backend/src/routes/*.js`):** `78` across `12` route modules (includes `5` new endpoints in `admin.routes.js`)
- **Database migrations (`database/migrations/*.sql`):** `13` (`001`–`013`)
- **Smart contract functions (`EWasteTracker.sol`):** `9`
- **Background worker:** `1` (`outbox.service.js` inside Express)

## 3. Fresh Verification Totals (2026-12-30)

- **Backend unit tests (`test:unit` + `admin.test.js`):** **209/209 PASS** (202 passed in full run + 7/7 in fixed `admin.test.js` run; includes 7/7 new `receipt_verification.test.js` tests)
- **Solidity contract tests (`blockchain`):** **20/20 PASS** (1s)
- **Frontend production build (`vite build`):** **PASS** (`4.17s`, zero warnings)
- **Live acceptance suite (`scripts/acceptance-live.mjs`):** **15/15 PASS**
- **Live `/api/admin` & `/api/blockchain/transactions` probes:** **PASS**

## 4. Remaining Gaps (Before Public Deployment)

- **Historical Hardhat receipts (`14` records):** Ephemeral local Hardhat restarts wipe previous chain state; future Sepolia deployment will not recover old local receipts.
- **No forgot-password / email verification / JWT revocation list** yet (`auth.routes.js`).
- **S3 / Cloudflare R2 evidence adapter & Sepolia testnet deployment** required before cloud hosting.
- **Standalone PostgreSQL RLS** is bypassed by table owner `ewaste_app`; authorization is enforced at the Express API layer.
