> **Legacy note (2026-12-28):** This document was written against an earlier project state and may overstate implemented behavior. Use the current [README](../README.md), [project audit](../PROJECT_AUDIT.md), [implementation progress](../IMPLEMENTATION_PROGRESS.md), and the current root-level architecture/security/API notes as the source of truth.

# Relational Database Schema Specification

## Project: E-Waste Journey Tracker
**Database Engine**: PostgreSQL 14+ (Hosted on Supabase)  
**Connectivity Driver**: `pg` (Node.js PostgreSQL Client, No ORM)  
**Schema Status**: Step 2 Complete

---

## 1. Entity Relationship Diagram (ERD)

```mermaid
erDiagram
    USERS ||--o{ EWASTE_ITEMS : owns
    USERS ||--o{ PICKUP_REQUESTS : requests
    USERS ||--o{ PICKUP_REQUESTS : assigned_as_collector
    USERS ||--o{ JOURNEY_EVENTS : executes
    USERS ||--o{ MATERIAL_RECOVERIES : records
    COLLECTION_CENTERS ||--o{ PICKUP_REQUESTS : manages
    COLLECTION_CENTERS ||--o{ JOURNEY_EVENTS : logs_from
    RECYCLERS ||--o{ JOURNEY_EVENTS : processes_at
    RECYCLERS ||--o{ MATERIAL_RECOVERIES : yields_at
    RECYCLERS ||--o{ RECYCLING_CERTIFICATES : issues
    EWASTE_ITEMS ||--o{ PICKUP_REQUESTS : triggers
    EWASTE_ITEMS ||--o{ JOURNEY_EVENTS : records_custody
    EWASTE_ITEMS ||--o{ MATERIAL_RECOVERIES : yields
    EWASTE_ITEMS ||--o| RECYCLING_CERTIFICATES : certified_by
    JOURNEY_EVENTS ||--o{ BLOCKCHAIN_TRANSACTIONS : anchored_by

    USERS {
        uuid id PK
        varchar full_name
        varchar email UK
        varchar password_hash
        varchar role "customer | collector | transporter | recycler | admin"
        varchar phone
        varchar city
        boolean is_active
        timestamptz created_at
        timestamptz updated_at
    }

    COLLECTION_CENTERS {
        uuid id PK
        varchar name
        text address
        varchar city
        varchar state
        varchar postal_code
        jsonb contact_details
        boolean is_active
        timestamptz created_at
        timestamptz updated_at
    }

    RECYCLERS {
        uuid id PK
        varchar organization_name
        varchar registration_or_license_reference UK
        text address
        jsonb contact_details
        varchar verification_status "pending | verified | suspended | revoked"
        boolean is_active
        timestamptz created_at
        timestamptz updated_at
    }

    EWASTE_ITEMS {
        uuid id PK
        varchar waste_code UK "e.g. EW-2025-LAP-0891"
        uuid owner_id FK
        varchar device_type "laptop | mobile_phone"
        varchar brand
        varchar model
        varchar serial_number "Protected privacy attribute"
        integer approximate_weight_grams "Positive integer"
        text condition
        text description
        varchar current_status "registered ... recycled"
        timestamptz created_at
        timestamptz updated_at
    }

    PICKUP_REQUESTS {
        uuid id PK
        uuid ewaste_item_id FK
        uuid customer_id FK
        uuid collection_center_id FK
        uuid assigned_collector_id FK
        date requested_pickup_date
        text pickup_address
        jsonb operational_details "Protected phone/instructions"
        varchar status "requested | assigned | scheduled | collected | cancelled | rejected"
        text notes
        timestamptz created_at
        timestamptz updated_at
    }

    JOURNEY_EVENTS {
        uuid id PK
        uuid ewaste_item_id FK
        varchar event_type
        varchar previous_status
        varchar new_status
        uuid actor_id FK
        uuid collection_center_id FK
        uuid recycler_id FK
        text location_description
        text event_description
        varchar evidence_reference
        varchar data_hash "SHA-256 payload digest"
        varchar blockchain_transaction_hash
        varchar blockchain_network
        varchar blockchain_status "not_submitted | pending | confirmed | failed"
        timestamptz occurred_at
        timestamptz created_at
    }

    MATERIAL_RECOVERIES {
        uuid id PK
        uuid ewaste_item_id FK
        uuid recycler_id FK
        varchar material_type "copper | gold | cobalt | aluminum | plastics..."
        integer quantity_grams "Positive integer"
        uuid recorded_by FK
        timestamptz created_at
        timestamptz updated_at
    }

    RECYCLING_CERTIFICATES {
        uuid id PK
        uuid ewaste_item_id FK,UK "One active certificate per item"
        uuid recycler_id FK
        varchar certificate_number UK
        date completion_date
        integer total_processed_weight_grams
        text certificate_file_reference
        varchar verification_hash "SHA-256"
        timestamptz created_at
    }

    BLOCKCHAIN_TRANSACTIONS {
        uuid id PK
        uuid journey_event_id FK
        varchar network_name
        bigint chain_id
        varchar contract_address
        varchar transaction_hash
        varchar transaction_status "pending | submitted | confirmed | failed"
        bigint block_number
        integer retry_count
        text last_error
        timestamptz created_at
        timestamptz updated_at
    }
```

