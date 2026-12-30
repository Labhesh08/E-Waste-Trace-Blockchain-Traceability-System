> **Legacy note (2026-12-28):** This document was written against an earlier project state and may overstate implemented behavior. Use the current [README](../README.md), [project audit](../PROJECT_AUDIT.md), [implementation progress](../IMPLEMENTATION_PROGRESS.md), and the current root-level architecture/security/API notes as the source of truth.

# Product Requirements Document (PRD)

## Project Name: E-Waste Journey Tracker
**Status**: Step 1 Complete (Foundation)  
**Target Environment**: Laptop & Mobile Browsers (Responsive Web, Strict Non-PWA)  
**Target Hardware Tracked**: Laptops and Mobile Phones

---

## 1. Executive Summary
The **E-Waste Journey Tracker** is a production-style web platform designed to eliminate the opacity, counterfeit disposal certifications, and hazardous informal dumping prevalent in electronic waste management. By attaching a cryptographic digital passport to retired **laptops** and **mobile phones**, the platform tracks hardware across 9 standardized custody stages, verifies state transitions via **Ethereum smart contracts**, and certifies circular material recovery (copper, gold, cobalt, aluminum, and plastics).

---

## 2. Problem Statement
1. **Informal Sector Leakage**: Over 80% of global e-waste is processed through unregulated informal channels using hazardous open-air acid baths and open burning, harming workers and releasing neurotoxins.
2. **Double-Counting & Fraud**: Enterprises purchasing Extended Producer Responsibility (EPR) recycling certificates frequently encounter forged disposal slips with zero physical traceability.
3. **Lack of Consumer Transparency**: Individuals surrendering old laptops and smartphones have no visibility into whether their devices were safely dismantled, refurbished, or dumped.
4. **Precious Metal Loss**: Millions of dollars in critical raw materials (gold, copper, lithium, cobalt) are lost annually due to unmonitored recycling yields.

---

## 3. User Personas & Roles

### 3.1. Individual & Enterprise Customer
- **Need**: Easily register old laptops and smartphones, request secure doorstep pickup, track journey in real-time, and download an official green recycling certificate with carbon offset metrics.
- **Access**: Customer Portal (`/dashboard/customer`).

### 3.2. Collection & Logistics Partner
- **Need**: View assigned pickup queues, verify physical device handovers by scanning QR codes at customer doorsteps, and assemble custody manifests for transit to authorized processing plants.
- **Access**: Collection Dashboard (`/dashboard/collection`).

### 3.3. Certified Recycler Facility
- **Need**: Log bulk intake shipments, perform hazard inspections (battery safe discharge), supervise component disassembly lines, record recovered precious metal yields, and mint recycling completion certificates.
- **Access**: Recycler Dashboard (`/dashboard/recycler`).

### 3.4. Environmental Auditor & Platform Administrator
- **Need**: Monitor network-wide intake vs. recycling ratios, audit cryptographic blockchain timestamps, identify bottlenecks, and generate compliance reports for environmental protection agencies.
- **Access**: Admin Dashboard (`/dashboard/admin`).

### 3.5. General Public & Second-Hand Buyers
- **Need**: Verify any device's lifecycle history and authenticity by entering its unique E-Waste ID or scanning its physical QR code without logging in.
- **Access**: Public Tracker (`/track`).

---

## 4. The 9-Stage Custody Lifecycle

| Stage # | Stage Name | Trigger / Action | On-Chain Record |
| :---: | :--- | :--- | :--- |
| **1** | **Registration** | Customer enters serial number, specs, and condition | Asset ID, timestamp, owner hash |
| **2** | **Pickup Request** | Dispatch algorithm schedules logistics route | Slot reservation digest |
| **3** | **Collection** | Logistics rider scans QR code at doorstep | Custody transfer signature |
| **4** | **Transportation** | Cargo van departs hub with sealed batch manifest | Transit batch ID & route hash |
| **5** | **Recycler Receipt** | Intake operator weighs and logs incoming hardware | Plant intake timestamp & weight |
| **6** | **Inspection** | Specialist tests battery health and sorts hazards | Hazard classification & integrity log |
| **7** | **Dismantling** | Mechanical disassembly separates PCB, chassis, screen | Disassembly line identifier |
| **8** | **Material Recovery**| Chemical/hydrometallurgical extraction of Cu, Au, Co | Quantified gram weights of recovered metals |
| **9** | **Recycling Completion**| System issues certified completion proof | Smart contract mints certificate hash |

---

## 5. Functional Requirements

### 5.1. Identification & QR Tracking
- Every registered laptop or phone receives a human-readable unique code (e.g. `EW-2025-LAP-0891`).
- The system generates an in-browser scannable QR code encoding the deep-link verification URL.
- Mobile browsers can simulate or trigger camera-based QR scanning directly in the web UI.

### 5.2. Blockchain Proof of Custody
- State transitions are recorded as transactions in a Solidity smart contract deployed initially on a local Hardhat test node, followed by Ethereum Sepolia testnet.
- Each event stores: `assetId`, `stageId`, `actorAddress`, `locationDigest`, `timestamp`, and `dataHash`.
- Anyone can verify the transaction hash on an open block explorer.

### 5.3. Material Recovery Accounting
- Recyclers input actual recovered gram weights:
  - Copper (g / kg)
  - Aluminum (g / kg)
  - Gold (g)
  - Cobalt (g)
  - High-grade plastics (g)
- The platform calculates estimated CO₂ greenhouse gas offset equivalent based on virgin extraction avoidance factors.

### 5.4. Role-Based Access Control (RBAC)
- Secure JWT-based authentication with bcrypt password hashing.
- Four distinct roles: `customer`, `collection`, `recycler`, `admin`.
- Role-specific UI layouts and API permission middlewares.

---

## 6. Non-Functional Requirements

### 6.1. Mobile Responsiveness & Zero PWA
- **Strict Non-PWA Mandate**: No service workers, no web manifest, no PWA install prompts, no offline service worker caching.
- Tested and styled for viewports from 320px, 375px, 390px, 430px (iPhone & Android browsers) to tablets and widescreen laptops.
- Touch targets strictly meet the minimum 44px standard.
- Zero horizontal scrolling or viewport overflow.

### 6.2. Performance
- First Contentful Paint (FCP) < 1.0s.
- Largest Contentful Paint (LCP) < 2.0s on 4G networks.
- Clean Vite bundle chunking with tree-shaking.

### 6.3. Security & Privacy
- Zero plaintext credentials stored; all passwords hashed with bcrypt (salt rounds: 10).
- All sensitive environment keys isolated in `.env` files omitted from version control.
- Input validation on both client (Zod) and server.
- SQL injection prevention via parameterized queries in `pg`.

---

## 7. Phased Implementation Roadmap

- **Step 1 (Current)**: Foundation, responsive layouts, 9-stage stepper, UI design system, mock demo data, Express API foundation, and automated health checks.
- **Step 2**: Supabase PostgreSQL database integration, user authentication with JWT/bcrypt, and REST API endpoints for device registration and custody transitions.
- **Step 3**: Hardhat blockchain setup, Solidity smart contracts (`EWasteRegistry.sol`), local deployment, and ethers.js web3 integration.
- **Step 4**: Browser-based QR code generation & scanning, Sepolia testnet deployment, cryptographic hash verification, and downloadable PDF recycling certificates.
- **Step 5**: Comprehensive end-to-end integration testing, QA validation, and production optimization.
