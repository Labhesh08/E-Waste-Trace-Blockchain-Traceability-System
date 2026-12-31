<div align="center">
  <img src="assets/readme/header.svg" alt="E-Waste Trace" width="100%" />

  <p>
    <a href="#walkthrough">Walkthrough</a> •
    <a href="#what-this-project-does">About</a> •
    <a href="#features">Features</a> •
    <a href="#tech-stack">Tech Stack</a> •
    <a href="#the-six-roles">Roles</a> •
    <a href="#how-it-works">How It Works</a> •
    <a href="#run-it-locally">Setup</a> •
    <a href="#test-results">Tests</a> •
    <a href="#author">Author</a>
  </p>
</div>

> **Current status:** This app runs locally right now (PostgreSQL 18.7 + local Hardhat blockchain). Cloud hosting will be added later — there is no live public link yet. Certificates created by this app are tracking records only, **not** official government, CPCB, or R2 certificates.

---

## Walkthrough

<div align="center">
  <img src="assets/readme/demo-walkthrough.gif" alt="E-Waste Trace Walkthrough" width="100%" />
  <br />
  <sub>12-slide walkthrough captured from the real running app using test data only.</sub>
</div>

---

## What This Project Does

When you give away an old laptop or phone for recycling, you usually have no idea where it ends up. Most tracking sheets are manual, easy to edit, and don't tell the owner if the device was actually dismantled safely.

**E-Waste Trace** tracks old electronics step by step — from the moment a user registers a device until it is dismantled, materials are recovered, and a recycling certificate is generated.

---

## Features

Everything E-Waste Trace does, in one place:

- **6 separate role workspaces:** Dedicated views for Consumer, Collector, Transporter, Recycler, Authority, and Admin — each user only sees the tools and actions allowed for their role.
- **9-stage tracked lifecycle:** Follows every device from registration, pickup request, collection, transport, recycler intake, inspection, dismantling, and material recovery through completion — plus cancellations, failed pickups, rejected deliveries, disputes, and revoked certificates.
- **Mass-balanced recovery tracking:** Recyclers cannot record recovered material weights higher than the device's actual input weight.
- **Safe isolated demo mode (`/demo`):** Anyone can try all 6 roles with no password required. Each visitor gets their own separate 30-minute sandbox with a role switcher, `Reset Sandbox` button, and in-app **Quick Guide**. Demo sandboxes cannot see each other's data, cannot alter system users, and clean themselves up automatically when expired.
- **Zero-PII QR device passports (`/track/:token`):** Uses a random public token so anyone can scan and check a device's journey without seeing personal names, emails, or home addresses.
- **Print-to-PDF recycling certificates:** Built directly from saved database records with a QR code pointing back to the passport. Does **not** invent fake CO₂ savings numbers.
- **Evidence vault with tamper detection:** Supports JPEG, PNG, WebP, and PDF uploads (checks actual file bytes, not just extensions). Stores files safely via PostgreSQL `BYTEA`, local disk, or an S3-compatible adapter with quota caps. Every download re-checks the SHA-256 hash — if even 1 byte changes, it blocks the download and returns **`HTTP 409 Conflict`**.
- **Complaints & dispute handling:** Consumers can raise issues, authority users can request proof, recyclers can respond, and decisions are logged cleanly.
- **Honest live blockchain verification:** Checks the active chain directly for real receipts, contract address, logs, and SHA-256 digests instead of blindly trusting a "confirmed" flag in PostgreSQL. Only random `bytes32` hashes go on-chain — never personal data.
- **Durable blockchain job queue (outbox):** Saves anchoring jobs in PostgreSQL so HTTP requests stay fast even if the blockchain node is slow or offline. Demo sandboxes never send real blockchain transactions.
- **Security & privacy built in:** `bcryptjs` password hashing, HttpOnly JWT cookies with instant token revocation (`revoked_tokens`), PostgreSQL **`ENABLE + FORCE ROW LEVEL SECURITY`**, Helmet headers, strict CORS + CSRF checks, rate limiting, parameterized SQL, and fail-closed `HTTP 503` responses if the database goes down.
- **Interactive PDF User Guide:** **[Download E-Waste Trace — Interactive User Guide (PDF, 14 pages)](frontend/public/E-Waste-Trace-Interactive-User-Guide.pdf)** with clickable table of contents and bookmarks.

---

## Tech Stack

