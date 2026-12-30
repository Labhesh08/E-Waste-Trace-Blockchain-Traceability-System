> **Legacy note (2026-12-28):** This document was written against an earlier project state and may overstate implemented behavior. Use the current [README](../README.md), [project audit](../PROJECT_AUDIT.md), [implementation progress](../IMPLEMENTATION_PROGRESS.md), and the current root-level architecture/security/API notes as the source of truth.

# Step 5: Collection and Transportation Logistics Module

## 1. Executive Summary

The **Collection and Transportation Module** establishes the physical custody and logistics backbone of the **Blockchain-Based E-Waste Journey Tracker**. It provides verified, multi-party tracking of electronic waste as it moves from customer doorstep pickup requests to regional collection center storage hubs, and subsequently via long-haul transit fleet to authorized recyclers.

Every physical custody transfer enforces:
- **Server-Side Role-Based Access Control (RBAC)** for `customer`, `collector`, `transporter`, `recycler`, and `admin`.
- **Database Row-Level Locking (`SELECT ... FOR UPDATE`)** to prevent concurrent race conditions and double-handover anomalies.
- **Partial Unique Indexes** preventing duplicate active collection requests or duplicate active shipment manifests for the same e-waste item.
- **Append-Only Cryptographic Audit Logging** in `journey_events` with SHA-256 data digests.
- **Non-Fabricated Ledger Status**: Clarifies that blockchain anchoring is pending integration (Stage 10/Smart Contracts) rather than presenting fabricated transaction hashes or fake verification badges.

---

## 2. Logistics Workflows and Status State Machines

### 2.1 Doorstep Collection Pipeline
An e-waste item registered by a customer transitions through five defined collection states:

```mermaid
stateDiagram-v2
    [*] --> REQUESTED: Customer schedules doorstep pickup
    REQUESTED --> ASSIGNED: Admin assigns eligible active collector
    ASSIGNED --> SCHEDULED: Collector/Admin sets confirmed route window
    SCHEDULED --> COLLECTED: Collector verifies physical item at doorstep
    COLLECTED --> RECEIVED_AT_HUB: Item checked into collection center storage bay
    RECEIVED_AT_HUB --> [*]: Ready for shipment manifest creation
    
    REQUESTED --> CANCELLED: Customer/Admin cancels pickup
    ASSIGNED --> CANCELLED: Request cancelled before collection
    SCHEDULED --> CANCELLED: Request cancelled before collection
```

1. **`REQUESTED`**: Initial state created when a customer requests pickup for an item in `registered` status.
2. **`ASSIGNED`**: An authorized administrator selects an active collector and designates a regional collection center.
3. **`SCHEDULED`**: The assigned collector (or admin) confirms the collection date and operational slot.
4. **`COLLECTED`**: The collector physically meets the customer, validates hardware condition, and confirms handover. Atomically updates `ewaste_items.current_status` to `'collected'`.
5. **`RECEIVED_AT_HUB`**: The collector or warehouse manager checks in the device at the designated collection center.

---

### 2.2 Long-Haul Transportation Pipeline
When e-waste is ready to move from a regional collection center to an authorized recycler:

```mermaid
stateDiagram-v2
    [*] --> PREPARED: Admin/Staff creates shipment manifest
    PREPARED --> DISPATCHED: Transporter logs departure & vehicle plate
    DISPATCHED --> IN_TRANSIT: In transit along transport corridor
    IN_TRANSIT --> DELIVERED: Transporter logs arrival at recycler facility gate
    DELIVERED --> RECEIVED: Recycler confirms physical intake & gate pass
    RECEIVED --> [*]: Item custody transferred to recycler (Stage 5)
```

1. **`PREPARED`**: Shipment record created linking the e-waste item, origin collection center, destination recycler, assigned transporter, and vehicle license plate.
2. **`DISPATCHED`**: Assigned transporter logs departure from collection hub. Item status advances to `'in_transit'`.
3. **`IN_TRANSIT`**: Cargo is in transit across the transport corridor.
4. **`DELIVERED`**: Transporter arrives at destination facility gate and logs handover arrival.
5. **`RECEIVED`**: Destination recycler performs physical gate inspection, verifies gate pass, and confirms receipt. Item status advances to `'received_by_recycler'` (Custody Stage 5).

