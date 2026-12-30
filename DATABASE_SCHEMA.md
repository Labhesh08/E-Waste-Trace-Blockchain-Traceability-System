# Database schema

Updated: 2026-12-28

## Source of truth

The ordered migration files under `database/migrations/` are the intended schema history. The migration runner records applied files and checksums. This document summarizes table groups found in those migration files; it does not claim that the migrations have been run against the user's database or that every query is compatible with every historical schema state.

## Table groups

| Area | Tables |
|---|---|
| Accounts and facilities | `users`, `collection_centers`, `recyclers` |
| Device and lifecycle | `ewaste_items`, `journey_events`, `ownership_history`, `device_specifications` |
| Pickup and logistics | `pickup_requests`, `shipments` |
| Recycler operations | `recycling_inspections`, `dismantling_records`, `material_recoveries`, `recycling_certificates` |
| Chain records | `blockchain_transactions` |
| Authority workflows | `suspicious_alerts`, `investigation_cases`, `device_observations`, `investigator_audit_logs` |
| Complaints | `complaints`, `complaint_evidence` |
| Migration tracking | `schema_migrations` |

The migrations also define indexes, constraints, and RLS policies. A policy being present in SQL does not prove that all application connections run with the intended database role or that application authorization is complete.

## Relationship overview

```mermaid
erDiagram
  USERS ||--o{ EWASTE_ITEMS : registers
  EWASTE_ITEMS ||--o{ PICKUP_REQUESTS : requests
  EWASTE_ITEMS ||--o{ JOURNEY_EVENTS : records
  EWASTE_ITEMS ||--o{ SHIPMENTS : moves
  EWASTE_ITEMS ||--o{ RECYCLING_INSPECTIONS : inspects
  EWASTE_ITEMS ||--o{ DISMANTLING_RECORDS : dismantles
  EWASTE_ITEMS ||--o{ MATERIAL_RECOVERIES : recovers
  EWASTE_ITEMS ||--o| RECYCLING_CERTIFICATES : certifies
  EWASTE_ITEMS ||--o{ BLOCKCHAIN_TRANSACTIONS : anchors
  EWASTE_ITEMS ||--o{ COMPLAINTS : concerns
  USERS ||--o{ PICKUP_REQUESTS : requests_or_handles
  USERS ||--o{ INVESTIGATOR_AUDIT_LOGS : performs
```

This is a conceptual view of the migration model. Check the individual migration constraints for exact nullability, cardinality, and deletion behavior.

## Migration sequence

1. `001_initial_schema.sql`: core account, facility, device, journey, pickup, recovery, certificate, and blockchain tables.
2. `002_indexes_and_constraints.sql`: lookup indexes and integrity constraints.
3. `003_row_level_security.sql`: RLS policies.
4. `004_customer_workflow_adjustments.sql`: customer workflow and lookup changes.
5. `005_collection_and_transport.sql`: shipment and transport schema.
6. `006_recycler_workflow.sql`: inspection and dismantling schema.
7. `007_public_tracking_tokens.sql`: public tracking token support.
8. `008_device_registry_and_investigations.sql`: identifier, alert, case, observation, and investigator audit tables.
9. `009_consumer_centric_platform_and_complaints.sql`: complaint and supporting consumer records.
10. `010_blockchain_enhancements.sql`: blockchain-related schema refinements.

## Operational caveats

- The current test preloader empties `DATABASE_URL` for the normal backend suite. Tests therefore do not prove SQL persistence or migration correctness against PostgreSQL.
- A durable transaction outbox/job table and worker are not implemented as a verified flow.
- Transaction boundaries and lifecycle transition constraints need a systematic audit; table presence is not proof of atomic business operations.
- Do not run migrations against an existing database without a verified backup and an isolated target.
- `database/seed.sql` contains fictional records and fabricated chain metadata. Do not use it to demonstrate real persisted or on-chain activity.
