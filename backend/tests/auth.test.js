import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import app from '../src/app.js';
import { COOKIE_NAME } from '../src/middleware/auth.js';
import { ROLES } from '../src/constants/roles.js';

const JWT_SECRET = process.env.JWT_SECRET;

// Helper to create test JWT tokens with custom claims
function createTestToken(payload, options = {}) {
  return jwt.sign(
    {
      sub: payload.sub || 'test-user-id-001',
      email: payload.email || 'user@example.com',
      role: payload.role || ROLES.CUSTOMER,
      fullName: payload.fullName || 'Test User',
      ...payload,
    },
    JWT_SECRET,
    { expiresIn: '1h', ...options }
  );
}

describe('Authentication & Registration Endpoints', () => {
  it('fails closed instead of issuing a session when PostgreSQL is not configured outside test mode', async () => {
    const previousNodeEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'development';
    try {
      await request(app)
        .post('/api/auth/register')
        .send({ fullName: 'No Database', email: 'no-db@example.com', password: 'Password123' })
        .expect(503);

      await request(app)
        .post('/api/auth/login')
        .send({ email: 'no-db@example.com', password: 'Password123' })
        .expect(503);

      const token = createTestToken({ sub: 'test-session-user', email: 'no-db@example.com' });
      await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${token}`)
        .expect(503);

      await request(app)
        .get('/api/public/tracking/00000000000000000000000000000000')
        .expect(503);
    } finally {
      process.env.NODE_ENV = previousNodeEnv;
    }
  });

  it('POST /api/auth/register should register customer successfully and set HttpOnly cookie', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({
        fullName: 'New Customer',
        email: 'new.customer@example.com',
        password: 'Password123',
        phone: '+91 99999 88888',
        city: 'Bengaluru',
      })
      .expect('Content-Type', /json/)
      .expect(201);

    assert.equal(res.body.success, true);
    assert.equal(res.body.user.role, 'customer');
    assert.equal(res.body.user.email, 'new.customer@example.com');
    assert.equal(res.body.user.password, undefined); // Never return password
    assert.equal(res.body.user.password_hash, undefined); // Never return password hash

    // Verify HttpOnly cookie is set
    const cookies = res.headers['set-cookie'];
    assert.ok(cookies, 'Expected set-cookie header on register');
    const authCookie = cookies.find(c => c.startsWith(`${COOKIE_NAME}=`));
    assert.ok(authCookie, 'Expected ewaste_token cookie to be set');
    assert.ok(authCookie.includes('HttpOnly'), 'Cookie must be HttpOnly');
  });

  it('POST /api/auth/register should reject privileged role escalation attempts (e.g. role: admin)', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({
        fullName: 'Attacker User',
        email: 'attacker@example.com',
        password: 'Password123',
        role: 'admin',
      })
      .expect('Content-Type', /json/)
      .expect(403);

    assert.equal(res.body.error, 'Forbidden');
    assert.match(res.body.message, /public self-registration is strictly restricted/i);
  });

  it('POST /api/auth/register should reject invalid or weak registration inputs', async () => {
    // 1. Weak password (under 8 chars)
    const res1 = await request(app)
      .post('/api/auth/register')
      .send({
        fullName: 'Test User',
        email: 'valid@example.com',
        password: 'short',
      })
      .expect(400);

    assert.match(res1.body.message, /at least 8 characters/i);

    // 2. Invalid email format
    const res2 = await request(app)
      .post('/api/auth/register')
      .send({
        fullName: 'Test User',
        email: 'not-an-email',
        password: 'Password123',
      })
      .expect(400);

    assert.match(res2.body.message, /valid email/i);

    // 3. Short full name
    const res3 = await request(app)
      .post('/api/auth/register')
      .send({
        fullName: 'A',
        email: 'test@example.com',
        password: 'Password123',
      })
      .expect(400);

    assert.match(res3.body.message, /full name must be at least 2 characters/i);
  });

  it('POST /api/auth/login should authenticate valid user and set cookie', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({
        email: 'aditi.sharma@example.com',
        password: 'password123',
      })
      .expect('Content-Type', /json/)
      .expect(200);

    assert.equal(res.body.success, true);
    assert.ok(res.body.user);
    assert.equal(res.body.user.email, 'aditi.sharma@example.com');
    assert.equal(res.body.user.password, undefined);
    assert.equal(res.body.user.password_hash, undefined);

    const cookies = res.headers['set-cookie'];
    assert.ok(cookies);
    const authCookie = cookies.find(c => c.startsWith(`${COOKIE_NAME}=`));
    assert.ok(authCookie);
    assert.ok(authCookie.includes('HttpOnly'));
  });

  it('POST /api/auth/login should reject incorrect credentials with generic error', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({
        email: 'aditi.sharma@example.com',
        password: 'wrong_password',
      })
      .expect('Content-Type', /json/)
      .expect(401);

    assert.equal(res.body.error, 'Unauthorized');
    assert.equal(res.body.message, 'Invalid email or password.');
  });

  it('POST /api/auth/login should reject deactivated/inactive users', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({
        email: 'inactive@example.com',
        password: 'password123',
      })
      .expect(403);

    assert.equal(res.body.error, 'Forbidden');
    assert.match(res.body.message, /deactivated/i);
  });

  it('POST /api/auth/logout should clear the authentication cookie', async () => {
    const res = await request(app)
      .post('/api/auth/logout')
      .expect(200);

    assert.equal(res.body.success, true);
    assert.match(res.body.message, /logged out successfully/i);

    const cookies = res.headers['set-cookie'];
    assert.ok(cookies);
    const clearedCookie = cookies.find(c => c.startsWith(`${COOKIE_NAME}=`));
    assert.ok(clearedCookie);
    // Cookie expires in the past or has max-age=0
    assert.ok(clearedCookie.includes('Expires=') || clearedCookie.includes('Max-Age=0'));
  });
});

describe('Session Verification & Token Invalidation (GET /api/auth/me)', () => {
  it('should return 401 when no session cookie or bearer token is provided', async () => {
    const res = await request(app)
      .get('/api/auth/me')
      .expect(401);

    assert.equal(res.body.error, 'Unauthorized');
  });

  it('should return user profile when valid cookie is provided', async () => {
    const validToken = createTestToken({
      sub: 'user-uuid-123',
      email: 'aditi.sharma@example.com',
      role: 'customer',
      fullName: 'Aditi Sharma',
    });

    const res = await request(app)
      .get('/api/auth/me')
      .set('Cookie', [`${COOKIE_NAME}=${validToken}`])
      .expect(200);

    assert.ok(res.body.user);
    assert.equal(res.body.user.email, 'aditi.sharma@example.com');
    assert.equal(res.body.user.role, 'customer');
  });

  it('should return user profile when valid Bearer Authorization header is provided', async () => {
    const validToken = createTestToken({
      sub: 'user-uuid-456',
      email: 'collector@example.com',
      role: 'collector',
      fullName: 'Vikram Collector',
    });

    const res = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${validToken}`)
      .expect(200);

    assert.ok(res.body.user);
    assert.equal(res.body.user.role, 'collector');
  });

  it('should reject malformed or tampered token', async () => {
    const res = await request(app)
      .get('/api/auth/me')
      .set('Cookie', [`${COOKIE_NAME}=invalid.tampered.token`])
      .expect(401);

    assert.equal(res.body.error, 'Unauthorized');
    assert.match(res.body.message, /invalid or malformed/i);
  });

  it('should reject expired tokens with clear session expiry message', async () => {
    const expiredToken = createTestToken(
      { sub: 'user-uuid-789', role: 'customer' },
      { expiresIn: '-1s' } // Expired 1 second ago
    );

    const res = await request(app)
      .get('/api/auth/me')
      .set('Cookie', [`${COOKIE_NAME}=${expiredToken}`])
      .expect(401);

    assert.equal(res.body.error, 'Unauthorized');
    assert.match(res.body.message, /session has expired/i);
  });
});