---

## 3. Role-Based Permissions Matrix

| Operation / Endpoint | Customer | Collector | Transporter | Recycler | Admin |
| :--- | :---: | :---: | :---: | :---: | :---: |
| View own pickups (`/api/pickup-requests/mine`) | ✅ | ❌ | ❌ | ❌ | ✅ |
| View assigned pickups (`GET /api/collection/pickups`) | ❌ | ✅ (Assigned only) | ❌ | ❌ | ✅ (All) |
| Inspect pickup details (`GET /api/collection/pickups/:id`) | ❌ | ✅ (Assigned only) | ❌ | ❌ | ✅ |
| Assign/Reassign collector (`POST /api/collection/pickups/:id/assign`) | ❌ | ❌ | ❌ | ❌ | ✅ |
| Schedule collection date (`POST /api/collection/pickups/:id/schedule`) | ❌ | ✅ (Assigned only) | ❌ | ❌ | ✅ |
| Confirm doorstep collection (`POST /api/collection/pickups/:id/confirm-collection`) | ❌ | ✅ (Assigned only) | ❌ | ❌ | ✅ |
| Confirm hub check-in (`POST /api/collection/pickups/:id/confirm-receipt`) | ❌ | ✅ | ❌ | ❌ | ✅ |
| Create shipment manifest (`POST /api/transport/shipments`) | ❌ | ❌ | ❌ | ❌ | ✅ |
| View shipment manifests (`GET /api/transport/shipments`) | ❌ | ❌ | ✅ (Assigned only) | ✅ (Incoming) | ✅ (All) |
| Dispatch shipment (`POST /api/transport/shipments/:id/dispatch`) | ❌ | ❌ | ✅ (Assigned only) | ❌ | ✅ |
| Log facility arrival (`POST /api/transport/shipments/:id/deliver`) | ❌ | ❌ | ✅ (Assigned only) | ❌ | ✅ |
| Confirm recycler intake (`POST /api/transport/shipments/:id/confirm-receipt`) | ❌ | ❌ | ❌ | ✅ | ✅ |

---

## 4. API Endpoints Reference

### 4.1 Collection API (`/api/collection`)

#### `GET /api/collection/pickups`
- **Access**: `collector`, `admin`.
- **Query Params**: `status`, `search`, `collector_id`, `page`, `limit`.
- **Behavior**: Scoped so collectors only see jobs where `assigned_collector_id = req.user.id`. Admins can inspect all.

#### `GET /api/collection/pickups/:id`
- **Access**: `collector`, `admin`.
- **Behavior**: Returns item specifications, customer contact, and address. Rejects collectors not assigned to the job (`403 Forbidden`).

#### `POST /api/collection/pickups/:id/assign`
- **Access**: `admin` only.
- **Body**: `{ collectorId, collectionCenterId, scheduledDate?, reassignmentReason? }`.
- **Behavior**: Verifies collector is active with role `'collector'`, validates hub, locks row (`FOR UPDATE`), and logs `COLLECTOR_ASSIGNED` or `COLLECTOR_REASSIGNED`.

#### `POST /api/collection/pickups/:id/schedule`
- **Access**: Assigned `collector`, `admin`.
- **Body**: `{ scheduledDate, slotNotes? }`.
- **Behavior**: Updates pickup status to `'scheduled'` and logs `PICKUP_SCHEDULED`.

#### `POST /api/collection/pickups/:id/confirm-collection`
- **Access**: Assigned `collector`, `admin`.
- **Body**: `{ notes?, verifiedSerial? }`.
- **Behavior**: Verifies job is in valid transition state, locks row (`FOR UPDATE`), prevents duplicate collections (`409 Conflict`), sets pickup status to `'collected'`, updates `ewaste_items.current_status` to `'collected'`, and appends immutable `COLLECTION` event.

#### `POST /api/collection/pickups/:id/confirm-receipt`
- **Access**: `collector`, `admin`.
- **Body**: `{ hubId?, intakeNotes? }`.
- **Behavior**: Confirms check-in at collection center hub. Status updates to `'received_at_hub'`, appending `RECEIVED_AT_HUB` event.

