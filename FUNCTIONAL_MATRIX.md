# Functional Matrix — E-Waste Trace

Audit date: 2026-12-30.

| Page or route | Role | Feature or interaction | Expected behaviour | Actual behaviour | Status | Severity | Evidence | Recommended fix |
|---|---|---|---|---|---|---|---|---|
| `START-BLOCKCHAIN-CP.bat` | Local Ops | Clean restart + WSL Postgres | Starts WSL keepalive, `5432`, `8588`, `5088`, `5188` | Verified 2 cycles: cold start (`healthy`, `2ms`, login `customer`), idempotent reuse, clean stop | **PASS** | — | Startup verification | Preserve |
| `/login` | All | Clean email/password auth | Zero hardcoded credentials in client bundle | 4 hardcoded `password123` objects & `gov.in` placeholder removed; `0` matches in `frontend/dist/` | **PASS** | — | `LoginPage.jsx` (`4.01 kB`) | Preserve |
| `/register` | Public | Consumer self-registration | Creates `customer` row; blocks privileged roles | Verified (`201`, dup `409`, admin role `403`, invalid `401`) | **PASS** | — | `scripts/acceptance-live.mjs` | Preserve |
| `/api/auth/forgot-password` | Public | Password recovery & email verification | Token/email reset flow | Not implemented | **NOT IMPLEMENTED** | **P2** | `auth.routes.js` | Add before public launch |
| `/` | Public | Homepage visual composition & 3 animations | Single `#F1F0EB` canvas, `#164E57` hero/footer, interactive SVG/CSS | Continuous canvas + 3 working animations | **PASS** | — | `LandingPage.jsx` | Preserve |
| `/track/:publicToken` | Public | Zero-PII QR Device Passport | Device specs, lifecycle, yields, cert, no PII | Verified live (`EW-2026-LAP-7798`, `CERT-2026-REC-14090`) | **PASS** | — | `passport-public-desktop.png` | Preserve |
| `/dashboard/customer` | Consumer | Devices, pickups, events | Real Postgres counts & events | Verified live (`0` errors) | **PASS** | — | `consumer-desktop.png` | Preserve |
| `/dashboard/customer/items/:id` | Consumer | Auth Device Passport + EvidencePanel | Real QR, tx hashes, upload, SHA-256, download | Verified live in Chromium (`15/15 PASS`) | **PASS** | — | `scripts/acceptance-live.mjs` | Preserve |
| `/dashboard/collector` | Collector | Assigned pickups & hub check-in | Queue, confirm, dup `409`, hub receipt | Verified live (`0` errors) | **PASS** | — | `collector-desktop.png` | Preserve |
| `/dashboard/transporter` | Transporter | Shipment manifests & delivery | Dispatch, deliver, plant intake | Verified live (`0` errors) | **PASS** | — | `transporter-desktop.png` | Preserve |
| `/dashboard/recycler` | Recycler | Intake, inspect, dismantle, mass-balance, cert | Enforces sequence & input weight limit | Verified live (`0` errors) | **PASS** | — | `recycler-desktop.png` | Preserve |
| `/dashboard/authority` | Authority | Complaints, evidence request, resolution | Full complaint lifecycle | Verified live end-to-end (`submit → request evidence → respond → resolve → consumer sees RESOLVED`) | **PASS** | — | `scripts/acceptance-live.mjs` | Preserve |
| `/dashboard/admin` | Admin | Live receipt verification | Distinguishes live verified vs historical missing vs RPC outage | Verified live (`2` verified on-chain, `14` historical missing) | **PASS** | — | `blockchain.routes.js`, `AdminDashboard.jsx` | Preserve |
| `/dashboard/admin` (`Users & Access`) | Admin | List/search/filter/create users, toggle status | Never exposes `password_hash`; blocks last-admin deactivation | Verified live (`11` users, `0` hashes exposed, last-admin `409`) | **PASS** | — | `admin.routes.js`, `admin.test.js` (`7/7`) | Preserve |
| `/dashboard/admin` (`Organizations`) | Admin | List & create collection centers / recyclers | Honest `pending` internal onboarding status | Verified live (`1` center, `1` recycler) | **PASS** | — | `admin.routes.js` | Preserve |
| `/api/evidence/*` | Auth | Upload, download, tamper `409` | Magic-byte, SHA-256, orphan cleanup | Backend unit tests + live Chromium upload/reload/download `200` | **PASS** | — | `evidence.test.js`, `acceptance-live.mjs` | Add S3/R2 for cloud |
| `outbox.service.js` | System | Durable Postgres outbox | Transactional enqueue, retry, recovery | Verified live on Postgres + Hardhat `8588` | **PASS** | — | `full_lifecycle.integration.test.js` | Deploy on persistent host |
| Cloud evidence storage | Prod | S3/R2 durable file storage | Private cloud bucket | Local disk only | **NOT IMPLEMENTED** | **P1** | `evidence.service.js` | Add S3/R2 adapter |
