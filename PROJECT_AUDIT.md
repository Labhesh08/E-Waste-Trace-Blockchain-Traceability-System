# Project Audit

Audit date: 2026-12-28  
Scope: repository source, configuration templates, schema/migrations, tests, and user-facing product claims. Local `.env` files were not opened or printed.

## Repository and architecture

The workspace is a multi-package JavaScript application:

- `frontend/`: React 19, Vite, Tailwind, React Router, Axios, QR scanning, and Recharts.
- `backend/`: Node.js ES modules, Express, PostgreSQL through `pg`, bcrypt, JWT cookies, ethers v6, and QR generation.
- `blockchain/`: Solidity `EWasteTracker`, Hardhat configuration, deployment script, and contract tests.
- `database/`: a base schema, ten ordered SQL migrations, and a development seed file.
- `docs/`: setup and feature documentation, including architecture, authentication, workflows, and deployment.

No root `AGENTS.md` was found. `git status` failed with “not a git repository”; this workspace has no Git metadata and therefore no Git checkpoint or history to preserve. No Git initialization was performed because `.git` is outside the writable scope. `backend/.env` and `frontend/.env` exist and are excluded by `.gitignore`; their contents were not inspected.

## Existing functionality

Implemented source paths include customer registration/login, device/passport and pickup endpoints, collection and transport workflows, recycler operations, complaints, authority routes, public tracking, QR generation/scanning, canonical event hashing, blockchain service/anchoring paths, and role-protected React pages. PostgreSQL migrations define users, organizations/facilities, devices, pickup requests, shipments, lifecycle events, evidence-related workflow fields, material recoveries, certificates, and blockchain transaction records. Unit and HTTP-level test files exist across these areas, alongside Hardhat contract tests.

These are implemented code paths, not evidence that the full lifecycle works against PostgreSQL and a live local chain. That requires database-backed integration and end-to-end verification.

## Critical findings

### Authentication and authorization

- `backend/src/routes/auth.routes.js` exports a hardcoded account registry and derives role/name from email text. Registration, login, and profile handling contain database-absent fallback branches that issue JWTs for simulated accounts with fixed IDs.
- `backend/src/middleware/auth.js` has a built-in JWT signing fallback. This means missing configuration does not fail closed. JWT claims are trusted for role and profile without reloading account activation or organization membership from PostgreSQL on each request.
- There is route-level role enforcement, but organization membership and resource-level ownership are inconsistently established by the token alone. The full endpoint audit remains open.
- Login rate limiting and HttpOnly cookies exist. Cookie settings vary by environment; security still depends on correct origin configuration and deployment TLS.

### Persistence and business workflows

- `backend/src/routes/ewaste.routes.js`, `collection.routes.js`, `transport.routes.js`, `complaint.routes.js`, `authority.routes.js`, and `public.routes.js` contain in-memory fixtures/fallbacks. Multiple routes catch database failures and return or mutate process-local records, so service restarts lose those writes and outages can look like success.
- Authority routes include an endpoint named `simulate-external-activity` that creates simulated observations/alerts. This conflicts with the requested real platform-data-only alert policy.
- Some workflow route modules are very large and mix routing, validation, SQL, authorization, and domain transitions. No shared lifecycle state-machine module or consistently applied transaction boundary was found in the inspected paths.
- `database/seed.sql` is explicitly fictional demo data, but includes fabricated transaction hashes/block numbers and records them as confirmed. It must remain isolated from any demonstration of genuine chain proof.
- The schema includes lifecycle, shipment, material, certificate, and transaction tables plus useful constraints and indexes. It does not yet provide the requested durable transaction outbox/worker model, and schema constraints do not by themselves prove all workflow transitions are atomic or valid.
- Database TLS uses `rejectUnauthorized: false` for non-local URLs in `backend/src/db/index.js` and `migrate.js`, disabling certificate validation. This is a security defect for hosted database connections.

### Blockchain

- `backend/src/services/blockchain.service.js` includes the standard Hardhat development private key as a runtime fallback and a default local contract address. `.env.example` files also contain that known local-only signer key and default contract address. These are not production credentials, but must not be used as implicit signing configuration.
- `backend/src/services/anchoring.service.js` includes in-memory transaction fixtures, item/event lookups from mock route modules, and runtime fallback metadata. `backend/src/routes/blockchain.routes.js` exposes demo/runtime transaction stores and fixture-based event lookup.
- `blockchain/deployments/*.json` and `backend/src/config/blockchain-deployment.json` are deployment artifacts/configuration and need validation against the active RPC, chain ID, and deployed bytecode at startup.
- Hashing utilities provide deterministic/versioned canonicalization, but full verification must be checked end-to-end against actual contract proof identity, item identity, event type, and digest. The explicit live-chain test is a separate file and cannot be treated as passing without its required environment and chain.
- There is no durable outbox worker demonstrated in the inspected architecture; in-memory transaction records are not restart-safe.

