import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('../frontend/node_modules/playwright');

const BASE_URL = 'http://127.0.0.1:5188';
const API_URL = 'http://127.0.0.1:5088/api';
const OUT_DIR = path.resolve('screenshots/phase2');
const DEMO_PW = process.env.DEMO_PASSWORD || '';

async function apiReq(method, endpoint, token, body) {
  const res = await fetch(`${API_URL}${endpoint}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, ok: res.ok, data };
}

async function loginApi(email) {
  const r = await apiReq('POST', '/auth/login', null, { email, password: DEMO_PW });
  if (!r.ok) throw new Error(`Login failed for ${email}: ${r.status}`);
  return { token: r.data.token, user: r.data.user };
}

async function main() {
  await fs.mkdir(OUT_DIR, { recursive: true });
  const runId = crypto.randomBytes(3).toString('hex');
  const checks = [];
  const check = (name, ok, detail) => {
    checks.push({ name, status: ok ? 'PASS' : 'FAIL', detail });
  };

  // Seed one complete recycled device via real API workflow so public passport + cert are live on current chain
  const consumer = await loginApi('consumer@demo.local');
  const collector = await loginApi('collector@demo.local');
  const transporter = await loginApi('transporter@demo.local');
  const recycler = await loginApi('recycler@demo.local');
  const admin = await loginApi('admin@demo.local');

  const devRes = await apiReq('POST', '/ewaste', consumer.token, {
    deviceType: 'laptop',
    brand: 'Lenovo',
    model: 'ThinkPad T14 (Phase2)',
    condition: 'not_working',
    approximateWeightGrams: 1450,
    city: 'Pune',
    description: 'Phase 2 verification device',
  });
  if (!devRes.ok) throw new Error(`Device create failed: ${devRes.status}`);
  const itemId = devRes.data.item.id;
  const publicToken = devRes.data.item.publicTrackingToken;

  const pRes = await apiReq('POST', `/ewaste/${itemId}/pickup-requests`, consumer.token, {
    pickupAddress: '99 Private Street, Pune',
    city: 'Pune',
    requestedPickupDate: '2026-12-31',
    notes: 'Secret doorstep instruction',
  });
  if (!pRes.ok) throw new Error(`Pickup request failed: ${pRes.status} ${JSON.stringify(pRes.data)}`);
  const pickupId = pRes.data.pickupRequest.id;
  const centerId = collector.user.collectionCenterId || (await apiReq('GET', '/collection/centers', admin.token)).data?.centers?.[0]?.id;
  const recyclerId = recycler.user.recyclerId || (await apiReq('GET', '/recycler/organizations', admin.token)).data?.organizations?.[0]?.id;
  if (!centerId || !recyclerId) throw new Error(`Missing org IDs: centerId=${centerId}, recyclerId=${recyclerId}`);
  const asRes = await apiReq('POST', `/collection/pickups/${pickupId}/assign`, admin.token, { collectorId: collector.user.id, collectionCenterId: centerId, scheduledDate: '2026-12-31' });
  if (!asRes.ok) throw new Error(`Assign failed: ${asRes.status} ${JSON.stringify(asRes.data)}`);
  const ccRes = await apiReq('POST', `/collection/pickups/${pickupId}/confirm-collection`, collector.token, { notes: 'Picked up' });
  if (!ccRes.ok) throw new Error(`Confirm collection failed: ${ccRes.status} ${JSON.stringify(ccRes.data)}`);
  const crRes = await apiReq('POST', `/collection/pickups/${pickupId}/confirm-receipt`, collector.token, { hubId: centerId, intakeNotes: 'At hub' });
  if (!crRes.ok) throw new Error(`Confirm hub receipt failed: ${crRes.status} ${JSON.stringify(crRes.data)}`);
  const sRes = await apiReq('POST', '/transport/shipments', collector.token, { ewasteItemId: itemId, originCollectionCenterId: centerId, destinationRecyclerId: recyclerId, assignedTransporterId: transporter.user.id, vehicleNumber: 'MH-12-P2-01' });
  if (!sRes.ok) throw new Error(`Shipment create failed: ${sRes.status} ${JSON.stringify(sRes.data)}`);
  const shipId = sRes.data.shipment.id;
  await apiReq('POST', `/transport/shipments/${shipId}/dispatch`, transporter.token, { dispatchNotes: 'Left hub' });
  await apiReq('POST', `/transport/shipments/${shipId}/deliver`, transporter.token, { deliveryNotes: 'Arrived' });
  await apiReq('POST', `/transport/shipments/${shipId}/confirm-receipt`, recycler.token, { intakeNotes: 'Intake ok', verifiedWeightGrams: 1450 });
  await apiReq('POST', `/recycler/items/${itemId}/inspect`, recycler.token, { inspectionResult: 'accepted', deviceCondition: 'Dead board', deviceCategory: 'laptop', measuredWeightGrams: 1450 });
  await apiReq('POST', `/recycler/items/${itemId}/dismantle`, recycler.token, { componentsSeparated: ['PCB', 'Battery', 'Chassis'], hazardousMaterialsSafeguarded: true });
  await apiReq('POST', `/recycler/items/${itemId}/recover-materials`, recycler.token, { materials: [{ materialType: 'aluminum', quantityGrams: 600 }, { materialType: 'copper', quantityGrams: 220 }, { materialType: 'plastics', quantityGrams: 150 }] });
  await apiReq('POST', `/recycler/items/${itemId}/complete-recycling`, recycler.token, { totalProcessedWeightGrams: 1450, certificateNotes: 'Phase 2 completion' });

  // Wait briefly for outbox worker to anchor events
  await new Promise((r) => setTimeout(r, 2500));

  const browser = await chromium.launch({ headless: true });

  // 1. PUBLIC PASSPORT (ZERO-PII, ZERO 401 CONSOLE ERRORS, TIMELINE, CERT + REAL PDF)
  const pubCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const pubPage = await pubCtx.newPage();
  const pubConsoleErrs = [];
  pubPage.on('console', (m) => { if (m.type() === 'error') pubConsoleErrs.push(m.text()); });

  await pubPage.goto(`${BASE_URL}/track/${publicToken}`, { waitUntil: 'networkidle' });
  await pubPage.waitForSelector('text=ThinkPad T14 (Phase2)', { timeout: 10000 });
  const pubText = await pubPage.textContent('body');
  const pubPiiLeaked = /@demo\.local|99 Private Street|Secret doorstep|password_hash/i.test(pubText);
  check('Public passport valid token renders 9-stage timeline & zero PII', !pubPiiLeaked && pubText.includes('Lifecycle Progress (9 Operational Stages)'), `piiLeaked=${pubPiiLeaked}`);
  check('Public passport zero 401 console errors', pubConsoleErrs.filter((e) => e.includes('401')).length === 0, `consoleErrors=${JSON.stringify(pubConsoleErrs)}`);

  // Expand first proof detail
  const proofBtn = pubPage.locator('button:has-text("Proof")').first();
  if (await proofBtn.count()) await proofBtn.click();
  await pubPage.screenshot({ path: path.join(OUT_DIR, 'public-passport-desktop.png'), fullPage: true });

  // Tablet & Mobile overflow check
  await pubPage.setViewportSize({ width: 768, height: 1024 });
  const tabOverflow = await pubPage.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  await pubPage.screenshot({ path: path.join(OUT_DIR, 'public-passport-tablet.png'), fullPage: true });
  await pubPage.setViewportSize({ width: 390, height: 844 });
  const mobOverflow = await pubPage.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  await pubPage.screenshot({ path: path.join(OUT_DIR, 'public-passport-mobile.png'), fullPage: true });
  check('Public passport tablet & mobile zero overflow', !tabOverflow && !mobOverflow, `tablet=${tabOverflow}, mobile=${mobOverflow}`);

  // Open Certificate modal & print to REAL vector PDF
  await pubPage.setViewportSize({ width: 1440, height: 900 });
  await pubPage.click('button:has-text("View / Print PDF")');
  await pubPage.waitForSelector('#printable-certificate', { timeout: 5000 });
  await pubPage.waitForTimeout(400);
  const certText = await pubPage.textContent('#printable-certificate');
  check('Certificate honest claims (CO2 not calculated, non-regulatory notice)', certText.includes('Not currently calculated') && !/CPCB Schedule II|100% legal/i.test(certText), 'CO2 honesty & notice checked');
  await pubPage.screenshot({ path: path.join(OUT_DIR, 'certificate-desktop.png'), fullPage: true });
  const pdfPath = path.join(OUT_DIR, 'sample-certificate.pdf');
  await pubPage.pdf({ path: pdfPath, format: 'A4', printBackground: true });
  const pdfStat = await fs.stat(pdfPath);
  const pdfHeader = (await fs.readFile(pdfPath)).subarray(0, 5).toString('utf8');
  check('Real vector PDF generated from print stylesheet', pdfHeader === '%PDF-' && pdfStat.size > 5000, `header=${pdfHeader}, bytes=${pdfStat.size}`);

  // Invalid public token
  await pubPage.goto(`${BASE_URL}/track/trk_00000000000000000000000000000000`, { waitUntil: 'networkidle' });
  await pubPage.waitForSelector('text=Record Not Found', { timeout: 10000 });
  check('Public passport invalid token returns honest Record Not Found', true, 'Rendered Record Not Found');
  await pubCtx.close();

  // 2. AUTHENTICATED DEVICE PASSPORT (top banner must agree with stage receipts)
  const consCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const consPage = await consCtx.newPage();
  const consPageErrs = [];
  const consNetFails = [];
  consPage.on('pageerror', (e) => consPageErrs.push(e.message));
  consPage.on('response', (r) => { if (r.status() >= 400) consNetFails.push(`${r.status()} ${r.url()}`); });
  await consPage.goto(`${BASE_URL}/login`, { waitUntil: 'networkidle' });
  await consPage.fill('input[type="email"]', 'consumer@demo.local');
  await consPage.fill('input[type="password"]', DEMO_PW);
  await consPage.click('button[type="submit"]');
  await consPage.waitForURL('**/dashboard/customer**', { timeout: 10000 });
  await consPage.goto(`${BASE_URL}/dashboard/customer/items/${itemId}`, { waitUntil: 'networkidle' });
  await consPage.waitForTimeout(1000);
  if (consPageErrs.length || consNetFails.length) {
    console.error('[CONS_DEBUG]', { consPageErrs, consNetFails });
  }
  await consPage.waitForSelector('text=ThinkPad T14 (Phase2)', { timeout: 10000 });
  const authPassText = await consPage.textContent('body');
  check('Auth passport top banner fixed (no stale "not recorded" lie)', !authPassText.includes('Blockchain status not recorded'), 'Banner matches live receipt status');
  await consPage.screenshot({ path: path.join(OUT_DIR, 'passport-auth-desktop.png'), fullPage: true });
  await consCtx.close();

  // 3. RECYCLER DASHBOARD (no CPCB / R2 claims, readable badge, balanced grid)
  const recCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const recPage = await recCtx.newPage();
  await recPage.goto(`${BASE_URL}/login`, { waitUntil: 'networkidle' });
  await recPage.fill('input[type="email"]', 'recycler@demo.local');
  await recPage.fill('input[type="password"]', DEMO_PW);
  await recPage.click('button[type="submit"]');
  await recPage.waitForURL('**/dashboard/recycler**', { timeout: 10000 });
  await recPage.waitForTimeout(800);
  const recText = await recPage.textContent('body');
  const hasBadClaims = /Authorized R2|CPCB processing line|CPCB Schedule II|100% legal/i.test(recText);
  check('Recycler dashboard free of unsupported CPCB/R2 claims', !hasBadClaims, `hasBadClaims=${hasBadClaims}`);
  await recPage.screenshot({ path: path.join(OUT_DIR, 'recycler-desktop.png'), fullPage: true });
  await recCtx.close();

  // 4. AUTHORITY DASHBOARD wording check
  const authCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const authPage = await authCtx.newPage();
  await authPage.goto(`${BASE_URL}/login`, { waitUntil: 'networkidle' });
  await authPage.fill('input[type="email"]', 'authority@demo.local');
  await authPage.fill('input[type="password"]', DEMO_PW);
  await authPage.click('button[type="submit"]');
  await authPage.waitForURL('**/dashboard/authority**', { timeout: 10000 });
  await authPage.waitForTimeout(800);
  const authText = await authPage.textContent('body');
  check('Authority dashboard neutral non-regulatory wording', !/Third-Party Regulatory Oversight/i.test(authText) && authText.includes('Independent Platform Dispute & Integrity Review'), 'Wording updated');
  await authCtx.close();

  // 5. ADMIN DASHBOARD INTERACTIVE E2E (Users & Access + Organizations)
  const admCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const admPage = await admCtx.newPage();
  const admErrors = [];
  admPage.on('console', (m) => { if (m.type() === 'error') admErrors.push(m.text()); });

  await admPage.goto(`${BASE_URL}/login`, { waitUntil: 'networkidle' });
  await admPage.fill('input[type="email"]', 'admin@demo.local');
  await admPage.fill('input[type="password"]', DEMO_PW);
  await admPage.click('button[type="submit"]');
  await admPage.waitForURL('**/dashboard/admin**', { timeout: 10000 });
  await admPage.waitForSelector('button:has-text("Users & Access")', { timeout: 10000 });

  // Open Users & Access tab
  await admPage.click('button:has-text("Users & Access")');
  await admPage.waitForSelector('text=admin@demo.local', { timeout: 10000 });
  const testEmail = `phase2-${runId}@local.test`;

  // Create operational user via UI
  await admPage.click('button:has-text("Provision Account")');
  const userForm = admPage.locator('form').first();
  await userForm.locator('input').nth(0).fill('Phase2 Test Collector');
  await userForm.locator('input[type="email"]').fill(testEmail);
  await userForm.locator('input[type="password"]').fill(`TempPass!${runId}9`);
  await userForm.locator('button[type="submit"]').click();
  await admPage.waitForSelector(`text=Created collector account for ${testEmail}`, { timeout: 10000 });

  // Reload and verify persisted
  await admPage.reload({ waitUntil: 'networkidle' });
  await admPage.click('button:has-text("Users & Access")');
  await admPage.waitForSelector(`text=${testEmail}`, { timeout: 10000 });
  check('Admin user creation persists across reload', true, testEmail);

  // Deactivate newly created test user & verify persisted
  const testRow = admPage.locator('tr', { hasText: testEmail });
  await testRow.locator('button:has-text("Deactivate")').click();
  await admPage.waitForSelector(`text=Account ${testEmail} is now deactivated`, { timeout: 10000 });
  await admPage.reload({ waitUntil: 'networkidle' });
  await admPage.click('button:has-text("Users & Access")');
  await admPage.waitForSelector(`text=${testEmail}`, { timeout: 10000 });
  const testRowAfter = await admPage.locator('tr', { hasText: testEmail }).textContent();
  check('Admin user deactivation persists across reload', testRowAfter.includes('INACTIVE'), 'INACTIVE after reload');
  await admPage.screenshot({ path: path.join(OUT_DIR, 'admin-users-desktop.png'), fullPage: true });

  // Last active admin protection via UI
  const adminRow = admPage.locator('tr', { hasText: 'admin@demo.local' });
  await adminRow.locator('button:has-text("Deactivate")').click();
  await admPage.waitForSelector('text=Cannot deactivate the last active administrator account', { timeout: 10000 });
  check('Admin UI enforces last active administrator protection (409)', true, 'Banner shown');

  // Organizations tab & facility creation
  const hubName = `Phase2 Hub ${runId}`;
  await admPage.click('button:has-text("Organizations")');
  await admPage.waitForSelector('text=Collection Centers', { timeout: 10000 });
  await admPage.click('button:has-text("Add Organization")');
  const orgForm = admPage.locator('form').first();
  await orgForm.locator('input').nth(0).fill(hubName);
  await orgForm.locator('input').nth(1).fill('42 Verification Road');
  await orgForm.locator('input').nth(2).fill('Pune');
  await orgForm.locator('input').nth(3).fill('Maharashtra');
  await orgForm.locator('input').nth(4).fill('411001');
  await orgForm.locator('button[type="submit"]').click();
  await admPage.waitForSelector(`text=Created collection center: ${hubName}`, { timeout: 10000 });
  await admPage.reload({ waitUntil: 'networkidle' });
  await admPage.click('button:has-text("Organizations")');
  await admPage.waitForSelector(`text=${hubName}`, { timeout: 10000 });
  check('Admin organization creation persists across reload', true, hubName);
  await admPage.screenshot({ path: path.join(OUT_DIR, 'admin-orgs-desktop.png'), fullPage: true });

  await admCtx.close();
  await browser.close();

  console.log(JSON.stringify({ checks, total: checks.length, passed: checks.filter((c) => c.status === 'PASS').length }, null, 2));
  if (checks.some((c) => c.status === 'FAIL')) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
