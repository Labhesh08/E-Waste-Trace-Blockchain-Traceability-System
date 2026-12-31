import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const require = createRequire(import.meta.url);
const { chromium } = require(path.join(rootDir, 'frontend/node_modules/playwright'));

const FRONTEND = 'http://127.0.0.1:5188';
const API = 'http://127.0.0.1:5088/api';

function assert(cond, msg) {
  if (!cond) throw new Error(`Assertion failed: ${msg}`);
  console.log(`PASS: ${msg}`);
}

const browser = await chromium.launch({ headless: true });
const consoleErrors = [];
try {
  // 1. Direct API capability probe
  const statusRes = await fetch(`${API}/auth/demo-status`);
  const statusJson = await statusRes.json();
  assert(statusRes.status === 200 && statusJson.demoModeEnabled === true, 'GET /api/auth/demo-status reports demoModeEnabled=true');
  assert(statusJson.sessionTtlMinutes === 30 && statusJson.roles.length === 6, 'demo-status exposes 6 roles and 30m TTL');
  assert(!JSON.stringify(statusJson).toLowerCase().includes('password'), 'demo-status never leaks passwords');

  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });

  // 2. Visit /demo page
  await page.goto(`${FRONTEND}/demo`, { waitUntil: 'networkidle' });
  await page.getByText('Explore All Six Workspaces').first().waitFor({ timeout: 10000 }).catch(async () => {
    await page.locator('a[href*="E-Waste-Trace-Interactive-User-Guide.pdf"]').first().waitFor({ timeout: 10000 });
  });
  const pdfHref = await page.locator('a[href*="E-Waste-Trace-Interactive-User-Guide.pdf"]').first().getAttribute('href');
  assert(Boolean(pdfHref), 'PDF handbook link is rendered on /demo');
  await page.screenshot({ path: path.join(rootDir, 'screenshots/demo-page-1440.png'), fullPage: false });
  assert(true, 'Captured screenshots/demo-page-1440.png');

  // 3. Click into Consumer demo workspace
  await page.getByRole('button', { name: /Enter Consumer Workspace/i }).click();
  await page.waitForURL('**/dashboard/customer', { timeout: 15000 });
  await page.waitForSelector('text=Demo Mode', { timeout: 10000 });
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(400);
  assert(true, 'Consumer demo session opened with persistent DEMO MODE banner');
  await page.screenshot({ path: path.join(rootDir, 'screenshots/demo-banner-consumer-1440.png'), fullPage: false });

  // 4. Open Quick Guide modal
  await page.getByRole('button', { name: /Quick Guide/i }).click();
  await page.getByText('Blockchain Proof Status Legend').first().waitFor({ timeout: 5000 });
  assert(true, 'Quick Guide modal opened with role tips and blockchain legend');
  await page.getByRole('button', { name: /Got it/i }).click();

  // 5. Switch role to Administrator via DEMO MODE switcher and verify read-only guard
  const switcher = page.locator('#demo-role-switch');
  await switcher.selectOption('admin');
  await page.waitForURL('**/dashboard/admin', { timeout: 15000 });
  await page.waitForSelector('text=Demo Mode', { timeout: 10000 });
  assert(true, 'Switched to Administrator demo workspace via banner switcher');

  const blockedStatus = await page.evaluate(async (apiUrl) => {
    const r = await fetch(`${apiUrl}/admin/users`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ fullName: 'Probe', email: 'probe@example.com', role: 'customer', password: 'UnitTestPass99!' }),
    });
    return r.status;
  }, API);
  assert(blockedStatus === 403, `Demo admin POST /api/admin/users blocked with HTTP 403 (got ${blockedStatus})`);

  // 6. Exit Demo logs out cleanly
  await page.getByRole('button', { name: /Exit Demo/i }).click();
  await page.waitForURL('**/login', { timeout: 10000 });
  assert(true, 'Exit Demo returned cleanly to /login');

  // 7. Verify PDF served statically by Vite preview
  const pdfResp = await fetch(`${FRONTEND}/E-Waste-Trace-Interactive-User-Guide.pdf`);
  const pdfBuf = Buffer.from(await pdfResp.arrayBuffer());
  assert(pdfResp.status === 200 && pdfBuf.subarray(0, 5).toString() === '%PDF-', `Static PDF served by frontend (${pdfBuf.length} bytes)`);

  // Check zero console errors other than the intentional 403 mutation probe
  const unexpectedErrors = consoleErrors.filter((e) => !e.includes('403') && !e.includes('status of 403'));
  assert(unexpectedErrors.length === 0, `No unexpected console errors (found: ${JSON.stringify(unexpectedErrors)})`);

  console.log('\nALL LIVE DEMO CHECKS PASSED');
} finally {
  await browser.close();
}