| Layer | Technologies |
|---|---|
| **Frontend** | <img src="https://img.shields.io/badge/React_19-087F8C?style=flat-square&logo=react&logoColor=white" alt="React 19" /> <img src="https://img.shields.io/badge/Vite-164E57?style=flat-square&logo=vite&logoColor=white" alt="Vite" /> <img src="https://img.shields.io/badge/React_Router_7-334155?style=flat-square&logo=reactrouter&logoColor=white" alt="React Router" /> <img src="https://img.shields.io/badge/Tailwind_CSS-087F8C?style=flat-square&logo=tailwindcss&logoColor=white" alt="Tailwind CSS" /> <img src="https://img.shields.io/badge/Zod-164E57?style=flat-square&logo=zod&logoColor=white" alt="Zod" /> |
| **Backend** | <img src="https://img.shields.io/badge/Node.js-334155?style=flat-square&logo=nodedotjs&logoColor=white" alt="Node.js" /> <img src="https://img.shields.io/badge/Express_4-164E57?style=flat-square&logo=express&logoColor=white" alt="Express" /> <img src="https://img.shields.io/badge/JWT_Auth-087F8C?style=flat-square&logo=jsonwebtokens&logoColor=white" alt="JWT" /> <img src="https://img.shields.io/badge/bcryptjs-334155?style=flat-square" alt="bcryptjs" /> <img src="https://img.shields.io/badge/Helmet-164E57?style=flat-square" alt="Helmet" /> |
| **Database** | <img src="https://img.shields.io/badge/PostgreSQL_18.7-164E57?style=flat-square&logo=postgresql&logoColor=white" alt="PostgreSQL" /> <img src="https://img.shields.io/badge/FORCE_RLS-087F8C?style=flat-square" alt="FORCE RLS" /> <img src="https://img.shields.io/badge/BYTEA_Storage-334155?style=flat-square" alt="BYTEA Storage" /> |
| **Blockchain** | <img src="https://img.shields.io/badge/Solidity_0.8.24-087F8C?style=flat-square&logo=solidity&logoColor=white" alt="Solidity" /> <img src="https://img.shields.io/badge/OpenZeppelin-164E57?style=flat-square&logo=openzeppelin&logoColor=white" alt="OpenZeppelin" /> <img src="https://img.shields.io/badge/Hardhat_31337-334155?style=flat-square&logo=ethereum&logoColor=white" alt="Hardhat" /> <img src="https://img.shields.io/badge/ethers.js_v6-087F8C?style=flat-square" alt="ethers.js" /> |
| **Testing & Tools** | <img src="https://img.shields.io/badge/Playwright-164E57?style=flat-square&logo=playwright&logoColor=white" alt="Playwright" /> <img src="https://img.shields.io/badge/Node_Test-334155?style=flat-square&logo=nodedotjs&logoColor=white" alt="Node Test" /> <img src="https://img.shields.io/badge/Supertest-087F8C?style=flat-square" alt="Supertest" /> <img src="https://img.shields.io/badge/Gitleaks-164E57?style=flat-square" alt="Gitleaks" /> <img src="https://img.shields.io/badge/Python_Pillow-334155?style=flat-square&logo=python&logoColor=white" alt="Pillow" /> |

---

## The Six Roles

| Role | Route | What they do |
|---|---|---|
| **Consumer** (`customer`) | `/dashboard/customer` | Register laptops/phones, request pickups, upload proof files, check status, print certificates, raise complaints |
| **Collector** (`collector`) | `/dashboard/collector` | View assigned pickups, schedule dates, confirm handover and weight, mark arrival at the collection hub |
| **Transporter** (`transporter`) | `/dashboard/transporter` | Handle shipments between the hub and recycling plant, mark dispatch and delivery |
| **Recycler** (`recycler`) | `/dashboard/recycler` | Receive devices, inspect them, log safe dismantling, enter recovered material weights, issue certificates |
| **Authority** (`authority`) | `/dashboard/authority` | Review complaints, ask recyclers for proof, check hash mismatches, close disputes, revoke certificates |
| **Admin** (`admin`) | `/dashboard/admin` | Check live blockchain receipts, manage users and organizations, monitor background jobs *(read-only in demo mode)* |

---

## Device Lifecycle

```mermaid
stateDiagram-v2
  [*] --> Registration: 1. Consumer adds device
  Registration --> PickupRequest: 2. Pickup requested
  PickupRequest --> Collection: 3. Picked up & hub check-in
  Collection --> Transportation: 4. Sent to recycler
  Transportation --> Intake: 5. Recycler receives it
  Intake --> Inspect: 6. Inspection done
  Inspect --> Dismantle: 7. Safely dismantled
  Dismantle --> Recover: 8. Materials weighed
  Recover --> Complete: 9. Certificate issued
  Complete --> [*]
```

---

## How It Works

```mermaid
flowchart LR
  User["Browser / QR Scan"] --> UI["React 19 + Vite (Port 5188)"]
  UI -->|"/api proxy + HttpOnly cookie"| API["Express API (Port 5088)"]
  API --> PG[("PostgreSQL 18.7 (Migrations 001–015, RLS)")]
  API --> Vault["File Storage (Local / Postgres BYTEA / S3-compatible)"]
  API --> Outbox["Job Queue (Outbox Worker)"]
  Outbox -->|ethers.js| Chain["EWasteTracker.sol (Hardhat 8588)"]
  API -->|Live receipt check| Chain
```

### Checking blockchain proofs honestly

