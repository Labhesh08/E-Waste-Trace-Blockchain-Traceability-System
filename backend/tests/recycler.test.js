import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import app from '../src/app.js';
import { ROLES } from '../src/constants/roles.js';

const JWT_SECRET = process.env.JWT_SECRET;

// Helper function to create JWTs for various roles
function createToken(userId, role, name, email, recyclerId) {
  return jwt.sign(
    {
      sub: userId,
      email: email || `${role}@platform.example`,
      role,
      fullName: name || `${role.toUpperCase()} User`,
      recyclerId: recyclerId || 'c1111111-1111-1111-1111-111111111111',
    },
    JWT_SECRET,
    { expiresIn: '1h' }
  );
}

const adminToken = createToken('00000000-0000-0000-0000-000000000099', ROLES.ADMIN, 'System Administrator');
const recyclerToken = createToken('a6666666-6666-6666-6666-666666666666', ROLES.RECYCLER, 'EcoTech Plant QA Supervisor', 'qa@ecotech.example', 'c1111111-1111-1111-1111-111111111111');
const customerToken = createToken('00000000-0000-0000-0000-000000000001', ROLES.CUSTOMER, 'Alice Customer');
const transporterToken = createToken('a5555555-5555-5555-5555-555555555555', ROLES.TRANSPORTER, 'Rajesh K. (Transporter)');
const collectorToken = createToken('a4444444-4444-4444-4444-444444444444', ROLES.COLLECTOR, 'Vikram M. (Collector)');

describe('Recycler Authorization & Scoping', () => {
  it('GET /api/recycler/dashboard-stats should allow authorized recycler', async () => {
    const res = await request(app)
      .get('/api/recycler/dashboard-stats')
      .set('Authorization', `Bearer ${recyclerToken}`)
      .expect(200);

    assert.equal(res.body.success, true);
    assert.ok(res.body.stats);
    assert.equal(typeof res.body.stats.awaitingInspection, 'number');
    assert.equal(typeof res.body.stats.inDismantling, 'number');
    assert.equal(typeof res.body.stats.inRecovery, 'number');
    assert.equal(typeof res.body.stats.completedRecycling, 'number');
    assert.equal(typeof res.body.stats.totalProcessedWeightGrams, 'number');
    assert.ok(res.body.stats.recoveredMaterials);
  });

  it('GET /api/recycler/dashboard-stats should allow admin', async () => {
    const res = await request(app)
      .get('/api/recycler/dashboard-stats')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    assert.equal(res.body.success, true);
    assert.ok(res.body.stats);
  });

  it('GET /api/recycler/dashboard-stats should reject unauthenticated requests (401)', async () => {
    await request(app)
      .get('/api/recycler/dashboard-stats')
      .expect(401);
  });

  it('GET /api/recycler/dashboard-stats should reject customer access (403 Forbidden)', async () => {
    const res = await request(app)
      .get('/api/recycler/dashboard-stats')
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(403);

    assert.match(res.body.message, /access denied|permission/i);
  });

  it('GET /api/recycler/dashboard-stats should reject transporter access (403 Forbidden)', async () => {
    const res = await request(app)
      .get('/api/recycler/dashboard-stats')
      .set('Authorization', `Bearer ${transporterToken}`)
      .expect(403);

    assert.match(res.body.message, /access denied|permission/i);
  });
});

