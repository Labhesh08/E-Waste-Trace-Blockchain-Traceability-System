> **Legacy note (2026-12-28):** This document was written against an earlier project state and may overstate implemented behavior. Use the current [README](../README.md), [project audit](../PROJECT_AUDIT.md), [implementation progress](../IMPLEMENTATION_PROGRESS.md), and the current root-level architecture/security/API notes as the source of truth.

# Blockchain Architecture (Hardhat & Solidity)

This directory houses the smart contracts and deployment scripts for the **E-Waste Journey Tracker** platform, scheduled for implementation in Step 3.

## Overview

The smart contract layer provides immutable provenance and cryptographic auditing across the 9 lifecycle stages:
1. `Registration`
2. `Pickup Request`
3. `Collection`
4. `Transportation`
5. `Recycler Receipt`
6. `Inspection`
7. `Dismantling`
8. `Material Recovery`
9. `Recycling Completion`

## Tech Stack
- **Language**: Solidity (^0.8.24)
- **Framework**: Hardhat
- **Libraries**: OpenZeppelin Contracts (AccessControl, Counters)
- **Local Network**: Hardhat node (http://127.0.0.1:8588)
- **Public Testnet**: Ethereum Sepolia

## Key Contracts (Planned for Step 3)
- `EWasteRegistry.sol`: Maintains registration of laptops and mobile phones, unique e-waste IDs, digital product passports, and serial number bindings.
- `LifecycleTracker.sol`: Records state transitions, actor signatures, geolocation digests, and stage timestamps.
- `RecyclingCertificate.sol`: ERC-721 or verifiable credential minting of official recycling certificates with material recovery yields (Cu, Au, Al, Co).

## Development Roadmap
- Step 1: Project foundation & directory architecture (Complete)
- Step 2: Database schema & Express authentication
- Step 3: Hardhat setup, Solidity contracts, local deployment & ethers.js integration
- Step 4: Sepolia testnet deployment & verification
