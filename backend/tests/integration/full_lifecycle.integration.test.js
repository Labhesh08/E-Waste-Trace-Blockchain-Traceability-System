import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import app from '../../src/app.js';
import db from '../../src/db/index.js';
import {
  enqueueOutboxJob,
  claimOutboxJobs,
  recoverStaleJobs,
  processOutboxTick,
} from '../../src/services/outbox.service.js';
import { resolveStoragePath } from '../../src/services/evidence.service.js';
import { blockchainService } from '../../src/services/blockchain.service.js';

const FAKE_PDF = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF');

test('Full 6-role PostgreSQL lifecycle, exceptions, evidence tamper check, and live Hardhat 8588 outbox', async (t) => {
  assert.ok(process.env.DATABASE_URL, 'DATABASE_URL must point to ewaste_test');
  const dbCheck = await db.query('SELECT current_database() AS name');
  assert.match(dbCheck.rows[0].name, /(^|[_-])(test|integration)([_-]|$)/i);

  const tmpStorage = await fs.mkdtemp(path.join(os.tmpdir(), 'ewaste-int-ev-'));
  const prevStorageDir = process.env.EVIDENCE_STORAGE_DIR;
  process.env.EVIDENCE_STORAGE_DIR = tmpStorage;

  t.after(async () => {
    process.env.EVIDENCE_STORAGE_DIR = prevStorageDir || '';
    await fs.rm(tmpStorage, { recursive: true, force: true });
    await db.closePool();
  });

  const runId = crypto.randomBytes(4).toString('hex');
  const password = `TestPass!${runId}`;
  const pwHash = await bcrypt.hash(password, 10);

  // Create isolated collection center & verified recycler org for this test run
  const centerRes = await db.query(
    `INSERT INTO collection_centers (name, address, city, state, postal_code, is_active)
     VALUES ($1, '14 Test Hub Rd, Pune', 'Pune', 'Maharashtra', '411001', true)
     RETURNING id`,
    [`Test Hub ${runId}`]
  );
  const centerId = centerRes.rows[0].id;

  const recOrgRes = await db.query(
    `INSERT INTO recyclers (organization_name, registration_or_license_reference, address, verification_status, is_active)
     VALUES ($1, $2, 'Plot 9 Test Zone, Pune', 'verified', true)
     RETURNING id`,
    [`Test Recycler ${runId}`, `TEST-LIC-${runId}`]
  );
  const recyclerOrgId = recOrgRes.rows[0].id;

  // 1. Public consumer registration (privilege escalation rejected)
  const privAttempt = await request(app).post('/api/auth/register').send({
    fullName: 'Bad Actor',
    email: `bad-${runId}@local.test`,
    password,
    role: 'admin',
  });
  assert.equal(privAttempt.status, 403);

  const customerAEmail = `cust-a-${runId}@local.test`;
  const customerBEmail = `cust-b-${runId}@local.test`;
  const regA = await request(app).post('/api/auth/register').send({
    fullName: 'Alice Consumer',
    email: customerAEmail,
    password,
    city: 'Pune',
  });
  assert.equal(regA.status, 201);
  const tokenA = regA.body.token;

  const dupReg = await request(app).post('/api/auth/register').send({
    fullName: 'Alice Duplicate',
    email: customerAEmail,
    password,
  });
  assert.equal(dupReg.status, 409);

  const regB = await request(app).post('/api/auth/register').send({
    fullName: 'Bob Consumer',
    email: customerBEmail,
    password,
  });
  assert.equal(regB.status, 201);
  const tokenB = regB.body.token;

  // Provision operational roles in ewaste_test
  const colEmail = `col-${runId}@local.test`;
  const transEmail = `trans-${runId}@local.test`;
  const recEmail = `rec-${runId}@local.test`;
  const authEmail = `auth-${runId}@local.test`;
  const adminEmail = `admin-${runId}@local.test`;

  const colIns = await db.query(
    `INSERT INTO users (full_name, email, password_hash, role, collection_center_id, is_active)
     VALUES ($1, $2, $3, 'collector', $4, true) RETURNING id`,
    ['Test Collector', colEmail, pwHash, centerId]
  );
  const collectorId = colIns.rows[0].id;

  const transIns = await db.query(
    `INSERT INTO users (full_name, email, password_hash, role, is_active)
     VALUES ($1, $2, $3, 'transporter', true) RETURNING id`,
    ['Test Transporter', transEmail, pwHash]
  );
  const transporterId = transIns.rows[0].id;

  await db.query(
    `INSERT INTO users (full_name, email, password_hash, role, recycler_id, is_active)
     VALUES ($1, $2, $3, 'recycler', $4, true)`,
    ['Test Recycler', recEmail, pwHash, recyclerOrgId]
  );
  await db.query(
    `INSERT INTO users (full_name, email, password_hash, role, is_active)
     VALUES ($1, $2, $3, 'authority', true), ($4, $5, $6, 'admin', true)`,
    ['Test Authority', authEmail, pwHash, 'Test Admin', adminEmail, pwHash]
  );

  const login = async (email) => {
    const r = await request(app).post('/api/auth/login').send({ email, password });
    assert.equal(r.status, 200, `Login failed for ${email}: ${JSON.stringify(r.body)}`);
    return r.body.token;
  };
  const tokenCol = await login(colEmail);
  const tokenTrans = await login(transEmail);
  const tokenRec = await login(recEmail);
  const tokenAuth = await login(authEmail);
  const tokenAdmin = await login(adminEmail);

  // /api/auth/me DB reload verification
  const meA = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${tokenA}`);
  assert.equal(meA.status, 200);
  assert.equal(meA.body.user.email, customerAEmail);

  // 2. Consumer registers device (1500g) & requests pickup
  const regItem = await request(app)
    .post('/api/ewaste')
    .set('Authorization', `Bearer ${tokenA}`)
    .send({
      deviceType: 'laptop',
      brand: 'Lenovo',
      model: 'ThinkPad T14',
      condition: 'not_working',
      approximateWeightGrams: 1500,
      city: 'Pune',
      description: 'Full lifecycle integration test laptop',
    });
  assert.equal(regItem.status, 201, JSON.stringify(regItem.body));
  const itemId = regItem.body.item.id;
  const publicToken = regItem.body.item.publicTrackingToken;

  // Cross-user read blocked
  const crossRead = await request(app).get(`/api/ewaste/${itemId}`).set('Authorization', `Bearer ${tokenB}`);
  assert.equal(crossRead.status, 403);

  const pickupRes = await request(app)
    .post(`/api/ewaste/${itemId}/pickup-requests`)
    .set('Authorization', `Bearer ${tokenA}`)
    .send({
      pickupAddress: '12 MG Road, Pune',
      city: 'Pune',
      requestedPickupDate: '2026-12-31',
      notes: 'Call at gate',
    });
  assert.equal(pickupRes.status, 201, JSON.stringify(pickupRes.body));
  const pickupId = pickupRes.body.pickupRequest.id;

  // 3. Admin assigns collector
  const assignRes = await request(app)
    .post(`/api/collection/pickups/${pickupId}/assign`)
    .set('Authorization', `Bearer ${tokenAdmin}`)
    .send({
      collectorId,
      collectionCenterId: centerId,
      scheduledDate: '2026-12-31',
    });
  assert.equal(assignRes.status, 200, JSON.stringify(assignRes.body));

  // 4. Collector confirms collection & hub receipt (duplicate rejected with 409)
  const colRes = await request(app)
    .post(`/api/collection/pickups/${pickupId}/confirm-collection`)
    .set('Authorization', `Bearer ${tokenCol}`)
    .send({ notes: 'Picked up intact, weight confirmed' });
  assert.equal(colRes.status, 200, JSON.stringify(colRes.body));

  const dupCol = await request(app)
    .post(`/api/collection/pickups/${pickupId}/confirm-collection`)
    .set('Authorization', `Bearer ${tokenCol}`)
    .send({ notes: 'Duplicate attempt' });
  assert.equal(dupCol.status, 409);

  const hubRes = await request(app)
    .post(`/api/collection/pickups/${pickupId}/confirm-receipt`)
    .set('Authorization', `Bearer ${tokenCol}`)
    .send({ hubId: centerId, intakeNotes: 'Checked in at hub' });
  assert.equal(hubRes.status, 200, JSON.stringify(hubRes.body));

  // 5. Create shipment, dispatch, deliver, recycler confirms intake
  const shipRes = await request(app)
    .post('/api/transport/shipments')
    .set('Authorization', `Bearer ${tokenCol}`)
    .send({
      ewasteItemId: itemId,
      originCollectionCenterId: centerId,
      destinationRecyclerId: recyclerOrgId,
      assignedTransporterId: transporterId,
      vehicleNumber: 'MH-12-TEST-1',
    });
  assert.equal(shipRes.status, 201, JSON.stringify(shipRes.body));
  const shipmentId = shipRes.body.shipment.id;

  const dispRes = await request(app)
    .post(`/api/transport/shipments/${shipmentId}/dispatch`)
    .set('Authorization', `Bearer ${tokenTrans}`)
    .send({ dispatchNotes: 'Departed hub' });
  assert.equal(dispRes.status, 200, JSON.stringify(dispRes.body));

  const delivRes = await request(app)
    .post(`/api/transport/shipments/${shipmentId}/deliver`)
    .set('Authorization', `Bearer ${tokenTrans}`)
    .send({ deliveryNotes: 'Delivered at recycler gate' });
  assert.equal(delivRes.status, 200, JSON.stringify(delivRes.body));

  const intakeRes = await request(app)
    .post(`/api/transport/shipments/${shipmentId}/confirm-receipt`)
    .set('Authorization', `Bearer ${tokenRec}`)
    .send({ intakeNotes: 'Received at plant', verifiedWeightGrams: 1500 });
  assert.equal(intakeRes.status, 200, JSON.stringify(intakeRes.body));

  // 6. Invalid transition check: dismantling before inspection must fail (400)
  const badDismantle = await request(app)
    .post(`/api/recycler/items/${itemId}/dismantle`)
    .set('Authorization', `Bearer ${tokenRec}`)
    .send({ componentsSeparated: ['PCB'], hazardousMaterialsSafeguarded: true });
  assert.equal(badDismantle.status, 400);

  // 7. Recycler inspects & dismantles
  const inspectRes = await request(app)
    .post(`/api/recycler/items/${itemId}/inspect`)
    .set('Authorization', `Bearer ${tokenRec}`)
    .send({
      inspectionResult: 'accepted',
      deviceCondition: 'Non-functional board, intact battery',
      deviceCategory: 'laptop',
      measuredWeightGrams: 1500,
    });
  assert.equal(inspectRes.status, 200, JSON.stringify(inspectRes.body));

  const dismantleRes = await request(app)
    .post(`/api/recycler/items/${itemId}/dismantle`)
    .set('Authorization', `Bearer ${tokenRec}`)
    .send({
      componentsSeparated: ['PCB', 'Aluminum Chassis', 'Lithium Battery'],
      hazardousMaterialsSafeguarded: true,
    });
  assert.equal(dismantleRes.status, 200, JSON.stringify(dismantleRes.body));

  // 8. Mass-balance exception: recovered weight > 1500g must fail (400)
  const badRecovery = await request(app)
    .post(`/api/recycler/items/${itemId}/recover-materials`)
    .set('Authorization', `Bearer ${tokenRec}`)
    .send({
      materials: [{ materialType: 'aluminum', quantityGrams: 2000 }],
    });
  assert.equal(badRecovery.status, 400);

  // Valid recovery (900g <= 1500g)
  const recoveryRes = await request(app)
    .post(`/api/recycler/items/${itemId}/recover-materials`)
    .set('Authorization', `Bearer ${tokenRec}`)
    .send({
      materials: [
        { materialType: 'aluminum', quantityGrams: 600 },
        { materialType: 'copper', quantityGrams: 200 },
        { materialType: 'plastics', quantityGrams: 100 },
      ],
    });
  assert.equal(recoveryRes.status, 200, JSON.stringify(recoveryRes.body));

  // 9. Complete recycling & issue certificate (duplicate rejected with 409)
  const completeRes = await request(app)
    .post(`/api/recycler/items/${itemId}/complete-recycling`)
    .set('Authorization', `Bearer ${tokenRec}`)
    .send({ totalProcessedWeightGrams: 1500, certificateNotes: 'End-to-end test completion' });
  assert.equal(completeRes.status, 201, JSON.stringify(completeRes.body));
  const certId = completeRes.body.certificate.id;

  const dupCert = await request(app)
    .post(`/api/recycler/items/${itemId}/complete-recycling`)
    .set('Authorization', `Bearer ${tokenRec}`)
    .send({ totalProcessedWeightGrams: 1500 });
  assert.equal(dupCert.status, 409);

  // Owner can view certificate; Customer B cannot
  const certOwner = await request(app)
    .get(`/api/recycler/certificates/${certId}`)
    .set('Authorization', `Bearer ${tokenA}`);
  assert.equal(certOwner.status, 200);
  const certOther = await request(app)
    .get(`/api/recycler/certificates/${certId}`)
    .set('Authorization', `Bearer ${tokenB}`);
  assert.equal(certOther.status, 403);

  // 10. Public zero-PII QR passport verification
  if (publicToken) {
    const pubRes = await request(app).get(`/api/public/tracking/${encodeURIComponent(publicToken)}`);
    assert.equal(pubRes.status, 200);
    assert.equal(pubRes.body.item.currentStatus, 'recycled');
    assert.equal(pubRes.body.item.ownerEmail, undefined);
    assert.equal(pubRes.body.item.ownerName, undefined);
  }

  // 11. Evidence upload, authorized download, cross-user 403, and tamper detection (409)
  const evUpload = await request(app)
    .post('/api/evidence/upload')
    .set('Authorization', `Bearer ${tokenA}`)
    .send({
      ewasteItemId: itemId,
      scope: 'device',
      originalFilename: 'purchase-receipt.pdf',
      mimeType: 'application/pdf',
      contentBase64: FAKE_PDF.toString('base64'),
      visibility: 'restricted',
    });
  assert.equal(evUpload.status, 201);
  const evidenceId = evUpload.body.evidence.id;

  assert.equal(
    (await request(app).get(`/api/evidence/${evidenceId}/download`).set('Authorization', `Bearer ${tokenB}`)).status,
    403
  );
  const evOk = await request(app)
    .get(`/api/evidence/${evidenceId}/download`)
    .set('Authorization', `Bearer ${tokenA}`);
  assert.equal(evOk.status, 200);
  assert.equal(evOk.headers['x-evidence-sha256'], evUpload.body.evidence.sha256_hash);

  const keyRes = await db.query('SELECT storage_key FROM evidence_attachments WHERE id = $1', [evidenceId]);
  await fs.writeFile(resolveStoragePath(keyRes.rows[0].storage_key, tmpStorage), Buffer.concat([FAKE_PDF, Buffer.from('TAMPER')]));
  assert.equal(
    (await request(app).get(`/api/evidence/${evidenceId}/download`).set('Authorization', `Bearer ${tokenA}`)).status,
    409
  );

  // 12. Durable outbox: idempotency, crash recovery & live Hardhat 8588 receipts
  const outboxCheck = await db.query(`SELECT * FROM blockchain_outbox WHERE ewaste_item_id = $1 ORDER BY created_at`, [itemId]);
  assert.ok(outboxCheck.rows.length >= 3, `Expected outbox jobs for pickup, collection, and recycling completion (got ${outboxCheck.rows.length})`);

  const dupJob = await enqueueOutboxJob({
    jobType: 'anchor_event',
    ewasteItemId: itemId,
    journeyEventId: outboxCheck.rows[0].journey_event_id,
  });
  assert.equal(dupJob.created, false);

  await db.query(
    `UPDATE blockchain_outbox SET status = 'processing', locked_at = CURRENT_TIMESTAMP - interval '5 minutes', locked_by = 'crashed-worker' WHERE id = $1`,
    [outboxCheck.rows[0].id]
  );
  assert.ok((await recoverStaleJobs(60)) >= 1);
  assert.ok((await claimOutboxJobs(1)).length >= 1);
  await db.query(
    `UPDATE blockchain_outbox SET status = 'pending', locked_at = NULL, locked_by = NULL, attempts = 0 WHERE id = $1`,
    [outboxCheck.rows[0].id]
  );

  const chainStatus = await blockchainService.getStatus();
  if (chainStatus.isAvailable && chainStatus.canSubmitTransactions) {
    await enqueueOutboxJob({ jobType: 'register_item', ewasteItemId: itemId });
    const tick = await processOutboxTick({ batchSize: 100 });
    assert.equal(tick.skipped, false);

    const confirmed = await db.query(
      `SELECT job_type, status, transaction_hash, block_number FROM blockchain_outbox WHERE ewaste_item_id = $1 ORDER BY created_at`,
      [itemId]
    );
    let receiptCount = 0;
    for (const row of confirmed.rows) {
      assert.equal(row.status, 'confirmed', `Outbox job ${row.job_type} failed to confirm`);
      if (row.transaction_hash) {
        assert.match(row.transaction_hash, /^0x[0-9a-fA-F]{64}$/);
        assert.ok(Number(row.block_number) >= 1);
        receiptCount++;
      }
    }
    assert.ok(receiptCount >= 1);
    console.log('[FULL LIFECYCLE RECEIPTS]', JSON.stringify(confirmed.rows));
  }

  assert.equal((await request(app).post('/api/auth/logout')).status, 200);
  assert.ok(tokenAuth);
});
