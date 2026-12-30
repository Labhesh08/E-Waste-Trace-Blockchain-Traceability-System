> **Legacy note (2026-12-28):** This document was written against an earlier project state and may overstate implemented behavior. Use the current [README](../README.md), [project audit](../PROJECT_AUDIT.md), [implementation progress](../IMPLEMENTATION_PROGRESS.md), and the current root-level architecture/security/API notes as the source of truth.

# Recycler Intake, Inspection, Dismantling, Material Recovery & Completion Module (Step 6)

## 1. Architectural Overview

The **Recycler Module** represents Stages 5 through 9 of the circular e-waste lifecycle for laptops and mobile phones:

$$\text{Transported} \longrightarrow \text{Received by Recycler} \longrightarrow \text{Inspected} \longrightarrow \text{Dismantled} \longrightarrow \text{Materials Recovered} \longrightarrow \text{Recycled (Certified)}$$

Every physical stage is strictly gated, atomic, role-scoped to authorized recycler personnel, and audited with immutable cryptographic SHA-256 event hashes.

---

## 2. Database Schema & Migration (`006_recycler_workflow.sql`)

### 2.1 Organizations & Facility Scoping
- **`users.recycler_id`**: Foreign key referencing `recyclers(id) ON DELETE SET NULL`. Recycler accounts are strictly bound to their authorized facility.
- **`ewaste_items.recycler_id`**: Foreign key referencing `recyclers(id) ON DELETE SET NULL`. Associates each e-waste item with the facility currently in physical custody.

### 2.2 QA Device Inspections (`recycling_inspections`)
```sql
CREATE TABLE IF NOT EXISTS recycling_inspections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ewaste_item_id UUID NOT NULL REFERENCES ewaste_items(id) ON DELETE RESTRICT,
  recycler_id UUID NOT NULL REFERENCES recyclers(id) ON DELETE RESTRICT,
  inspector_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  inspection_result VARCHAR(30) NOT NULL CHECK (inspection_result IN ('accepted', 'rejected', 'requires_review')),
  device_condition TEXT NOT NULL,
  device_category VARCHAR(30) NOT NULL CHECK (device_category IN ('laptop', 'mobile_phone')),
  measured_weight_grams INTEGER CHECK (measured_weight_grams > 0),
  reusable_components JSONB DEFAULT '[]'::jsonb,
  notes TEXT,
  evidence_reference VARCHAR(100),
  inspected_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
```

### 2.3 Mechanical Dismantling Records (`dismantling_records`)
```sql
CREATE TABLE IF NOT EXISTS dismantling_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ewaste_item_id UUID NOT NULL REFERENCES ewaste_items(id) ON DELETE RESTRICT,
  recycler_id UUID NOT NULL REFERENCES recyclers(id) ON DELETE RESTRICT,
  dismantled_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  components_separated JSONB NOT NULL DEFAULT '[]'::jsonb,
  hazardous_materials_safeguarded BOOLEAN NOT NULL DEFAULT true CHECK (hazardous_materials_safeguarded = true),
  notes TEXT,
  dismantled_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
```

### 2.4 Quantified Material Recoveries (`material_recoveries`)
Captures recovered material fractions in grams (Copper, Aluminum, Gold, Cobalt, Plastics, Rare Earths, Steel, Lithium, Silver) with foreign keys to `ewaste_items`, `recyclers`, and `users`.

### 2.5 Official Circular Recycling Certificates (`recycling_certificates`)
```sql
CREATE TABLE IF NOT EXISTS recycling_certificates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ewaste_item_id UUID NOT NULL REFERENCES ewaste_items(id) ON DELETE RESTRICT,
  recycler_id UUID NOT NULL REFERENCES recyclers(id) ON DELETE RESTRICT,
  certificate_number VARCHAR(50) NOT NULL UNIQUE,
  completion_date DATE NOT NULL DEFAULT CURRENT_DATE,
  total_processed_weight_grams INTEGER NOT NULL CHECK (total_processed_weight_grams > 0),
  verification_hash CHAR(64) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_certificate_ewaste_item UNIQUE (ewaste_item_id)
);
```

---

## 3. Strict Lifecycle State Machine & Enforcements

