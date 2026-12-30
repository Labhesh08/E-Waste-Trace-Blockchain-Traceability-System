> **Legacy note (2026-12-28):** This document was written against an earlier project state and may overstate implemented behavior. Use the current [README](../README.md), [project audit](../PROJECT_AUDIT.md), [implementation progress](../IMPLEMENTATION_PROGRESS.md), and the current root-level architecture/security/API notes as the source of truth.

# Blockchain Smart Contract & Backend Integration Specification

This document details the blockchain architecture, cryptographic proof generation, backend anchoring pipeline, verification mechanism, and deployment procedures implemented for the **Blockchain-Based E-Waste Journey Tracker** (Step 7).

---

## 1. Architectural Philosophy & Zero-PII Policy

### The Division of Concerns
- **Primary Data Store (PostgreSQL / Supabase)**: The operational PostgreSQL database remains the single source of truth for application state, business logic, customer relationships, device identifiers (serial numbers, device notes), logistics coordinates (pickup addresses, contact phones), personnel assignments, inspection notes, and recycling yield logs.
- **Cryptographic Trust Anchor (Ethereum / Local Hardhat EVM)**: The blockchain acts strictly as an immutable public audit ledger. It stores cryptographic proofs (SHA-256 hashes represented as EVM `bytes32` values) and minimal non-sensitive operational metadata (item ID hash, event ID hash, event type string, block timestamp, and submitting authority address).

```text
┌─────────────────────────────────────────────────────────────────────────────┐
│                            OPERATIONAL DOMAIN                               │
│                                                                             │
│  PostgreSQL Database (Supabase)                                             │
│  - Customer & Recycler Profiles (PII)                                      │
│  - Device Serial Numbers & Pickup Addresses (PII)                           │
│  - Inspection Findings & Yields                                             │
│  - Full Journey Events History                                              │
└──────────────────────────────────────┬──────────────────────────────────────┘
                                       │
                      Canonical Serialization (v1)
                    Deterministic SHA-256 Digest (Zero PII)
                                       │
                                       ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                            BLOCKCHAIN DOMAIN                                │
│                                                                             │
│  EWasteTracker Smart Contract (Hardhat EVM / Sepolia)                       │
│  - Item Hash: bytes32 (SHA-256(item_id))                                    │
│  - Event Hash: bytes32 (SHA-256(event_id))                                  │
│  - Data Hash: bytes32 (Deterministic Event Payload Digest)                  │
│  - Event Type: string ("COLLECTION", "DISMANTLING", etc.)                   │
│  - Submitter: address (Authorized Backend Signer)                           │
│  - Block Timestamp: uint256                                                 │
└─────────────────────────────────────────────────────────────────────────────┘
```

> **Strict Non-PII Invariant:**
> Under no circumstances are customer names, phone numbers, email addresses, pickup street addresses, device serial numbers, or raw internal documents written to the blockchain or included in the hashed payload. Any attempt to verify an item against the blockchain operates purely on zero-knowledge cryptographic hashes.

---

## 2. Smart Contract Architecture (`EWasteTracker.sol`)

The smart contract is located at `blockchain/contracts/EWasteTracker.sol`. It is built for Solidity `0.8.24` and utilizes OpenZeppelin v5.0 contracts for standard access control and emergency pause capabilities.

### 2.1 Inheritance & Roles
- **`AccessControl`**:
  - `DEFAULT_ADMIN_ROLE`: Authorized to grant/revoke roles and execute administrative emergency functions (`pause` / `unpause`).
  - `ANCHOR_ROLE`: Authorized role for backend relayers to execute write transactions (`registerItem` and `recordJourneyProof`).
- **`Pausable`**: Enables emergency circuit breakers halting new state mutations if an operational or security anomaly is detected, while allowing read/verification calls to continue uninterrupted.

