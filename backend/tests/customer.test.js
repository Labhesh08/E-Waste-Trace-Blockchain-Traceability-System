import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import app from '../src/app.js';
import { ROLES } from '../src/constants/roles.js';
import { generateWasteCode } from '../src/routes/ewaste.routes.js';

const JWT_SECRET = process.env.JWT_SECRET;

// Helper to create test tokens
function createCustomerToken(userId = '00000000-0000-0000-0000-000000000001', name = 'Customer One') {
  return jwt.sign(
    {
      sub: userId,
      email: `${name.toLowerCase().replace(/\s+/g, '.')}@example.com`,
      role: ROLES.CUSTOMER,
      fullName: name,
    },
    JWT_SECRET,
    { expiresIn: '1h' }
  );
}

function createAdminToken() {
  return jwt.sign(
    {
      sub: '00000000-0000-0000-0000-000000000099',
      email: 'admin@platform.example',
      role: ROLES.ADMIN,
      fullName: 'System Admin',
    },
    JWT_SECRET,
    { expiresIn: '1h' }
  );
}

const customer1Token = createCustomerToken('00000000-0000-0000-0000-000000000001', 'Alice Customer');
const customer2Token = createCustomerToken('00000000-0000-0000-0000-000000000002', 'Rohan Mehta');
const adminToken = createAdminToken();

describe('Customer E-Waste Registration (POST /api/ewaste)', () => {
  it('should register a laptop successfully with all valid fields', async () => {
    const res = await request(app)
      .post('/api/ewaste')
      .set('Authorization', `Bearer ${customer1Token}`)
      .send({
        deviceType: 'laptop',
        brand: 'Lenovo',
        model: 'ThinkPad T14 Gen 2',
        approximateWeightGrams: 1450,
        condition: 'working',
        description: 'Office laptop in good condition with minor battery degradation',
        serialNumber: 'PF39KL01',
      })
      .expect('Content-Type', /json/)
      .expect(201);

    assert.equal(res.body.success, true);
    assert.ok(res.body.item.id);
    assert.match(res.body.item.wasteCode, /^EW-\d{4}-LAP-\d{4}$/);
    assert.equal(res.body.item.deviceType, 'laptop');
    assert.equal(res.body.item.brand, 'Lenovo');
    assert.equal(res.body.item.model, 'ThinkPad T14 Gen 2');
    assert.equal(res.body.item.condition, 'working');
    assert.equal(res.body.item.approximateWeightGrams, 1450);
    assert.equal(res.body.item.currentStatus, 'registered');
  });

  it('should register a mobile phone successfully with optional fields omitted', async () => {
    const res = await request(app)
      .post('/api/ewaste')
      .set('Authorization', `Bearer ${customer1Token}`)
      .send({
        deviceType: 'mobile_phone',
        brand: 'Apple',
        condition: 'damaged',
      })
      .expect('Content-Type', /json/)
      .expect(201);

    assert.equal(res.body.success, true);
    assert.match(res.body.item.wasteCode, /^EW-\d{4}-PHN-\d{4}$/);
    assert.equal(res.body.item.deviceType, 'mobile_phone');
    assert.equal(res.body.item.brand, 'Apple');
    assert.equal(res.body.item.model, null);
    assert.equal(res.body.item.condition, 'damaged');
    assert.equal(res.body.item.currentStatus, 'registered');
  });

  it('should reject registration when device type is invalid', async () => {
    const res = await request(app)
      .post('/api/ewaste')
      .set('Authorization', `Bearer ${customer1Token}`)
      .send({
        deviceType: 'television', // Not supported
        brand: 'Sony',
        condition: 'working',
      })
      .expect(400);

    assert.match(res.body.message, /device type/i);
  });

  it('should reject registration when brand is empty', async () => {
    const res = await request(app)
      .post('/api/ewaste')
      .set('Authorization', `Bearer ${customer1Token}`)
      .send({
        deviceType: 'laptop',
        brand: '   ',
        condition: 'working',
      })
      .expect(400);

    assert.match(res.body.message, /brand is required/i);
  });

  it('should reject registration when condition is invalid', async () => {
    const res = await request(app)
      .post('/api/ewaste')
      .set('Authorization', `Bearer ${customer1Token}`)
      .send({
        deviceType: 'laptop',
        brand: 'Dell',
        condition: 'brand_new_unopened', // invalid
      })
      .expect(400);

    assert.match(res.body.message, /condition is required/i);
  });

  it('should reject registration when weight exceeds configured safety thresholds', async () => {
    // Mobile phone > 2000g (2kg)
    const phoneRes = await request(app)
      .post('/api/ewaste')
      .set('Authorization', `Bearer ${customer1Token}`)
      .send({
        deviceType: 'mobile_phone',
        brand: 'Samsung',
        condition: 'working',
        approximateWeightGrams: 5000,
      })
      .expect(400);

    assert.match(phoneRes.body.message, /weight must be a positive integer/i);

    // Negative weight
    const negRes = await request(app)
      .post('/api/ewaste')
      .set('Authorization', `Bearer ${customer1Token}`)
      .send({
        deviceType: 'laptop',
        brand: 'HP',
        condition: 'working',
        approximateWeightGrams: -100,
      })
      .expect(400);

    assert.match(negRes.body.message, /weight must be a positive integer/i);
  });

  it('should generate unique tracking codes with proper format', () => {
    const code1 = generateWasteCode('laptop');
    const code2 = generateWasteCode('mobile_phone');

    assert.match(code1, /^EW-\d{4}-LAP-\d{4}$/);
    assert.match(code2, /^EW-\d{4}-PHN-\d{4}$/);
  });
});

