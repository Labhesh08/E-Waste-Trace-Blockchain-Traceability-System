const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("EWasteTracker Smart Contract", function () {
  let EWasteTracker;
  let tracker;
  let owner;
  let anchor;
  let unauthorized;
  let ANCHOR_ROLE;
  let DEFAULT_ADMIN_ROLE;

  // Reusable test hashes (valid bytes32)
  const sampleItemId = ethers.keccak256(ethers.toUtf8Bytes("EW-2026-LAP-001"));
  const sampleItemId2 = ethers.keccak256(ethers.toUtf8Bytes("EW-2026-PHN-002"));
  const sampleEventId1 = ethers.keccak256(ethers.toUtf8Bytes("EVT-UUID-001"));
  const sampleEventId2 = ethers.keccak256(ethers.toUtf8Bytes("EVT-UUID-002"));
  const sampleDataHash1 = ethers.keccak256(ethers.toUtf8Bytes('{"status":"collected","weight":1200}'));
  const sampleDataHash2 = ethers.keccak256(ethers.toUtf8Bytes('{"status":"dismantled","parts":5}'));
  const eventTypeCollection = ethers.encodeBytes32String("COLLECTION");
  const eventTypeDismantling = ethers.encodeBytes32String("DISMANTLING");
  const zeroBytes32 = ethers.ZeroHash;

  beforeEach(async function () {
    [owner, anchor, unauthorized] = await ethers.getSigners();

    EWasteTracker = await ethers.getContractFactory("EWasteTracker");
    tracker = await EWasteTracker.deploy();
    await tracker.waitForDeployment();

    ANCHOR_ROLE = await tracker.ANCHOR_ROLE();
    DEFAULT_ADMIN_ROLE = await tracker.DEFAULT_ADMIN_ROLE();

    // Grant ANCHOR_ROLE to anchor account for testing role isolation
    await tracker.grantRole(ANCHOR_ROLE, anchor.address);
  });

  describe("1. Successful Item Registration", function () {
    it("should allow an account with ANCHOR_ROLE to register an item", async function () {
      expect(await tracker.isItemRegistered(sampleItemId)).to.equal(false);

      await tracker.connect(anchor).registerItem(sampleItemId);

      expect(await tracker.isItemRegistered(sampleItemId)).to.equal(true);
      const record = await tracker.getItemRegistration(sampleItemId);
      expect(record.itemIdHash).to.equal(sampleItemId);
      expect(record.registeredBy).to.equal(anchor.address);
      expect(record.isRegistered).to.equal(true);
      expect(record.registeredAt).to.be.gt(0);
    });
  });

  describe("2. Successful Journey Proof Submission", function () {
    beforeEach(async function () {
      await tracker.connect(anchor).registerItem(sampleItemId);
    });

    it("should record a valid journey proof for a registered item", async function () {
      await tracker
        .connect(anchor)
        .recordJourneyProof(sampleEventId1, sampleItemId, sampleDataHash1, eventTypeCollection);

      const proof = await tracker.getProof(sampleEventId1);
      expect(proof.eventIdHash).to.equal(sampleEventId1);
      expect(proof.itemIdHash).to.equal(sampleItemId);
      expect(proof.dataHash).to.equal(sampleDataHash1);
      expect(proof.eventType).to.equal(eventTypeCollection);
      expect(proof.submittedBy).to.equal(anchor.address);
      expect(proof.blockTimestamp).to.be.gt(0);
    });
  });

  describe("3. Retrieval of Stored Proofs", function () {
    beforeEach(async function () {
      await tracker.connect(anchor).registerItem(sampleItemId);
      await tracker
        .connect(anchor)
        .recordJourneyProof(sampleEventId1, sampleItemId, sampleDataHash1, eventTypeCollection);
      await tracker
        .connect(anchor)
        .recordJourneyProof(sampleEventId2, sampleItemId, sampleDataHash2, eventTypeDismantling);
    });

    it("should retrieve an individual proof by eventIdHash", async function () {
      const proof = await tracker.getProof(sampleEventId1);
      expect(proof.eventIdHash).to.equal(sampleEventId1);
      expect(proof.dataHash).to.equal(sampleDataHash1);
    });

    it("should retrieve all proofs for an item in chronological order", async function () {
      const proofs = await tracker.getItemProofs(sampleItemId);
      expect(proofs.length).to.equal(2);
      expect(proofs[0].eventIdHash).to.equal(sampleEventId1);
      expect(proofs[1].eventIdHash).to.equal(sampleEventId2);
      expect(await tracker.getItemProofCount(sampleItemId)).to.equal(2);
    });

    it("should revert getProof if eventIdHash does not exist", async function () {
      const nonExistent = ethers.keccak256(ethers.toUtf8Bytes("NON-EXISTENT"));
      await expect(tracker.getProof(nonExistent)).to.be.revertedWithCustomError(
        tracker,
        "EventNotFound"
      );
    });
  });

  describe("4. Rejection of Unauthorized Writes", function () {
    it("should reject registerItem from accounts without ANCHOR_ROLE", async function () {
      await expect(
        tracker.connect(unauthorized).registerItem(sampleItemId)
      ).to.be.revertedWithCustomError(tracker, "AccessControlUnauthorizedAccount");
    });

    it("should reject recordJourneyProof from accounts without ANCHOR_ROLE", async function () {
      await tracker.connect(anchor).registerItem(sampleItemId);
      await expect(
        tracker
          .connect(unauthorized)
          .recordJourneyProof(sampleEventId1, sampleItemId, sampleDataHash1, eventTypeCollection)
      ).to.be.revertedWithCustomError(tracker, "AccessControlUnauthorizedAccount");
    });
  });

  describe("5. Duplicate Event & Item Rejection", function () {
    beforeEach(async function () {
      await tracker.connect(anchor).registerItem(sampleItemId);
      await tracker
        .connect(anchor)
        .recordJourneyProof(sampleEventId1, sampleItemId, sampleDataHash1, eventTypeCollection);
    });

    it("should reject registering an already registered item (ItemAlreadyRegistered)", async function () {
      await expect(
        tracker.connect(anchor).registerItem(sampleItemId)
      ).to.be.revertedWithCustomError(tracker, "ItemAlreadyRegistered");
    });

    it("should reject recording a proof with a duplicate eventIdHash (DuplicateEventProof)", async function () {
      await expect(
        tracker
          .connect(anchor)
          .recordJourneyProof(sampleEventId1, sampleItemId, sampleDataHash1, eventTypeCollection)
      ).to.be.revertedWithCustomError(tracker, "DuplicateEventProof");
    });

    it("should reject recording a proof for an unregistered item (ItemNotRegistered)", async function () {
      await expect(
        tracker
          .connect(anchor)
          .recordJourneyProof(sampleEventId2, sampleItemId2, sampleDataHash2, eventTypeCollection)
      ).to.be.revertedWithCustomError(tracker, "ItemNotRegistered");
    });
  });

  describe("6. Incorrect or Empty Hash Handling", function () {
    it("should revert if itemIdHash is zero bytes32 on registerItem", async function () {
      await expect(
        tracker.connect(anchor).registerItem(zeroBytes32)
      ).to.be.revertedWithCustomError(tracker, "ZeroHashNotAllowed");
    });

    it("should revert if eventIdHash or dataHash is zero bytes32 on recordJourneyProof", async function () {
      await tracker.connect(anchor).registerItem(sampleItemId);

      await expect(
        tracker
          .connect(anchor)
          .recordJourneyProof(zeroBytes32, sampleItemId, sampleDataHash1, eventTypeCollection)
      ).to.be.revertedWithCustomError(tracker, "ZeroHashNotAllowed");

      await expect(
        tracker
          .connect(anchor)
          .recordJourneyProof(sampleEventId1, sampleItemId, zeroBytes32, eventTypeCollection)
      ).to.be.revertedWithCustomError(tracker, "ZeroHashNotAllowed");
    });
  });

  describe("7. Access Control Administration", function () {
    it("should allow admin to grant and revoke ANCHOR_ROLE", async function () {
      const newService = unauthorized;
      expect(await tracker.hasRole(ANCHOR_ROLE, newService.address)).to.equal(false);

      // Grant
      await tracker.connect(owner).grantRole(ANCHOR_ROLE, newService.address);
      expect(await tracker.hasRole(ANCHOR_ROLE, newService.address)).to.equal(true);

      // New service can now register items
      await tracker.connect(newService).registerItem(sampleItemId);
      expect(await tracker.isItemRegistered(sampleItemId)).to.equal(true);

      // Revoke
      await tracker.connect(owner).revokeRole(ANCHOR_ROLE, newService.address);
      expect(await tracker.hasRole(ANCHOR_ROLE, newService.address)).to.equal(false);

      await expect(
        tracker.connect(newService).registerItem(sampleItemId2)
      ).to.be.revertedWithCustomError(tracker, "AccessControlUnauthorizedAccount");
    });

    it("should reject non-admin attempts to grant roles", async function () {
      await expect(
        tracker.connect(anchor).grantRole(ANCHOR_ROLE, unauthorized.address)
      ).to.be.revertedWithCustomError(tracker, "AccessControlUnauthorizedAccount");
    });
  });

  describe("8. Emergency Pause and Recovery", function () {
    beforeEach(async function () {
      await tracker.connect(anchor).registerItem(sampleItemId);
    });

    it("should pause write operations when triggered by admin", async function () {
      await tracker.connect(owner).pause();
      expect(await tracker.paused()).to.equal(true);

      await expect(
        tracker.connect(anchor).registerItem(sampleItemId2)
      ).to.be.revertedWithCustomError(tracker, "EnforcedPause");

      await expect(
        tracker
          .connect(anchor)
          .recordJourneyProof(sampleEventId1, sampleItemId, sampleDataHash1, eventTypeCollection)
      ).to.be.revertedWithCustomError(tracker, "EnforcedPause");
    });

    it("should resume write operations after unpause by admin", async function () {
      await tracker.connect(owner).pause();
      await tracker.connect(owner).unpause();
      expect(await tracker.paused()).to.equal(false);

      await tracker.connect(anchor).registerItem(sampleItemId2);
      expect(await tracker.isItemRegistered(sampleItemId2)).to.equal(true);
    });

    it("should reject pause from non-admin accounts", async function () {
      await expect(
        tracker.connect(anchor).pause()
      ).to.be.revertedWithCustomError(tracker, "AccessControlUnauthorizedAccount");
    });
  });

  describe("9. Emitted Events Verification", function () {
    it("should emit ItemRegistered with correct arguments", async function () {
      await expect(tracker.connect(anchor).registerItem(sampleItemId))
        .to.emit(tracker, "ItemRegistered")
        .withArgs(sampleItemId, anchor.address, (val) => val > 0);
    });

    it("should emit JourneyProofRecorded with correct arguments", async function () {
      await tracker.connect(anchor).registerItem(sampleItemId);

      await expect(
        tracker
          .connect(anchor)
          .recordJourneyProof(sampleEventId1, sampleItemId, sampleDataHash1, eventTypeCollection)
      )
        .to.emit(tracker, "JourneyProofRecorded")
        .withArgs(
          sampleEventId1,
          sampleItemId,
          sampleDataHash1,
          eventTypeCollection,
          anchor.address,
          (val) => val > 0
        );
    });
  });

  describe("10. Consistent Behavior Across Repeated Reads", function () {
    beforeEach(async function () {
      await tracker.connect(anchor).registerItem(sampleItemId);
      await tracker
        .connect(anchor)
        .recordJourneyProof(sampleEventId1, sampleItemId, sampleDataHash1, eventTypeCollection);
    });

    it("should return identical proof data across repeated read calls", async function () {
      const read1 = await tracker.getProof(sampleEventId1);
      const read2 = await tracker.getProof(sampleEventId1);
      const read3 = await tracker.getProof(sampleEventId1);

      expect(read1.eventIdHash).to.equal(read2.eventIdHash);
      expect(read2.eventIdHash).to.equal(read3.eventIdHash);
      expect(read1.dataHash).to.equal(read2.dataHash);
      expect(read1.blockTimestamp).to.equal(read2.blockTimestamp);
      expect(read1.submittedBy).to.equal(read2.submittedBy);
    });
  });
});
