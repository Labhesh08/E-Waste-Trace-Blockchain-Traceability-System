# Security Notes — E-Waste Trace

Updated: 2026-12-31.

This document summarizes implemented controls and open gaps prior to any public cloud deployment. It is **not** a production security certification.

## Controls Implemented & Verified

- **Clean authentication UI (`SEC-01` CLOSED):** Zero hardcoded credentials or government-domain placeholders in `LoginPage.jsx` or `frontend/dist/`. Local demo accounts use a generated password stored solely in gitignored `.local-run/demo-password.txt`.
- **Fail-closed startup:** Refuses startup when `JWT_SECRET` is missing, shorter than 32 characters, or a placeholder. Ordinary business routes return HTTP `503` when PostgreSQL is unavailable outside `NODE_ENV=test`.
- **Server-side RBAC & isolation:** HttpOnly JWT cookie authentication with active DB user/role reload on protected requests. `/api/admin/*` enforces admin-only access (`401`/`403` tested across all 5 non-admin roles), never exposes `password_hash`, and prevents deactivating the last active administrator (`409`).
- **Role routing & privilege escalation prevention:** Public registration creates `customer` accounts only (`role: 'admin'` returns `403`). Cross-role unauthorized API mutations return `403`.
- **Protected off-chain evidence:** Magic-byte MIME verification, 10 MB limit, path-traversal protection, orphan-file cleanup on DB write failure, SHA-256 hash persistence, authorized download checks, and live `409` tamper detection.
- **Zero-PII public tracking:** Explicit server-side field allowlist plus redaction of residential doorstep pickup addresses and collector names from `journey_events` in `public.routes.js` (verified `piiLeaked=false` in Playwright).
- **Honest blockchain receipt verification:** Checks actual RPC receipts, chain ID, contract bytecode/address match, and flags missing historical local receipts instead of trusting DB flags alone.
- **Security middleware & DB safety:** Helmet headers, CORS/origin checks (CSRF defense), rate limiting on public/auth routes, parameterized SQL queries, and TLS certificate validation on remote PostgreSQL hosts.
- **Repository secret scan (2026-12-31):** Zero private keys, API keys, JWTs, or Hardhat test keys across `174` tracked text files. Legacy `password123` doc example remains only as a unit-test fixture (`backend/tests/auth.test.js`) and legacy guide (`docs/AUTHENTICATION.md`).

## Open Gaps (Before Public Cloud Deployment)

- **`SEC-02` (P1):** Standalone PostgreSQL table owner `ewaste_app` bypasses RLS by default; authorization is enforced at the Express API layer. Separate migration/runtime roles + `FORCE ROW LEVEL SECURITY` are needed for multi-tenant production.
- **`SEC-03` (P1):** Evidence files are stored on local disk (`.local-storage/evidence`). Add an S3 / Cloudflare R2 private bucket adapter before deploying on ephemeral containers.
- **`SEC-04` (P2):** Inline test fixture branches remain inside several route modules (runtime-gated by the `503` DB check outside `NODE_ENV=test`).
- **`SEC-05` (P2):** No forgot-password flow, email verification, or JWT revocation list yet.
- **No external penetration test** has been conducted.
