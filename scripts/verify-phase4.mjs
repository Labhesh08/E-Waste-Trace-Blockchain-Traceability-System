import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('../frontend/node_modules/playwright');

const BASE_URL = 'http://127.0.0.1:5188';
const API_URL = 'http://127.0.0.1:5088/api';
const OUT_DIR = path.resolve('screenshots/phase4');
const DEMO_PW = process.env.DEMO_PASSWORD || '';

const VIEWPORTS = [
  { name: '1440', width: 1440, height: 900 },
  { name: '1280', width: 1280, height: 800 },
  { name: '1024', width: 1024, height: 768 },
  { name: '768', width: 768, height: 1024 },
  { name: '390', width: 390, height: 844 },
  { name: '360', width: 360, height: 740 },
];

const ROLE_TARGETS = [
  { email: 'consumer@demo.local', expectedPath: '/dashboard/customer', name: 'consumer' },
  { email: 'collector@demo.local', expectedPath: '/dashboard/collector', name: 'collector' },
  { email: 'transporter@demo.local', expectedPath: '/dashboard/transporter', name: 'transporter' },
  { email: 'recycler@demo.local', expectedPath: '/dashboard/recycler', name: 'recycler' },
  { email: 'authority@demo.local', expectedPath: '/dashboard/authority', name: 'authority' },
  { email: 'admin@demo.local', expectedPath: '/dashboard/admin', name: 'admin' },
];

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

