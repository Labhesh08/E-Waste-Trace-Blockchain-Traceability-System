import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import app from '../src/app.js';
import {
  calculateBackoffSeconds,
  enqueueOutboxJob,
  recoverStaleJobs,
  claimOutboxJobs,
  processOutboxTick,
  startOutboxWorker,
} from '../src/services/outbox.service.js';

describe('Durable Blockchain Outbox Service (outbox.service.js)', () => {
  it('calculates exponential retry backoff capped at 300 seconds', () => {
    assert.equal(calculateBackoffSeconds(1), 5);
    assert.equal(calculateBackoffSeconds(2), 10);
    assert.equal(calculateBackoffSeconds(3), 20);
    assert.equal(calculateBackoffSeconds(4), 40);
    assert.equal(calculateBackoffSeconds(10), 300);
  });

  it('rejects invalid outbox job types and missing target IDs', async () => {
    await assert.rejects(() => enqueueOutboxJob({ jobType: 'invalid' }), /Invalid outbox jobType/);
    await assert.rejects(() => enqueueOutboxJob({ jobType: 'register_item' }), /requires ewasteItemId/);
    await assert.rejects(() => enqueueOutboxJob({ jobType: 'anchor_event' }), /requires journeyEventId/);
  });

  it('enqueues idempotently through an injected transaction client', async () => {
    const calls = [];
    const mockClient = {
      async query(sql, params) {
        calls.push({ sql, params });
        return {
          rows: [
            {
              id: 'outbox-1',
              job_type: 'anchor_event',
              ewaste_item_id: 'item-1',
              journey_event_id: 'event-1',
              idempotency_key: 'anchor_event:event-1',
              status: 'pending',
            },
          ],
        };
      },
    };

    const result = await enqueueOutboxJob({
      jobType: 'anchor_event',
      ewasteItemId: 'item-1',
      journeyEventId: 'event-1',
      client: mockClient,
    });

    assert.equal(result.created, true);
    assert.equal(result.job.idempotency_key, 'anchor_event:event-1');
    assert.equal(calls.length, 1);
    assert.match(calls[0].sql, /ON CONFLICT \(idempotency_key\) DO NOTHING/);
  });

  it('safely skips worker operations when PostgreSQL is unconfigured', async () => {
    assert.equal(await recoverStaleJobs(), 0);
    assert.deepEqual(await claimOutboxJobs(), []);
    const tick = await processOutboxTick();
    assert.equal(tick.skipped, true);
    assert.equal(startOutboxWorker(), false);
  });

  it('returns 503 on unconfigured DB for POST /api/blockchain/events/:id/submit outside test mode', async () => {
    const prevEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'development';
    try {
      const res = await request(app).post('/api/blockchain/events/nonexistent/submit');
      assert.equal(res.status, 503);
    } finally {
      process.env.NODE_ENV = prevEnv;
    }
  });
});
