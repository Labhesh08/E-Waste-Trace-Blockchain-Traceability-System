# E-Waste Trace — Zero-Cost Public Staging Deployment Plan

> **Planning document only.** No cloud resources have been created, no billing accounts have been linked, no repository visibility has changed, and no deployment has occurred. The source repository remains **private**.

---

## 1. Architecture & Free-Tier Stack Evaluation

| Layer | Candidate Service | Current Verified Free-Tier Limits | Credit Card Required? | Key Constraints & Fit |
|---|---|---|---|---|
| **Static Frontend** | Cloudflare Pages | Unlimited static bandwidth, 500 builds/mo, 1 concurrent build, 20,000 files, 25 MiB max file, 100k Pages Functions req/day | **No** | Ideal for React/Vite SPA (`frontend/dist`). Zero bandwidth overage risk. |
| **Express API + Workers** | Render Free Web Service | 512 MB RAM, 0.1 CPU, 750 free instance hrs/mo, 5 GB outbound bandwidth/mo, **spins down after 15 min idle** (~1 min cold start) | **No** (free tier; adding a card enables \$0.15/GB overage billing) | Ephemeral local disk (requires R2 for evidence). Single always-eligible free service fits 750 hrs/mo. |
| **PostgreSQL Database** | Neon Free Serverless Postgres | 1 GB storage/project, 100 CU-hrs/mo, 5 GB egress/mo, 10 branches, **scale-to-zero after 5 min idle** (1–2s wake) | **No** | Permanent free tier (unlike Render Postgres 30-day expiry). Works cleanly with adaptive outbox idle backoff. |
| **Private Evidence Storage** | Cloudflare R2 (Standard) | 10 GB-month storage, 1M Class A (`PUT`/`LIST`), 10M Class B (`GET`/`HEAD`), **\$0 egress** | **Often Yes** (payment method commonly required for R2 activation/verification even within free tier) | Matches `evidence.service.js` built-in AWS SigV4 `s3`/`r2` driver cleanly. Keep strictly private (no public bucket URL). |
| **Public Testnet Blockchain** | Ethereum Sepolia via Alchemy Free | 30M CU/mo, 300 CUPS (~15 req/s), 5 apps, test ETH from public faucets | **No** | Immutable public receipts. Prior local Hardhat (`31337`) proofs remain historical and are **not** recoverable on Sepolia. |

### Target Monthly Cost
- **\$0.00 / month** within free-tier quotas across Cloudflare Pages, Render Free, Neon Free, Cloudflare R2 Free (Standard storage), and Alchemy Sepolia Free.
- **Billing-card caveat:** Cloudflare R2 commonly requires a payment method on file to activate even when usage stays strictly inside the 10 GB / 1M / 10M free allowance. If zero card entry is strictly required, defer R2 activation or keep evidence uploads disabled/capped until approved.

---

## 2. Routing, Cookies & Reverse Proxy Strategy

Recommended **same-origin proxy** approach to avoid cross-site cookie friction (`SameSite=Strict`/`Lax`):

1. Deploy `frontend/dist` to Cloudflare Pages.
2. Add a Cloudflare Pages Function proxy route (`/api/*`) forwarding API traffic to the Render backend URL (or deploy both under subdomains of a single domain with `COOKIE_SAMESITE=lax`).
   - If calling Render directly from `*.pages.dev` cross-origin instead, set `COOKIE_SAMESITE=none` (automatically enforces `Secure=true` and `HttpOnly=true` in `backend/src/middleware/auth.js`).
3. On Render, set `TRUST_PROXY=1` so `express-rate-limit` and secure cookie checks read the real client IP behind Render's proxy.

---

## 3. Database Security & Least-Privilege Runtime Setup (`SEC-02`)

1. Run migrations `001`–`014` against Neon using the **admin/owner** connection string.
2. Execute `database/provision-runtime-role.sql` once as the Neon owner/admin role.
3. Out-of-band in the Neon SQL console, enable login with a strong generated password (never committed to Git):
   ```sql
   ALTER ROLE ewaste_runtime WITH LOGIN PASSWORD '<STRONG_RANDOM_SECRET>';
   ```
4. Configure Render's `DATABASE_URL` to connect as **`ewaste_runtime`** (`NOSUPERUSER`, `NOBYPASSRLS`, no DDL rights, cannot alter `schema_migrations`).
5. All 11 tenant-scoped tables enforce `ENABLE + FORCE ROW LEVEL SECURITY` via transaction-local `set_config(..., true)` bound per request inside `AsyncLocalStorage`.