```mermaid
sequenceDiagram
  participant UI as App UI
  participant API as Backend
  participant DB as PostgreSQL
  participant RPC as Blockchain Node

  UI->>API: Open device / proof details
  API->>DB: Read saved hash & tx hash
  API->>RPC: Ask the chain for the real receipt
  alt Node is offline
    API-->>UI: Node unavailable (not shown as failed)
  else Receipt not found on current chain
    API-->>UI: Missing on chain (historical record)
  else Hash or contract does not match
    API-->>UI: Integrity mismatch
  else Everything matches
    API-->>UI: Verified on-chain
  end
```

---

## Run It Locally

### What you need
- **Node.js 20+** and **npm 10+**
- **PostgreSQL 14+** (tested with **PostgreSQL 18.7** in WSL 2 Ubuntu on Windows)

### Ports used
- Frontend (Vite): `http://127.0.0.1:5188`
- Demo page: `http://127.0.0.1:5188/demo` *(set `ENABLE_DEMO_MODE=true` in `backend/.env`)*
- Backend API (Express): `http://127.0.0.1:5088`
- Hardhat local chain: `http://127.0.0.1:8588` (`chainId: 31337`)
- PostgreSQL: `127.0.0.1:5432`

### Setup steps

```powershell
# 1. Install packages
npm.cmd ci --prefix backend
npm.cmd ci --prefix frontend
npm.cmd ci --prefix blockchain

# 2. Set up PostgreSQL in WSL 2 Ubuntu (replace <PROJECT_PATH> with your folder path)
wsl -d Ubuntu -- bash "/mnt/c/<PROJECT_PATH>/scripts/setup-wsl-postgres.sh"

# 3. Fill in backend/.env and frontend/.env using .env.example
#    Set JWT_SECRET (32+ random characters), DATABASE_URL, ENABLE_DEMO_MODE=true,
#    and EVIDENCE_STORAGE_DRIVER=postgres

# 4. Run database migrations (001 to 015) — skip legacy database/seed.sql
npm.cmd run migrate:dry --prefix backend
npm.cmd run migrate --prefix backend

# 5. Optional: create local test accounts (password saved privately in .local-run/demo-password.txt)
Push-Location backend; node scripts/provision-demo-accounts.js; Pop-Location

# 6. Start and stop the app
.\START-BLOCKCHAIN-CP.bat
.\STOP-BLOCKCHAIN-CP.bat
```

---

## Test Results

```powershell
npm.cmd run test:unit --prefix backend        # Backend unit tests
npm.cmd test --prefix blockchain              # Smart contract tests
npm.cmd run build --prefix frontend           # Production frontend build
node scripts/verify-demo-isolation.mjs        # Two-visitor RLS isolation test
node scripts/verify-postgres-evidence.mjs     # BYTEA upload, tamper 409 & limits test
node scripts/acceptance-live.mjs              # End-to-end complaint & evidence test
```

| Check | Result |
|---|---|
| Backend unit tests | **229 / 229 passed** (`44` suites) |
| Solidity smart contract tests | **20 / 20 passed** |
| Frontend production build | **Passed** (no warnings) |
| Live 6-role browser check | **Passed** (`0` console errors, `0` failed requests, no PII leaked) |
| Demo workspace isolation (`FORCE RLS`) | **21 / 21 passed** |
| PostgreSQL `BYTEA` evidence & quotas | **Passed** (tamper returns `409`, 6 parallel uploads → `4×201, 2×429`, `0` leftover files) |
| Live acceptance suite | **15 / 15 passed** |
| Gitleaks secret check | **No secrets exposed** |

---

## Known Limitations (Plain & Honest)

1. **Runs locally only for now.** There is no live hosted website yet — I plan to deploy it later when I have time.
2. **Local blockchain resets on restart.** Because Hardhat runs in memory on your computer, restarting it clears old transactions. The app honestly marks those older records as *"Missing on chain"* instead of faking a green checkmark.
3. **Blockchain cannot verify physical work.** It checks that digital records weren't quietly changed after saving, not what happened inside a real warehouse.
4. **No CO₂ saved numbers yet.** Instead of guessing fake savings numbers, the certificate simply says *"Not currently calculated."*
5. **No email reset / email verification yet.** Logging out revokes tokens immediately, and demo sessions auto-expire after 30 minutes, but "forgot password" emails are not built yet.
6. **Not an official government app.** Recycling certificates here are operational tracking records, not CPCB or R2 government approvals.

---

## What's Next

- Deploy the app to free-tier cloud hosting (already prepared with PostgreSQL `BYTEA` storage, `FORCE RLS`, and safe demo caps).
- Connect a public Ethereum testnet (Sepolia) so verification links work permanently in a public block explorer.
- Add forgot-password and email verification flows.
- Add CO₂ estimate calculations once backed by proper documented formulas.

---

## Author

**Labhesh Sarode** — [@Labhesh08](https://github.com/Labhesh08)

If you found this project useful or interesting, feel free to check out the repo and give it a star.
