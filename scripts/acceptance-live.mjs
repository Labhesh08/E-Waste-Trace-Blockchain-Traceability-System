import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('../frontend/node_modules/playwright');

const BASE_URL = 'http://127.0.0.1:5188';
const API_URL = 'http://127.0.0.1:5088/api';
const RPC_URL = 'http://127.0.0.1:8588';
const OUT_DIR = path.resolve('screenshots/acceptance');
const DEMO_PW = process.env.DEMO_PASSWORD || '';
const FAKE_PDF = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF');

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

async function rpc(method, params = []) {
  const res = await fetch(RPC_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  });
  const json = await res.json();
  return json.result;
}

async function main() {
  await fs.mkdir(OUT_DIR, { recursive: true });
  const report = { checks: [], blockchainConsistency: null };
  const record = (name, ok, detail) => report.checks.push({ name, status: ok ? 'PASS' : 'FAIL', detail });

  // 1. Fresh consumer registration, duplicate, invalid creds, priv-esc
  const runId = crypto.randomBytes(4).toString('hex');
  const email = `accept-${runId}@local.test`;
  const password = `Accept!${runId}9`;

  const privEsc = await apiReq('POST', '/auth/register', null, { fullName: 'Esc', email: `esc-${runId}@local.test`, password, role: 'admin' });
  record('Privilege escalation blocked', privEsc.status === 403, `HTTP ${privEsc.status}`);

  const reg = await apiReq('POST', '/auth/register', null, { fullName: 'Acceptance Consumer', email, password, city: 'Pune' });
  record('Fresh consumer registration', reg.status === 201, `HTTP ${reg.status}`);
  const consumerToken = reg.data.token;

  const dup = await apiReq('POST', '/auth/register', null, { fullName: 'Dup', email, password });
  record('Duplicate email rejected', dup.status === 409, `HTTP ${dup.status}`);

  const badLogin = await apiReq('POST', '/auth/login', null, { email, password: 'WrongPassword1' });
  record('Invalid credentials rejected', badLogin.status === 401, `HTTP ${badLogin.status}`);

  // Login recycler, authority, admin demo accounts
  const loginDemo = async (e) => {
    const r = await apiReq('POST', '/auth/login', null, { email: e, password: DEMO_PW });
    if (!r.ok) throw new Error(`Demo login failed for ${e}: ${r.status}`);
    return r.data.token;
  };
  const recyclerToken = await loginDemo('recycler@demo.local');
  const authorityToken = await loginDemo('authority@demo.local');
  const adminToken = await loginDemo('admin@demo.local');

  // 2. Register device for complaint & EvidencePanel browser acceptance
  const dev = await apiReq('POST', '/ewaste', consumerToken, {
    deviceType: 'mobile_phone',
    brand: 'Google',
    model: 'Pixel 7 (Acceptance)',
    condition: 'damaged',
    approximateWeightGrams: 197,
    city: 'Pune',
  });
  record('Consumer device registration', dev.status === 201, `HTTP ${dev.status}`);
  const itemId = dev.data.item.id;

  // 3. Complete Authority Complaint Lifecycle
  const cmp = await apiReq('POST', '/complaints', consumerToken, {
    ewasteItemId: itemId,
    title: `Acceptance complaint ${runId}`,
    category: 'incorrect_recycling_record',
    description: 'Testing full authority complaint workflow from submission to resolution.',
  });
  record('Complaint submission', cmp.status === 201, `HTTP ${cmp.status}`);
  const cmpId = cmp.data.complaint?.id;

  if (cmpId) {
    const selfResolve = await apiReq('POST', `/complaints/${cmpId}/resolve`, consumerToken, {
      findings: 'Self resolve', resolutionNotes: 'Denied', status: 'RESOLVED',
    });
    record('Consumer blocked from resolving complaint', selfResolve.status === 403, `HTTP ${selfResolve.status}`);

    const authList = await apiReq('GET', '/complaints', authorityToken);
    const visible = (authList.data.complaints || []).some((c) => c.id === cmpId);
    record('Authority sees submitted complaint', authList.ok && visible, `HTTP ${authList.status}, visible=${visible}`);

    const reqEv = await apiReq('POST', `/complaints/${cmpId}/request-evidence`, authorityToken, {
      instructions: 'Provide intake documentation.',
      targetRole: 'recycler',
    });
    record('Authority requests evidence', reqEv.status === 200 && reqEv.data.complaint?.status === 'AWAITING_RECYCLER_RESPONSE', `HTTP ${reqEv.status}, status=${reqEv.data.complaint?.status}`);

    const recResp = await apiReq('POST', `/complaints/${cmpId}/recycler-response`, recyclerToken, {
      responseText: 'Intake photo and weight verified.',
    });
    record('Recycler responds to complaint', recResp.status === 200 && recResp.data.complaint?.status === 'INVESTIGATION_IN_PROGRESS', `HTTP ${recResp.status}, status=${recResp.data.complaint?.status}`);

    const resolve = await apiReq('POST', `/complaints/${cmpId}/resolve`, authorityToken, {
      findings: 'Reviewed and confirmed record consistency.',
      resolutionNotes: 'Closed after review.',
      status: 'RESOLVED',
    });
    record('Authority resolves complaint', resolve.status === 200 && resolve.data.complaint?.status === 'RESOLVED', `HTTP ${resolve.status}, status=${resolve.data.complaint?.status}`);

    const consumerView = await apiReq('GET', `/complaints/${cmpId}`, consumerToken);
    record('Consumer sees resolved status', consumerView.status === 200 && consumerView.data.complaint?.status === 'RESOLVED', `HTTP ${consumerView.status}, status=${consumerView.data.complaint?.status}`);
  }

  // 4. Live Blockchain Historical Proof Consistency Check
  const txList = await apiReq('GET', '/blockchain/transactions?limit=50', adminToken);
  const rows = txList.data.transactions || [];
  let foundOnChain = 0;
  let missingOnChain = 0;
  for (const row of rows) {
    if (!row.transaction_hash) continue;
    const receipt = await rpc('eth_getTransactionReceipt', [row.transaction_hash]);
    if (receipt && receipt.status === '0x1') foundOnChain++;
    else missingOnChain++;
  }
  report.blockchainConsistency = { totalChecked: rows.length, foundOnChain, missingOnChain };

  // 5. Real Browser EvidencePanel Acceptance
  const tmpFile = path.join(os.tmpdir(), `accept-ev-${runId}.pdf`);
  await fs.writeFile(tmpFile, FAKE_PDF);
  const browser = await chromium.launch({ headless: true });
  try {
    const ctx = await browser.newContext();
    await ctx.addCookies([
      { name: 'ewaste_token', value: consumerToken, domain: '127.0.0.1', path: '/', httpOnly: true, sameSite: 'Lax' },
    ]);
    const page = await ctx.newPage();
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`${BASE_URL}/dashboard/customer/items/${itemId}`, { waitUntil: 'networkidle', timeout: 25000 });
    await page.waitForTimeout(500);

    // Upload real PDF via EvidencePanel file input
    await page.setInputFiles('input[type="file"]', tmpFile);
    await page.waitForSelector('text=SHA-256:', { timeout: 10000 });
    const uploadedVisible = await page.locator(`text=accept-ev-${runId}.pdf`).first().isVisible();
    record('EvidencePanel browser upload + SHA-256 displayed', uploadedVisible, `visible=${uploadedVisible}`);

    // Reload and verify persistence from PostgreSQL
    await page.reload({ waitUntil: 'networkidle', timeout: 20000 });
    await page.waitForSelector(`text=accept-ev-${runId}.pdf`, { timeout: 10000 });
    record('EvidencePanel persists after reload', true, 'Reloaded from PostgreSQL');
    await page.screenshot({ path: path.join(OUT_DIR, 'evidence-panel-desktop.png'), fullPage: true });

    // Authorized download succeeds in browser
    const [dlPromise] = await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/evidence/') && r.url().includes('/download')),
      page.getByRole('button', { name: 'Download' }).first().click(),
    ]);
    record('EvidencePanel authorized download', dlPromise.status() === 200, `HTTP ${dlPromise.status()}`);

    await ctx.close();
  } finally {
    await browser.close();
    await fs.rm(tmpFile, { force: true });
  }

  console.log(JSON.stringify(report, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
