> **Legacy note (2026-12-28):** This document was written against an earlier project state and may overstate implemented behavior. Use the current [README](../README.md), [project audit](../PROJECT_AUDIT.md), [implementation progress](../IMPLEMENTATION_PROGRESS.md), and the current root-level architecture/security/API notes as the source of truth.

# System Architecture Document

## Project: E-Waste Journey Tracker
**Architecture Paradigm**: Decoupled Client-Server with Decentralized Blockchain Anchoring  
**Client Type**: Responsive Web Application (Strict Non-PWA)

---

## 1. High-Level System Architecture

The **E-Waste Journey Tracker** platform is structured into four primary architectural tiers:

```mermaid
graph TD
    Client["Client Layer (Mobile & Desktop Browsers)<br/>React 19 + Vite + Tailwind CSS + shadcn/ui"]
    API["API Gateway & Application Server<br/>Node.js 24 + Express.js"]
    DB[("Relational Database Tier<br/>PostgreSQL on Supabase via pg")]
    Blockchain[("Decentralized Ledger Tier<br/>Solidity Smart Contracts (Hardhat / Sepolia)")]

    Client -->|HTTPS / JSON REST API| API
    API -->|Parameterized SQL Queries| DB
    API -->|ethers.js Web3 Provider| Blockchain
    Client -.->|Direct Public Verification via QR / ID| API
```

---

## 2. Component Tier Breakdown

### 2.1. Frontend Web Client (`/frontend`)
- **Technology**: React 19, Vite 8, JavaScript (ES modules, JSX).
- **Design System**: Vanilla Tailwind CSS v3.4 + shadcn/ui design system primitives.
- **Routing**: `react-router-dom` v7 with declarative public and dashboard layouts.
- **Form Handling**: `react-hook-form` paired with `zod` for robust schema-driven validation.
- **Visual Analytics**: `recharts` for pipeline distribution and recycling volume graphs.
- **Design Guidelines**:
  - Deep cyber-green and slate palette (`#0B0F17`, `#10B981`, `#06B6D4`).
  - Glassmorphic panels with subtle borders.
  - Mobile touch targets strictly $\ge 44\text{px}$.
  - Zero PWA service workers or manifests.

#### Frontend Component Hierarchy
```text
App
├── BrowserRouter
│   ├── ScrollToTop
│   ├── PublicLayout (Navbar + Footer)
│   │   ├── LandingPage
│   │   │   ├── Hero & Search Bar
│   │   │   ├── Metric Counters
│   │   │   ├── LifecycleTimeline (9-stage stepper)
│   │   │   └── Sample Active Devices
│   │   ├── TrackPage
│   │   │   ├── Search & QR Scanner Simulation
│   │   │   ├── Device Profile & Serial Card
│   │   │   ├── LifecycleTimeline
│   │   │   └── Material Recovery Yield Card
│   │   └── LoginPage
│   │       ├── Multi-Role Demo Switcher
│   │       └── Credential Form
│   └── DashboardLayout (Sidebar Drawer + Header + Role Bar)
│       ├── CustomerDashboard (Registration Modal & Devices List)
│       ├── CollectionDashboard (Pickup Queue & QR Handover)
│       ├── RecyclerDashboard (Dismantling Line & Mint Certificate)
│       └── AdminDashboard (Recharts Graphs & Blockchain Audit Log)
```

---

### 2.2. Backend API Server (`/backend`)
- **Technology**: Node.js v24, Express.js v4.21.
- **Key Modules**:
  - `src/app.js`: Express instance setup, CORS origin configuration, JSON body parsing, route mounting, 404 handler, and global error handling middleware.
  - `src/server.js`: HTTP listener with graceful `SIGTERM` and `SIGINT` termination handling.
  - `tests/health.test.js`: Automated testing suite using Node's native test runner (`node:test`) and `supertest`.
- **API Endpoints (Step 1 Baseline)**:
  - `GET /api/health`: Returns system uptime, version, timestamp, and health status.
  - `GET /api`: Index endpoint with documentation of available routes.

---

### 2.3. Database Schema (`/database`)

The PostgreSQL relational database (hosted on Supabase) maintains operational state, user identities, and relational integrity.

