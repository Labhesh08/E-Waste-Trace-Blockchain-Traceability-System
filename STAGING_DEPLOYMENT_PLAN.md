# E-Waste Trace — Zero-Cost Public Staging Deployment Plan

> **Planning & configuration reference only.** No cloud resources have been created, no payment details entered, no contracts deployed, no public showcase repository created, and no additional commits pushed.

---

## 1. Fresh Staging Database Rule
- **Do NOT transfer** local `ewaste_dev` records, historical Hardhat (`31337`) proofs, local `.local-storage/evidence` files, or `.local-run/demo-password.txt`.
- Provision a **brand-new empty Neon PostgreSQL database** for staging.
- Apply migrations `001`–`014` cleanly, bootstrap `ewaste_runtime`, and rely on **per-visitor isolated synthetic demo workspaces** (auto-expiring after 30 minutes).

---

## 2. Verified Free-Tier Provider Matrix

| Layer | Provider | Free-Tier Limits | Credit Card Required? | Quota / Risk Notes |
|---|---|---|---|---|
| **Frontend SPA** | Cloudflare Pages | Unlimited static bandwidth, 500 builds/mo, 1 concurrent, 25 MiB max file, 100k Functions req/day | **No** | SPA fallback included via `frontend/public/_redirects`. |
| **Backend + Workers** | Render Free Web Service | 512 MB RAM, 0.1 CPU, 750 free hrs/mo, 5 GB egress/mo, **spins down after 15 min idle** (~1 min cold start) | **No** *(adding a card enables \$0.15/GB egress overage)* | Ephemeral disk; requires R2 for persistent evidence. Blueprint in `render.yaml`. |
| **PostgreSQL** | Neon Free Serverless | 1 GB storage/project, 100 CU-hrs/mo, 5 GB egress/mo, 5 min scale-to-zero | **No** | Demo cap `DEMO_MAX_ACTIVE_WORKSPACES=50` + 5 min cleanup protects storage. Adaptive outbox idle backoff `300000ms` allows scale-to-zero. |
| **Private Evidence** | Cloudflare R2 (Standard) | 10 GB-month, 1M Class A, 10M Class B, **\$0 egress** | **Often Yes** *(verification/activation card commonly required)* | Demo caps: 10 files/workspace, 2 MB/file. Never enable public bucket URL. |
| **Sepolia Testnet RPC** | Alchemy Free | 30M CU/mo, 300 CUPS (~15 req/s), 5 apps | **No** | Demo workspaces never enqueue on-chain jobs (`skippedDemo: true`), protecting Sepolia ETH & Alchemy CUs. |

**Target recurring cost:** **\$0.00 / month** within free-tier quotas (watch Render 5 GB/mo egress, Neon 100 CU-hrs/mo + 1 GB storage, and R2 card-verification policy).

---

## 3. Exact Step-by-Step Deployment Sequence (Execute Only After Approval)

### Step 1 — Neon PostgreSQL (Fresh Staging DB)
1. Create a new Neon project (free tier, closest region).
2. Copy the **owner/admin** connection string (kept strictly in local shell memory — never committed).
3. Run dry-run and apply migrations `001`–`014`:
   ```powershell
   $env:DATABASE_URL="<NEON_OWNER_URI>"
   npm.cmd run migrate:dry --prefix backend
   npm.cmd run migrate --prefix backend
   ```
4. Execute `database/provision-runtime-role.sql` once in Neon SQL Editor, then set a strong secret password out-of-band:
   ```sql
   ALTER ROLE ewaste_runtime WITH LOGIN PASSWORD '<STRONG_RANDOM_SECRET>';
   ```
5. Build Render's `DATABASE_URL` using **`ewaste_runtime`** (NOT the owner role) with `?sslmode=require`.

### Step 2 — Cloudflare R2 Private Bucket *(Optional — requires card decision)*
1. Create private bucket `<private-staging-bucket>` (keep public access **disabled**).
2. Create an API token scoped strictly to Object Read & Write on that single bucket.

### Step 3 — Ethereum Sepolia Contract *(Optional — after faucet funding)*
1. Create a **dedicated testnet-only wallet** with zero real mainnet funds.
2. Fund via public Sepolia faucet ETH.
3. Configure `SEPOLIA_RPC_URL` (Alchemy) and `DEPLOYER_PRIVATE_KEY` locally (never committed).
4. Deploy `EWasteTracker.sol` using Hardhat (`--network sepolia`) and record the deployed address.
5. Keep `DISABLE_OUTBOX_WORKER=true` until Sepolia deployment is verified.

