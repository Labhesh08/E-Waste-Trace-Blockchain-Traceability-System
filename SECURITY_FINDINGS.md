# Security Findings — E-Waste Trace

Audit date: 2026-12-30.

| ID | Severity | Finding | Location | Status / Fix |
|---|---|---|---|---|
| **SEC-01** | **P0** | Hardcoded quick-fill demo accounts (`password123`) & `stakeholder@domain.gov.in` placeholder in client bundle. | `frontend/src/pages/LoginPage.jsx` | **CLOSED** — removed & rebuilt (`0` matches in `frontend/dist/`). |
| **SEC-02** | **P1** | Standalone PostgreSQL RLS bypass (`ewaste_app` owns tables). Authorization enforced at Express API layer. | `database/migrations/003_row_level_security.sql` | **OPEN** — separate migration/runtime DB roles + `FORCE ROW LEVEL SECURITY` before multi-tenant prod. |
| **SEC-03** | **P1** | Evidence storage is local disk (`.local-storage/evidence`). | `backend/src/services/evidence.service.js` | **OPEN** — add S3/R2 adapter before cloud deployment. |
| **SEC-04** | **P2** | Inline `mock`/`fixture` branches remain in `backend/src/routes/*.js` (gated at runtime by `app.js` `503` check). | `backend/src/routes/*.js` | **OPEN** — extract to `backend/tests/fixtures/`. |
| **SEC-05** | **P2** | No forgot-password, email verification, or JWT revocation list. | `backend/src/routes/auth.routes.js` | **OPEN** — add before real public user onboarding. |
| **SEC-06** | **PASS** | Zero real secrets committed (`211` staged files scanned; legacy Hardhat key in `docs/BLOCKCHAIN_INTEGRATION.md:227` redacted). | `.gitignore`, commit `26c0036` | **PASS** |
| **SEC-07** | **PASS** | Fails closed on missing `JWT_SECRET` / `DATABASE_URL`; remote Postgres TLS validates certs; magic-byte + SHA-256 + path traversal + orphan cleanup in evidence module. | `auth.js`, `db/index.js`, `evidence.service.js`, `evidence.routes.js` | **PASS** |
| **SEC-08** | **PASS** | `/api/admin/*` strictly enforces `authenticateToken, requireRole(ROLES.ADMIN)` (`401`/`403` verified across all 5 non-admin roles), never returns `password_hash`, and prevents deactivating the last active admin (`409`). | `backend/src/routes/admin.routes.js`, `backend/tests/admin.test.js` | **PASS** |
| **SEC-09** | **PASS** | On-chain proof integrity no longer trusts DB `confirmed` flag alone; live `verifyTransactionReceipt` detects missing historical receipts and contract mismatches (`7/7` tests + live RPC parity). | `backend/src/services/blockchain.service.js`, `blockchain.routes.js`, `receipt_verification.test.js` | **PASS** |
