# Implementation Progress — E-Waste Trace

Updated: 2026-12-31.

## Completed & Locally Verified

### Infrastructure, Database & Blockchain
- [x] Dedicated local ports configured & verified: Frontend `5188` (`strictPort`), Backend `5088`, Hardhat RPC `8588` (`chainId: 31337`), PostgreSQL `18.7` (`5432` in WSL 2).
- [x] Reliable Windows launcher (`START-BLOCKCHAIN-CP.bat` / `.ps1` & `STOP-BLOCKCHAIN-CP.ps1`) with WSL keepalive and parent-PID tree detection.
- [x] Ordered migrations `001`–`013` applied and reproducible on both `ewaste_dev` and `ewaste_test`.
- [x] Durable PostgreSQL blockchain outbox (`011_blockchain_outbox.sql`, `outbox.service.js`) with `FOR UPDATE SKIP LOCKED`, exponential backoff, and stale-lock recovery.
- [x] Live on-chain receipt verification (`verifyTransactionReceipt` in `blockchain.service.js`) wired into `/api/blockchain/transactions`, `/api/blockchain/events/:eventId`, `/api/ewaste/:id`, `/api/public/tracking/:token`, and `/api/public/certificates/:identifier`.
- [x] Protected off-chain evidence storage (`012_evidence_attachments.sql`, `evidence.service.js`, `evidence.routes.js`, `EvidencePanel.jsx`) verified end-to-end in Chromium with tamper `409`.

### Six-Role Product & Security Fixes
- [x] Removed all hardcoded login credentials and government-domain placeholders (`SEC-01` closed).
- [x] Fixed `collector` and `transporter` login redirects in `frontend/src/lib/routes.js` (previously routed to `/dashboard/recycler` → `403`).
- [x] Fixed zero-PII leak on public tracking (`public.routes.js` redacts doorstep pickup addresses & collector names; verified `piiLeaked=false`).
- [x] Fixed benign `401` console errors on public routes (`AuthContext.jsx` non-secret session hint; protected routes always verify `/auth/me`).
- [x] Removed remaining unsupported `CPCB` / `R2` / `Schedule II` / `Regulatory Oversight` claims across `RecyclerDashboard.jsx`, `AuthorityDashboard.jsx`, and `ItemDetailsPage.jsx`.
- [x] Admin User & Organization Management (`admin.routes.js` + `AdminDashboard.jsx` tabs) verified with live reload persistence, zero exposed `password_hash`, and last-active-admin `409` protection.
- [x] Unified 9-stage lifecycle (`Registration`, `Pickup Request`, `Collection`, `Transportation`, `Intake`, `Inspect`, `Dismantle`, `Recover`, `Complete`) across `LandingPage`, `TrackPage`, `lifecycleStages.js`, `LifecycleTimeline.jsx`, and `ItemDetailsPage.jsx`.

### UI/UX & Print-to-PDF Certificate
- [x] Editorial Deep Petroleum (`#164E57`) hero with animated custom SVG/CSS `HeroTraceVisual`, zero-dependency `<Reveal>` scroll storytelling, and reconciled 9-stage `JourneySequence`.
- [x] De-boxed `CustomerDashboard.jsx`, `CollectionDashboard.jsx`, `TransporterDashboard.jsx`, `RecyclerDashboard.jsx`, `AuthorityDashboard.jsx`, and `AdminDashboard.jsx` with hairline typographic strips and responsive dispatch tables.
- [x] Fixed invisible search input text (`text-white` on `bg-white`) in `CollectionDashboard.jsx` and `Doorstep Pickups` badge contrast in `RecyclerDashboard.jsx`.
- [x] Reusable zero-PII print-to-PDF `CertificateView.jsx` with real embedded QR code, honest `CO₂` disclaimer, and non-regulatory notice (verified `%PDF-`, `136,777` bytes).
- [x] Responsive mobile polish (`DashboardLayout` breadcrumb, inline mobile `Info` buttons) verified with **0 overflow across `1440px`–`360px`**.

## Remaining Before Public Deployment

- [ ] S3 / Cloudflare R2 private evidence storage adapter (`SEC-03`).
- [ ] Ethereum Sepolia testnet contract deployment and block-explorer links.
- [ ] Least-privilege runtime PostgreSQL role + `FORCE ROW LEVEL SECURITY` (`SEC-02`).
- [ ] Forgot-password, email verification, and JWT revocation list (`SEC-05`).
- [ ] Extract inline unit-test fixture branches from backend route modules (`SEC-04`).
- [ ] Remove stray debug screenshot `screenshots/phase3/collector-debug.png` and select curated screenshots before pushing to GitHub.