### Step 4 — Render Free Web Service
1. Connect private repo `Labhesh08/E-Waste-Trace-Blockchain-Traceability-System`.
2. Deploy via `render.yaml` Blueprint (or manual Web Service, Root Directory `backend`, Build `npm ci`, Start `npm start`, Health Check `/api/health`).
3. Populate the `sync: false` secrets in Render Dashboard (**names only below**).
4. Verify:
   - `GET https://<render-api>/api/health` → `200 healthy`
   - `GET https://<render-api>/api/health/db` → `200 healthy`
   - `GET https://<render-api>/api/auth/demo-status` → `200 { demoModeEnabled: true, isolatedWorkspaces: true }`

### Step 5 — Cloudflare Pages Frontend
1. Connect private repo (or upload `frontend/dist`), Build command `npm ci && npm run build`, Root directory `frontend`, Output `dist`.
2. Set `VITE_API_BASE_URL`, `VITE_API_URL`, `VITE_BLOCKCHAIN_NETWORK`, `VITE_ENABLE_MOCK_DATA=false`.
3. Update `FRONTEND_URL`, `CORS_ORIGIN`, `PUBLIC_APP_URL` on Render to the exact `https://<pages-domain>`.
4. Verify SPA reload on `/demo`, `/track/<token>`, `/dashboard/customer`, and downloadable `/E-Waste-Trace-Interactive-User-Guide.pdf`.

---

## 4. Environment Variable Names (No Secret Values)

- **Backend (Render):** `NODE_ENV`, `PORT`, `TRUST_PROXY`, `COOKIE_SAMESITE`, `FRONTEND_URL`, `CORS_ORIGIN`, `PUBLIC_APP_URL`, `DATABASE_URL`, `DB_POOL_MAX`, `JWT_SECRET`, `JWT_EXPIRES_IN`, `ENABLE_DEMO_MODE`, `DEMO_MAX_ACTIVE_WORKSPACES`, `DEMO_MAX_EVIDENCE_PER_WORKSPACE`, `DEMO_MAX_EVIDENCE_SIZE_BYTES`, `DEMO_CLEANUP_INTERVAL_MS`, `OUTBOX_POLL_INTERVAL_MS`, `OUTBOX_IDLE_INTERVAL_MS`, `DISABLE_OUTBOX_WORKER`, `EVIDENCE_STORAGE_DRIVER`, `EVIDENCE_S3_ENDPOINT`, `EVIDENCE_S3_BUCKET`, `EVIDENCE_S3_REGION`, `EVIDENCE_S3_ACCESS_KEY_ID`, `EVIDENCE_S3_SECRET_ACCESS_KEY`, `EVIDENCE_S3_FORCE_PATH_STYLE`, `BLOCKCHAIN_NETWORK`, `BLOCKCHAIN_CHAIN_ID`, `BLOCKCHAIN_RPC_URL`, `BLOCKCHAIN_CONTRACT_ADDRESS`, `BLOCKCHAIN_PRIVATE_KEY`.
- **Frontend (Cloudflare Pages):** `VITE_API_BASE_URL`, `VITE_API_URL`, `VITE_BLOCKCHAIN_NETWORK`, `VITE_ENABLE_MOCK_DATA`.

---

## 5. Health Checks & Rollback Procedure

- **Health checks:** `/api/health` (liveness), `/api/health/db` (Neon Postgres probe), `/api/blockchain/status` (read-only chain probe), `/api/auth/demo-status` (demo capability probe).
- **Immediate demo kill switch (zero redeploy):** Set `ENABLE_DEMO_MODE=false` on Render and restart → `/api/auth/demo-session` & `/api/auth/demo-reset` immediately return `403`.
- **Code rollback:**
  - **Render:** Deploys tab → previous verified deploy → **Rollback**.
  - **Cloudflare Pages:** Deployments tab → previous deployment → **Rollback to this deployment**.
  - **Database:** Migrations `001`–`014` are additive; prefer forward-fix migrations over destructive rollbacks. For Neon emergencies, restore a **Neon branch/point-in-time snapshot** created before migration.
  - **Outbox safety:** Set `DISABLE_OUTBOX_WORKER=true` immediately to halt any chain writes.
