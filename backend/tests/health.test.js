import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import app from '../src/app.js';
import db from '../src/db/index.js';

describe('API Health & System Endpoints', () => {
  it('GET /api/health should return 200 with status healthy and service metadata', async () => {
    const response = await request(app)
      .get('/api/health')
      .expect('Content-Type', /json/)
      .expect(200);

    assert.equal(response.body.status, 'healthy');
    assert.equal(response.body.service, 'e-waste-journey-tracker-api');
    assert.equal(response.body.version, '1.0.0');
    assert.ok(response.body.timestamp);
    assert.ok(typeof response.body.uptime === 'number');
  });

  it('GET /api should return 200 with welcome message and endpoints index', async () => {
    const response = await request(app)
      .get('/api')
      .expect('Content-Type', /json/)
      .expect(200);

    assert.equal(response.body.message, 'Welcome to E-Waste Journey Tracker API');
    assert.equal(response.body.endpoints.health, '/api/health');
    assert.equal(response.body.endpoints.databaseHealth, '/api/health/db');
  });

  it('GET /unknown-route should return 404 error response', async () => {
    const response = await request(app)
      .get('/unknown-route')
      .expect('Content-Type', /json/)
      .expect(404);

    assert.equal(response.body.error, 'Not Found');
  });
});

describe('Database Health Endpoint (GET /api/health/db)', () => {
  const originalEnvUrl = process.env.DATABASE_URL;

  afterEach(async () => {
    process.env.DATABASE_URL = originalEnvUrl;
    await db.closePool();
  });

  it('should return 503 with status unconfigured when DATABASE_URL is not set', async () => {
    delete process.env.DATABASE_URL;
    await db.closePool();

    const response = await request(app)
      .get('/api/health/db')
      .expect('Content-Type', /json/)
      .expect(503);

    assert.equal(response.body.status, 'unconfigured');
    assert.equal(response.body.database.configured, false);
    assert.equal(response.body.database.connected, false);
    assert.match(response.body.database.message, /not configured/i);
    assert.ok(response.body.timestamp);
  });

  it('should return 503 with status degraded when DATABASE_URL points to an unreachable host', async () => {
    // Intentionally point to an unreachable non-existent host on loopback with short timeout
    process.env.DATABASE_URL = 'postgresql://fake_user:fake_password@127.0.0.1:54321/nonexistent_db';
    await db.closePool();

    const response = await request(app)
      .get('/api/health/db')
      .expect('Content-Type', /json/)
      .expect(503);

    assert.equal(response.body.status, 'degraded');
    assert.equal(response.body.database.configured, true);
    assert.equal(response.body.database.connected, false);
    assert.equal(response.body.database.message, 'Unable to connect to PostgreSQL database');
    // Ensure no passwords or connection strings are leaked in error responses
    assert.equal(JSON.stringify(response.body).includes('fake_password'), false);
    assert.ok(response.body.timestamp);
  });
});
