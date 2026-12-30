import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import app from '../src/app.js';
import { ROLES } from '../src/constants/roles.js';

const JWT_SECRET = process.env.JWT_SECRET;

function createToken(userId, role, name = 'Test User') {
  return jwt.sign(
    {
      sub: userId,
      email: `${name.toLowerCase().replace(/\s+/g, '.')}@example.com`,
      role,
      fullName: name,
    },
    JWT_SECRET,
    { expiresIn: '1h' }
  );
}

const customerToken = createToken('00000000-0000-0000-0000-000000000001', ROLES.CUSTOMER, 'Alice Customer');
const otherCustomerToken = createToken('00000000-0000-0000-0000-000000000002', ROLES.CUSTOMER, 'Bob Customer');
const recyclerToken = createToken('00000000-0000-0000-0000-000000000003', ROLES.RECYCLER, 'Recycler Agent');
const authorityToken = createToken('00000000-0000-0000-0000-000000000004', ROLES.AUTHORITY, 'Auditor Officer');
const adminToken = createToken('00000000-0000-0000-0000-000000000099', ROLES.ADMIN, 'System Admin');

describe('Complaint & Independent Audit Workflow (complaint.routes.js)', () => {
  let createdComplaintId = null;

  it('POST /api/complaints should reject unauthenticated request', async () => {
    const res = await request(app)
      .post('/api/complaints')
      .send({ title: 'Test', description: 'Test desc', category: 'other' })
      .expect(401);

    assert.equal(res.body.error, 'Unauthorized');
  });

  it('POST /api/complaints should validate required fields', async () => {
    const res = await request(app)
      .post('/api/complaints')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ title: '', description: '', category: 'invalid_category' })
      .expect(400);

    assert.equal(res.body.error, 'Bad Request');
  });

  it('POST /api/complaints should allow customer to submit a complaint with CMP code', async () => {
    const res = await request(app)
      .post('/api/complaints')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        ewasteItemId: 'd1111111-1111-1111-1111-111111111111',
        category: 'lifecycle_status_not_updated',
        title: 'Collection delayed past 10 days',
        description: 'Customer pickup was scheduled but agent did not show up.',
        priority: 'high',
        evidence: [
          { fileName: 'handover_slip.pdf', evidenceType: 'custody_slip' }
        ]
      })
      .expect(201);

    assert.equal(res.body.success, true);
    assert.ok(res.body.complaint.id);
    assert.match(res.body.complaint.complaint_code, /^CMP-\d{4}-\d{4}$/);
    assert.equal(res.body.complaint.status, 'SUBMITTED');
    assert.equal(res.body.complaint.priority, 'high');
    createdComplaintId = res.body.complaint.id;
  });

  it('GET /api/complaints should list complaints for authenticated customer', async () => {
    const res = await request(app)
      .get('/api/complaints')
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);

    assert.equal(res.body.success, true);
    assert.ok(Array.isArray(res.body.complaints));
    assert.ok(res.body.complaints.length > 0);
  });

  it('GET /api/complaints/:id should return details for owner', async () => {
    const res = await request(app)
      .get(`/api/complaints/${createdComplaintId}`)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);

    assert.equal(res.body.success, true);
    assert.equal(res.body.complaint.id, createdComplaintId);
  });

  it('GET /api/complaints/:id should forbid unauthorized other customer (IDOR prevention)', async () => {
    const res = await request(app)
      .get(`/api/complaints/${createdComplaintId}`)
      .set('Authorization', `Bearer ${otherCustomerToken}`)
      .expect(403);

    assert.equal(res.body.error, 'Forbidden');
  });

  it('GET /api/complaints should allow authority to see all complaints', async () => {
    const res = await request(app)
      .get('/api/complaints')
      .set('Authorization', `Bearer ${authorityToken}`)
      .expect(200);

    assert.equal(res.body.success, true);
    assert.ok(Array.isArray(res.body.complaints));
  });

  it('POST /api/complaints/:id/request-evidence should allow authority to request documentation', async () => {
    const res = await request(app)
      .post(`/api/complaints/${createdComplaintId}/request-evidence`)
      .set('Authorization', `Bearer ${authorityToken}`)
      .send({
        instructions: 'Please provide physical vehicle manifest slip',
        targetRole: 'recycler'
      })
      .expect(200);

    assert.equal(res.body.success, true);
    assert.equal(res.body.complaint.status, 'AWAITING_RECYCLER_RESPONSE');
  });

  it('POST /api/complaints/:id/recycler-response should allow recycler to respond', async () => {
    const res = await request(app)
      .post(`/api/complaints/${createdComplaintId}/recycler-response`)
      .set('Authorization', `Bearer ${recyclerToken}`)
      .send({
        responseText: 'Vehicle experienced mechanical delay. Intake completed at facility on Feb 12.'
      })
      .expect(200);

    assert.equal(res.body.success, true);
    assert.equal(res.body.complaint.status, 'INVESTIGATION_IN_PROGRESS');
    assert.ok(res.body.complaint.recycler_response);
  });

  it('POST /api/complaints/:id/resolve should allow authority to record findings and resolve', async () => {
    const res = await request(app)
      .post(`/api/complaints/${createdComplaintId}/resolve`)
      .set('Authorization', `Bearer ${authorityToken}`)
      .send({
        findings: 'Custody event verified on EVM blockchain block #1052. Discrepancy reconciled.',
        resolutionNotes: 'Complaint resolved satisfactorily.',
        status: 'RESOLVED'
      })
      .expect(200);

    assert.equal(res.body.success, true);
    assert.equal(res.body.complaint.status, 'RESOLVED');
    assert.ok(res.body.complaint.resolved_at);
  });
});