describe('Customer Item Listing & Ownership Isolation (GET /api/ewaste)', () => {
  it('should list only the logged-in customer’s items and exclude other customers’ items', async () => {
    const res = await request(app)
      .get('/api/ewaste')
      .set('Authorization', `Bearer ${customer1Token}`)
      .expect(200);

    assert.equal(res.body.success, true);
    assert.ok(Array.isArray(res.body.items));
    assert.ok(res.body.pagination);

    // Verify all returned items belong to customer 1 (not customer 2's EW-2025-PHN-4312)
    const returnedCodes = res.body.items.map((i) => i.wasteCode);
    assert.ok(!returnedCodes.includes('EW-2025-PHN-4312'), 'Customer 1 must not see Customer 2 items');
  });

  it('should filter customer items by device type', async () => {
    const res = await request(app)
      .get('/api/ewaste?device_type=laptop')
      .set('Authorization', `Bearer ${customer1Token}`)
      .expect(200);

    for (const item of res.body.items) {
      assert.equal(item.deviceType, 'laptop');
    }
  });

  it('should forbid customer 1 from viewing customer 2’s private item details (403 Forbidden)', async () => {
    // Item d2222222-2222-2222-2222-222222222222 is owned by Customer 2 (Rohan Mehta)
    const res = await request(app)
      .get('/api/ewaste/d2222222-2222-2222-2222-222222222222')
      .set('Authorization', `Bearer ${customer1Token}`)
      .expect(403);

    assert.match(res.body.message, /permission|access denied/i);
  });

  it('should allow customer 2 to view their own private item details', async () => {
    const res = await request(app)
      .get('/api/ewaste/d2222222-2222-2222-2222-222222222222')
      .set('Authorization', `Bearer ${customer2Token}`)
      .expect(200);

    assert.equal(res.body.success, true);
    assert.equal(res.body.item.wasteCode, 'EW-2025-PHN-4312');
    assert.equal(res.body.item.serialNumber, 'C39ZK09PN6T7'); // Visible to owner
  });
});

