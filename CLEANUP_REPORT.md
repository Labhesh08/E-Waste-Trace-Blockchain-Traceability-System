# Cleanup Report

Updated: 2026-12-28

## Completed

- Removed the frontend `mockData.js` business fixtures after replacing the landing page sample and moving lifecycle labels into `frontend/src/constants/lifecycleStages.js`.
- Removed mock admin charts and their only direct use of Recharts.
- Removed the unused `recharts` dependency from `frontend/package.json` and its lockfile using npm's package-lock-only operation.
- Removed fabricated contract addresses, sample tracking codes, and fixed network claims from the edited landing, tracking, verification, overview, device registry, custody, item details, login, and admin views.
- Updated `.env.example` files to leave JWT and blockchain write credentials blank and disable the frontend mock-data flag.
- Removed the authority endpoint that generated fabricated telecom observations, plus preloaded mock alerts/cases/observations. Its in-memory test adapter is empty by default and throws if used outside `NODE_ENV=test`.
- Replaced the root README's unsupported compliance, permanence, and real-time claims with a current implementation status and setup boundaries. Added current architecture, schema, blockchain, security, API, demo, and interview notes at the repository root.
- Converted page modules to lazy route imports with an accessible loading state. The latest build now emits a 145.54 kB main app chunk and a separate 377.44 kB QR scanner chunk, with no oversized-chunk warning.

## Retained

- `node_modules`, Hardhat artifacts/cache, npm cache files, deployment metadata, migrations, SQL seed file, lockfiles, contract artifacts, and existing docs were not deleted. Their references, reproducibility, and repository tracking state need a broader cleanup pass.
- `database/seed.sql` remains present but was not run. It contains fictional records and fabricated transaction metadata.
- Backend test-only fixtures remain under `backend/tests`; several backend route modules still contain fallback code that is blocked during normal request entry by the PostgreSQL gate but should be moved behind explicit test adapters.

## Git state

The workspace is not a Git repository, so tracked/untracked status and a Git checkpoint could not be established. No Git metadata was created or changed.
