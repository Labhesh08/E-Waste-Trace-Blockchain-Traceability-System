> **Legacy note (2026-12-28):** This document was written against an earlier project state and may overstate implemented behavior. Use the current [README](../README.md), [project audit](../PROJECT_AUDIT.md), [implementation progress](../IMPLEMENTATION_PROGRESS.md), and the current root-level architecture/security/API notes as the source of truth.

# Database Architecture (PostgreSQL / Supabase)

This directory contains the database migration scripts, schema definitions, and fictional development seed data for the **E-Waste Journey Tracker** platform.

## Overview
The platform uses PostgreSQL (hosted on Supabase) via the native `pg` database driver (strictly without an ORM).

### The 9 Core Tables
1. **`users`**: UUID primary key, normalized lowercase email, password hash, role check (`customer`, `collector`, `transporter`, `recycler`, `admin`), active status, timestamps.
2. **`collection_centers`**: Regional aggregation hubs with physical addresses, contact details JSONB, and operating flags.
3. **`recyclers`**: Authorized recycling facilities with CPCB license references, verification statuses, and address details.
4. **`ewaste_items`**: Registered laptops and mobile phones identified by unique, human-readable waste codes (e.g. `EW-2025-LAP-0891`), brand, model, condition, integer gram weights, and protected serial numbers.
5. **`pickup_requests`**: Doorstep collection schedules, operational logistics details, customer links, and assigned collectors.
6. **`journey_events`**: Append-only cryptographic audit trail recording custody state transitions with SHA-256 data hashes and blockchain tx hashes.
7. **`material_recoveries`**: Granular yields of recovered materials (copper, gold, cobalt, aluminum, plastics, steel) quantified in integer grams.
8. **`recycling_certificates`**: Official circularity certificates with unique certificate numbers and verification hashes (1 active certificate per physical asset).
9. **`blockchain_transactions`**: Asynchronous transaction submission queue and audit records linking journey events to smart contracts.

---

## Directory Structure

```text
database/
├── migrations/
│   ├── 001_initial_schema.sql         # Base tables, triggers, and constraints
│   ├── 002_indexes_and_constraints.sql# Search/queue indexes & uniqueness rules
│   └── 003_row_level_security.sql     # Supabase RLS policies for defense-in-depth
├── schema.sql                         # Consolidated single-file schema
├── seed.sql                           # Fictional development & staging demo data
└── README.md                          # Database overview
```

---

## Migration Runner Commands

Migrations are managed via the Node.js runner located in `backend/src/db/migrate.js`:

```bash
# In backend/
npm run migrate:dry    # Inspect pending migrations without applying
npm run migrate        # Execute unapplied migrations within transactions
npm run migrate:seed   # Apply development seed data (fictional items)
```

For full setup instructions, see:
- [`docs/DATABASE_SCHEMA.md`](file:///c:/Users/labhe/OneDrive/Desktop/Blockchain%20Cp/docs/DATABASE_SCHEMA.md)
- [`docs/SETUP_DATABASE.md`](file:///c:/Users/labhe/OneDrive/Desktop/Blockchain%20Cp/docs/SETUP_DATABASE.md)