### Frontend and user claims

- `frontend/src/pages/LandingPage.jsx` imports `frontend/src/data/mockData.js`, renders hardcoded asset, anchoring, material, and emissions metrics, and displays a sample completed timeline.
- The landing page claims national provenance, CPCB compliance, government environmental standards, and permanently anchored lifecycle stages. These claims are not supported by the runtime evidence inspected and should be removed or precisely qualified.
- `frontend/.env.example` enables mock data by default. Additional dashboard pages are large and require control-by-control verification; presence of a control is not proof of a working backend operation.
- The frontend has role workspaces, route protection, QR UI, reusable primitives, and a shared API client. It has no TypeScript and several dashboard views are monolithic. Existing styling is not yet a coherent, verified role-specific design system.

### Tests, documentation, and repository hygiene

- Existing backend tests commonly sign tokens with the same fallback secret and assert mock users/records. These tests demonstrate fixture behavior, not PostgreSQL persistence or real authentication.
- Hardhat unit tests exist. An opt-in `blockchain_e2e_live.test.js` exists but is not proof of a successful live transaction until executed with an isolated database and local chain.
- Documentation contains architecture and deployment claims that overstate verified capabilities (for example, compliant certification, RLS guarantees, live blockchain behavior, and production readiness). Several docs describe an architecture/schema that does not precisely match implementation.
- `blockchain/artifacts`, `blockchain/cache`, nested npm cache logs, and all three `node_modules` trees are present in the workspace inventory. `.gitignore` ignores generic `artifacts/` and `cache/` names but no Git repository exists to establish actual tracked status. Dependency manifests and lockfiles exist and should be retained.
- No large deletion or data migration was performed. Existing SQL seed data was not run.

## Retained modules and useful work

Preserve the existing React/Vite/Express/PostgreSQL/Solidity stack, migration history, role pages, QR libraries, deterministic hashing utilities, contract tests, database constraints/indexes, and real SQL branches. Refactor these incrementally instead of replacing working paths wholesale. Do not use the fictional SQL seed as proof of transactions.

## Prioritized implementation plan

1. **P0 authenticity and safety:** establish a reproducible checkpoint once Git metadata is available; remove runtime authentication fallbacks and fail closed on missing secrets/database; remove all runtime in-memory persistence fallbacks; add PostgreSQL integration fixtures/database isolation; validate real chain config and remove implicit signer/address; implement lifecycle transaction/outbox and honest proof states; add backend organization/resource authorization coverage.
2. **P1 operations:** complete the actual pickup/custody/recycling/certificate/evidence/complaint flows with persistent writes and transaction boundaries; add public-token QR behavior and privacy review; replace mock landing metrics and unsupported claims; build actual analytics and role workspaces from database queries.
3. **P2 maturity:** implement database-backed audit and alert rules, chain explorer/reconciliation, accessibility and responsive review, clean generated files after reference review, update docs, then run isolated integration and browser E2E suites.

## Verification boundary

This file records the baseline source inspection. Current test/build evidence is in `TEST_REPORT.md`. No DB content, environment secret, external service, public chain, or paid service was accessed.

## Implementation updates after the baseline audit

- JWT startup now requires a non-placeholder secret. Database-absent auth fixtures were moved under `backend/tests/fixtures` and are dynamically loaded only in `NODE_ENV=test`; runtime registration/login no longer mint synthetic accounts. Protected runtime requests reload active account and role from PostgreSQL.
- A runtime API database gate returns `503` for business requests when PostgreSQL is absent or unavailable at request entry. Health, `/api/blockchain/status`, and logout remain available. Route-level fixture branches remain in the source for existing unit tests; they still need explicit test-only guards to cover a database disconnect after the gate.
- PostgreSQL TLS now validates remote server certificates. Local database detection uses the parsed hostname.
- Blockchain service no longer supplies the default Hardhat signer or guesses a contract address/ABI. It checks the actual RPC chain ID and requires deployed bytecode at the configured address. A signer must be explicitly configured for writes. The anchoring layer no longer inserts a fabricated local contract address or claims that a retry was scheduled when no durable worker exists.
- Public proof verification now compares event ID, item ID, event type, and canonical data hash.
- Removed the fictional authority telecom observation endpoint and its hardcoded records. Authority service in-memory accessors now fail outside test mode; the test's alert record is created in the test fixture itself. Other backend route fixture branches still need a complete audit.
- Added lazy route loading for frontend pages and a loading fallback; the latest build has no oversized-chunk warning.
- Landing page sample metrics, sample completed timeline, and unsupported compliance claims were removed. Admin mock charts, sample contract status/address, mock frontend device records, and sample tracking-code quick links were removed. Dashboard proof labels now show recorded status instead of claiming every item is verified.
- Current executed build and unit-test results are documented in `TEST_REPORT.md`. They do not establish PostgreSQL integration or live-chain success.