describe('Recycler Inventory & Detail (GET /api/recycler/items)', () => {
  it('GET /api/recycler/items should return e-waste inventory scoped to recycler', async () => {
    const res = await request(app)
      .get('/api/recycler/items')
      .set('Authorization', `Bearer ${recyclerToken}`)
      .expect(200);

    assert.equal(res.body.success, true);
    assert.ok(Array.isArray(res.body.items));
    assert.ok(res.body.pagination);
    assert.ok(res.body.items.length > 0);
  });

  it('GET /api/recycler/items should filter by status', async () => {
    const res = await request(app)
      .get('/api/recycler/items?status=received_by_recycler')
      .set('Authorization', `Bearer ${recyclerToken}`)
      .expect(200);

    assert.equal(res.body.success, true);
    res.body.items.forEach((item) => {
      assert.equal(item.currentStatus, 'received_by_recycler');
    });
  });

  it('GET /api/recycler/items/:id should return item details, inspections, dismantling, and yields', async () => {
    const res = await request(app)
      .get('/api/recycler/items/d1111111-1111-1111-1111-111111111111')
      .set('Authorization', `Bearer ${recyclerToken}`)
      .expect(200);

    assert.equal(res.body.success, true);
    assert.ok(res.body.item);
    assert.equal(res.body.item.id, 'd1111111-1111-1111-1111-111111111111');
    assert.ok(Array.isArray(res.body.inspections));
    assert.ok(Array.isArray(res.body.recoveredMaterials));
  });

  it('GET /api/recycler/items/:id should return 404 for unknown item', async () => {
    await request(app)
      .get('/api/recycler/items/00000000-0000-0000-0000-000000000404')
      .set('Authorization', `Bearer ${recyclerToken}`)
      .expect(404);
  });
});

describe('Device QA Inspection Workflow (POST /api/recycler/items/:id/inspect)', () => {
  it('POST /api/recycler/items/:id/inspect should validate required inspection fields', async () => {
    const res = await request(app)
      .post('/api/recycler/items/d3333333-3333-3333-3333-333333333333/inspect')
      .set('Authorization', `Bearer ${recyclerToken}`)
      .send({})
      .expect(400);

    assert.match(res.body.message, /inspectionResult is required/i);
  });

  it('POST /api/recycler/items/:id/inspect should reject invalid deviceCategory', async () => {
    const res = await request(app)
      .post('/api/recycler/items/d3333333-3333-3333-3333-333333333333/inspect')
      .set('Authorization', `Bearer ${recyclerToken}`)
      .send({
        inspectionResult: 'accepted',
        deviceCondition: 'Chassis has minor scratches',
        deviceCategory: 'refrigerator',
      })
      .expect(400);

    assert.match(res.body.message, /laptop or mobile_phone/i);
  });

  it('POST /api/recycler/items/:id/inspect should reject inspection if item is in wrong status', async () => {
    // d1111111-1111-1111-1111-111111111111 is in 'materials_recovered' status
    const res = await request(app)
      .post('/api/recycler/items/d1111111-1111-1111-1111-111111111111/inspect')
      .set('Authorization', `Bearer ${recyclerToken}`)
      .send({
        inspectionResult: 'accepted',
        deviceCondition: 'Tested',
        deviceCategory: 'laptop',
      })
      .expect(400);

    assert.match(res.body.message, /status/i);
  });

  it('POST /api/recycler/items/:id/inspect should successfully record inspection and transition to inspected', async () => {
    // d3333333-3333-3333-3333-333333333333 is in 'received_by_recycler' status
    const res = await request(app)
      .post('/api/recycler/items/d3333333-3333-3333-3333-333333333333/inspect')
      .set('Authorization', `Bearer ${recyclerToken}`)
      .send({
        inspectionResult: 'accepted',
        deviceCondition: 'Dell Latitude 5420: Screen intact, keyboard tested, battery swelling confirmed',
        deviceCategory: 'laptop',
        measuredWeightGrams: 1410,
        reusableComponents: ['8GB DDR4 SO-DIMM', '256GB M.2 PCIe SSD', '14-inch FHD Display Panel'],
        notes: 'Dismantle battery in explosion-proof station first.',
        evidenceReference: 'QA-INSP-5420-01',
      })
      .expect(200);

    assert.equal(res.body.success, true);
    assert.ok(res.body.inspection);
    assert.equal(res.body.inspection.inspection_result, 'accepted');
    assert.equal(res.body.inspection.measured_weight_grams, 1410);
  });
});

