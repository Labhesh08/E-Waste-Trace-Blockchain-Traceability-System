import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import dotenv from 'dotenv';
import request from 'supertest';
import app from '../src/app.js';
import { issueTokenAndCookie, blockDemoAdminMutation } from '../src/middleware/auth.js';

dotenv.config();

const ORIGINAL_DEMO_MODE = process.env.ENABLE_DEMO_MODE;

afterEach(() => {
  if (ORIGINAL_DEMO_MODE === undefined) {
    delete process.env.ENABLE_DEMO_MODE;
  } else {
    process.env.ENABLE_DEMO_MODE = ORIGINAL_DEMO_MODE;
  }
});

function makeAdminToken({ isDemo = false } = {}) {
  const secret = process.env.JWT_SECRET?.trim();
  return jwt.sign(
    {
      sub: '00000000-0000-0000-0000-000000000099',
      email: isDemo ? 'admin@demo.local' : 'admin@test.local',
      role: 'admin',
      fullName: 'Test Admin',
      ...(isDemo ? { isDemo: true } : {}),
    },
    secret,
    { expiresIn: isDemo ? '30m' : '1h' }
  );
}

describe('Secure Demo Mode (/api/auth/demo-status & /api/auth/demo-session)', () => {
  it('reports demoModeEnabled: false when ENABLE_DEMO_MODE is unset', async () => {
    delete process.env.ENABLE_DEMO_MODE;
    const res = await request(app).get('/api/auth/demo-status');
    assert.equal(res.status, 200);
    assert.equal(res.body.demoModeEnabled, false);
    assert.equal(res.body.sessionTtlMinutes, 30);
    assert.deepEqual(res.body.roles, []);
  });

  it('reports demoModeEnabled: false when ENABLE_DEMO_MODE=false', async () => {
    process.env.ENABLE_DEMO_MODE = 'false';
    const res = await request(app).get('/api/auth/demo-status');
    assert.equal(res.status, 200);
    assert.equal(res.body.demoModeEnabled, false);
    assert.deepEqual(res.body.roles, []);
  });

  it('reports all six allowed roles when ENABLE_DEMO_MODE=true without exposing credentials', async () => {
    process.env.ENABLE_DEMO_MODE = 'true';
    const res = await request(app).get('/api/auth/demo-status');
    assert.equal(res.status, 200);
    assert.equal(res.body.demoModeEnabled, true);
    assert.equal(res.body.sessionTtlMinutes, 30);
    assert.deepEqual(res.body.roles, [
      'customer',
      'collector',
      'transporter',
      'recycler',
      'authority',
      'admin',
    ]);
    const serialized = JSON.stringify(res.body).toLowerCase();
    assert.equal(serialized.includes('password'), false);
    assert.equal(serialized.includes('@demo.local'), false);
  });

  it('rejects POST /api/auth/demo-session with 403 when ENABLE_DEMO_MODE is disabled', async () => {
    process.env.ENABLE_DEMO_MODE = 'false';
    const res = await request(app)
      .post('/api/auth/demo-session')
      .send({ role: 'customer' });
    assert.equal(res.status, 403);
    assert.equal(res.body.error, 'Demo Mode Disabled');
  });

  it('rejects invalid demo role with 400 when ENABLE_DEMO_MODE=true', async () => {
    process.env.ENABLE_DEMO_MODE = 'true';
    const res = await request(app)
      .post('/api/auth/demo-session')
      .send({ role: 'superadmin' });
    assert.equal(res.status, 400);
    assert.equal(res.body.error, 'Bad Request');
  });

  it('issues a 30-minute JWT with isDemo=true claim and 30-minute cookie maxAge', () => {
    let capturedCookie = null;
    const mockRes = {
      cookie(name, value, opts) {
        capturedCookie = { name, value, opts };
      },
    };
    const token = issueTokenAndCookie(
      mockRes,
      { id: 'u-demo-1', email: 'customer@demo.local', role: 'customer', full_name: 'Demo Consumer' },
      { isDemo: true }
    );
    const decoded = jwt.verify(token, process.env.JWT_SECRET.trim());
    assert.equal(decoded.isDemo, true);
    assert.equal(decoded.exp - decoded.iat, 30 * 60);
    assert.equal(capturedCookie.opts.httpOnly, true);
    assert.equal(capturedCookie.opts.maxAge, 30 * 60 * 1000);
  });

  it('blockDemoAdminMutation rejects isDemo=true with 403 and allows normal sessions', () => {
    let statusCode = null;
    let payload = null;
    let nextCalled = false;

    const mockRes = {
      status(code) {
        statusCode = code;
        return this;
      },
      json(body) {
        payload = body;
        return this;
      },
    };

    blockDemoAdminMutation({ user: { role: 'admin', isDemo: true } }, mockRes, () => {
      nextCalled = true;
    });
    assert.equal(statusCode, 403);
    assert.equal(payload.error, 'Demo Mode Read-Only');
    assert.equal(nextCalled, false);

    statusCode = null;
    payload = null;
    nextCalled = false;
    blockDemoAdminMutation({ user: { role: 'admin', isDemo: false } }, mockRes, () => {
      nextCalled = true;
    });
    assert.equal(nextCalled, true);
    assert.equal(statusCode, null);
  });

  it('blocks demo admin sessions from mutating POST /api/admin/users with 403', async () => {
    const res = await request(app)
      .post('/api/admin/users')
      .set('Authorization', `Bearer ${makeAdminToken({ isDemo: true })}`)
      .send({ fullName: 'Blocked User', email: 'blocked@test.local', role: 'customer', password: 'UnitTestPass99!' });
    assert.equal(res.status, 403);
    assert.equal(res.body.error, 'Demo Mode Read-Only');
  });

  it('blocks demo admin sessions from mutating PATCH /api/admin/users/:id/status with 403', async () => {
    const res = await request(app)
      .patch('/api/admin/users/00000000-0000-0000-0000-000000000001/status')
      .set('Authorization', `Bearer ${makeAdminToken({ isDemo: true })}`)
      .send({ isActive: false });
    assert.equal(res.status, 403);
    assert.equal(res.body.error, 'Demo Mode Read-Only');
  });

  it('blocks demo admin sessions from mutating POST /api/admin/organizations with 403', async () => {
    const res = await request(app)
      .post('/api/admin/organizations')
      .set('Authorization', `Bearer ${makeAdminToken({ isDemo: true })}`)
      .send({ type: 'recycler', name: 'Demo Org', address: '123 Road' });
    assert.equal(res.status, 403);
    assert.equal(res.body.error, 'Demo Mode Read-Only');
  });
});