### 2.2 Storage Data Structures
```solidity
struct ItemRegistration {
    bytes32 itemIdHash;       // SHA-256 digest of item UUID
    uint256 registeredAt;     // Block timestamp
    address registeredBy;     // Submitting authority
    bool isRegistered;        // Existence flag
}

struct JourneyProof {
    bytes32 eventIdHash;      // Unique event UUID hash (idempotency key)
    bytes32 itemIdHash;       // Target item hash
    bytes32 dataHash;         // Deterministic SHA-256 digest of event payload
    string eventType;         // Standard lifecycle stage identifier
    uint256 blockTimestamp;   // Block timestamp when anchored
    address submittedBy;      // Submitting relayer address
}
```

### 2.3 Core Contract Functions
1. `registerItem(bytes32 itemIdHash)`:
   - Registers an opaque e-waste item identifier.
   - Enforces `onlyRole(ANCHOR_ROLE)` and `whenNotPaused`.
   - Prevents duplicate registration with custom error `ItemAlreadyRegistered()`.
   - Emits `ItemRegistered(itemIdHash, registeredBy, registeredAt)`.

2. `recordJourneyProof(bytes32 eventIdHash, bytes32 itemIdHash, bytes32 dataHash, string calldata eventType)`:
   - Records an immutable lifecycle proof.
   - Requires item to already be registered (`ItemNotRegistered()`).
   - Rejects zero hashes (`ZeroHashNotAllowed()`).
   - Enforces absolute idempotency: an `eventIdHash` cannot be recorded twice (`DuplicateEventProof()`).
   - Emits `JourneyProofRecorded(eventIdHash, itemIdHash, dataHash, eventType, blockTimestamp, submittedBy)`.

3. `getProof(bytes32 eventIdHash) external view returns (JourneyProof memory)`:
   - Retrieves the full proof record by its unique event ID hash.
   - Reverts with `EventNotFound()` if the proof does not exist.

4. `getItemProofs(bytes32 itemIdHash) external view returns (JourneyProof[] memory)`:
   - Returns all historical lifecycle proofs anchored for the given item.

5. `getItemProofCount(bytes32 itemIdHash) external view returns (uint256)`:
   - Returns the total count of proofs anchored for an item.

6. `isItemRegistered(bytes32 itemIdHash) external view returns (bool)`:
   - Checks if an item identifier hash has been anchored.

---

## 3. Cryptographic Hash Format & Versioning (`hashing.service.js`)

To guarantee that the backend and external audit tools can deterministically reproduce and verify hashes, hashing uses a strict canonicalization standard.

### 3.1 Hash Version: `v1`
All payloads hashed under this version adhere to the following specification:
1. **Excluded Fields**:
   - Primary database surrogate keys (`id` inside metadata)
   - Operational relational foreign keys (`user_id`, `collector_id`, `transporter_id`, `facility_id`, `recycler_id`)
   - Personal Identifiable Information (`customer_name`, `phone`, `address`, `email`, `serial_number`)
   - Internal processing metadata (`created_at`, `updated_at`, `notes`, `internal_memo`)
2. **Canonical Fields Included**:
   - `hash_version`: Constant string `"v1"`
   - `event_id`: UUID string of the journey event
   - `item_id`: UUID string of the e-waste item
   - `event_type`: Stage identifier (e.g. `"REGISTRATION"`, `"COLLECTION"`, `"DISMANTLING"`)
   - `status_transition`: Array of `[from_status, to_status]`
   - `event_timestamp`: UTC ISO 8601 string (`YYYY-MM-DDTHH:mm:ss.sssZ`)
   - `sanitized_metadata`: Key-sorted object containing only technical non-sensitive metrics (e.g. `device_category`, `weight_grams`, `components_count`, `recovered_materials_summary`).
3. **Deterministic Key Sorting**:
   All dictionary keys are recursively sorted alphabetically before serialization (`JSON.stringify(canonicalObj)`).
4. **Encoding & Digest**:
   - The canonical JSON string is encoded via UTF-8.
   - SHA-256 digest produces a 64-character lowercase hex string (`0x...`).
   - Represented as EVM `bytes32` for on-chain compatibility.

