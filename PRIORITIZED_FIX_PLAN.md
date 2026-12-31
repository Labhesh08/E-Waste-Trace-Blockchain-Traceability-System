# Prioritized Fix Plan — E-Waste Trace

Updated: 2026-12-30.

## Completed & Verified (Local Release Gate)

1. ~~**Remove hardcoded credentials from `LoginPage.jsx` (`SEC-01`)**~~ — **DONE & VERIFIED** (`0` matches in `frontend/dist/`).
2. ~~**Fix `START-BLOCKCHAIN-CP.ps1` PID detection & WSL PostgreSQL keepalive**~~ — **DONE & VERIFIED** across 2 cycles.
3. ~~**Flatten `LandingPage.jsx` colour banding**~~ — **DONE & PRESERVED** (continuous `#F1F0EB` canvas, `#164E57` hero/footer, 3 interactive animations).
4. ~~**Wire frontend Evidence Upload & Authorized Download UI (`EvidencePanel.jsx`)**~~ — **DONE & VERIFIED** in live Chromium (`scripts/acceptance-live.mjs` `15/15 PASS`).
5. ~~**Re-verify live Authority complaint workflow**~~ — **DONE & VERIFIED** (`submit → request evidence → respond → resolve → consumer sees RESOLVED`).
6. ~~**Implement live on-chain receipt verification (`verifyTransactionReceipt`)**~~ — **DONE & VERIFIED** (`7/7` unit tests + live parity `2` verified / `14` historical missing).
7. ~~**Implement Admin User & Organization Management (`/api/admin` + `AdminDashboard.jsx` tabs)**~~ — **DONE & VERIFIED** (`7/7` RBAC tests + live `0` password hashes exposed + last-admin `409`).

## Remaining Before Public Cloud Deployment

### P1 — Cloud Hosting Prerequisites
1. **S3 / Cloudflare R2 evidence adapter** — replace local disk storage before deploying on ephemeral containers.
2. **Sepolia testnet contract deployment** — note that migrating to Sepolia will not recover the `14` missing historical local Hardhat receipts.
3. **Least-privilege DB runtime role (`SEC-02`)** — separate migration/runtime PostgreSQL roles + `FORCE ROW LEVEL SECURITY`.

### P2 — Public Onboarding & Hardening
4. **Forgot-password, email verification & JWT revocation (`SEC-05`)** — secure single-use hashed tokens + configured SMTP/email provider.
5. **Extract remaining route-level mock fixtures (`SEC-04`)** into `backend/tests/fixtures/`.
6. **Remote GitHub publication & animated README** — deferred until release freeze is lifted.