---

## 2. Table Specifications & Columns

### 2.1. `users`
Represents all system actors across the 5 operational roles.
- `id` (`UUID PRIMARY KEY DEFAULT gen_random_uuid()`): Unique user identifier.
- `full_name` (`VARCHAR(255) NOT NULL`): Legal name or contact person.
- `email` (`VARCHAR(255) UNIQUE NOT NULL`): Normalized lowercase email address.
- `password_hash` (`VARCHAR(255)`): Nullable only if explicitly integrating third-party OAuth providers later. Plaintext passwords are never stored.
- `role` (`VARCHAR(50) NOT NULL`): Checked against `('customer', 'collector', 'transporter', 'recycler', 'admin')`.
- `phone` (`VARCHAR(32)`): Optional contact phone number.
- `city` (`VARCHAR(100)`): User residence or operating city.
- `is_active` (`BOOLEAN NOT NULL DEFAULT true`): Soft deactivation flag.
- `created_at` / `updated_at` (`TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP`): Timestamps auto-updated via trigger.

### 2.2. `collection_centers`
Authorized physical hubs and logistics aggregation points.
- `id` (`UUID PRIMARY KEY DEFAULT gen_random_uuid()`)
- `name` (`VARCHAR(255) NOT NULL`): Facility name.
- `address` (`TEXT NOT NULL`): Physical address.
- `city` / `state` / `postal_code` (`VARCHAR`): Regional routing metadata.
- `contact_details` (`JSONB NOT NULL DEFAULT '{}'::jsonb`): Operating hours, dispatch email, direct phone line.
- `is_active` (`BOOLEAN NOT NULL DEFAULT true`)
- `created_at` / `updated_at` (`TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP`)

### 2.3. `recyclers`
Licensed environmental recycling facilities permitted under CPCB regulations.
- `id` (`UUID PRIMARY KEY DEFAULT gen_random_uuid()`)
- `organization_name` (`VARCHAR(255) NOT NULL`)
- `registration_or_license_reference` (`VARCHAR(100) UNIQUE NOT NULL`): Government authorization reference (e.g., `CPCB/E-WASTE/2021/KA-0492`).
- `address` (`TEXT NOT NULL`): Processing plant address.
- `contact_details` (`JSONB NOT NULL DEFAULT '{}'::jsonb`): Facility QA contacts, emergency lines.
- `verification_status` (`VARCHAR(50) NOT NULL DEFAULT 'pending'`): Checked against `('pending', 'verified', 'suspended', 'revoked')`.
- `is_active` (`BOOLEAN NOT NULL DEFAULT true`)
- `created_at` / `updated_at` (`TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP`)

### 2.4. `ewaste_items`
Core asset table tracking retired laptops and smartphones throughout their lifecycle.
- `id` (`UUID PRIMARY KEY DEFAULT gen_random_uuid()`)
- `waste_code` (`VARCHAR(64) UNIQUE NOT NULL`): Public, human-readable identifier (e.g. `EW-2025-LAP-0891`).
- `owner_id` (`UUID REFERENCES users(id) ON DELETE SET NULL`): Customer who registered the device. Set null if user account is deleted to preserve environmental records.
- `device_type` (`VARCHAR(50) NOT NULL`): Checked against `('laptop', 'mobile_phone')`.
- `brand` (`VARCHAR(100) NOT NULL`): e.g. ThinkPad, Apple, Dell, Samsung.
- `model` (`VARCHAR(100) NOT NULL`): e.g. X1 Carbon Gen 8, iPhone 11 Pro.
- `serial_number` (`VARCHAR(128)`): **Optional, privacy-protected**. Never exposed publicly on public tracker views.
- `approximate_weight_grams` (`INTEGER CHECK (approximate_weight_grams IS NULL OR approximate_weight_grams > 0)`): Integer grams to prevent floating-point inaccuracies.
- `condition` (`TEXT NOT NULL`): Functional state (e.g., screen cracked, motherboard non-functional).
- `description` (`TEXT`): Additional notes.
- `current_status` (`VARCHAR(50) NOT NULL DEFAULT 'registered'`): Checked against `('registered', 'pickup_requested', 'collected', 'in_transit', 'received_by_recycler', 'inspected', 'dismantled', 'materials_recovered', 'recycled', 'cancelled')`.
- `created_at` / `updated_at` (`TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP`)