### 3.2 Canonical Payload Example (v1)
```json
{
  "event_id": "4a71b123-e18e-4f16-b8cb-46b0e8b2bcf4",
  "event_timestamp": "2026-10-25T14:30:00.000Z",
  "event_type": "COLLECTION",
  "hash_version": "v1",
  "item_id": "c168ff92-664f-42da-91bb-59f77f52f3dc",
  "sanitized_metadata": {
    "action": "doorstep_pickup_completed",
    "verification_method": "qr_code"
  },
  "status_transition": ["pickup_scheduled", "collected"]
}
```
**Computed SHA-256 Digest**: `0x7b58c734dae6e69b82bf9df1979aa746a5df42b033e6fa9a8e99e288d61394a1`

---

## 4. Backend Anchoring Pipeline & Failure Recovery

### 4.1 Transactional Outbox Pattern
A relational database transaction cannot be atomically committed with an asynchronous blockchain network broadcast. To resolve this:

1. **Local State Commitment**:
   - The operational workflow (e.g., collector confirms pickup) executes inside a PostgreSQL database transaction.
   - The `journey_events` record is created.
   - A companion `blockchain_transactions` record is created with `status = 'pending'`.
   - The PostgreSQL transaction commits immediately. The client API response is fast and reliable.

2. **Asynchronous Proof Anchoring**:
   - The backend service (`anchoring.service.js`) triggers an asynchronous anchoring task.
   - It checks whether the item is registered on-chain. If not, it executes `registerItem()`.
   - It checks whether `recordJourneyProof()` has already been confirmed on-chain for the event ID (idempotency safety check).
   - If not yet recorded, it broadcasts the transaction with the configured gas parameters.

3. **Status Progression**:
   - On confirmation (`receipt.status === 1`):
     - `blockchain_transactions` updated to `status = 'confirmed'`, storing `transaction_hash`, `block_number`, and `gas_used`.
     - `journey_events` updated to `blockchain_confirmed = true`.
   - On error or RPC offline timeout:
     - `blockchain_transactions` updated to `status = 'failed'` with `last_error` message and `retry_count` incremented.
     - **The operational journey event remains fully intact and operational in PostgreSQL.**
     - The event is marked with proof status `failed`, enabling honest admin observability and retry.

### 4.2 Idempotency & Safe Retries
To prevent accidental duplicate submissions caused by RPC timeouts, server restarts, or concurrent retries:
1. `recordJourneyProof` on the smart contract enforces that each `eventIdHash` can only be written once.
2. The backend queries `contract.getProof(eventIdHash)` before broadcasting any write.
3. If an on-chain proof is already discovered, the backend marks the local database transaction `confirmed` with the existing receipt data without broadcasting a duplicate transaction.

---

## 5. Public & Admin Verification APIs

### 5.1 Endpoints Overview
| Method | Path | Access | Purpose |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/blockchain/status` | Public / Admin | Node connectivity, block height, contract address, metrics |
| `GET` | `/api/blockchain/transactions` | Admin | Paginated table of blockchain transactions with status filtering |
| `GET` | `/api/blockchain/events/:eventId` | Admin / Staff | Audit detail comparing database event against on-chain proof |
| `POST`| `/api/blockchain/events/:eventId/submit`| Admin | Safe retry submission for pending or failed proofs |
| `GET` | `/api/ewaste/:id/verification` | Public / Authed | Public integrity report verifying item lifecycle against blockchain proofs |

### 5.2 Verification Logic (`verifyEventProof`)
When verifying an event, the system performs a three-way consistency check:
1. **Local Recomputation**: Re-computes the canonical SHA-256 data hash from the stored PostgreSQL journey event record using the specified `hash_version`.
2. **On-Chain Proof Retrieval**: Fetches the stored `JourneyProof` from the smart contract via `contract.getProof(eventIdHash)`.
3. **Cryptographic Equality**:
   - Confirms `storedOnChainProof.dataHash === recomputedLocalDataHash`.
   - Confirms `storedOnChainProof.itemIdHash === computedItemIdHash`.
   - Confirms `storedOnChainProof.eventType === storedEventType`.
4. **Honest Status Assignment**:
   - `verified`: On-chain proof exists and all hashes match identically.
   - `tampered` / `hash_mismatch`: On-chain proof exists but local event data hash differs (indicating local database record alteration).
   - `unanchored` / `pending`: Event is waiting for blockchain anchoring.
   - `rpc_offline`: Blockchain node is currently unreachable (explicitly differentiated from data tampering).

---

## 6. Environment Configuration

### Backend `.env` Variables
Add the following to `backend/.env` (mirrored in `backend/.env.example`):

```bash
# Blockchain Node RPC
BLOCKCHAIN_RPC_URL=http://127.0.0.1:8588
BLOCKCHAIN_CHAIN_ID=31337