| Transition | Prerequisite Status | Resulting Status | Enforced Rules & Gating |
|---|---|---|---|
| **Intake Acknowledgment** | `dispatched` or `delivered` shipment | `received_by_recycler` | Caller must belong to destination recycler organization. Shipment gate pass recorded. Item `recycler_id` populated atomically. |
| **QA Inspection** | `received_by_recycler` | `inspected` (or `cancelled` if rejected) | Physical condition assessment and category required. Calibrated weight and salvageable parts recorded. |
| **Mechanical Dismantling** | `inspected` | `dismantled` | **Pre-inspection dismantling strictly forbidden (400 Bad Request)**. At least 1 separated component required. Mandatory hazardous battery isolation checkoff. |
| **Material Recovery** | `dismantled` | `materials_recovered` | **Pre-dismantling recovery strictly forbidden (400 Bad Request)**. Standardized fraction categories, positive gram weights. |
| **Certificate Completion** | `materials_recovered` | `recycled` | **Duplicate certificate prevention (409 Conflict)**. Computes deterministic SHA-256 verification digest over certificate number, item code, license, and timestamp. |

---

## 4. API Endpoints Specification

Mounted at `/api/recycler` with server-side JWT authentication and role-based access control (`recycler`, `admin`):

| Method | Endpoint | Allowed Roles | Description |
|---|---|---|---|
| `GET` | `/api/recycler/dashboard-stats` | `recycler`, `admin` | Facility KPIs: queue counts, dismantling units, recovery mass, cumulative material yield breakdown. |
| `GET` | `/api/recycler/items` | `recycler`, `admin` | Scoped e-waste inventory with status filter, text search, and pagination. |
| `GET` | `/api/recycler/items/:id` | `recycler`, `admin` | Complete item dossier: inspection logs, dismantling records, recovered fractions, certificate, audit timeline. |
| `POST` | `/api/recycler/items/:id/inspect` | `recycler`, `admin` | Records QA inspection, measured weight, reusable components, transitions item to `inspected`. |
| `POST` | `/api/recycler/items/:id/dismantle` | `recycler`, `admin` | Records separated fractions, verifies hazardous isolation, transitions item to `dismantled`. |
| `POST` | `/api/recycler/items/:id/recover-materials` | `recycler`, `admin` | Logs quantified raw material yields in grams, transitions item to `materials_recovered`. |
| `POST` | `/api/recycler/items/:id/complete-recycling` | `recycler`, `admin` | Mints official certificate `CERT-YYYY-REC-XXXXX` and SHA-256 digest, transitions item to `recycled`. |
| `GET` | `/api/recycler/certificates/:id` | Authenticated | Public/authenticated retrieval of official certificate and recovered materials breakdown. |
| `GET` | `/api/recycler/organizations` | Authenticated | Lists verified recycler facilities. |

---

## 5. Security & Authorization Guarantees

1. **Zero Trust Facility Scoping**:
   - Caller recycler facility is resolved via `req.user.recyclerId` (backed by the verified database relationship in `users.recycler_id`).
   - Recycler accounts cannot manipulate or inspect items belonging to competing recycling facilities.
2. **Atomic Transitions & Concurrency Protection**:
   - Status updates and custody log appends are executed inside PostgreSQL `BEGIN ... COMMIT` transactions with row-level locks (`SELECT ... FOR UPDATE`).
3. **No Fabricated Blockchain Data**:
   - Certificate verification displays as `"Blockchain: Pending Anchor (Ledger Verified)"` until Step 10 on-chain smart contract integration.
   - All events append a SHA-256 hash computed deterministically from event parameters.

---

## 6. Automated Testing Verification

The Recycler test suite is located at `backend/tests/recycler.test.js` and executed via `node:test`:

```bash
cd backend
npm test
```

### Test Coverage Results:
- **Total Test Suites**: 20
- **Total Tests**: 106
- **Pass Rate**: 100% (106 passed, 0 failed, 0 skipped)
- **Suite Breakdown**:
  - `Recycler Authorization & Scoping`: 5 tests
  - `Recycler Inventory & Detail`: 4 tests
  - `Device QA Inspection Workflow`: 4 tests
  - `Dismantling & Component Separation`: 4 tests
  - `Material Recovery Yields`: 3 tests
  - `Recycling Completion & Certificate Issuance`: 5 tests
  - All existing Step 1–5 suites (Auth, Customer, Logistics, Health, Migrations, Rules): 81 tests