describe('Dismantling & Component Separation (POST /api/recycler/items/:id/dismantle)', () => {
  it('POST /api/recycler/items/:id/dismantle should reject dismantling if item is NOT inspected', async () => {
    // Item in 'recycled' status
    const res = await request(app)
      .post('/api/recycler/items/d2222222-2222-2222-2222-222222222222/dismantle')
      .set('Authorization', `Bearer ${recyclerToken}`)
      .send({
        componentsSeparated: ['PCB', 'Battery'],
        hazardousMaterialsSafeguarded: true,
      })
      .expect(400);

    assert.match(res.body.message, /inspected/i);
  });

  it('POST /api/recycler/items/:id/dismantle should reject missing separated components', async () => {
    // d3333333-3333-3333-3333-333333333333 is now 'inspected'
    const res = await request(app)
      .post('/api/recycler/items/d3333333-3333-3333-3333-333333333333/dismantle')
      .set('Authorization', `Bearer ${recyclerToken}`)
      .send({
        componentsSeparated: [],
        hazardousMaterialsSafeguarded: true,
      })
      .expect(400);

    assert.match(res.body.message, /separated component/i);
  });

  it('POST /api/recycler/items/:id/dismantle should reject if hazardous materials are not safeguarded', async () => {
    const res = await request(app)
      .post('/api/recycler/items/d3333333-3333-3333-3333-333333333333/dismantle')
      .set('Authorization', `Bearer ${recyclerToken}`)
      .send({
        componentsSeparated: ['Battery', 'Chassis', 'Motherboard'],
        hazardousMaterialsSafeguarded: false,
      })
      .expect(400);

    assert.match(res.body.message, /hazardous materials/i);
  });

  it('POST /api/recycler/items/:id/dismantle should record dismantling and transition status to dismantled', async () => {
    const res = await request(app)
      .post('/api/recycler/items/d3333333-3333-3333-3333-333333333333/dismantle')
      .set('Authorization', `Bearer ${recyclerToken}`)
      .send({
        componentsSeparated: [
          'Lithium-Polymer Swollen Battery Pack',
          'Intel Motherboard with Processor',
          'Polycarbonate Bottom Casing',
          'Aluminum-Magnesium Top Cover',
          'Copper Heat Pipe Assembly',
        ],
        hazardousMaterialsSafeguarded: true,
        notes: 'Swollen Li-Po battery isolated into vermiculite drum per safety protocol SOP-BAT-09.',
      })
      .expect(200);

    assert.equal(res.body.success, true);
    assert.ok(res.body.dismantling);
    assert.equal(res.body.dismantling.hazardous_materials_safeguarded, true);
  });
});

describe('Material Recovery Yields (POST /api/recycler/items/:id/recover-materials)', () => {
  it('POST /api/recycler/items/:id/recover-materials should reject invalid material type', async () => {
    const res = await request(app)
      .post('/api/recycler/items/d3333333-3333-3333-3333-333333333333/recover-materials')
      .set('Authorization', `Bearer ${recyclerToken}`)
      .send({
        materials: [
          { materialType: 'unobtanium', quantityGrams: 50 },
        ],
      })
      .expect(400);

    assert.match(res.body.message, /Invalid materialType/i);
  });

  it('POST /api/recycler/items/:id/recover-materials should reject non-positive quantity', async () => {
    const res = await request(app)
      .post('/api/recycler/items/d3333333-3333-3333-3333-333333333333/recover-materials')
      .set('Authorization', `Bearer ${recyclerToken}`)
      .send({
        materials: [
          { materialType: 'copper', quantityGrams: -10 },
        ],
      })
      .expect(400);

    assert.match(res.body.message, /quantityGrams/i);
  });

  it('POST /api/recycler/items/:id/recover-materials should successfully record material yields', async () => {
    const res = await request(app)
      .post('/api/recycler/items/d3333333-3333-3333-3333-333333333333/recover-materials')
      .set('Authorization', `Bearer ${recyclerToken}`)
      .send({
        materials: [
          { materialType: 'copper', quantityGrams: 160 },
          { materialType: 'aluminum', quantityGrams: 480 },
          { materialType: 'plastics', quantityGrams: 420 },
          { materialType: 'cobalt', quantityGrams: 28 },
          { materialType: 'gold', quantityGrams: 1 },
        ],
      })
      .expect(200);

    assert.equal(res.body.success, true);
    assert.ok(Array.isArray(res.body.recoveries));
    assert.equal(res.body.recoveries.length, 5);
  });
});