### 2.5. `pickup_requests`
Doorstep logistics scheduling and custody dispatch records.
- `id` (`UUID PRIMARY KEY DEFAULT gen_random_uuid()`)
- `ewaste_item_id` (`UUID NOT NULL REFERENCES ewaste_items(id) ON DELETE RESTRICT`): Linked hardware.
- `customer_id` (`UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT`): Requesting customer.
- `collection_center_id` (`UUID REFERENCES collection_centers(id) ON DELETE SET NULL`): Nullable until assigned.
- `assigned_collector_id` (`UUID REFERENCES users(id) ON DELETE SET NULL`): Nullable until assigned to an individual collector.
- `requested_pickup_date` (`DATE`): Customer preferred date.
- `pickup_address` (`TEXT NOT NULL`): Doorstep collection address (protected from public access).
- `operational_details` (`JSONB NOT NULL DEFAULT '{}'::jsonb`): Customer phone, gate instructions, GPS approximation.
- `status` (`VARCHAR(50) NOT NULL DEFAULT 'requested'`): Checked against `('requested', 'assigned', 'scheduled', 'collected', 'cancelled', 'rejected')`.
- `notes` (`TEXT`)
- `created_at` / `updated_at` (`TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP`)

### 2.6. `journey_events` (Append-Only Audit Trail)
Chronological ledger of physical custody transitions.
- `id` (`UUID PRIMARY KEY DEFAULT gen_random_uuid()`)
- `ewaste_item_id` (`UUID NOT NULL REFERENCES ewaste_items(id) ON DELETE RESTRICT`)
- `event_type` (`VARCHAR(100) NOT NULL`): e.g. `REGISTRATION`, `PICKUP_REQUESTED`, `COLLECTION`, `TRANSPORTATION`, `RECYCLER_RECEIPT`, `INSPECTION`, `DISMANTLING`, `MATERIAL_RECOVERY`, `RECYCLING_COMPLETED`.
- `previous_status` (`VARCHAR(50)`): Pre-transition state.
- `new_status` (`VARCHAR(50) NOT NULL`): Post-transition state.
- `actor_id` (`UUID REFERENCES users(id) ON DELETE SET NULL`): Identity of operator who executed the step.
- `collection_center_id` (`UUID REFERENCES collection_centers(id) ON DELETE SET NULL`)
- `recycler_id` (`UUID REFERENCES recyclers(id) ON DELETE SET NULL`)
- `location_description` (`TEXT`): High-level locality without requiring intrusive GPS tracking.
- `event_description` (`TEXT NOT NULL`): Human-readable event description.
- `evidence_reference` (`VARCHAR(255)`): Document or proof reference.
- `data_hash` (`VARCHAR(64) NOT NULL`): SHA-256 cryptographic digest of the event payload.
- `blockchain_transaction_hash` (`VARCHAR(128)`): Ethereum transaction digest.
- `blockchain_network` (`VARCHAR(64)`): Network name (e.g., `hardhat`, `sepolia`).
- `blockchain_status` (`VARCHAR(50) NOT NULL DEFAULT 'not_submitted'`): Checked against `('not_submitted', 'pending', 'confirmed', 'failed')`.
- `occurred_at` (`TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP`): Event timestamp.
- `created_at` (`TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP`): Ingestion timestamp.
- **Append-Only Invariant**: No `updated_at` trigger or column is attached to `journey_events`. Historical events cannot be overwritten.

### 2.7. `material_recoveries`
Quantified output fractions extracted during physical and chemical dismantling.
- `id` (`UUID PRIMARY KEY DEFAULT gen_random_uuid()`)
- `ewaste_item_id` (`UUID NOT NULL REFERENCES ewaste_items(id) ON DELETE RESTRICT`)
- `recycler_id` (`UUID NOT NULL REFERENCES recyclers(id) ON DELETE RESTRICT`)
- `material_type` (`VARCHAR(100) NOT NULL`): e.g. `copper`, `gold`, `aluminum`, `cobalt`, `plastics`, `rare_earths`, `steel`.
- `quantity_grams` (`INTEGER NOT NULL CHECK (quantity_grams > 0)`): Positive integer grams.
- `recorded_by` (`UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT`): Operator identity.
- `created_at` / `updated_at` (`TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP`)

