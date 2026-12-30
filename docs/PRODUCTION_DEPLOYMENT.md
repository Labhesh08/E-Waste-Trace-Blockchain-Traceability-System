> **Legacy note (2026-12-28):** This document was written against an earlier project state and may overstate implemented behavior. Use the current [README](../README.md), [project audit](../PROJECT_AUDIT.md), [implementation progress](../IMPLEMENTATION_PROGRESS.md), and the current root-level architecture/security/API notes as the source of truth.

# Production Deployment & Security Operations Guide
## Blockchain-Based E-Waste Journey Tracker

This document provides complete, production-grade instructions for deploying, securing, maintaining, and monitoring the **Blockchain-Based E-Waste Journey Tracker** platform across cloud infrastructure.

---

## 1. System Architecture & Topology

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                           PUBLIC CLIENTS & USERS                            │
│           (Desktop, Laptop, Tablet, Mobile Browsers — Responsive Web)       │
└───────────────────────┬───────────────────────────────┬─────────────────────┘
                        │ HTTPS (Port 443)              │ HTTPS (Port 443)
                        ▼                               ▼
       ┌─────────────────────────────────┐   ┌─────────────────────────────────┐
       │        FRONTEND HOSTING         │   │         BACKEND API HOST        │
       │        (Vercel / Cloudflare)    │   │        (Render / Railway / VM)  │
       │  - React 18 + Vite (SPA)        │   │  - Node.js 20+ Express API      │
       │  - Tailwind CSS + Lucide Icons  │   │  - Helmet HTTP Security Headers │
       │  - Client-side Routing Rewrites │   │  - Strict CORS & CSRF Defense   │
       │  - Dynamic Vendor Chunks        │   │  - Rate Limiting (Express-Limit)│
       └─────────────────────────────────┘   │  - HttpOnly Cookie Auth Session │
                                             └─────────┬──────────────┬────────┘
                                                       │              │
                                  PostgreSQL Pool (SSL)│              │ JSON-RPC (TLS)
                                                       ▼              ▼
                    ┌───────────────────────────────────┐    ┌─────────────────┐
                    │       SUPABASE POSTGRESQL         │    │  EVM BLOCKCHAIN │
                    │  - 9 Relational Tables with UUID  │    │  - Hardhat      │
                    │  - Row Level Security (RLS)       │    │  - Sepolia / EVM│
                    │  - ON DELETE RESTRICT Audit Trail │    │  - EWasteTracker│
                    │  - Automatic WAL Backups (PITR)   │    │    Smart Contract
                    └───────────────────────────────────┘    └─────────────────┘
```

---

## 2. Infrastructure & Prerequisite Software

| Component | Minimum Version | Production Target | Purpose |
| :--- | :--- | :--- | :--- |
| **Node.js runtime** | `v20.x` LTS | Node.js 20 LTS | Backend server runtime and build system |
| **Package Manager** | `npm v10+` | npm 10+ | Dependency resolution and scripts |
| **Database** | PostgreSQL 15+ | Supabase Managed Postgres | Relational data store, RLS, audit trail |
| **Frontend CDN** | Static Host | Vercel / Cloudflare Pages | High-speed global edge distribution |
| **API Host** | Container / Web Service | Render / Railway / Fly.io | Node.js API hosting with automatic SSL |
| **Blockchain** | EVM Compatible | Ethereum Sepolia / Arbitrum / Polygon | Immutable cryptographic journey anchoring |

---

## 3. Environment Variables Reference

### Backend API Variables (`backend/.env`)

| Variable | Required | Default / Format | Description |
| :--- | :--- | :--- | :--- |
| `NODE_ENV` | Yes | `production` | Enables stack trace sanitization and strict cookie attributes |
| `PORT` | Optional | `5000` | Port on which the Express server listens (Render/Railway set automatically) |
| `DATABASE_URL` | Yes | `postgresql://...` | Supabase connection string (use transaction pooler port 6543 in serverless) |
| `DB_POOL_MAX` | Optional | `10` | Maximum connections in pg pool |
| `JWT_SECRET` | Yes | 64-character hex | 256-bit cryptographic secret for signing authentication JWTs |
| `JWT_EXPIRES_IN` | Optional | `7d` | Lifetime of authentication sessions |
| `FRONTEND_URL` | Yes | `https://your-domain.vercel.app` | Allowed CORS frontend origin (supports comma-separated list) |
| `CORS_ORIGIN` | Optional | `https://your-domain.vercel.app` | Secondary alias for allowed origins |
| `PUBLIC_APP_URL` | Yes | `https://your-domain.vercel.app` | Base URL used to construct canonical QR tracking links |
| `BLOCKCHAIN_RPC_URL` | Yes | `https://rpc.sepolia.org` | RPC endpoint to query and submit EVM transactions |
| `BLOCKCHAIN_CHAIN_ID` | Yes | `11155111` (Sepolia) / `31337` (Local) | EVM Network chain ID |
| `BLOCKCHAIN_CONTRACT_ADDRESS` | Yes | `0x...` (42-char hex) | Deployed `EWasteTracker` smart contract address |
| `BLOCKCHAIN_PRIVATE_KEY` | Optional | `0x...` (64-char hex) | Signer key with `ANCHOR_ROLE` (server only; never expose to frontend) |

