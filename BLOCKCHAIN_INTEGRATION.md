# Blockchain integration

Updated: 2026-12-28

## Purpose

The `EWasteTracker` contract is intended to anchor a hash of an off-chain lifecycle event. PostgreSQL remains necessary for user data, operational details, access control, evidence, and application queries. A proof demonstrates that a particular digest was recorded on a configured chain; it cannot independently confirm a physical event.

## Contract and hashing

The Solidity contract supports item registration, journey proof recording and retrieval, duplicate proof prevention, role-gated writes, and pausing. Hardhat tests cover these behaviors.

The backend canonicalizer builds a versioned deterministic payload using event identity, item identity, event type, state information, timestamp, and selected non-sensitive metadata. It derives a SHA-256 digest and converts it to the contract's `bytes32` representation. Do not include names, phone numbers, email addresses, home addresses, IMEIs, or serial numbers in public-chain payloads.

Verification should compare event ID, item ID, event type, and expected canonical data hash against the returned on-chain proof. A missing proof is unverified/pending, not confirmed.

## Configuration

Set these values in the backend's private local environment:

- `BLOCKCHAIN_NETWORK`: a label such as `localhost` or `sepolia`.
- `BLOCKCHAIN_RPC_URL`: RPC endpoint for that network.
- `BLOCKCHAIN_CHAIN_ID`: expected numeric chain ID.
- `BLOCKCHAIN_CONTRACT_ADDRESS`: deployed `EWasteTracker` address.
- `BLOCKCHAIN_PRIVATE_KEY`: optional signer key. Empty means read-only access.

Initialization checks the configured chain ID and requires deployed bytecode at the configured address. It does not silently insert a default contract address or development signer. Never use a wallet with valuable assets for a local demo.

## Current transaction behavior

The service can read proofs and submit writes when all explicit configuration is present. It returns actual provider transaction and receipt data on the direct submission path. The old fabricated transaction/address fallback was removed.

The complete reliability path is not done:

- No durable database outbox plus background worker is verified.
- Confirmation polling/reconciliation and restart-safe retry are incomplete.
- Failure transitions need full end-to-end validation.
- A database event and a chain write are not yet shown to be committed/reconciled as one durable business workflow.
- No live local RPC transaction was executed during the current verification pass.

The chain status API reports connectivity, network, chain ID, current block, contract deployment, and signer availability when the provider responds. Unavailable RPC is reported as unavailable; it must not be represented as a confirmed proof.

## Local checks

`npm.cmd test --prefix blockchain` passed 20 Hardhat tests. These run on Hardhat's in-process test network. They do not prove that a separately started local node, backend signer, database, and frontend work together.

Use the local setup instructions in [README.md](README.md). Do not run a public deployment or use paid infrastructure without explicit authorization.
