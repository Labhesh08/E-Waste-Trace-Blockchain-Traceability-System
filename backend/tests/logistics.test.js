import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import app from '../src/app.js';
import { ROLES } from '../src/constants/roles.js';

const JWT_SECRET = process.env.JWT_SECRET;

// Helper functions for creating test role tokens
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

const adminToken = createToken('00000000-0000-0000-0000-000000000099', ROLES.ADMIN, 'System Administrator');
const collector1Token = createToken('a4444444-4444-4444-4444-444444444444', ROLES.COLLECTOR, 'Vikram M. (Collector #14)');
const collector2Token = createToken('a4444444-4444-4444-4444-444444444445', ROLES.COLLECTOR, 'Sunil Verma (Collector #22)');
const transporterToken = createToken('a5555555-5555-5555-5555-555555555555', ROLES.TRANSPORTER, 'Rajesh K. (Transporter)');
const transporter2Token = createToken('a5555555-5555-5555-5555-555555555556', ROLES.TRANSPORTER, 'Anand Kumar (Transporter #2)');
const recyclerToken = createToken('00000000-0000-0000-0000-000000000088', ROLES.RECYCLER, 'EcoTech Recycler Plant Manager');
const customerToken = createToken('00000000-0000-0000-0000-000000000001', ROLES.CUSTOMER, 'Alice Customer');