describe('Recycling Completion & Certificate Issuance (POST /complete-recycling)', () => {
  it('POST /api/recycler/items/:id/complete-recycling should reject if item is not in materials_recovered status', async () => {
    // d4444444-4444-4444-4444-444444444444 is in 'inspected' status (no certificate minted yet)
    const res = await request(app)
      .post('/api/recycler/items/d4444444-4444-4444-4444-444444444444/complete-recycling')
      .set('Authorization', `Bearer ${recyclerToken}`)
      .send({ totalProcessedWeightGrams: 169 })
      .expect(400);

    assert.match(res.body.message, /status/i);
  });

  it('POST /api/recycler/items/:id/complete-recycling should successfully mint official certificate', async () => {
    // d1111111-1111-1111-1111-111111111111 is in 'materials_recovered' status
    const res = await request(app)
      .post('/api/recycler/items/d1111111-1111-1111-1111-111111111111/complete-recycling')
      .set('Authorization', `Bearer ${recyclerToken}`)
      .send({
        totalProcessedWeightGrams: 1220,
        certificateNotes: '100% circular conversion verified. Fractions routed to authorized smelters and polymer molders.',
      })
      .expect(201);

    assert.equal(res.body.success, true);
    assert.ok(res.body.certificate);
    assert.match(res.body.certificate.certificate_number, /^CERT-\d{4}-REC-\d{5}$/);
    assert.equal(res.body.certificate.total_processed_weight_grams, 1220);
    assert.ok(res.body.certificate.verification_hash);
  });

  it('POST /api/recycler/items/:id/complete-recycling should reject duplicate certificate creation (409 Conflict)', async () => {
    // d1111111-1111-1111-1111-111111111111 has already had a certificate minted in the previous test
    const res = await request(app)
      .post('/api/recycler/items/d1111111-1111-1111-1111-111111111111/complete-recycling')
      .set('Authorization', `Bearer ${recyclerToken}`)
      .send({ totalProcessedWeightGrams: 1220 })
      .expect(409);

    assert.match(res.body.message, /already.*issued/i);
  });

  it('GET /api/recycler/certificates/:id should retrieve certificate with materials yield', async () => {
    const res = await request(app)
      .get('/api/recycler/certificates/h2222222-2222-2222-2222-222222222222')
      .set('Authorization', `Bearer ${recyclerToken}`)
      .expect(200);

    assert.equal(res.body.success, true);
    assert.ok(res.body.certificate);
    assert.equal(res.body.certificate.id, 'h2222222-2222-2222-2222-222222222222');
    assert.ok(Array.isArray(res.body.certificate.recoveredMaterials));
  });

  it('GET /api/recycler/certificates/:id should reject collector and transporter roles (403 Forbidden)', async () => {
    await request(app)
      .get('/api/recycler/certificates/h2222222-2222-2222-2222-222222222222')
      .set('Authorization', `Bearer ${collectorToken}`)
      .expect(403);

    await request(app)
      .get('/api/recycler/certificates/h2222222-2222-2222-2222-222222222222')
      .set('Authorization', `Bearer ${transporterToken}`)
      .expect(403);
  });

  it('GET /api/recycler/certificates/:id should reject customer attempting to view another customer\'s certificate (IDOR check 403)', async () => {
    const otherCustomerToken = createToken('00000000-0000-0000-0000-000000000098', ROLES.CUSTOMER, 'Other Customer');
    const res = await request(app)
      .get('/api/recycler/certificates/h2222222-2222-2222-2222-222222222222')
      .set('Authorization', `Bearer ${otherCustomerToken}`)
      .expect(403);

    assert.equal(res.body.error, 'Forbidden');
    assert.match(res.body.message, /Access denied/i);
  });

  it('GET /api/recycler/certificates/:id should allow admin to view any certificate', async () => {
    const res = await request(app)
      .get('/api/recycler/certificates/h2222222-2222-2222-2222-222222222222')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    assert.equal(res.body.success, true);
  });

  it('GET /api/recycler/organizations should return verified recycling facilities', async () => {
    const res = await request(app)
      .get('/api/recycler/organizations')
      .set('Authorization', `Bearer ${recyclerToken}`)
      .expect(200);

    assert.equal(res.body.success, true);
    assert.ok(Array.isArray(res.body.recyclers));
    assert.ok(res.body.recyclers.length > 0);
  });
});
