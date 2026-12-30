// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/access/AccessControl.sol";
import "@openzeppelin/contracts/utils/Pausable.sol";

/**
 * @title EWasteTracker
 * @notice Immutable cryptographic anchor for electronic waste journey proofs and custody events.
 * @dev Stores opaque bytes32 hashes representing items, journey events, and deterministic data digests.
 *      Personal data (names, serial numbers, addresses) MUST NEVER be passed or stored on-chain.
 */
contract EWasteTracker is AccessControl, Pausable {
    /// @notice Role authorized to anchor item registrations and journey proofs
    bytes32 public constant ANCHOR_ROLE = keccak256("ANCHOR_ROLE");

    /// @notice Record of an e-waste item registered on-chain by opaque hash
    struct ItemRegistration {
        bytes32 itemIdHash;
        uint256 registeredAt;
        address registeredBy;
        bool isRegistered;
    }

    /// @notice Cryptographic proof for a verified journey event
    struct JourneyProof {
        bytes32 eventIdHash;
        bytes32 itemIdHash;
        bytes32 dataHash;
        bytes32 eventType;
        uint256 blockTimestamp;
        address submittedBy;
    }

    // Mappings
    mapping(bytes32 => ItemRegistration) private _items;
    mapping(bytes32 => JourneyProof) private _proofsByEventId;
    mapping(bytes32 => bytes32[]) private _itemEventHistory;

    // Events
    event ItemRegistered(
        bytes32 indexed itemIdHash,
        address indexed registeredBy,
        uint256 timestamp
    );

    event JourneyProofRecorded(
        bytes32 indexed eventIdHash,
        bytes32 indexed itemIdHash,
        bytes32 dataHash,
        bytes32 eventType,
        address indexed submittedBy,
        uint256 blockTimestamp
    );

    // Custom errors for gas efficiency and clear debugging
    error ZeroHashNotAllowed();
    error ItemAlreadyRegistered(bytes32 itemIdHash);
    error ItemNotRegistered(bytes32 itemIdHash);
    error DuplicateEventProof(bytes32 eventIdHash);
    error EventNotFound(bytes32 eventIdHash);

    /**
     * @notice Initializes the contract and assigns admin + anchor roles to deployer
     */
    constructor() {
        _grantRole(DEFAULT_ADMIN_ROLE, msg.sender);
        _grantRole(ANCHOR_ROLE, msg.sender);
    }

    /**
     * @notice Registers an e-waste item's opaque identifier hash on-chain
     * @param itemIdHash Opaque SHA-256 digest of the item identifier
     */
    function registerItem(bytes32 itemIdHash) external onlyRole(ANCHOR_ROLE) whenNotPaused {
        if (itemIdHash == bytes32(0)) {
            revert ZeroHashNotAllowed();
        }
        if (_items[itemIdHash].isRegistered) {
            revert ItemAlreadyRegistered(itemIdHash);
        }

        _items[itemIdHash] = ItemRegistration({
            itemIdHash: itemIdHash,
            registeredAt: block.timestamp,
            registeredBy: msg.sender,
            isRegistered: true
        });

        emit ItemRegistered(itemIdHash, msg.sender, block.timestamp);
    }

    /**
     * @notice Records an immutable cryptographic proof for a verified lifecycle journey event
     * @param eventIdHash Unique SHA-256 digest of the journey event ID (ensures idempotency)
     * @param itemIdHash Opaque SHA-256 digest of the e-waste item
     * @param dataHash Cryptographic SHA-256 digest of the canonical event payload
     * @param eventType Bytes32 identifier or hash of the event type (e.g. COLLECTION, DISMANTLING)
     */
    function recordJourneyProof(
        bytes32 eventIdHash,
        bytes32 itemIdHash,
        bytes32 dataHash,
        bytes32 eventType
    ) external onlyRole(ANCHOR_ROLE) whenNotPaused {
        if (eventIdHash == bytes32(0) || itemIdHash == bytes32(0) || dataHash == bytes32(0)) {
            revert ZeroHashNotAllowed();
        }
        if (!_items[itemIdHash].isRegistered) {
            revert ItemNotRegistered(itemIdHash);
        }
        if (_proofsByEventId[eventIdHash].eventIdHash != bytes32(0)) {
            revert DuplicateEventProof(eventIdHash);
        }

        JourneyProof memory proof = JourneyProof({
            eventIdHash: eventIdHash,
            itemIdHash: itemIdHash,
            dataHash: dataHash,
            eventType: eventType,
            blockTimestamp: block.timestamp,
            submittedBy: msg.sender
        });

        _proofsByEventId[eventIdHash] = proof;
        _itemEventHistory[itemIdHash].push(eventIdHash);

        emit JourneyProofRecorded(
            eventIdHash,
            itemIdHash,
            dataHash,
            eventType,
            msg.sender,
            block.timestamp
        );
    }

    /**
     * @notice Retrieves an individual event proof by unique event identifier hash
     * @param eventIdHash Unique SHA-256 digest of the journey event
     * @return proof The recorded JourneyProof struct
     */
    function getProof(bytes32 eventIdHash) external view returns (JourneyProof memory proof) {
        proof = _proofsByEventId[eventIdHash];
        if (proof.eventIdHash == bytes32(0)) {
            revert EventNotFound(eventIdHash);
        }
    }

    /**
     * @notice Retrieves all event proofs recorded for a given item in chronological order
     * @param itemIdHash Opaque SHA-256 digest of the e-waste item
     * @return proofs Array of JourneyProof structs
     */
    function getItemProofs(bytes32 itemIdHash) external view returns (JourneyProof[] memory) {
        bytes32[] memory eventIds = _itemEventHistory[itemIdHash];
        JourneyProof[] memory proofs = new JourneyProof[](eventIds.length);

        for (uint256 i = 0; i < eventIds.length; i++) {
            proofs[i] = _proofsByEventId[eventIds[i]];
        }

        return proofs;
    }

    /**
     * @notice Returns total number of proof events recorded for an item
     * @param itemIdHash Opaque SHA-256 digest of the e-waste item
     */
    function getItemProofCount(bytes32 itemIdHash) external view returns (uint256) {
        return _itemEventHistory[itemIdHash].length;
    }

    /**
     * @notice Checks if an item is registered on-chain
     * @param itemIdHash Opaque SHA-256 digest of the e-waste item
     */
    function isItemRegistered(bytes32 itemIdHash) external view returns (bool) {
        return _items[itemIdHash].isRegistered;
    }

    /**
     * @notice Retrieves item registration details
     * @param itemIdHash Opaque SHA-256 digest of the e-waste item
     */
    function getItemRegistration(bytes32 itemIdHash) external view returns (ItemRegistration memory) {
        return _items[itemIdHash];
    }

    /**
     * @notice Emergency circuit-breaker: pauses new write operations
     */
    function pause() external onlyRole(DEFAULT_ADMIN_ROLE) {
        _pause();
    }

    /**
     * @notice Resumes write operations after review
     */
    function unpause() external onlyRole(DEFAULT_ADMIN_ROLE) {
        _unpause();
    }
}