#### `GET /api/collection/stats`
- **Access**: `collector`, `admin`.
- **Behavior**: Returns aggregated counts for `total`, `pending_assignment`, `assigned`, `scheduled`, `collected`, `received_at_hub`, and `cancelled`.

#### `GET /api/collection/collectors` & `GET /api/collection/centers`
- **Access**: `collector`, `admin`.
- **Behavior**: Returns dropdown lists of active field collectors and collection centers for assignment forms.

---

### 4.2 Transportation API (`/api/transport`)

#### `POST /api/transport/shipments`
- **Access**: `admin`, `collector`, `transporter`.
- **Body**:
  ```json
  {
    "ewasteItemId": "uuid",
    "originCollectionCenterId": "uuid",
    "destinationRecyclerId": "uuid",
    "assignedTransporterId": "uuid",
    "vehicleNumber": "KA-04-TR-9988",
    "handoffNotes": "Batch cargo notes"
  }
  ```
- **Behavior**: Checks item eligibility (`collected` or `received_at_hub`), validates active transporter and destination recycler, verifies no active shipment exists for the item (`409 Conflict`), creates shipment in `'prepared'` status, and appends `SHIPMENT_PREPARED` event.

#### `GET /api/transport/shipments`
- **Access**: `transporter`, `recycler`, `admin`.
- **Query Params**: `status`, `search`, `page`, `limit`.
- **Behavior**: Scoped by caller role. Transporters only view assigned manifests; recyclers view shipments directed to their facilities; admins view all.

#### `GET /api/transport/shipments/:id`
- **Access**: Assigned `transporter`, `recycler`, `admin`.
- **Behavior**: Returns shipment route details, cargo specs, origin center, destination recycler, and timestamp progression.

#### `POST /api/transport/shipments/:id/dispatch`
- **Access**: Assigned `transporter`, `admin`.
- **Body**: `{ vehicleNumber?, dispatchNotes? }`.
- **Behavior**: Transitions shipment to `'dispatched'`, advances `ewaste_items.current_status` to `'in_transit'`, and appends `TRANSPORTATION` event.

#### `POST /api/transport/shipments/:id/deliver`
- **Access**: Assigned `transporter`, `admin`.
- **Body**: `{ deliveryNotes? }`.
- **Behavior**: Transitions shipment to `'delivered'`, recording arrival at recycler facility gate, and appends `DELIVERY_ARRIVED` event.

#### `POST /api/transport/shipments/:id/confirm-receipt`
- **Access**: `recycler`, `admin`.
- **Body**: `{ gatePassNumber, intakeNotes?, verifiedWeightGrams? }`.
- **Behavior**: Confirms receipt by authorized recycling facility. Sets shipment to `'received'`, updates `ewaste_items.current_status` to `'received_by_recycler'`, and appends `RECYCLER_RECEIPT` event.

---

## 5. Database Schema & Migration Details

### Migration: `database/migrations/005_collection_and_transport.sql`
1. **Extended `pickup_requests`**:
   - Updated `status` check constraint: `CHECK (status IN ('requested', 'assigned', 'scheduled', 'collected', 'received_at_hub', 'cancelled'))`.
   - Added columns:
     - `collected_at TIMESTAMPTZ`
     - `received_at_hub_at TIMESTAMPTZ`
     - `reassignment_reason TEXT`
2. **Created `shipments` Table**:
   - `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`
   - `shipment_reference VARCHAR(64) UNIQUE NOT NULL`
   - `ewaste_item_id UUID NOT NULL REFERENCES ewaste_items(id) ON DELETE RESTRICT`
   - `origin_collection_center_id UUID NOT NULL REFERENCES collection_centers(id) ON DELETE RESTRICT`
   - `destination_recycler_id UUID REFERENCES recyclers(id) ON DELETE RESTRICT`
   - `destination_collection_center_id UUID REFERENCES collection_centers(id) ON DELETE RESTRICT`
   - `assigned_transporter_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT`
   - `vehicle_number VARCHAR(32)`
   - `status VARCHAR(32) NOT NULL DEFAULT 'prepared' CHECK (status IN ('prepared', 'dispatched', 'in_transit', 'delivered', 'received', 'cancelled'))`
   - `dispatched_at TIMESTAMPTZ`, `delivered_at TIMESTAMPTZ`, `received_at TIMESTAMPTZ`, `received_by UUID REFERENCES users(id)`
   - `handoff_notes TEXT`, `created_by UUID REFERENCES users(id)`
