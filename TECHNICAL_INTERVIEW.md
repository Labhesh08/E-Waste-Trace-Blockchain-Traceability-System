# Technical interview notes

Updated: 2026-12-28

## Accurate project summary

Blockchain CP is a React/Express e-waste traceability application with a PostgreSQL schema, role-specific routes and pages, and an `EWasteTracker` Solidity contract. The current rebuild has hardened some configuration and verification paths and removed selected mock UI data. The system is still incomplete as a persistent end-to-end product.

## Architecture questions

### Why use PostgreSQL if there is a blockchain?

The database stores operational records, private data, workflow queries, and evidence metadata. Putting this information on a public chain would create privacy and cost problems. The chain is used as an integrity witness for selected event digests.

### What does an on-chain proof establish?

It establishes that a digest and identifiers were recorded in a transaction on the configured network. Verification recomputes the canonical event digest and compares the proof identity and data hash. It does not prove that the physical event occurred or that the submitted source data was truthful.

### How are transaction failures handled?

The current service no longer fabricates successful transaction metadata and checks chain configuration before use. A durable outbox, worker, confirmation reconciliation, and restart-safe retry flow are still incomplete, so the end-to-end failure-recovery design is not yet demonstrated.

### How is authentication handled?

A configured strong JWT secret is required. Normal runtime requests reload the active account and role from PostgreSQL. Tests opt into isolated fixture behavior. A complete organization and resource authorization audit remains open.

### How are duplicates and tampering addressed?

The contract rejects duplicate proof IDs and the backend hashes a versioned canonical payload. Backend rules include duplicate identifier and hash-integrity checks. The persistence and full lifecycle boundaries for all rule-generated alerts still need integration verification.

## Engineering evidence and limits

- Frontend production build: passed with page-level code splitting; main app chunk is 145.54 kB (48.45 kB gzip), with the QR scanner loaded separately.
- Backend tests: 177 passed using fixtures with database disabled; not PostgreSQL integration evidence.
- Contract tests: 20 passed on Hardhat's in-process network.
- Live-chain, browser, migration, and restart tests: not run.
- No production deployment or official regulatory integration is claimed.

## Readiness

This project can be presented as an in-progress engineering rebuild with clear design trade-offs and evidence boundaries. It is not ready to claim a verified live supply-chain workflow, production security, or a completed hackathon demo.
