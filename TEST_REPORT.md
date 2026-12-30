# Test Report

Updated: 2026-12-28

## Executed checks

| Check | Command | Result | Scope and limits |
|---|---|---:|---|
| Frontend production build | `npm.cmd run build --prefix frontend` | Passed | Route-level chunks are emitted. Main app chunk: 145.54 kB (48.45 kB gzip); QR scanner chunk: 377.44 kB (110.82 kB gzip). No oversized-chunk warning. |
| Backend suite | `npm.cmd test --prefix backend` | 177 passed, 0 failed | `tests/setup.js` forces `DATABASE_URL` empty and RPC to closed local port 1 unless live E2E is explicitly opted in. The suite uses in-memory test fixtures; it does not verify PostgreSQL persistence. Includes a regression check that the simulated external activity endpoint is gone. |
| Solidity contract tests | `npm.cmd test --prefix blockchain` | 20 passed | Hardhat's in-process local test network; checks authorization, duplicate proofs, retrieval, invalid input, and pause behavior. |
| Edited backend module syntax | `node --check` for app, auth, DB, blockchain service/routes, anchoring, and public routes | Passed | Syntax only. |
| Missing JWT configuration | Explicit import check with empty `JWT_SECRET` | Passed | API auth module rejected startup with a configuration error; no secret value was printed. |

The live backend blockchain suite is now skipped unless `RUN_LIVE_BLOCKCHAIN_E2E=true`. It was skipped. No local node or real transaction was used by the checks above.

## Not verified

- PostgreSQL schema/migrations against an isolated database.
- Persistence across service restarts.
- Full lifecycle using PostgreSQL and a real local Hardhat node.
- Blockchain transaction reconciliation/outbox retry.
- Browser-based E2E or mobile/responsive behavior.
- External Sepolia deployment or verification.

No test result in this report should be read as evidence that the fixture-backed backend suite exercised persistent business workflows.

## Phase 2 - Local runtime evidence

- Frontend: `http://127.0.0.1:5188` returned HTTP 200 and served the Blockchain CP root and Vite entry module. Chrome headless rendered the real landing page to `screenshots/blockchain-cp-5188.png`.
- API: `http://127.0.0.1:5088/api/health` returned `healthy`.
- Database: `http://127.0.0.1:5088/api/health/db` returned HTTP 503 / `unconfigured`. Local PostgreSQL, `psql`, and Docker were unavailable. No existing database was contacted.
- Chain: `http://127.0.0.1:5088/api/blockchain/status` reported local network, chain ID 31337, and deployed contract bytecode.
- Contract deployment receipt was retrieved from the live local RPC: transaction `0xea0c7bc5b343ae84558810d371a64724401a4305af4cde72b5d2816824d958c8`, block 1, receipt status `0x1`, contract `0x1977cf509570732a77028a7d274a71DC08db5ae4`. This verifies the local contract deployment only; no device registration or journey proof was submitted through the API.
- The latest backend unit run passed 177/177 after changing test origins to the dedicated frontend URL. The suite remains fixture-backed. The latest frontend build and 20 Hardhat tests passed.
- Playwright is not installed. No full browser, PostgreSQL, persistence, lifecycle, or outbox integration test was executed.

## Phase 2 - Real DB recovery attempt & durable outbox (2026-12-30)

| Check | Command | Result | Scope and limits |
|---|---|---|---|
| Backend unit suite (incl. outbox) | `npm.cmd run test:unit --prefix backend` | **182 passed, 0 failed** (35 suites, 46.1s) | Includes 5 new tests in `backend/tests/outbox.test.js` covering exponential backoff, validation, idempotent enqueueing via transaction client, safe skip when DB unconfigured, and HTTP 503 fail-closed check on `POST /api/blockchain/events/:id/submit`. Fixture-backed; does not prove live PostgreSQL persistence. |
| Hardhat contract suite | `npm.cmd test --prefix blockchain` | **20 passed, 0 failed** (2s) | In-process Hardhat network (executed in Phase 1). |
| Frontend production build | `npm.cmd run build --prefix frontend` | **Passed** (3.52s) | Verified in Phase 1; no frontend files changed in Phase 2. |
| PostgreSQL 16 via winget | `winget install PostgreSQL.PostgreSQL.16` | **BLOCKED (403 Forbidden)** | `https://get.enterprisedb.com/postgresql/postgresql-16.16-4-windows-x64.exe` returned HTTP `403 Forbidden` (`0x80190193`). Temporary password file was immediately deleted. |
| PostgreSQL via WSL Ubuntu | `wsl -d Ubuntu` check | **BLOCKED (sudo password)** | Ubuntu WSL 2 is installed and healthy, but `postgres` is not installed yet and `sudo` requires interactive authentication. |
| Real DB migrations (`001`–`011`) | `migrate.js` | **BLOCKED** | Awaits PostgreSQL installation & `DATABASE_URL` configuration. |
| Full DB + live Hardhat lifecycle E2E | `test:integration` / `test:blockchain-live` | **BLOCKED** | Awaits PostgreSQL (`ewaste_dev` / `ewaste_test`). |