async function main() {
  await fs.mkdir(OUT_DIR, { recursive: true });
  const checks = [];
  const overflowMatrix = [];
  const consoleErrs = {};
  const record = (name, ok, detail) => checks.push({ name, status: ok ? 'PASS' : 'FAIL', detail });

  // 1. Cross-role API authorization negative checks
  const tokens = {};
  for (const r of ROLE_TARGETS) {
    const login = await apiReq('POST', '/auth/login', null, { email: r.email, password: DEMO_PW });
    if (!login.ok) throw new Error(`API login failed for ${r.email}: ${login.status}`);
    tokens[r.name] = login.data.token;
  }
  const cAdmin = await apiReq('GET', '/admin/users', tokens.consumer);
  const colRec = await apiReq('GET', '/recycler/items', tokens.collector);
  const trCol = await apiReq('GET', '/collection/pickups', tokens.transporter);
  const recAdmin = await apiReq('POST', '/admin/organizations', tokens.recycler, { type: 'recycler', name: 'Bad', address: 'X' });
  record('Unauthorized cross-role API requests rejected (403)', cAdmin.status === 403 && colRec.status === 403 && trCol.status === 403 && recAdmin.status === 403,
    `cons->admin=${cAdmin.status}, col->rec=${colRec.status}, tr->col=${trCol.status}, rec->admin=${recAdmin.status}`);

  // Grab a recycled consumer device id to verify unified 9-stage ItemDetailsPage
  const itemsRes = await apiReq('GET', '/ewaste', tokens.consumer);
  const recycledItem = (itemsRes.data.items || []).find((i) => i.current_status === 'recycled') || itemsRes.data.items?.[0];

  const browser = await chromium.launch({ headless: true });

  // 2. Six-role browser login redirect + 6-viewport overflow + screenshots
  for (const r of ROLE_TARGETS) {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    consoleErrs[r.name] = [];
    page.on('console', (m) => { if (m.type() === 'error') consoleErrs[r.name].push(m.text()); });

    await page.goto(`${BASE_URL}/login`, { waitUntil: 'networkidle' });
    await page.fill('input[type="email"]', r.email);
    await page.fill('input[type="password"]', DEMO_PW);
    await page.click('button[type="submit"]');
    await page.waitForURL(`**${r.expectedPath}**`, { timeout: 12000 });
    await page.waitForTimeout(800);
    const landedOn = new URL(page.url()).pathname;
    record(`Login redirect: ${r.name} -> ${r.expectedPath}`, landedOn.startsWith(r.expectedPath), `landed=${landedOn}`);

    // Extra role-specific assertions & screenshots
    if (r.name === 'transporter') {
      await page.screenshot({ path: path.join(OUT_DIR, 'transporter-1440.png'), fullPage: true });
      await page.setViewportSize({ width: 390, height: 844 });
      await page.waitForTimeout(200);
      await page.screenshot({ path: path.join(OUT_DIR, 'transporter-390.png'), fullPage: true });
    } else if (r.name === 'recycler') {
      const text = await page.textContent('body');
      record('Recycler dashboard zero CPCB/R2 claims', !/Authorized R2|CPCB|Schedule II/i.test(text), 'Checked rendered text');
      await page.screenshot({ path: path.join(OUT_DIR, 'recycler-1440.png'), fullPage: true });
      await page.setViewportSize({ width: 390, height: 844 });
      await page.waitForTimeout(200);
      await page.screenshot({ path: path.join(OUT_DIR, 'recycler-390.png'), fullPage: true });
    } else if (r.name === 'authority') {
      const text = await page.textContent('body');
      record('Authority dashboard neutral non-regulatory wording', !/Third-Party Regulatory Oversight/i.test(text), 'Checked rendered text');
      await page.screenshot({ path: path.join(OUT_DIR, 'authority-1440.png'), fullPage: true });
    } else if (r.name === 'collector') {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.waitForTimeout(200);
      await page.screenshot({ path: path.join(OUT_DIR, 'collector-390.png'), fullPage: true });
    } else if (r.name === 'admin') {
      await page.screenshot({ path: path.join(OUT_DIR, 'admin-1440.png'), fullPage: true });
      // Interactive Admin persistence + last-admin 409 check
      const runId = crypto.randomBytes(2).toString('hex');
      const testEmail = `p4-${runId}@local.test`;
      await page.click('button:has-text("Users & Access")');
      await page.waitForSelector('text=admin@demo.local', { timeout: 8000 });
      await page.click('button:has-text("Provision Account")');
      const uf = page.locator('form').first();
      await uf.locator('input').nth(0).fill('Phase4 User');
      await uf.locator('input[type="email"]').fill(testEmail);
      await uf.locator('input[type="password"]').fill(`Temp!${runId}99`);
      await uf.locator('button[type="submit"]').click();
      await page.waitForSelector(`text=Created collector account for ${testEmail}`, { timeout: 8000 });
      await page.reload({ waitUntil: 'networkidle' });
      await page.click('button:has-text("Users & Access")');
      await page.waitForSelector(`text=${testEmail}`, { timeout: 8000 });
      const adminRow = page.locator('tr', { hasText: 'admin@demo.local' });
      await adminRow.locator('button:has-text("Deactivate")').click();
      await page.waitForSelector('text=Cannot deactivate the last active administrator account', { timeout: 8000 });
      record('Admin Users CRUD reload persistence & last-admin 409', true, testEmail);
    } else if (r.name === 'consumer' && recycledItem) {
      await page.goto(`${BASE_URL}/dashboard/customer/items/${recycledItem.id}`, { waitUntil: 'networkidle' });
      await page.waitForSelector('text=Stage 9 of 9', { timeout: 10000 });
      const passText = await page.textContent('body');
      record('ItemDetailsPage unified to 9 PRD stages', passText.includes('Stage 9 of 9') && passText.includes('Dismantle') && passText.includes('Recover'), recycledItem.waste_code);
      await page.screenshot({ path: path.join(OUT_DIR, 'passport-auth-9stage-1440.png'), fullPage: true });
    }

    // 6-viewport overflow check
    for (const vp of VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.waitForTimeout(120);
      const ov = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
      overflowMatrix.push({ role: r.name, vp: vp.name, overflow: ov });
    }

    await ctx.close();
  }

  await browser.close();

  const anyOverflow = overflowMatrix.some((x) => x.overflow);
  const anyConsoleErr = Object.values(consoleErrs).some((arr) => arr.length > 0);
  const allPassed = checks.every((c) => c.status === 'PASS') && !anyOverflow && !anyConsoleErr;

  console.log(JSON.stringify({
    checks,
    anyOverflow,
    overflowFailures: overflowMatrix.filter((x) => x.overflow),
    consoleErrs,
    totalChecks: checks.length,
    passedChecks: checks.filter((c) => c.status === 'PASS').length,
    viewportChecks: overflowMatrix.length,
  }, null, 2));

  if (!allPassed) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