---

## 4. Exact Staging Environment Variables (Names Only — No Secret Values)

### Backend (Render Free Web Service)
| Variable | Staging Value / Guidance |
|---|---|
| `NODE_ENV` | `production` |
| `PORT` | `5088` (or Render-injected `PORT`) |
| `TRUST_PROXY` | `1` |
| `COOKIE_SAMESITE` | `lax` (same-origin proxy) or `none` (cross-origin HTTPS) |
| `FRONTEND_URL` | `https://<staging-pages-domain>` |
| `CORS_ORIGIN` | `https://<staging-pages-domain>` |
| `PUBLIC_APP_URL` | `https://<staging-pages-domain>` |
| `DATABASE_URL` | *(secret — Neon URI using `ewaste_runtime` role with SSL)* |
| `DB_POOL_MAX` | `5` (conservative for 512 MB RAM / free pool) |
| `JWT_SECRET` | *(secret — 64-hex random string)* |
| `JWT_EXPIRES_IN` | `7d` |
| `ENABLE_DEMO_MODE` | `true` (staging only — uses isolated per-visitor workspaces + 30m expiry + admin mutations `403`) |
| `DEMO_CLEANUP_INTERVAL_MS` | `300000` (5 min) |
| `OUTBOX_POLL_INTERVAL_MS` | `5000` |
| `OUTBOX_IDLE_INTERVAL_MS` | `300000` (5 min backoff so Neon can scale to zero) |
| `DISABLE_OUTBOX_WORKER` | `false` (or `true` until Sepolia contract is deployed) |
| `EVIDENCE_STORAGE_DRIVER` | `r2` |
| `EVIDENCE_S3_ENDPOINT` | `https://<ACCOUNT_ID>.r2.cloudflarestorage.com` |
| `EVIDENCE_S3_BUCKET` | `<private-staging-bucket>` |
| `EVIDENCE_S3_REGION` | `auto` |
| `EVIDENCE_S3_ACCESS_KEY_ID` | *(secret — bucket-scoped R2 token)* |
| `EVIDENCE_S3_SECRET_ACCESS_KEY` | *(secret — bucket-scoped R2 token)* |
| `EVIDENCE_S3_FORCE_PATH_STYLE` | `true` |
| `BLOCKCHAIN_NETWORK` | `sepolia` |
| `BLOCKCHAIN_CHAIN_ID` | `11155111` |
| `BLOCKCHAIN_RPC_URL` | *(secret — Alchemy Sepolia HTTPS endpoint)* |
| `BLOCKCHAIN_CONTRACT_ADDRESS` | *(deployed Sepolia `EWasteTracker` address)* |
| `BLOCKCHAIN_PRIVATE_KEY` | *(secret — dedicated testnet-only signer with zero real funds)* |

### Frontend (Cloudflare Pages)
| Variable | Staging Value / Guidance |
|---|---|
| `VITE_API_BASE_URL` | `/api` (if using Pages proxy) or `https://<render-api>/api` |
| `VITE_API_URL` | same as above |
| `VITE_BLOCKCHAIN_NETWORK` | `sepolia` |
| `VITE_ENABLE_MOCK_DATA` | `false` |

---

## 5. Remaining Pre-Staging Blockers & Approval Checklist

Before creating any cloud resource, explicit user approval is required for:
1. Creating the **private** GitHub repository and pushing the reviewed branch.
2. Provisioning free-tier accounts/projects on **Neon**, **Render**, **Cloudflare Pages**, and **Alchemy (Sepolia)**.
3. Deciding whether to authorize a payment method strictly for **Cloudflare R2** activation (still \$0 inside free limits), or deferring live R2 evidence uploads.
4. Executing Sepolia contract deployment using a **dedicated testnet-only deployer wallet** funded with faucet Sepolia ETH only.
5. Remaining code items not blocking isolated staging demo but required before general production launch:
   - `SEC-04`: Extracting inline test-fixture branches from production route modules (currently runtime-gated by the `503` PostgreSQL check outside `NODE_ENV=test`).
   - `SEC-05` (partial): Email verification & password reset flows (JWT `jti` revocation and 30m demo expiry are **now implemented**).
   - Live R2 integration test against a real private bucket once R2 credentials exist (unit SigV4 tests pass locally).