describe('Role-Based Access Control (RBAC) Route Enforcement', () => {
  it('should reject unauthenticated requests to protected endpoints', async () => {
    await request(app)
      .get('/api/protected/admin-only')
      .expect(401);

    await request(app)
      .get('/api/protected/customer-only')
      .expect(401);
  });

  it('should grant customer access to customer-only endpoint', async () => {
    const customerToken = createTestToken({ role: ROLES.CUSTOMER });

    const res = await request(app)
      .get('/api/protected/customer-only')
      .set('Cookie', [`${COOKIE_NAME}=${customerToken}`])
      .expect(200);

    assert.equal(res.body.role, 'customer');
  });

  it('should forbid customer from accessing admin-only endpoint (403 Forbidden)', async () => {
    const customerToken = createTestToken({ role: ROLES.CUSTOMER });

    const res = await request(app)
      .get('/api/protected/admin-only')
      .set('Cookie', [`${COOKIE_NAME}=${customerToken}`])
      .expect(403);

    assert.equal(res.body.error, 'Forbidden');
    assert.match(res.body.message, /lacks permission/i);
  });

  it('should grant admin access to admin-only endpoint', async () => {
    const adminToken = createTestToken({ role: ROLES.ADMIN });

    const res = await request(app)
      .get('/api/protected/admin-only')
      .set('Cookie', [`${COOKIE_NAME}=${adminToken}`])
      .expect(200);

    assert.equal(res.body.role, 'admin');
  });

  it('should grant collector access to collector-only endpoint and forbid customer', async () => {
    const collectorToken = createTestToken({ role: ROLES.COLLECTOR });
    const customerToken = createTestToken({ role: ROLES.CUSTOMER });

    // Collector passes
    await request(app)
      .get('/api/protected/collector-only')
      .set('Cookie', [`${COOKIE_NAME}=${collectorToken}`])
      .expect(200);

    // Customer fails with 403
    await request(app)
      .get('/api/protected/collector-only')
      .set('Cookie', [`${COOKIE_NAME}=${customerToken}`])
      .expect(403);
  });
});

describe('Security Headers & CSRF Origin Protection', () => {
  it('should send Helmet security headers on responses', async () => {
    const res = await request(app)
      .get('/api/health')
      .expect(200);

    assert.ok(res.headers['x-content-type-options'], 'Missing X-Content-Type-Options header');
    assert.ok(res.headers['x-frame-options'], 'Missing X-Frame-Options header');
  });

  it('should block state-changing cookie requests with unauthorized Origin header (CSRF defense)', async () => {
    const validToken = createTestToken({ role: ROLES.CUSTOMER });

    // Request with malicious Origin header attempting to piggyback on cookie
    const res = await request(app)
      .post('/api/auth/logout')
      .set('Cookie', [`${COOKIE_NAME}=${validToken}`])
      .set('Origin', 'http://malicious-site.com')
      .expect(403);

    assert.equal(res.body.error, 'Forbidden');
    assert.match(res.body.message, /cross-origin|CSRF/i);
  });

  it('should permit state-changing cookie requests from authorized frontend origin', async () => {
    const validToken = createTestToken({ role: ROLES.CUSTOMER });

    await request(app)
      .post('/api/auth/logout')
      .set('Cookie', [`${COOKIE_NAME}=${validToken}`])
      .set('Origin', 'http://127.0.0.1:5188')
      .expect(200);
  });
});
