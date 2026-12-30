> **Legacy note (2026-12-28):** This document was written against an earlier project state and may overstate implemented behavior. Use the current [README](../README.md), [project audit](../PROJECT_AUDIT.md), [implementation progress](../IMPLEMENTATION_PROGRESS.md), and the current root-level architecture/security/API notes as the source of truth.

# Customer Module Documentation

## 1. Overview

The **Customer Module** provides the complete citizen-facing e-waste lifecycle workflow for the **Blockchain-Based E-Waste Journey Tracker**. It enables authenticated customers to:
1. Register retired laptops and mobile phones into the circular economy registry.
2. Receive a collision-resistant, human-readable e-waste tracking ID (e.g. `EW-2026-LAP-4891`).
3. View their personal inventory of registered devices with full ownership isolation.
4. Schedule certified doorstep pickups with address privacy protection.
5. Track the immutable 9-stage circular chain of custody with cryptographic data hashing.

---

## 2. Implemented Pages & User Workflows

| Page / Route | Component | Purpose |
|---|---|---|
| `/dashboard/customer` | `CustomerDashboard.jsx` | Real-time aggregate KPIs (Total Registered, Awaiting Pickup, In Processing, Recycled), recent devices, recent custody audit events, and quick actions. |
| `/dashboard/customer/register` | `RegisterEWastePage.jsx` | Visual device category picker (`laptop` / `mobile_phone`), specifications input, weight validation, condition selector, private serial number input, and post-registration confirmation screen. |
| `/dashboard/customer/items` | `MyEWastePage.jsx` | Private device inventory with tracking ID search, category filter, status filter, pagination, and direct action triggers. |
| `/dashboard/customer/items/:id` | `ItemDetailsPage.jsx` | Deep asset inspection showing specifications, private serial number, pickup logistics, 9-stage stepper, and chronological event ledger. |
| `/dashboard/customer/items/:id/pickup` | `PickupRequestPage.jsx` | Doorstep pickup request form validating item eligibility, address details, and preferred collection date. |
| `/dashboard/customer/pickups` | `MyPickupsPage.jsx` | Summary table of customer's collection dispatch manifests. |
| `/track` | `TrackPage.jsx` | Public tracking ledger displaying sanitized custody milestones and explicit notice: *"Blockchain verification not yet available"*. |

---

## 3. Implemented Backend APIs

All protected customer endpoints enforce JWT authentication via HttpOnly cookies (`ewaste_token`) or `Bearer` tokens, RBAC authorization (`customer` or `admin`), and strict owner-based resource isolation.

### E-Waste Management (`/api/ewaste`)
- `POST /api/ewaste`: Register a new e-waste device.
  - Generates unique tracking code `EW-${year}-${prefix}-${random4}`.
  - Safe collision-retry loop (up to 5 attempts).
  - Inserts item record and initial `REGISTRATION` journey event within an atomic database transaction.
- `GET /api/ewaste`: List customer's private devices.
  - Strict ownership check: `WHERE owner_id = req.user.id`.
  - Supports query filters: `search`, `device_type`, `status`, `page`, `limit`.
- `GET /api/ewaste/dashboard-stats`: Live metrics for customer's dashboard.
  - Dynamically calculates: `totalRegistered`, `awaitingPickup`, `inProcessing`, and `completedRecycling`.
  - Fetches top 5 recent items and top 5 recent custody updates.
- `GET /api/ewaste/:id`: Retrieve item details by UUID or tracking code.
  - Enforces ownership: returns `403 Forbidden` if caller is not the owner or an admin.
  - Includes private serial number only for authorized owners/admins.
- `GET /api/ewaste/track/:wasteCode`: Public ledger tracking.
  - Publicly accessible.
  - **Security**: Strips out private serial numbers, owner identities, and street addresses.
- `PATCH /api/ewaste/:id/status`: Status tampering prevention.
  - Rejects attempts by customers to alter operational statuses with `403 Forbidden`.

### Pickup Requests (`/api/ewaste/:id/pickup-requests` & `/api/pickup-requests`)
- `POST /api/ewaste/:id/pickup-requests`: Schedule doorstep collection.
  - Validates item ownership (`owner_id === req.user.id`).
  - Verifies item eligibility (`current_status === 'registered'`).
  - Rejects duplicate active requests with `409 Conflict`.
  - Atomically records the pickup request, updates item status to `pickup_requested`, and logs a `PICKUP_REQUESTED` journey event.
- `GET /api/pickup-requests/mine`: Retrieve all pickup requests for the authenticated customer.

---

## 4. Database Migrations

### Migration `004_customer_workflow_adjustments.sql`
- **Optional Model Field**:
  ```sql
  ALTER TABLE ewaste_items ALTER COLUMN model DROP NOT NULL;
  ```
- **Composite Query Indexes**:
  ```sql
  CREATE INDEX IF NOT EXISTS idx_ewaste_items_owner_created 
      ON ewaste_items(owner_id, created_at DESC);

  CREATE INDEX IF NOT EXISTS idx_pickup_requests_cust_created 
      ON pickup_requests(customer_id, created_at DESC);

  CREATE INDEX IF NOT EXISTS idx_ewaste_items_owner_status 
      ON ewaste_items(owner_id, current_status);
  ```

---

## 5. Security Architecture

1. **Ownership Isolation**:
   Every database query filters by `owner_id = req.user.id`. Customers can never inspect or modify devices registered by other accounts.
2. **Serial Number & Address Privacy**:
   Hardware serial numbers and residential pickup addresses are treated as sensitive operational data. They are visible only to the verified owner and authorized logistics handlers, never published to public tracking endpoints.
3. **Immutability & Integrity**:
   Every lifecycle event generates a SHA-256 data hash linking the event type, actor ID, waste code, and timestamp.
4. **Honest Blockchain Notice**:
   Prior to smart contract deployment in Step 5, all UI views explicitly display *"Blockchain verification not yet available"*. No fabricated transaction hashes or fake verification badges are displayed.

---

## 6. How to Run & Test

### Run Backend Automated Test Suite
From the `backend/` directory:
```bash
npm test
```
*Current test suite: **57 passing tests across 12 suites**, covering registration, validation limits, ownership isolation, duplicate request prevention, tampering prevention, and tracking.*

### Run Frontend Production Build
From the `frontend/` directory:
```bash
npm run build
```
*Compiles client bundles in ~1.6s with 0 errors.*

### Start Local Development Servers
Backend:
```bash
cd backend
npm run dev
```
Frontend:
```bash
cd frontend
npm run dev
```
Open `http://localhost:5188` in a desktop or mobile browser.

---

## 7. Known Scope Boundaries (Upcoming Steps)

- **Step 5 (Logistics & Custody Module)**: Will implement collector assignment, QR scanning at doorstep pickup, transit manifests, and facility intake.
- **Step 6 (Recycler Processing & Material Yield)**: Will implement dismantling inspection, fractional weight recovery logging (copper, gold, plastics), and certificate issuance.
- **Step 7 (Smart Contracts & Web3 Anchoring)**: Will deploy Solidity contracts on Hardhat/Sepolia and anchor PostgreSQL hashes to Ethereum.