## Phase 3 & Phase 4 - Architecture, Evidence Storage & Full Teal/Slate Redesign (2026-12-30)

| Check | Command | Result | Scope and limits |
|---|---|---|---|
| Backend unit suite (incl. lifecycle + evidence + outbox) | `npm.cmd run test:unit --prefix backend` | **194 passed, 0 failed** (38 suites, 59.4s) | Added `lifecycle.test.js` (7 tests) and `evidence.test.js` (5 tests: magic-byte MIME detection, spoof rejection, private save/read, disk tamper detection, path traversal rejection, HTTP 503 fail-closed). Fixture-backed; does not prove live PostgreSQL persistence. |
| Frontend production build | `npm.cmd run build --prefix frontend` | **Passed** (4.04s) | Zero warnings; CSS `52.88 kB` (`9.78 kB` gzip); `index` chunk `143.32 kB` (`48.23 kB` gzip). All 24+ pages and components swept to Industrial Teal & Slate (`#087F8C` / `#164E57` / `#E4F1F2` / `#334155` / `#F1F0EB` / `#D99A25` / `#B94C45`). |
| Hardhat contract suite | `npm.cmd test --prefix blockchain` | **20 passed, 0 failed** (2s) | Executed in Phase 1; contract unchanged. |
| PostgreSQL (`ewaste_dev` / `ewaste_test`) | Windows + WSL check | **BLOCKED** | Still not installed (`Unit postgresql.service could not be found` in WSL; `winget` EDB download returned `403 Forbidden`). |
| Live DB + Hardhat E2E & browser screenshots | `test:integration` / Playwright | **BLOCKED** | Awaits PostgreSQL and Playwright installation. |

## Phase 5A - Real PostgreSQL, Migrations 001–012, Evidence & Live Hardhat 8588 (2026-12-30)

| Check | Command / Evidence | Result | Scope |
|---|---|---|---|
| WSL PostgreSQL connectivity | `/api/health/db` against `ewaste_dev` | **HTTP 200 `healthy`** (`latency_ms: 63`) | Verified live from Windows Node.js to WSL PostgreSQL `127.0.0.1:5432` with dedicated `ewaste_app` role. |
| Migrations `001`–`012` (`ewaste_dev`) | `npm.cmd run migrate --prefix backend` | **PASSED (12/12)** | Fixed `003_row_level_security.sql` to create an `auth.uid()` compatibility shim on standalone PostgreSQL (Supabase native `auth.uid()` preserved). |
| Fresh reproducibility (`ewaste_test`) | `npm.cmd run migrate --prefix backend` | **PASSED (12/12)** | Applied from scratch cleanly on isolated `ewaste_test`. |
| Live DB + Evidence + Outbox + Hardhat `8588` | `npm.cmd run test:integration --prefix backend` | **2 passed, 0 failed, 0 skipped** (`7.26s`) | Verified real registration, duplicate `409`, privilege-escalation `403`, login, `/api/auth/me` DB reload, device persistence, cross-user `403` isolation, zero-PII public tracking, transactional `blockchain_outbox` enqueue, idempotency, stale-lock recovery, evidence upload/download/`403`/disk tamper `409`, and genuine Hardhat `8588` receipt (`0x1d23f1c3b7cb4875b56d1a477031e7006165b7cbe0dd17f805af69f851f11a87`, block `4`). |
| Backend unit suite (post-migration-003 fix) | `npm.cmd run test:unit --prefix backend` | **194 passed, 0 failed** (38 suites, `54.0s`) | Includes `schema_rules.test.js`, `outbox.test.js`, `lifecycle.test.js`, and `evidence.test.js`. |
| Hardhat contract suite | `npm.cmd test --prefix blockchain` | **20 passed, 0 failed** | Executed in Phase 1; contract unchanged. |
| Frontend production build | `npm.cmd run build --prefix frontend` | **Passed** (`4.04s`) | Zero warnings; unchanged in Phase 5A. |
| Browser E2E screenshots | Playwright | **Not run** | Ready to install/run in next phase if desired. |

## Phase 5B - Full 6-Role Live Lifecycle & Real Bug Fixes (2026-12-30)