describe('Collection Logistics & Assignment (GET & POST /api/collection)', () => {
  it('GET /api/collection/pickups should allow collector to view only their assigned jobs', async () => {
    const res = await request(app)
      .get('/api/collection/pickups')
      .set('Authorization', `Bearer ${collector1Token}`)
      .expect(200);

    assert.equal(res.body.success, true);
    assert.ok(Array.isArray(res.body.pickups));
    // Collector 1 should only see items assigned to them
    res.body.pickups.forEach((pickup) => {
      if (pickup.assignedCollectorId) {
        assert.equal(pickup.assignedCollectorId, 'a4444444-4444-4444-4444-444444444444');
      }
    });
  });

  it('GET /api/collection/pickups should reject unauthenticated requests', async () => {
    await request(app)
      .get('/api/collection/pickups')
      .expect(401);
  });

  it('GET /api/collection/pickups should reject customer access (403 Forbidden)', async () => {
    const res = await request(app)
      .get('/api/collection/pickups')
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(403);

    assert.match(res.body.message, /access denied|permission/i);
  });

  it('GET /api/collection/pickups should allow admin to view all pickups with pagination', async () => {
    const res = await request(app)
      .get('/api/collection/pickups?page=1&limit=10')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    assert.equal(res.body.success, true);
    assert.ok(Array.isArray(res.body.pickups));
    assert.ok(res.body.pagination);
    assert.equal(res.body.pagination.page, 1);
  });

  it('POST /api/collection/pickups/:id/assign should allow admin to assign a collector', async () => {
    // Pickup e4444444-4444-4444-4444-444444444444 is in 'requested' status
    const res = await request(app)
      .post('/api/collection/pickups/e4444444-4444-4444-4444-444444444444/assign')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        collectorId: 'a4444444-4444-4444-4444-444444444444',
        collectionCenterId: 'b1111111-1111-1111-1111-111111111111',
        scheduledDate: '2026-11-15',
        reassignmentReason: 'Initial assignment for doorstep collection',
      })
      .expect(200);

    assert.equal(res.body.success, true);
    assert.equal(res.body.pickup.assigned_collector_id || res.body.pickup.assignedCollectorId, 'a4444444-4444-4444-4444-444444444444');
  });

  it('POST /api/collection/pickups/:id/assign should reject non-admin users (e.g. collector or customer)', async () => {
    // Collector cannot assign jobs
    await request(app)
      .post('/api/collection/pickups/e4444444-4444-4444-4444-444444444444/assign')
      .set('Authorization', `Bearer ${collector1Token}`)
      .send({ collectorId: 'a4444444-4444-4444-4444-444444444444' })
      .expect(403);

    // Customer cannot assign jobs
    await request(app)
      .post('/api/collection/pickups/e4444444-4444-4444-4444-444444444444/assign')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ collectorId: 'a4444444-4444-4444-4444-444444444444' })
      .expect(403);
  });

  it('POST /api/collection/pickups/:id/assign should reject missing collectorId', async () => {
    const res = await request(app)
      .post('/api/collection/pickups/e4444444-4444-4444-4444-444444444444/assign')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({})
      .expect(400);

    assert.match(res.body.message, /collectorId is required/i);
  });

  it('GET /api/collection/pickups/:id should reject collector if job is not assigned to them', async () => {
    // Collector 2 tries to view a job assigned strictly to Collector 1
    const res = await request(app)
      .get('/api/collection/pickups/e1111111-1111-1111-1111-111111111111')
      .set('Authorization', `Bearer ${collector2Token}`)
      .expect(403);

    assert.match(res.body.message, /not assigned to this collection job/i);
  });

  it('POST /api/collection/pickups/:id/schedule should allow assigned collector to schedule date', async () => {
    const res = await request(app)
      .post('/api/collection/pickups/e5555555-5555-5555-5555-555555555555/schedule')
      .set('Authorization', `Bearer ${collector1Token}`)
      .send({
        scheduledDate: '2026-11-20',
        slotNotes: 'Customer requested 2pm to 4pm window',
      })
      .expect(200);

    assert.equal(res.body.success, true);
    assert.equal(res.body.pickup.status, 'scheduled');
  });

  it('POST /api/collection/pickups/:id/confirm-collection should confirm collection and update status', async () => {
    // e5555555-5555-5555-5555-555555555555 is assigned to collector1
    const res = await request(app)
      .post('/api/collection/pickups/e5555555-5555-5555-5555-555555555555/confirm-collection')
      .set('Authorization', `Bearer ${collector1Token}`)
      .send({
        notes: 'Device physically collected, serial matched on chassis',
      })
      .expect(200);

    assert.equal(res.body.success, true);
    assert.equal(res.body.pickup.status, 'collected');
  });

  it('POST /api/collection/pickups/:id/confirm-collection should reject duplicate completion attempts (409 Conflict)', async () => {
    // Attempting to collect an already-collected pickup
    const res = await request(app)
      .post('/api/collection/pickups/e5555555-5555-5555-5555-555555555555/confirm-collection')
      .set('Authorization', `Bearer ${collector1Token}`)
      .send({ notes: 'Attempting second duplicate collection' })
      .expect(409);

    assert.match(res.body.message, /already been marked as collected/i);
  });

  it('POST /api/collection/pickups/:id/confirm-receipt should confirm check-in at collection hub', async () => {
    const res = await request(app)
      .post('/api/collection/pickups/e5555555-5555-5555-5555-555555555555/confirm-receipt')
      .set('Authorization', `Bearer ${collector1Token}`)
      .send({
        hubId: 'b1111111-1111-1111-1111-111111111111',
        intakeNotes: 'Verified barcode and stored in secure bay #4',
      })
      .expect(200);

    assert.equal(res.body.success, true);
    assert.equal(res.body.pickup.status, 'received_at_hub');
  });

  it('GET /api/collection/stats should return collection pipeline KPIs', async () => {
    const res = await request(app)
      .get('/api/collection/stats')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    assert.equal(res.body.success, true);
    assert.ok(res.body.stats);
    assert.ok(typeof res.body.stats.total !== 'undefined');
  });
});