### Frontend Variables (`frontend/.env.production`)

> [!CAUTION]
> Never include database connection strings, JWT secrets, or blockchain private keys in frontend environment variables. All variables prefixed with `VITE_` are publicly visible in client-side bundles.

| Variable | Required | Production Value | Description |
| :--- | :--- | :--- | :--- |
| `VITE_API_BASE_URL` | Yes | `https://api.your-domain.com/api` | Base URL of the deployed Express backend |
| `VITE_BLOCKCHAIN_NETWORK` | Optional | `sepolia` / `mainnet` | Target network identifier displayed in UI badges |
| `VITE_ENABLE_MOCK_DATA` | Yes | `false` | Disables demo mocks to enforce live database operations |

---

## 4. Database Setup & Migration Execution

### Step 1: Create Supabase Project
1. Navigate to [https://supabase.com](https://supabase.com) and create an organization and project.
2. Under **Project Settings -> Database**, locate the **Connection string** section.
3. Select **URI** mode and copy the transaction pooler connection string:
   ```
   postgresql://postgres.[PROJECT-REF]:[PASSWORD]@aws-0-[REGION].pooler.supabase.com:6543/postgres
   ```

### Step 2: Validate Migrations in Dry-Run Mode
Execute the built-in migration runner with the `--dry-run` flag to verify all migration files:
```bash
cd backend
npm run migrate:dry
```

### Step 3: Apply Migrations in Production Sequence
Run the sequential migration script:
```bash
cd backend
npm run migrate
```
The runner applies the following SQL migrations in strict ascending order, recording checksums in `schema_migrations`:
- `001_initial_schema.sql`: Core 9 tables (`users`, `collection_centers`, `recyclers`, `ewaste_items`, `pickup_requests`, `shipments`, `journey_events`, `material_recoveries`, `recycling_certificates`, `blockchain_transactions`).
- `002_indexes_and_constraints.sql`: B-tree performance indexes for operational queues and lookup queries.
- `003_row_level_security.sql`: Row Level Security policies ensuring tenant separation.
- `004_customer_workflow_adjustments.sql`: Customer address and contact normalization.
- `005_collection_and_transport.sql`: Transit and collection facility constraints.
- `006_recycler_workflow.sql`: Material yields and certificate uniqueness constraints.
- `007_public_tracking_tokens.sql`: Unguessable 128-bit public tracking tokens and revocation flags.

### Step 4: Database Backups & Point-in-Time Recovery
- Supabase automatically performs daily database backups.
- For production, enable **Point-in-Time Recovery (PITR)** under **Database -> Backups** to allow restoring the database to any individual second in the past 7 to 30 days.
- Manual disaster recovery dump command:
  ```bash
  pg_dump -h db.[PROJECT-REF].supabase.co -U postgres -d postgres -F c -f backup_$(date +%Y%m%d_%H%M%S).dump
  ```

---

## 5. Backend Deployment (Render / Railway)

### Deploying to Render.com
1. Create a new **Web Service** on Render and connect your GitHub repository.
2. Set the following build and run settings:
   - **Root Directory**: `backend`
   - **Environment**: `Node`
   - **Build Command**: `npm install --omit=dev`
   - **Start Command**: `npm start`
   - **Health Check Path**: `/api/health`
3. Add the required Environment Variables listed in Section 3 under the **Environment** tab.
4. Enable **Auto-Deploy** for changes pushed to `main`.

---

## 6. Frontend Deployment (Vercel)

### Deploying to Vercel
1. Connect your repository in the Vercel Dashboard.
2. Configure project settings:
   - **Framework Preset**: `Vite`
   - **Root Directory**: `frontend`
   - **Build Command**: `npm run build`
   - **Output Directory**: `dist`
   - **Install Command**: `npm install`
3. Add Environment Variables:
   - `VITE_API_BASE_URL`: `https://your-api.onrender.com/api`
   - `VITE_ENABLE_MOCK_DATA`: `false`
4. The repository includes `frontend/vercel.json` with client-side SPA route rewrites:
   ```json
   {
     "rewrites": [{ "source": "/(.*)", "destination": "/index.html" }]
   }
   ```
   This ensures deep-links such as `/track/trk_...` and `/dashboard/customer` reload smoothly without 404 errors.

---

## 7. Smart Contract Deployment & Verification

### Step 1: Run Smart Contract Test Suite
Ensure all 20 contract unit tests pass before deployment:
```bash
cd blockchain
npx hardhat test
```

### Step 2: Deploy to EVM Network
For testnet or mainnet deployment, configure network RPC and deployer credentials:
```bash
cd blockchain
npx hardhat run scripts/deploy.js --network sepolia
```
Output:
```
EWasteTracker deployed to: 0x1234567890abcdef1234567890abcdef12345678
Anchor Role granted to deployer address.
```

### Step 3: Grant Anchor Role to Backend Signer
If using a dedicated backend service account distinct from the deployer, grant `ANCHOR_ROLE` using the contract's `grantRole` function:
```bash
npx hardhat run scripts/grant-role.js --network sepolia
```

### Step 4: Update Backend Configuration
Set `BLOCKCHAIN_CONTRACT_ADDRESS` in your production backend environment to the deployed contract address.

---

## 8. Security Hardening & Operational Controls

### Cookie Security & SameSite Configuration
- Authentication cookies (`ewaste_token`) are marked with:
  - `httpOnly: true` (prevents JavaScript/XSS extraction)
  - `secure: true` in production (enforces TLS/HTTPS transmission)
  - `sameSite: 'strict'` in production (prevents CSRF cross-origin leakage)
  - `path: '/'`

### CSRF Protection (`validateOrigin`)
The backend middleware verifies that state-changing requests (`POST`, `PUT`, `PATCH`, `DELETE`) carrying authentication cookies match trusted origins declared in `FRONTEND_URL` / `CORS_ORIGIN`. Non-cookie Bearer tokens remain immune by design.

### Rate Limiting Protection
- Public Tracking Endpoints (`/api/public/tracking/:token`, `/api/public/certificates/:id`): Capped at 100 requests per 15 minutes per IP.
- Authentication Endpoints (`/api/auth/login`, `/api/auth/register`): Capped at 25 requests per 15 minutes per IP in production.

### Zero-PII Public Allowlist
Public tracking and certificate verification responses enforce strict database projection allowlists:
- **Exposed fields**: Device category, brand, model, approximate weight, physical custody milestones, data hashes, on-chain proof statuses, recycler facility name, CPCB license reference, material yields.
- **Strictly stripped**: Customer name, phone number, email address, physical doorstep pickup addresses, serial numbers, customer internal notes, staff actor IDs.

---

## 9. Failure Handling & Blockchain Recovery

### Transactional Outbox Pattern
The backend records every physical lifecycle event in PostgreSQL first. If the blockchain network is congested, experiencing gas spikes, or temporarily unavailable:
1. The database transaction completes successfully with `blockchain_status = 'pending'`.
2. The transaction record is logged in the `blockchain_transactions` table with status `pending` or `failed`.
3. Authorized administrators can inspect failed/pending items via `GET /api/blockchain/transactions` in the Admin Dashboard.
4. Admins can trigger idempotent resubmissions via `POST /api/blockchain/events/:eventId/submit` without creating duplicate journey events or duplicate on-chain registrations.