| Check | Result | Evidence |
|---|---|---|
| Migrations `001`–`013` (`ewaste_dev` & `ewaste_test`) | **PASSED (13/13)** | Added `013_user_organization_links.sql` (`users.collection_center_id`, `users.recycler_id`) fixing a crash in `resolveCallerRecyclerId`. |
| Full 6-role HTTP lifecycle (`test:integration`) | **2 passed, 0 failed, 0 skipped** (`7.38s`) | Executed Consumer register/login/device/pickup → Admin assign → Collector confirm (dup `409`) & hub receipt → Shipment create/dispatch/deliver → Recycler intake → Invalid dismantle `400` → Inspect & dismantle → Mass-balance exceed `400` → Valid recovery (`900g <= 1500g`) → Completion certificate (dup `409`, cross-user `403`) → Public zero-PII QR passport → Evidence upload/download/`403`/tamper `409` → Outbox idempotency/crash recovery → **Live Hardhat `8588` confirmations**. |
| Genuine live Hardhat `8588` receipts | **PASSED (3 confirmed event txs)** | Blocks `4`, `5`, `6`: `0x64e7d1d41c3323937e3dfbade21de89d441fc52d1ea797a8df3cbd26f64555e5`, `0x42e2446d61686ccd41c7b9884a79deb64c7c17dc159ded86390c4f419792cf1c`, `0x4d9015d2d87a6d361d8e49121049686e2ce8e612515c6a8788ffb4a4d1084290`. |
| Demo account provisioning CLI | **Implemented** | `backend/scripts/provision-demo-accounts.js` (env/random password, refuses production). |
| Real bugs caught & fixed | **Fixed (15 total)** | 10 `FOR UPDATE` outer-join crashes across `collection`, `transport`, `recycler`; missing `users.recycler_id`/`collection_center_id` (`013`); missing mass-balance validation in `recover-materials`; `purity_percentage` SQL errors in `public.routes.js`; `rc.issued_at` SQL error in `public.routes.js`; fake `'confirmed'` default on missing `blockchain_status` in `public.routes.js`. |

## Phase 5C & 5C.1 - Real Playwright Populated 6-Role Browser Audit (2026-12-30)

| Check | Result | Evidence |
|---|---|---|
| Deterministic demo credential provisioning | **PASSED** | `backend/scripts/provision-demo-accounts.js` now persists `.local-run/demo-password.txt` (gitignored, never printed) and syncs `password_hash` on `ON CONFLICT`. |
| Populated Playwright audit (`15/15` captures) | **PASSED** | All 6 role workspaces (`consumer`, `collector`, `transporter`, `recycler`, `authority`, `admin`) at `1440×900` & `390×844` + public zero-PII & authenticated device passports rendered with **0 console errors, 0 failed requests, and 0 horizontal overflow** (`screenshots/phase5c1/`). |
| Live SQL bugs caught by browser audit & fixed | **Fixed (2)** | `recycler.routes.js` (`u.phone_number` → `u.phone`) and `authority.routes.js` (reserved keyword alias `do` → `obs`). |
| Live blockchain proofs displayed in Admin UI | **Verified (8 confirmed)** | Real Hardhat `8588` blocks `#2`–`#9` rendered live in `admin-desktop.png` for `EW-2026-LAP-7798` and `EW-2026-PHN-8110`. |
| PostgreSQL version verified | **`18.7`** | `PostgreSQL 18.7 (Ubuntu 18.7-0ubuntu0.26.04.1)` on WSL 2. |

## Phase 5D - Final Corrections, Secret Scan & Release Gate (2026-12-30)

| Check | Result | Scope |
|---|---|---|
| CPCB/regulatory label cleanup | **Fixed** | Replaced legacy `"CPCB Compliance Officer"` (`ItemDetailsPage.jsx`), `"Facility Circular Compliance Officer"` (`LifecycleTimeline.jsx`), and `"certified under CPCB E-Waste (Management) Rules"` (`recycler.routes.js`). |
| Distinct collector & transporter nav | **Fixed** | Added dedicated `Collection Hub` and `Transit Logistics` sidebar groups in `DashboardLayout.jsx`. |
| Complaint payload alignment | **Fixed** | Updated `scripts/browser-audit.mjs` to match required `{ title, category, description }` schema in `complaint.routes.js`. |
| `.gitignore` & secret scan | **PASSED (0 leaked secrets)** | Added `.local-storage/`, `*.key`, `demo-password.txt` to `.gitignore`. Scan across `backend/src`, `frontend/src`, `blockchain/`, `scripts/`, and `database/migrations/` found zero hardcoded secrets. |
| Frontend production build | **Passed** (`3.61s`) | Zero warnings; CSS `52.78 kB` (`9.76 kB` gzip). |
| README.md updated | **Completed** | Recruiter-ready documentation with screenshots, architecture diagram, `PostgreSQL 18.7`, verified test counts, trust boundaries, and deployment architecture. |