# Architecture

Updated: 2026-12-28

This describes the repository as it currently exists. It separates code that is present from behavior that has been proven against real infrastructure.

## Runtime shape

```mermaid
flowchart LR
  U[Browser] --> F[React and Vite]
  F -->|HTTP / JSON| A[Express API]
  A --> D[(PostgreSQL)]
  A -->|ethers.js RPC| C[EWasteTracker contract]
  A -. incomplete .-> O[Durable outbox and worker]
  A -. incomplete .-> E[Protected evidence storage]
```

- **Frontend:** React, Vite, React Router, Tailwind, Axios, forms, QR generation and scanning.
- **Backend:** Node.js ES modules, Express, PostgreSQL via `pg`, bcrypt, JWT, ethers.js.
- **Contract:** Solidity `EWasteTracker`, built and tested with Hardhat.
- **Database:** ordered SQL migrations in `database/migrations/`.

The backend is organized by route module and shared services. Many route modules still mix validation, authorization, SQL, response shaping, and fixture fallback logic. Dedicated repositories, controllers, and a complete lifecycle domain layer are not yet present.

## Request flow

1. Express applies security headers, CORS/origin checks, body limits, and cookie parsing.
2. A normal API request checks PostgreSQL availability. If the URL is absent or a `SELECT 1` fails at request entry, the API returns `503`.
3. Protected routes verify the JWT. In normal runtime, the middleware reloads the active user and current role from PostgreSQL.
4. Route modules execute SQL and return API responses. Several route modules still contain in-memory fixture branches used by the fixture-backed test suite. A complete audit of behavior after a database disconnect that occurs after the request-entry check is still required.

Health endpoints are useful diagnostics. A healthy HTTP process alone does not show that PostgreSQL or the chain is available.

## Data and trust boundaries

PostgreSQL is the intended authoritative store for personal and operational records. The contract can retain item/event identifiers and cryptographic digests. The blockchain is an integrity witness for submitted data; it cannot prove that a physical-world action happened.

Canonical event hashing is versioned and deterministic. The public verification path compares an event's item, type, and digest with the contract proof when both are available. Blockchain submission is currently initiated from request/service paths. A durable outbox, worker, confirmation reconciliation, and restart-safe retry process remain incomplete.

## Main API modules

| Prefix | Responsibility |
|---|---|
| `/api/auth` | Registration, login, logout, and current session |
| `/api/ewaste` | Device records, public tracking, QR, and verification |
| `/api/pickup-requests` | Pickup request views |
| `/api/collection` | Collection assignments and milestones |
| `/api/transport` | Shipments and transport milestones |
| `/api/recycler` | Inspection, dismantling, recovery, and certificate routes |
| `/api/authority` | Alerts, investigations, and audit endpoints |
| `/api/complaints` | Complaint workflow |
| `/api/blockchain` | Chain status and event proof operations |
| `/api/public` | Public tracking and certificate lookup |

Routes existing in source do not by themselves prove a complete persistent workflow. See [API.md](API.md) and [IMPLEMENTATION_PROGRESS.md](IMPLEMENTATION_PROGRESS.md).

## Verified and unverified boundaries

Verified in the current local checks: frontend production build, fixture-backed backend tests, and contract unit tests. Not verified: live PostgreSQL workflows, database migrations against an isolated database, browser-driven end-to-end use, an actual local RPC deployment through the backend, transaction retry/reconciliation, and restart durability.

## Current engineering priorities

1. Remove all runtime fixture paths and finish resource/organization authorization.
2. Make lifecycle transitions transactional and persist every accepted event.
3. Add a database-backed anchoring outbox, worker, confirmation handling, and reconciliation.
4. Verify the lifecycle and UI against an isolated PostgreSQL instance and a disposable local chain.
5. Complete evidence storage, certificate output/revocation, analytics, accessibility, and responsive review.