describe('Transportation & Shipment Workflow (GET & POST /api/transport)', () => {
  let createdShipmentId = null;

  it('POST /api/transport/shipments should reject creation if required fields are missing', async () => {
    const res = await request(app)
      .post('/api/transport/shipments')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({})
      .expect(400);

    assert.match(res.body.message, /required/i);
  });

  it('POST /api/transport/shipments should create a shipment manifest between hub and recycler', async () => {
    const res = await request(app)
      .post('/api/transport/shipments')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        ewasteItemId: 'd3333333-3333-3333-3333-333333333333',
        originCollectionCenterId: 'b1111111-1111-1111-1111-111111111111',
        destinationRecyclerId: 'c1111111-1111-1111-1111-111111111111',
        assignedTransporterId: 'a5555555-5555-5555-5555-555555555555',
        vehicleNumber: 'KA-04-TR-5544',
        handoffNotes: 'Secure transfer manifest #KA-TR-99',
      })
      .expect(201);

    assert.equal(res.body.success, true);
    assert.ok(res.body.shipment.id);
    assert.match(res.body.shipment.shipment_reference || res.body.shipment.shipmentReference, /^SHP-\d{4}-TR-\d{4}$/);
    assert.equal(res.body.shipment.status, 'prepared');
    createdShipmentId = res.body.shipment.id;
  });

  it('POST /api/transport/shipments should reject duplicate active shipments for the same item (409 Conflict)', async () => {
    const res = await request(app)
      .post('/api/transport/shipments')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        ewasteItemId: 'd3333333-3333-3333-3333-333333333333',
        originCollectionCenterId: 'b1111111-1111-1111-1111-111111111111',
        destinationRecyclerId: 'c1111111-1111-1111-1111-111111111111',
        assignedTransporterId: 'a5555555-5555-5555-5555-555555555555',
      })
      .expect(409);

    assert.match(res.body.message, /active shipment/i);
  });

  it('GET /api/transport/shipments should allow assigned transporter to list shipments', async () => {
    const res = await request(app)
      .get('/api/transport/shipments')
      .set('Authorization', `Bearer ${transporterToken}`)
      .expect(200);

    assert.equal(res.body.success, true);
    assert.ok(Array.isArray(res.body.shipments));
  });

  it('POST /api/transport/shipments/:id/dispatch should reject dispatch by unauthorized transporter', async () => {
    const res = await request(app)
      .post(`/api/transport/shipments/${createdShipmentId}/dispatch`)
      .set('Authorization', `Bearer ${transporter2Token}`)
      .send({ vehicleNumber: 'MH-02-TR-1122' })
      .expect(403);

    assert.match(res.body.message, /not authorized|not assigned/i);
  });

  it('POST /api/transport/shipments/:id/dispatch should allow assigned transporter to dispatch shipment', async () => {
    const res = await request(app)
      .post(`/api/transport/shipments/${createdShipmentId}/dispatch`)
      .set('Authorization', `Bearer ${transporterToken}`)
      .send({
        vehicleNumber: 'KA-04-TR-5544',
        dispatchNotes: 'Departed Bengaluru Hub, en route to Peenya Recycling Plant',
      })
      .expect(200);

    assert.equal(res.body.success, true);
    assert.equal(res.body.shipment.status, 'dispatched');
  });

  it('POST /api/transport/shipments/:id/deliver should confirm arrival at destination facility', async () => {
    const res = await request(app)
      .post(`/api/transport/shipments/${createdShipmentId}/deliver`)
      .set('Authorization', `Bearer ${transporterToken}`)
      .send({
        deliveryNotes: 'Arrived at Gate #2 of Peenya plant, awaiting intake inspection',
      })
      .expect(200);

    assert.equal(res.body.success, true);
    assert.equal(res.body.shipment.status, 'delivered');
  });

  it('POST /api/transport/shipments/:id/confirm-receipt should reject receipt confirmation by customer or transporter', async () => {
    // Transporter cannot sign receipt
    await request(app)
      .post(`/api/transport/shipments/${createdShipmentId}/confirm-receipt`)
      .set('Authorization', `Bearer ${transporterToken}`)
      .send({ gatePassNumber: 'GP-999' })
      .expect(403);

    // Customer cannot sign receipt
    await request(app)
      .post(`/api/transport/shipments/${createdShipmentId}/confirm-receipt`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ gatePassNumber: 'GP-999' })
      .expect(403);
  });

  it('POST /api/transport/shipments/:id/confirm-receipt should allow recycler to confirm intake and update item status', async () => {
    const res = await request(app)
      .post(`/api/transport/shipments/${createdShipmentId}/confirm-receipt`)
      .set('Authorization', `Bearer ${recyclerToken}`)
      .send({
        gatePassNumber: 'GP-BLR-2026-88',
        intakeNotes: 'Material checked against hazardous materials protocol',
      })
      .expect(200);

    assert.equal(res.body.success, true);
    assert.equal(res.body.shipment.status, 'received');
  });

  it('GET /api/transport/transporters should return active transporters list for staff', async () => {
    const res = await request(app)
      .get('/api/transport/transporters')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    assert.equal(res.body.success, true);
    assert.ok(Array.isArray(res.body.transporters));
  });

  it('GET /api/transport/recyclers should return active certified recyclers list', async () => {
    const res = await request(app)
      .get('/api/transport/recyclers')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    assert.equal(res.body.success, true);
    assert.ok(Array.isArray(res.body.recyclers));
  });
});