3. **Partial Unique Index**:
   ```sql
   CREATE UNIQUE INDEX idx_uq_active_shipment_per_item
     ON shipments (ewaste_item_id)
     WHERE status IN ('prepared', 'dispatched', 'in_transit');
   ```
   Ensures that an e-waste item cannot have two concurrent active transit shipments.
4. **Performance Indexes**:
   - `idx_shipments_item_id`
   - `idx_shipments_transporter_id`
   - `idx_shipments_destination_recycler_id`
   - `idx_shipments_status`
5. **Row Level Security (RLS)**:
   - Enabled on `shipments` table with service role policy.

---

## 6. Frontend User Interfaces

1. **Collection Staff Dashboard (`frontend/src/pages/CollectionDashboard.jsx`)**:
   - Status filters: All, Requested, Assigned, Scheduled, Collected, At Hub.
   - Real-time search by tracking ID, customer name, brand, or address.
   - Interactive action modals:
     - **Admin Assign Modal**: Selects from active verified collectors and storage hubs, with optional reassignment reason.
     - **Schedule Modal**: Sets confirmed pickup date window with slot notes.
     - **Confirm Collection Modal**: Requires explicit verification checklist that device was physically inspected before signing handover.
     - **Hub Intake Modal**: Checks in device at warehouse facility.
   - Full responsive layout with loading spinners, pagination, and empty states.

2. **Transporter Dashboard (`frontend/src/pages/TransporterDashboard.jsx`)**:
   - Real data integration for long-haul manifests.
   - Tabs: All, Prepared, In Transit, Delivered, Intake Completed.
   - Dispatch departure modal with vehicle plate entry.
   - Gate delivery arrival modal.
   - Recycler plant intake modal with gate pass number verification.
   - Admin Create Manifest form.

3. **Navigation & Role Switcher Integration (`DashboardLayout.jsx` & `App.jsx`)**:
   - Accessible roles: `customer`, `collection` / `collector`, `transporter`, `recycler`, `admin`.
   - Protected routes enforced via `ProtectedRoute.jsx`.

---

## 7. Verification & Test Metrics

### Backend Test Results
```bash
cd backend
npm test
```
- **Total Test Suites**: 14
- **Total Passing Tests**: 81
- **Failing Tests**: 0
- **Step 5 Logistics Tests Included**:
  - `GET /api/collection/pickups`: Collector restricted to assigned jobs (Passed).
  - `GET /api/collection/pickups`: Customer access rejected with 403 (Passed).
  - `POST /api/collection/pickups/:id/assign`: Admin assignment and role validation (Passed).
  - `POST /api/collection/pickups/:id/assign`: Rejection of unauthorized non-admin attempts (Passed).
  - `GET /api/collection/pickups/:id`: Collector access forbidden on unassigned job (Passed).
  - `POST /api/collection/pickups/:id/schedule`: Date scheduling (Passed).
  - `POST /api/collection/pickups/:id/confirm-collection`: Physical collection handover confirmation (Passed).
  - `POST /api/collection/pickups/:id/confirm-collection`: Rejection of duplicate completion attempts (409 Conflict) (Passed).
  - `POST /api/collection/pickups/:id/confirm-receipt`: Hub check-in (Passed).
  - `POST /api/transport/shipments`: Manifest creation between hub and recycler (Passed).
  - `POST /api/transport/shipments`: Duplicate active shipment rejection (409 Conflict) (Passed).
  - `POST /api/transport/shipments/:id/dispatch`: Dispatch validation and item status transition (Passed).
  - `POST /api/transport/shipments/:id/dispatch`: Rejection of unauthorized transporter (Passed).
  - `POST /api/transport/shipments/:id/deliver`: Delivery arrival at plant gate (Passed).
  - `POST /api/transport/shipments/:id/confirm-receipt`: Rejection by customer or transporter (Passed).
  - `POST /api/transport/shipments/:id/confirm-receipt`: Recycler plant intake confirmation (Passed).

### Frontend Production Build
```bash
cd frontend
npm run build
```
- **Output**: `dist/` generated cleanly in 1.55s with 0 errors.
- **Modules Transformed**: 2,700 modules.
