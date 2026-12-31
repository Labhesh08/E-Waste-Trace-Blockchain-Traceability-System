import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import dotenv from 'dotenv';
import request from 'supertest';
import app from '../src/app.js';

dotenv.config();

function makeToken(role) {
  const secret = process.env.JWT_SECRET?.trim();
  return jwt.sign(
    {
      sub: '00000000-0000-0000-0000-000000000001',
      email: `${role}@test.local`,
      role,
      fullName: `Test ${role}`,
    },
    secret,
    { expiresIn: '1h' }
  );
}

describe('Admin Routes Authorization Guards (/api/admin)', () => {
  it('rejects unauthenticated requests with 401', async () => {
    const res = await request(app).get('/api/admin/users');
    assert.equal(res.status, 401);
  });

  for (const role of ['customer', 'collector', 'transporter', 'recycler', 'authority']) {
    it(`rejects ${role} role from GET /api/admin/users with 403`, async () => {
      const res = await request(app)
        .get('/api/admin/users')
        .set('Authorization', `Bearer ${makeToken(role)}`);
      assert.equal(res.status, 403);
    });
  }

  it('rejects non-admin roles from POST /api/admin/organizations with 403', async () => {
    const res = await request(app)
      .post('/api/admin/organizations')
      .set('Authorization', `Bearer ${makeToken('recycler')}`)
      .send({ type: 'recycler', name: 'Test', address: '123 Main' });
    assert.equal(res.status, 403);
  });
});
