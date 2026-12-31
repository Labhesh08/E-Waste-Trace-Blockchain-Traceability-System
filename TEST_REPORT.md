# Test Report — E-Waste Trace

Updated: 2026-12-31.

All results below reflect **freshly executed local runs** on **PostgreSQL 18.7 (WSL 2 Ubuntu)**, **local Hardhat RPC `127.0.0.1:8588` (`chainId: 31337`)**, **Express `127.0.0.1:5088`**, and **Vite `127.0.0.1:5188`**. Public cloud / Sepolia testnet tests have **not** been executed because neither is configured yet.

## Latest Executed Verification Matrix

| Check | Command | Result | Scope & Notes |
|---|---|---|---|
| **Backend unit suite** | `npm.cmd run test:unit --prefix backend` | **208 passed, 0 failed** (40 suites, `55.4s`) | Includes `receipt_verification.test.js` (`7/7`), `admin.test.js` (`7/7`), `evidence.test.js`, `lifecycle.test.js`, `outbox.test.js`. Fixture-backed; does not replace live DB tests. |
| **Solidity contract suite** | `npm.cmd test --prefix blockchain` | **20 passed, 0 failed** (`1s`) | Authorization, duplicate proof rejection, retrieval, invalid hash checks, pause/unpause. |
| **Frontend production build** | `npm.cmd run build --prefix frontend` | **Passed** (`1.70s`, zero warnings) | All role dashboards, `CertificateView`, `EvidencePanel`, and `LandingPage` animations cleanly code-split. |
| **Live PostgreSQL integration (`ewaste_test`)** | `npm.cmd run test:integration --prefix backend` | **2 passed, 0 failed** (`7.4s`) | Verifies all 13 migrations (`001`–`013`), full 6-role lifecycle, exceptions, mass-balance limits, evidence tamper `409`, and durable outbox logic. Logs `BLOCKCHAIN_SIGNER_NOT_CONFIGURED` notice unless `BLOCKCHAIN_PRIVATE_KEY` is passed to `integration` mode. |
| **Live acceptance suite** | `node scripts/acceptance-live.mjs` | **15 / 15 passed** | Fresh consumer reg (`201`), dup (`409`), invalid creds (`401`), priv-esc (`403`), full authority complaint lifecycle, Chromium `EvidencePanel` upload/SHA-256/reload/download (`200`). |
| **Phase 2 honesty, passport & PDF verification** | `node scripts/verify-phase2.mjs` | **13 / 13 passed** | Valid & invalid public token, zero-PII verified (`piiLeaked=false` post-redaction), zero `401` console errors, tablet/mobile zero overflow, real `%PDF-` vector export (`136,777` bytes), Recycler/Authority honesty, Admin CRUD reload persistence & last-admin `409`. |
| **Phase 3 responsive & hero suite** | `node scripts/verify-phase3.mjs` | **18 / 18 viewport checks passed** | `1440`, `1280`, `1024`, `768`, `390`, `360` across Landing, Consumer, Collector (`0` overflow, `0` console errors, above-the-fold `1280px` check, readable Collector search input). |
| **Phase 4 6-role login, RBAC & mobile suite** | `node scripts/verify-phase4.mjs` | **11 / 11 functional, 36 / 36 viewport checks passed** | All 6 login redirects verified (`consumer`, `collector`, `transporter`, `recycler`, `authority`, `admin`), cross-role API `403` checks, unified 9-stage `ItemDetailsPage`, zero CPCB/R2 claims, zero overflow. *(One expected `409` console message logged during the intentional last-active-admin negative test.)* |

## Historical Local Blockchain Receipt Behavior

Ephemeral local Hardhat restarts wipe previous block history. Live verification (`verifyTransactionReceipt`) accurately reports missing historical receipts as `historical_receipt_missing` rather than falsely claiming confirmation. A fresh end-to-end device created during a single active node session receives live `verified_on_chain` receipts on all anchored events.

## Not Yet Verified (Requires External Infrastructure)

- Ethereum Sepolia testnet deployment and public block-explorer confirmation.
- S3 / Cloudflare R2 durable evidence storage adapter.
- Multi-tenant database-enforced RLS with least-privilege runtime DB role.
- Production email delivery for password recovery and email verification.
- Independent third-party penetration testing.