```mermaid
erDiagram
    USERS ||--o{ DEVICES : owns
    USERS ||--o{ LIFECYCLE_EVENTS : signs
    USERS ||--o{ MATERIAL_RECOVERIES : logs
    DEVICES ||--o{ LIFECYCLE_EVENTS : tracks
    DEVICES ||--o{ MATERIAL_RECOVERIES : yields
    DEVICES ||--o| RECYCLING_CERTIFICATES : issues

    USERS {
        uuid id PK
        varchar email UK
        varchar password_hash
        varchar full_name
        user_role role
        varchar city
        timestamp created_at
    }

    DEVICES {
        varchar id PK "e.g. EW-2025-LAP-0891"
        uuid owner_id FK
        device_category category "Laptop | Mobile Phone"
        varchar brand
        varchar model
        varchar serial_number
        text hardware_condition
        int current_stage_id "1 to 9"
        varchar blockchain_tx_hash
        bigint block_number
        timestamp created_at
    }

    LIFECYCLE_EVENTS {
        uuid id PK
        varchar device_id FK
        int stage_id "1 to 9"
        varchar stage_name
        uuid actor_id FK
        varchar actor_name
        varchar location
        varchar blockchain_tx_hash
        bigint block_number
        timestamp created_at
    }

    MATERIAL_RECOVERIES {
        uuid id PK
        varchar device_id FK
        uuid recycler_id FK
        numeric copper_grams
        numeric aluminum_grams
        numeric gold_grams
        numeric cobalt_grams
        numeric plastics_grams
        numeric steel_grams
        timestamp logged_at
    }

    RECYCLING_CERTIFICATES {
        uuid id PK
        varchar certificate_number UK
        varchar device_id FK
        uuid recycler_id FK
        timestamp issued_at
        varchar blockchain_tx_hash
        jsonb certificate_data
    }
```

---

### 2.4. Blockchain Tier (`/blockchain`)

The blockchain tier anchors irreversible state transitions across the 9 custody stages:

```mermaid
stateDiagram-v2
    [*] --> Registration : 1. Registered by Owner
    Registration --> PickupRequest : 2. Pickup Scheduled
    PickupRequest --> Collection : 3. QR Verified Handover
    Collection --> Transportation : 4. En Route in Transit
    Transportation --> RecyclerReceipt : 5. Intake at Plant
    RecyclerReceipt --> Inspection : 6. Hazard & Battery QA
    Inspection --> Dismantling : 7. Mechanical Separation
    Dismantling --> MaterialRecovery : 8. Metals & Plastics Reclaimed
    MaterialRecovery --> RecyclingCompletion : 9. Completion Certificate Minted
    RecyclingCompletion --> [*] : Circular Loop Closed
```

- **Smart Contract Interface**:
  - `registerDevice(string memory assetId, string memory serialHash, uint8 category)`
  - `recordStageTransition(string memory assetId, uint8 stageId, string memory locationDigest, bytes memory signature)`
  - `logRecoveredMaterials(string memory assetId, uint256 copperGrams, uint256 goldMilligrams, uint256 plasticsGrams)`
  - `mintRecyclingCertificate(string memory assetId, string memory certHash)`

---

## 3. Strict Non-PWA Engineering Verification

| PWA Item | System Policy | Status |
| :--- | :--- | :--- |
| **Service Workers** | STRICTLY FORBIDDEN | Zero service workers registered in frontend code |
| **Web App Manifest** | STRICTLY FORBIDDEN | No `manifest.json` or `manifest.webmanifest` created or linked |
| **Offline Cache API** | STRICTLY FORBIDDEN | Application operates on live network requests only |
| **PWA Install Prompts** | STRICTLY FORBIDDEN | No `beforeinstallprompt` listeners or "Add to Home Screen" banners |
| **Native Mobile Apps** | STRICTLY FORBIDDEN | Zero Android Java/Kotlin, iOS Swift, or Capacitor/Cordova wrappers |
| **Responsive Web Layout** | MANDATORY | Fully responsive via CSS Grid/Flexbox for 320px, 375px, 390px, 430px, 768px, 1024px+ |

---

## 4. Security & Data Protection Architecture

1. **Authentication**: Stateless JSON Web Tokens (JWT) signed with HS256 algorithm and stored in HTTP-only cookies or authorization headers.
2. **Password Storage**: Passwords hashed using `bcryptjs` with salt round cost factor 10.
3. **Transport Layer Security**: All communications over HTTPS in production; CORS strictly constrained to `FRONTEND_URL`.
4. **Data Isolation**: Multi-tenant role permissions evaluated at middleware layer before querying database or smart contracts.
5. **Deterministic Hashes**: Device serial numbers and custody records hashed using SHA-256 before broadcasting to public Ethereum testnets.
