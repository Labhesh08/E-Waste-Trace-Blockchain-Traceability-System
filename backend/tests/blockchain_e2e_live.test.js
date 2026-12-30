import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import app from '../src/app.js';
import { ROLES } from '../src/constants/roles.js';
import { blockchainService } from '../src/services/blockchain.service.js';
import { mockJourneyEvents } from '../src/routes/ewaste.routes.js';

const JWT_SECRET = process.env.JWT_SECRET;

function createToken(userId, role, name, email) {
  return jwt.sign(
    {
      sub: userId,
      email: email || `${role}@platform.example`,
      role,
      fullName: name || `${role.toUpperCase()} User`,
    },
    JWT_SECRET,
    { expiresIn: '1h' }
  );
}

const customerToken = createToken('00000000-0000-0000-0000-000000000001', ROLES.CUSTOMER, 'Alice Customer');
const collectorToken = createToken('a4444444-4444-4444-4444-444444444444', ROLES.COLLECTOR, 'Vikram Collector');
const adminToken = createToken('00000000-0000-0000-0000-000000000099', ROLES.ADMIN, 'System Administrator');

describe('Live Blockchain Integration & Forensic Audit Suite', {
  skip: process.env.RUN_LIVE_BLOCKCHAIN_E2E !== 'true',
}, () => {
  let createdItem = null;
  let pickupRequestId = null;

  it('STATUS CHECK: Node and Smart Contract Connectivity', async () => {
    const res = await request(app)
      .get('/api/blockchain/status')
      .expect(200);

    assert.equal(res.body.success, true);
    assert.equal(res.body.blockchain.isAvailable, true);
    assert.equal(res.body.blockchain.chainId, 31337);
    assert.ok(res.body.blockchain.contractAddress);
    assert.ok(res.body.blockchain.blockNumber > 0);
    assert.equal(res.body.blockchain.isContractDeployed, true);
    assert.equal(res.body.blockchain.isPaused, false);
  });

  it('STEP 1: Device Registration with Real On-Chain registerItem()', async () => {
    const uniqueSerial = `SN-${Date.now()}`;
    const res = await request(app)
      .post('/api/ewaste')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        deviceType: 'laptop',
        brand: 'Dell',
        model: 'Latitude 7420',
        serialNumber: uniqueSerial,
        approximateWeightGrams: 1400,
        condition: 'working',
        description: 'End-of-life enterprise laptop for certified recycling',
      })
      .expect(201);

    assert.equal(res.body.success, true);
    assert.ok(res.body.item);
    assert.ok(res.body.item.id);
    assert.ok(res.body.item.wasteCode);

    createdItem = res.body.item;

    // Check blockchain transaction metadata on item
    assert.equal(createdItem.blockchainStatus, 'confirmed');
    assert.match(createdItem.blockchainTransactionHash, /^0x[0-9a-fA-F]{64}$/);
    assert.ok(createdItem.blockchainBlockNumber > 0);

    // Verify smart contract state directly via isItemRegistered()
    const isReg = await blockchainService.isItemRegistered(createdItem.id);
    assert.equal(isReg, true, 'Item should be registered on the smart contract');

    const regData = await blockchainService.getItemRegistration(createdItem.id);
    assert.equal(regData.isRegistered, true);
    assert.ok(regData.registeredAt > 0);
  });

  it('STEP 2: Create Pickup Request and Anchor PICKUP_REQUESTED Proof', async () => {
    assert.ok(createdItem, 'Item must have been created in Step 1');

    const res = await request(app)
      .post(`/api/ewaste/${createdItem.id}/pickup-requests`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        scheduledDate: '2026-11-20',
        pickupAddress: 'Tech Park Tower 3, Electronic City, Bengaluru',
        contactPhone: '+91 98888 77777',
        timeSlot: 'Morning (10:00 AM - 1:00 PM)',
      })
      .expect(201);

    assert.equal(res.body.success, true);
    assert.ok(res.body.pickupRequest);
    pickupRequestId = res.body.pickupRequest.id;

    // Allow anchoring transaction to be mined
    await new Promise((resolve) => setTimeout(resolve, 1000));

    // Verify item proofs on-chain
    const proofs = await blockchainService.getItemProofs(createdItem.id);
    assert.ok(proofs.length >= 1, 'Should have at least 1 journey proof anchored on-chain');
  });

  it('STEP 3: Assign and Confirm Collection to Anchor COLLECTION Proof', async () => {
    assert.ok(pickupRequestId, 'Pickup request must exist');

    // Admin assigns pickup to collector
    await request(app)
      .post(`/api/collection/pickups/${pickupRequestId}/assign`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        collectorId: 'a4444444-4444-4444-4444-444444444444',
        collectionCenterId: 'b1111111-1111-1111-1111-111111111111',
        scheduledDate: '2026-11-20',
      })
      .expect(200);

    // Collector confirms collection
    const res = await request(app)
      .post(`/api/collection/pickups/${pickupRequestId}/confirm-collection`)
      .set('Authorization', `Bearer ${collectorToken}`)
      .send({
        notes: 'Device collected, verified physical condition matches manifest',
        verifiedSerial: createdItem.serialNumber,
      })
      .expect(200);

    assert.equal(res.body.success, true);

    // Allow anchoring transaction to be mined
    await new Promise((resolve) => setTimeout(resolve, 1000));

    // Verify item proofs count on-chain
    const count = await blockchainService.getItemProofCount(createdItem.id);
    assert.ok(count >= 2, 'Should have at least 2 journey proofs anchored on-chain');
  });

  it('STEP 4: Verification Endpoint Confirms Real On-Chain Match (VERIFIED_ON_CHAIN)', async () => {
    assert.ok(createdItem, 'Item must exist');

    const res = await request(app)
      .get(`/api/ewaste/${createdItem.id}/verification`)
      .expect(200);

    assert.equal(res.body.success, true);
    assert.equal(res.body.blockchain.overallStatus, 'VERIFIED_ON_CHAIN');
    assert.equal(res.body.deviceRegistration.isRegistered, true);
    assert.ok(res.body.events.length >= 2);

    // Every verified proof must have real transaction hash and matching hashes
    for (const proof of res.body.events) {
      if (proof.isVerified) {
        assert.equal(proof.verificationStatus, 'VERIFIED');
        assert.equal(proof.details.dataMatch, true);
        assert.match(proof.blockchainTransactionHash, /^0x[0-9a-fA-F]{64}$/);
        assert.ok(proof.blockNumber > 0);
        // Explicitly assert NO mock block numbers (e.g. 1052)
        assert.notEqual(proof.blockNumber, 1052);
      }
    }
  });

  it('STEP 5: Forensic Tamper Detection - Altered Event Flagged as DATA_TAMPERED', async () => {
    assert.ok(createdItem, 'Item must exist');

    // Find the in-memory journey event for this item
    const targetEvent = mockJourneyEvents.find((e) => e.ewaste_item_id === createdItem.id && e.event_type !== 'REGISTRATION');
    assert.ok(targetEvent, 'Must find a journey event to tamper with');

    const originalLocation = targetEvent.location_description;

    try {
      // Intentionally tamper with the stored database/memory data
      targetEvent.location_description = 'TAMPERED: Illicit diversion to unauthorized dump';

      // Re-query the verification endpoint
      const res = await request(app)
        .get(`/api/ewaste/${createdItem.id}/verification`)
        .expect(200);

      assert.equal(res.body.blockchain.overallStatus, 'DATA_TAMPERED');

      const tamperedReport = res.body.events.find((e) => e.eventId === targetEvent.id);
      assert.ok(tamperedReport);
      assert.equal(tamperedReport.verificationStatus, 'TAMPERED');
      assert.equal(tamperedReport.isVerified, false);
      assert.equal(tamperedReport.details.dataMatch, false);
    } finally {
      // Revert the tamper mutation so state is clean
      targetEvent.location_description = originalLocation;
    }

    // Verify it is clean again
    const cleanRes = await request(app)
      .get(`/api/ewaste/${createdItem.id}/verification`)
      .expect(200);

    assert.equal(cleanRes.body.blockchain.overallStatus, 'VERIFIED_ON_CHAIN');
  });

  it('STEP 6: Nonce Safety & Mutex Concurrency (No "Nonce too low" errors)', async () => {
    // Dispatch 3 simultaneous item registrations on the shared signer
    const promises = [1, 2, 3].map((i) =>
      request(app)
        .post('/api/ewaste')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({
          deviceType: 'mobile_phone',
          brand: 'ConcurrencyTest',
          model: `Model-${i}`,
          serialNumber: `CONCURRENCY-${Date.now()}-${i}`,
          approximateWeightGrams: 200,
          condition: 'working',
          description: `Concurrent registration test ${i}`,
        })
    );

    const responses = await Promise.all(promises);

    for (const res of responses) {
      assert.equal(res.status, 201);
      assert.equal(res.body.success, true);
      assert.equal(res.body.item.blockchainStatus, 'confirmed');
      assert.match(res.body.item.blockchainTransactionHash, /^0x[0-9a-fA-F]{64}$/);
      assert.ok(res.body.item.blockchainBlockNumber > 0);
    }

    // Ensure all received distinct transaction hashes
    const txHashes = responses.map((r) => r.body.item.blockchainTransactionHash);
    const uniqueTxHashes = new Set(txHashes);
    assert.equal(uniqueTxHashes.size, 3, 'All concurrent transactions must have unique tx hashes');
  });
});