# Deployed Contract Address
BLOCKCHAIN_CONTRACT_ADDRESS=0x5FbDB2315678afecb367f032d93F642f64180aa3

# Authorized Backend Relayer Private Key (Local Hardhat Account #0)
# DO NOT USE THIS ACCOUNT ON PUBLIC NETWORKS OR MAINNET
BLOCKCHAIN_PRIVATE_KEY=<your-local-disposable-test-key>

# Confirmation Policy
BLOCKCHAIN_CONFIRMATIONS_REQUIRED=1
BLOCKCHAIN_TIMEOUT_MS=15000
```

---

## 7. Local Development & Deployment Commands

### 7.1 Start Local Hardhat Node
```bash
cd blockchain
npx hardhat node
```
This starts an in-memory EVM node on `http://127.0.0.1:8588` (Chain ID `31337`) pre-funded with 20 test accounts.

### 7.2 Run Smart Contract Tests
```bash
cd blockchain
npx hardhat test
```
Executes the comprehensive 20-test test suite in `blockchain/test/EWasteTracker.test.js`.

### 7.3 Deploy to Local Network & Export Config
```bash
cd blockchain
npx hardhat run scripts/deploy.js --network localhost
```
This deploys `EWasteTracker.sol` and automatically copies the deployed contract address and ABI to:
- `backend/src/config/blockchain-deployment.json`
- `backend/src/config/EWasteTracker.abi.json`

### 7.4 Run Backend Integration Tests
```bash
cd backend
npm test
```
Executes all 119 backend integration and unit tests, including the blockchain test suite (`tests/blockchain.test.js`).

---

## 8. Optional Sepolia Testnet Deployment

To deploy the smart contract to the Ethereum Sepolia testnet for staging:

1. Obtain a Sepolia RPC endpoint from an RPC provider (Alchemy, Infura, or QuickNode).
2. Obtain Sepolia test ETH from an official faucet.
3. Configure `blockchain/hardhat.config.js`:
   ```javascript
   sepolia: {
     url: process.env.SEPOLIA_RPC_URL || "",
     accounts: process.env.SEPOLIA_PRIVATE_KEY ? [process.env.SEPOLIA_PRIVATE_KEY] : []
   }
   ```
4. Run deployment script targeting Sepolia:
   ```bash
   cd blockchain
   npx hardhat run scripts/deploy.js --network sepolia
   ```
5. Update `BLOCKCHAIN_RPC_URL`, `BLOCKCHAIN_CHAIN_ID=11155111`, and `BLOCKCHAIN_CONTRACT_ADDRESS` in `backend/.env`.

---

## 9. Known Limitations & Realities

1. **Physical Reality vs. Cryptographic Reality**:
   The smart contract guarantees the **immutability and integrity of submitted data**. It mathematically proves that an event matching a specific digest was registered by an authorized key at a specific block height. It cannot physically verify whether a human actually dismantled a laptop or correctly sorted gold from copper. Physical truth relies on multi-party digital signatures, QR scanning, weight validation, and CPCB facility certifications.
2. **Network Gas & Throughput**:
   On public proof-of-stake networks, transaction gas costs and confirmation latencies fluctuate. The transactional outbox pattern implemented here isolates user requests from blockchain latency, ensuring the web interface remains sub-second and responsive regardless of chain congestion.
3. **Local Dev Network Resets**:
   Restarting `npx hardhat node` wipes the local in-memory blockchain state. When restarting the local node, run `npx hardhat run scripts/deploy.js --network localhost` to redeploy the contract.
