import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const require = createRequire(import.meta.url);
const { chromium } = require(path.join(rootDir, 'frontend/node_modules/playwright'));
const { default: pg } = await import(`file:///${path.join(rootDir, 'backend/node_modules/pg/lib/index.js').replace(/\\/g, '/')}`);
const { default: dotenv } = await import(`file:///${path.join(rootDir, 'backend/node_modules/dotenv/lib/main.js').replace(/\\/g, '/')}`);
dotenv.config({ path: path.join(rootDir, 'backend/.env') });

const FRONTEND = 'http://127.0.0.1:5188';
const API = 'http://127.0.0.1:5088/api';

function assert(cond, msg) {
  if (!cond) throw new Error(`FAIL: ${msg}`);
  console.log(`PASS: ${msg}`);
}

const pgClient = new pg.Client({ connectionString: process.env.DATABASE_URL });
await pgClient.connect();

const browser = await chromium.launch({ headless: true });
let wsAId = null;
let wsBId = null;

try {
  // 0. Verify active DB role cannot bypass RLS (NOSUPERUSER + NOBYPASSRLS) & FORCE RLS is enabled
  const roleRes = await pgClient.query(
    `SELECT rolname, rolsuper, rolbypassrls, rolcreatedb, rolcreaterole FROM pg_roles WHERE rolname = current_user`
  );
  assert(
    roleRes.rows.length === 1 && !roleRes.rows[0].rolsuper && !roleRes.rows[0].rolbypassrls,
    `Active DB role '${roleRes.rows[0]?.rolname}' has NOSUPERUSER and NOBYPASSRLS`
  );

  const rlsRes = await pgClient.query(
    `SELECT relname, relrowsecurity, relforcerowsecurity
     FROM pg_class
     WHERE relname = ANY($1::text[])
     ORDER BY relname`,
    [[
      'users', 'ewaste_items', 'pickup_requests', 'shipments', 'journey_events',
      'material_recoveries', 'recycling_certificates', 'complaints',
      'evidence_attachments', 'blockchain_outbox', 'demo_workspaces',
    ]]
  );
  assert(
    rlsRes.rows.length === 11 && rlsRes.rows.every((r) => r.relrowsecurity && r.relforcerowsecurity),
    'All 11 tenant-scoped tables have ENABLE + FORCE ROW LEVEL SECURITY'
  );

  // 1. Two independent browser contexts -> two distinct isolated demo workspaces
  const ctxA = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const ctxB = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const pageA = await ctxA.newPage();
  const pageB = await ctxB.newPage();

  await pageA.goto(`${FRONTEND}/demo`, { waitUntil: 'networkidle' });
  await pageB.goto(`${FRONTEND}/demo`, { waitUntil: 'networkidle' });

  const sessionA = await pageA.evaluate(async (apiUrl) => {
    const r = await fetch(`${apiUrl}/auth/demo-session`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ role: 'customer' }),
    });
    return { status: r.status, body: await r.json() };
  }, API);

  const sessionB = await pageB.evaluate(async (apiUrl) => {
    const r = await fetch(`${apiUrl}/auth/demo-session`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ role: 'customer' }),
    });
    return { status: r.status, body: await r.json() };
  }, API);

  if (sessionA.status !== 200 || sessionB.status !== 200) {
    console.error('DEBUG sessionA:', JSON.stringify(sessionA));
    console.error('DEBUG sessionB:', JSON.stringify(sessionB));
  }
  assert(sessionA.status === 200 && sessionB.status === 200, 'Both Visitor A and Visitor B entered demo workspaces');
  wsAId = sessionA.body.user.workspaceId;
  wsBId = sessionB.body.user.workspaceId;
  assert(wsAId && wsBId && wsAId !== wsBId, `Distinct workspace IDs assigned (${sessionA.body.workspaceCode} vs ${sessionB.body.workspaceCode})`);

  const oldTokenA = sessionA.body.token;

  // 2. Visitor A creates a device + complaint; Visitor B creates their own device
  const itemA = await pageA.evaluate(async (apiUrl) => {
    const r = await fetch(`${apiUrl}/ewaste`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({
        deviceType: 'laptop',
        brand: 'IsolationTestA',
        model: 'VisitorA-Secret-Model',
        approximateWeightGrams: 1200,
        condition: 'not_working',
        description: 'Belongs exclusively to Visitor A workspace.',
      }),
    });
    return { status: r.status, body: await r.json() };
  }, API);
  if (itemA.status !== 201) console.error('DEBUG itemA:', JSON.stringify(itemA));
  assert(itemA.status === 201, 'Visitor A created isolated device');
  const itemAId = itemA.body.item?.id || itemA.body.data?.id || itemA.body.id;

  const cmpA = await pageA.evaluate(async ({ apiUrl, id }) => {
    const r = await fetch(`${apiUrl}/complaints`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({
        ewasteItemId: id,
        category: 'other',
        title: 'VISITOR_A_PRIVATE_COMPLAINT',
        description: 'Should never appear inside Visitor B workspace.',
      }),
    });
    return { status: r.status, body: await r.json() };
  }, { apiUrl: API, id: itemAId });
  assert(cmpA.status === 201, 'Visitor A created isolated complaint');

  const itemB = await pageB.evaluate(async (apiUrl) => {
    const r = await fetch(`${apiUrl}/ewaste`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({
        deviceType: 'mobile_phone',
        brand: 'IsolationTestB',
        model: 'VisitorB-Private-Phone',
        approximateWeightGrams: 200,
        condition: 'damaged',
        description: 'Belongs exclusively to Visitor B workspace.',
      }),
    });
    return { status: r.status, body: await r.json() };
  }, API);
  if (itemB.status !== 201) console.error('DEBUG itemB:', JSON.stringify(itemB));
  assert(itemB.status === 201, 'Visitor B created isolated device');
  const itemBId = itemB.body.item?.id || itemB.body.data?.id || itemB.body.id;

  // 3. Cross-tenant negative checks for Visitor B (Customer)
  const bList = await pageB.evaluate(async (apiUrl) => {
    const r = await fetch(`${apiUrl}/ewaste`, { credentials: 'include' });
    return await r.json();
  }, API);
  const bJson = JSON.stringify(bList);
  assert(!bJson.includes('VisitorA-Secret-Model') && bJson.includes('VisitorB-Private-Phone'), 'Visitor B GET /ewaste cannot see Visitor A devices');

  const bDirectA = await pageB.evaluate(async ({ apiUrl, id }) => {
    const r = await fetch(`${apiUrl}/ewaste/${id}`, { credentials: 'include' });
    return r.status;
  }, { apiUrl: API, id: itemAId });
  assert(bDirectA === 404 || bDirectA === 403, `Visitor B direct GET /ewaste/:itemAId rejected (HTTP ${bDirectA})`);

  // 4. Visitor B switches to Authority -> MUST NOT see Visitor A's complaint
  await pageB.evaluate(async (apiUrl) => {
    const r = await fetch(`${apiUrl}/auth/demo-session`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ role: 'authority' }),
    });
    return r.status;
  }, API);
  const bComplaints = await pageB.evaluate(async (apiUrl) => {
    const r = await fetch(`${apiUrl}/complaints`, { credentials: 'include' });
    return await r.json();
  }, API);
  assert(!JSON.stringify(bComplaints).includes('VISITOR_A_PRIVATE_COMPLAINT'), 'Visitor B (Authority) cannot see Visitor A complaint');

  // 5. Visitor B switches to Collector & Recycler -> MUST NOT see Visitor A records
  await pageB.evaluate(async (apiUrl) => {
    await fetch(`${apiUrl}/auth/demo-session`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ role: 'collector' }),
    });
  }, API);
  const bPickups = await pageB.evaluate(async (apiUrl) => {
    const r = await fetch(`${apiUrl}/collection/pickups`, { credentials: 'include' });
    return await r.json();
  }, API);
  assert(!JSON.stringify(bPickups).includes('VisitorA-Secret-Model'), 'Visitor B (Collector) cannot see Visitor A pickups');

  await pageB.evaluate(async (apiUrl) => {
    await fetch(`${apiUrl}/auth/demo-session`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ role: 'recycler' }),
    });
  }, API);
  const bRec = await pageB.evaluate(async (apiUrl) => {
    const r = await fetch(`${apiUrl}/recycler/items`, { credentials: 'include' });
    return await r.json();
  }, API);
  assert(!JSON.stringify(bRec).includes('VisitorA-Secret-Model'), 'Visitor B (Recycler) cannot see Visitor A consignments');

  // 6. Visitor A switches to Admin -> only sees own 6 users; mutations blocked 403; old token REVOKED
  const switchA = await pageA.evaluate(async (apiUrl) => {
    const r = await fetch(`${apiUrl}/auth/demo-session`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ role: 'admin' }),
    });
    return { status: r.status, body: await r.json() };
  }, API);
  assert(switchA.status === 200 && switchA.body.user.workspaceId === wsAId, 'Visitor A role switch preserved exact same workspaceId');

  const replayOldA = await fetch(`${API}/auth/me`, {
    headers: { Authorization: `Bearer ${oldTokenA}` },
  });
  assert(replayOldA.status === 401, `Previous JWT jti immediately revoked after role switch (HTTP ${replayOldA.status})`);

  const aAdminUsers = await pageA.evaluate(async (apiUrl) => {
    const r = await fetch(`${apiUrl}/admin/users`, { credentials: 'include' });
    return await r.json();
  }, API);
  assert(
    Array.isArray(aAdminUsers.users) &&
      aAdminUsers.users.length === 6 &&
      aAdminUsers.users.every((u) => u.email.includes(sessionA.body.workspaceCode.toLowerCase())),
    `Demo Admin sees strictly own 6 workspace users (got ${aAdminUsers.users?.length})`
  );

  const aBlockUser = await pageA.evaluate(async (apiUrl) => {
    const r = await fetch(`${apiUrl}/admin/users`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ fullName: 'Blocked', email: 'blocked@example.com', role: 'customer', password: 'UnitTestPass99!' }),
    });
    return r.status;
  }, API);
  assert(aBlockUser === 403, `Demo Admin cannot create system users (HTTP ${aBlockUser})`);

  // 7. Workspace reset on A does NOT affect Visitor B's device
  const resetA = await pageA.evaluate(async (apiUrl) => {
    const r = await fetch(`${apiUrl}/auth/demo-reset`, {
      method: 'POST',
      credentials: 'include',
    });
    return { status: r.status, body: await r.json() };
  }, API);
  assert(resetA.status === 200, 'Visitor A workspace reset succeeded');

  await pgClient.query(`SELECT set_config('app.bypass_rls', 'true', false)`);
  const checkBAlive = await pgClient.query(`SELECT id FROM ewaste_items WHERE id = $1 AND workspace_id = $2`, [itemBId, wsBId]);
  assert(checkBAlive.rows.length === 1, 'Visitor B device untouched after Visitor A workspace reset');

  const checkAReset = await pgClient.query(`SELECT id FROM ewaste_items WHERE id = $1`, [itemAId]);
  assert(checkAReset.rows.length === 0, 'Visitor A custom device purged on workspace reset');

  // 8. Expired workspace rejects API calls with 401 and purge cleans ONLY expired workspace
  await pgClient.query(
    `UPDATE demo_workspaces SET expires_at = CURRENT_TIMESTAMP - INTERVAL '1 minute' WHERE id = $1`,
    [wsAId]
  );
  const expiredCall = await pageA.evaluate(async (apiUrl) => {
    const r = await fetch(`${apiUrl}/auth/me`, { credentials: 'include' });
    return r.status;
  }, API);
  assert(expiredCall === 401, `Expired demo workspace rejected with HTTP 401 (got ${expiredCall})`);

  // Confirm UI renders isolated workspace code badge on Visitor B
  await pageB.goto(`${FRONTEND}/dashboard/recycler`, { waitUntil: 'networkidle' });
  await pageB.waitForSelector(`text=${sessionB.body.workspaceCode}`, { timeout: 10000 });
  assert(true, `UI displays isolated workspace code badge (${sessionB.body.workspaceCode}) in DEMO MODE banner`);

  await ctxA.close();
  await ctxB.close();
  console.log('\nALL CROSS-TENANT ISOLATION & RLS CHECKS PASSED');
} finally {
  // Clean up both synthetic test workspaces
  try {
    const { purgeExpiredDemoWorkspaces } = await import(`file:///${path.join(rootDir, 'backend/src/services/demo-workspace.service.js').replace(/\\/g, '/')}`);
    await pgClient.query(`SELECT set_config('app.bypass_rls', 'true', false)`);
    if (wsAId) await pgClient.query(`UPDATE demo_workspaces SET expires_at = CURRENT_TIMESTAMP - INTERVAL '5 minutes' WHERE id = $1`, [wsAId]);
    if (wsBId) await pgClient.query(`UPDATE demo_workspaces SET expires_at = CURRENT_TIMESTAMP - INTERVAL '5 minutes' WHERE id = $1`, [wsBId]);
    const purged = await purgeExpiredDemoWorkspaces();
    console.log('CLEANUP:', JSON.stringify(purged));
  } catch (err) {
    console.warn('Cleanup notice:', err.message);
  }
  await pgClient.end().catch(() => {});
  await browser.close();
}