### 2.8. `recycling_certificates`
Official legal certificate verifying that the item completed circular processing.
- `id` (`UUID PRIMARY KEY DEFAULT gen_random_uuid()`)
- `ewaste_item_id` (`UUID NOT NULL REFERENCES ewaste_items(id) ON DELETE RESTRICT`): Unique constraint ensures only 1 active certificate exists per physical asset.
- `recycler_id` (`UUID NOT NULL REFERENCES recyclers(id) ON DELETE RESTRICT`)
- `certificate_number` (`VARCHAR(100) UNIQUE NOT NULL`): e.g. `CERT-EWASTE-2025-99812`.
- `completion_date` (`DATE NOT NULL DEFAULT CURRENT_DATE`)
- `total_processed_weight_grams` (`INTEGER CHECK (total_processed_weight_grams IS NULL OR total_processed_weight_grams > 0)`)
- `certificate_file_reference` (`TEXT`): Storage URL or document reference.
- `verification_hash` (`VARCHAR(64) NOT NULL`): SHA-256 certificate hash.
- `created_at` (`TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP`)

### 2.9. `blockchain_transactions`
Tracks asynchronous submission and confirmation of custody events to the blockchain.
- `id` (`UUID PRIMARY KEY DEFAULT gen_random_uuid()`)
- `journey_event_id` (`UUID NOT NULL REFERENCES journey_events(id) ON DELETE RESTRICT`)
- `network_name` (`VARCHAR(50) NOT NULL`): `hardhat`, `sepolia`, etc.
- `chain_id` (`BIGINT`): 31337 (Hardhat local), 11155111 (Sepolia).
- `contract_address` (`VARCHAR(66) NOT NULL`)
- `transaction_hash` (`VARCHAR(128)`): On-chain tx hash.
- `transaction_status` (`VARCHAR(50) NOT NULL DEFAULT 'pending'`): Checked against `('pending', 'submitted', 'confirmed', 'failed')`.
- `block_number` (`BIGINT`)
- `retry_count` (`INTEGER NOT NULL DEFAULT 0 CHECK (retry_count >= 0)`)
- `last_error` (`TEXT`): Sanitized error logs (no private keys or secrets).
- `created_at` / `updated_at` (`TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP`)
- `CONSTRAINT uq_blockchain_tx_event_network UNIQUE (journey_event_id, network_name)`: Prevents duplicate submissions for the same event on the same network.

---

## 3. Index Strategy

| Index Name | Table | Columns / Condition | Purpose |
| :--- | :--- | :--- | :--- |
| `idx_ewaste_items_waste_code` | `ewaste_items` | `waste_code` (UNIQUE) | Instant $O(1)$ public tracker lookup by QR/ID |
| `idx_ewaste_items_owner_id` | `ewaste_items` | `owner_id` | Customer portal device listing |
| `idx_ewaste_items_current_status` | `ewaste_items` | `current_status` | Status filtering in facility dashboards |
| `idx_pickup_requests_assigned_collector` | `pickup_requests` | `assigned_collector_id` (Partial) | Rider queue assignments |
| `idx_pickup_requests_collection_center` | `pickup_requests` | `collection_center_id` (Partial) | Regional hub dispatch manifest |
| `idx_pickup_requests_status` | `pickup_requests` | `status` | Operational stage filtering |
| `idx_journey_events_item_timeline` | `journey_events` | `(ewaste_item_id, occurred_at ASC)` | Fast composite index for rendering the 9-stage custody timeline |
| `idx_journey_events_blockchain_status` | `journey_events` | `blockchain_status` (Partial) | Background blockchain queue polling (`pending`, `not_submitted`) |
| `idx_blockchain_tx_hash` | `blockchain_transactions` | `transaction_hash` (Partial) | Block explorer link lookup |
| `idx_certificates_number` | `recycling_certificates` | `certificate_number` (UNIQUE) | Certificate verification lookup |

---

## 4. Key Architectural Design Rationale

1. **Integer Grams vs Floats**: All weights (`approximate_weight_grams`, `quantity_grams`, `total_processed_weight_grams`) are stored as positive integers. In metal recycling accounting (e.g. 0.045g of gold = 45 milligrams, 142g of copper), floating-point operations introduce rounding errors. Integers guarantee strict precision across balances and blockchain representations.
2. **Privacy Isolation**: Device `serial_number`, customer `pickup_address`, and `operational_details` are stored as protected attributes. Public queries by `waste_code` reveal hardware category, brand, model, and custody progress without doxxing consumer addresses.
3. **Audit Trail Invariance**: `journey_events` are append-only. If a status was recorded incorrectly in the field, a compensating audit event (e.g., `CORRECTION_NOTE`) is appended rather than deleting or modifying prior records. Foreign keys referencing `ewaste_items` and `recyclers` specify `ON DELETE RESTRICT` to ensure no historical custody ledger can be orphaned or erased.