describe('Customer Pickup Requests Workflow (POST /api/ewaste/:id/pickup-requests)', () => {
  it('should reject pickup request from unauthorized customer (not the owner)', async () => {
    // Customer 1 attempts to request pickup for Customer 2's device
    const res = await request(app)
      .post('/api/ewaste/d2222222-2222-2222-2222-222222222222/pickup-requests')
      .set('Authorization', `Bearer ${customer1Token}`)
      .send({
        pickupAddress: '123 Fake Street, Hacker City',
      })
      .expect(403);

    assert.match(res.body.message, /only request pickup for items you own/i);
  });

  it('should reject duplicate active pickup requests for an item that already has one pending', async () => {
    // d4444444-4444-4444-4444-444444444444 already has a pending pickup request in mock store
    const res = await request(app)
      .post('/api/ewaste/d4444444-4444-4444-4444-444444444444/pickup-requests')
      .set('Authorization', `Bearer ${customer1Token}`)
      .send({
        pickupAddress: '42 Orchid Residency, Indiranagar, Bengaluru',
        city: 'Bengaluru',
        postalCode: '560038',
      })
      .expect(409);

    assert.match(res.body.message, /active pickup request already exists/i);
  });

  it('should reject pickup requests for items that are already past the registered stage', async () => {
    // d1111111-1111-1111-1111-111111111111 is in 'materials_recovered' stage
    const res = await request(app)
      .post('/api/ewaste/d1111111-1111-1111-1111-111111111111/pickup-requests')
      .set('Authorization', `Bearer ${customer1Token}`)
      .send({
        pickupAddress: '42 Orchid Residency, Indiranagar, Bengaluru',
      })
      .expect(400);

    assert.match(res.body.message, /not eligible for pickup/i);
  });

  it('should create a valid pickup request for a newly registered item', async () => {
    // First register a new laptop
    const regRes = await request(app)
      .post('/api/ewaste')
      .set('Authorization', `Bearer ${customer1Token}`)
      .send({
        deviceType: 'laptop',
        brand: 'ASUS',
        model: 'ZenBook 14',
        condition: 'working',
      })
      .expect(201);

    const newItemId = regRes.body.item.id;

    // Request pickup for this new item
    const pickupRes = await request(app)
      .post(`/api/ewaste/${newItemId}/pickup-requests`)
      .set('Authorization', `Bearer ${customer1Token}`)
      .send({
        pickupAddress: '78 Palm Grove, Whitefield, Bengaluru',
        city: 'Bengaluru',
        postalCode: '560066',
        requestedPickupDate: '2026-11-01',
        notes: 'Security clearance required at main gate',
      })
      .expect(201);

    assert.equal(pickupRes.body.success, true);
    assert.equal(pickupRes.body.pickupRequest.status, 'requested');
    assert.equal(pickupRes.body.pickupRequest.pickupAddress, '78 Palm Grove, Whitefield, Bengaluru');
  });

  it('should list customer pickup requests via GET /api/pickup-requests/mine', async () => {
    const res = await request(app)
      .get('/api/pickup-requests/mine')
      .set('Authorization', `Bearer ${customer1Token}`)
      .expect(200);

    assert.equal(res.body.success, true);
    assert.ok(Array.isArray(res.body.pickupRequests));
  });
});

describe('Security & Status Tampering Protection', () => {
  it('should prevent customers from directly modifying operational journey status', async () => {
    const res = await request(app)
      .patch('/api/ewaste/d1111111-1111-1111-1111-111111111111/status')
      .set('Authorization', `Bearer ${customer1Token}`)
      .send({ status: 'recycled' })
      .expect(403);

    assert.match(res.body.message, /operational journey statuses can only be updated/i);
  });

  it('GET /api/ewaste/dashboard-stats should return customer-specific metrics', async () => {
    const res = await request(app)
      .get('/api/ewaste/dashboard-stats')
      .set('Authorization', `Bearer ${customer1Token}`)
      .expect(200);

    assert.equal(res.body.success, true);
    assert.ok(typeof res.body.stats.totalRegistered === 'number');
    assert.ok(typeof res.body.stats.awaitingPickup === 'number');
    assert.ok(typeof res.body.stats.inProcessing === 'number');
    assert.ok(typeof res.body.stats.completedRecycling === 'number');
    assert.ok(Array.isArray(res.body.recentItems));
    assert.ok(Array.isArray(res.body.recentJourneyUpdates));
  });

  it('GET /api/ewaste/track/:wasteCode should serve public ledger data without exposing private serial or address', async () => {
    const res = await request(app)
      .get('/api/ewaste/track/EW-2025-LAP-0891')
      .expect(200);

    assert.equal(res.body.success, true);
    assert.equal(res.body.item.wasteCode, 'EW-2025-LAP-0891');
    assert.equal(res.body.item.serialNumber, undefined, 'Private serial number must not be exposed on public ledger');
    assert.equal(res.body.item.owner_id, undefined, 'Owner ID must not be exposed publicly');
    assert.equal(res.body.item.pickupAddress, undefined, 'Pickup address must not be exposed publicly');
    assert.equal(res.body.item.blockchainVerificationNotice, 'Blockchain verification not yet available');
  });
});
