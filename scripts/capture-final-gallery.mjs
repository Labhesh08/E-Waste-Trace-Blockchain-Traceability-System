/**
 * Captures the organized, non-duplicate, synthetic-only screenshot gallery
 * under `docs/screenshots/<area>/` using an isolated demo workspace.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const require = createRequire(import.meta.url);
const { chromium } = require(path.join(rootDir, 'frontend/node_modules/playwright'));

const BASE = 'http://127.0.0.1:5188';
const OUT = path.join(rootDir, 'docs', 'screenshots');

async function shot(page, relPath, { fullPage = false, waitMs = 450 } = {}) {
  const full = path.join(OUT, relPath);
  await fs.mkdir(path.dirname(full), { recursive: true });
  await page.waitForLoadState('networkidle').catch(() => {});
  await page.waitForTimeout(waitMs);
  await page.screenshot({ path: full, fullPage, type: 'png' });
  const st = await fs.stat(full);
  console.log(`SHOT: docs/screenshots/${relPath} (${Math.round(st.size / 1024)} KB)`);
}

async function switchDemoRole(page, role, expectedPath) {
  const hasSwitch = (await page.locator('#demo-role-switch').count()) > 0;
  if (hasSwitch) {
    await Promise.all([
      page.waitForURL(`**${expectedPath}`, { timeout: 15000 }),
      page.locator('#demo-role-switch').selectOption(role),
    ]);
  } else {
    await page.goto(`${BASE}/demo`, { waitUntil: 'networkidle' });
    const labelMap = {
      customer: /Enter Consumer Workspace/i,
      collector: /Enter Collector Workspace/i,
      transporter: /Enter Transporter Workspace/i,
      recycler: /Enter Recycler Workspace/i,
      authority: /Enter Authority Workspace/i,
      admin: /Enter Admin Workspace/i,
    };
    await page.getByRole('button', { name: labelMap[role] }).click();
    await page.waitForURL(`**${expectedPath}`, { timeout: 15000 });
  }
  await page.waitForSelector('#demo-role-switch', { timeout: 15000 });
  await page.waitForLoadState('networkidle').catch(() => {});
  await page.waitForTimeout(600);
}

const browser = await chromium.launch({ headless: true });
const errors = [];
try {
  // Desktop context (1280x800 crisp & compact for GitHub README)
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

  // 1. Homepage & interactive storytelling bands
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await shot(page, '01-landing/01-hero.png', { waitMs: 700 });
  await page.evaluate(() => window.scrollTo(0, 760));
  await shot(page, '01-landing/02-lifecycle-sequence.png', { waitMs: 600 });
  await page.evaluate(() => window.scrollTo(0, 1750));
  await shot(page, '01-landing/03-proof-pipeline.png', { waitMs: 600 });
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await shot(page, '01-landing/04-cta-footer.png', { waitMs: 500 });

  // 2. Auth & Demo portal
  await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' });
  await shot(page, '02-auth-demo/01-login.png');
  await page.goto(`${BASE}/register`, { waitUntil: 'networkidle' });
  await shot(page, '02-auth-demo/02-register.png');
  await page.goto(`${BASE}/demo`, { waitUntil: 'networkidle' });
  await shot(page, '02-auth-demo/03-demo-portal.png');

  // Enter isolated Consumer workspace
  await switchDemoRole(page, 'customer', '/dashboard/customer');
  await shot(page, '03-consumer/01-dashboard.png', { waitMs: 700 });

  // Open Quick Guide modal
  await page.getByRole('button', { name: /Quick Guide/i }).click();
  await page.getByText('Blockchain Proof Status Legend').first().waitFor({ timeout: 5000 });
  await shot(page, '02-auth-demo/04-quick-guide-modal.png', { waitMs: 300 });
  await page.getByRole('button', { name: /Got it/i }).click();

  // Consumer sub-pages
  await page.goto(`${BASE}/dashboard/customer/register`, { waitUntil: 'networkidle' });
  await shot(page, '03-consumer/02-register-device.png');
  await page.goto(`${BASE}/dashboard/customer/items`, { waitUntil: 'networkidle' });
  await shot(page, '03-consumer/03-my-devices.png');
  await page.goto(`${BASE}/dashboard/customer/pickups`, { waitUntil: 'networkidle' });
  await shot(page, '03-consumer/04-pickups.png');
  await page.goto(`${BASE}/dashboard/customer/complaints`, { waitUntil: 'networkidle' });
  await shot(page, '03-consumer/05-complaints.png');

  // Authenticated Device Passport (pick first item link from /dashboard/customer/items)
  await page.goto(`${BASE}/dashboard/customer/items`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(500);
  const passportLink = page.locator('a[href*="/dashboard/customer/items/"], button:has-text("Passport")').first();
  if ((await passportLink.count()) > 0) {
    await passportLink.click();
    await page.waitForLoadState('networkidle').catch(() => {});
    await shot(page, '09-passports-verification/01-auth-passport.png', { waitMs: 700 });
  }

  // Blockchain Verification page
  await page.goto(`${BASE}/verification`, { waitUntil: 'networkidle' });
  await shot(page, '09-passports-verification/03-blockchain-audit.png', { waitMs: 600 });

  // 4. Collector workspace
  await switchDemoRole(page, 'collector', '/dashboard/collector');
  await shot(page, '04-collector/01-dashboard.png', { waitMs: 700 });

  // 5. Transporter workspace
  await switchDemoRole(page, 'transporter', '/dashboard/transporter');
  await shot(page, '05-transporter/01-dashboard.png', { waitMs: 700 });

  // 6. Recycler workspace
  await switchDemoRole(page, 'recycler', '/dashboard/recycler');
  await shot(page, '06-recycler/01-dashboard.png', { waitMs: 700 });

  // 7. Authority workspace
  await switchDemoRole(page, 'authority', '/dashboard/authority');
  await shot(page, '07-authority/01-investigations.png', { waitMs: 700 });

  // 8. Admin workspace tabs
  await switchDemoRole(page, 'admin', '/dashboard/admin');
  await shot(page, '08-admin/01-blockchain-proofs.png', { waitMs: 700 });
  const usersTab = page.getByRole('button', { name: /Users & Access/i }).first();
  if ((await usersTab.count()) > 0) {
    await usersTab.click();
    await shot(page, '08-admin/02-users-access.png', { waitMs: 500 });
  }
  const orgsTab = page.getByRole('button', { name: /Organizations/i }).first();
  if ((await orgsTab.count()) > 0) {
    await orgsTab.click();
    await shot(page, '08-admin/03-organizations.png', { waitMs: 500 });
  }

  // Exit demo cleanly
  await page.getByRole('button', { name: /Exit Demo/i }).click();
  await page.waitForURL('**/login', { timeout: 10000 });

  // Public zero-PII recycled device passport
  await page.goto(`${BASE}/track/trk_158dadf8e9c4eb225c26e8c8f750a650`, { waitUntil: 'networkidle' });
  await shot(page, '09-passports-verification/02-public-passport.png', { waitMs: 700 });
  const certBtn = page.getByRole('button', { name: /Certificate|View Certificate|Print/i }).first();
  if ((await certBtn.count()) > 0) {
    await certBtn.click().catch(() => {});
    await page.waitForTimeout(500);
    await shot(page, '09-passports-verification/04-certificate-view.png', { waitMs: 500 });
  }

  await ctx.close();

  // 10. Mobile views (390x844)
  const mctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  const mpage = await mctx.newPage();
  await mpage.goto(BASE, { waitUntil: 'networkidle' });
  await shot(mpage, '10-mobile/01-landing.png', { waitMs: 600 });
  await mpage.goto(`${BASE}/demo`, { waitUntil: 'networkidle' });
  await shot(mpage, '10-mobile/02-demo-portal.png', { waitMs: 500 });
  await mpage.goto(`${BASE}/track/trk_158dadf8e9c4eb225c26e8c8f750a650`, { waitUntil: 'networkidle' });
  await shot(mpage, '10-mobile/03-public-passport.png', { waitMs: 600 });
  await mctx.close();

  console.log('CONSOLE_ERRORS:', JSON.stringify(errors));
} finally {
  await browser.close();
}
