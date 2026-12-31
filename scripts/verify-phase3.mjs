import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('../frontend/node_modules/playwright');

const BASE_URL = 'http://127.0.0.1:5188';
const OUT_DIR = path.resolve('screenshots/phase3');
const DEMO_PW = process.env.DEMO_PASSWORD || '';

const VIEWPORTS = [
  { name: '1440', width: 1440, height: 900 },
  { name: '1280', width: 1280, height: 800 },
  { name: '1024', width: 1024, height: 768 },
  { name: '768', width: 768, height: 1024 },
  { name: '390', width: 390, height: 844 },
  { name: '360', width: 360, height: 740 },
];

async function scrollRevealAll(page) {
  await page.evaluate(async () => {
    const step = 450;
    for (let y = 0; y <= document.body.scrollHeight; y += step) {
      window.scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 120));
    }
    window.scrollTo(0, 0);
    await new Promise((r) => setTimeout(r, 200));
  });
  await page.waitForTimeout(600);
}

async function login(page, email) {
  await page.goto(`${BASE_URL}/login`, { waitUntil: 'networkidle' });
  await page.fill('input[type="email"]', email);
  await page.fill('input[type="password"]', DEMO_PW);
  await page.click('button[type="submit"]');
  await page.waitForURL('**/dashboard/**', { timeout: 12000 });
  await page.waitForTimeout(700);
}

async function main() {
  await fs.mkdir(OUT_DIR, { recursive: true });
  const browser = await chromium.launch({ headless: true });
  const results = [];

  // 1. LANDING PAGE across all 6 viewports
  const landCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const landPage = await landCtx.newPage();
  const landErrors = [];
  landPage.on('console', (m) => { if (m.type() === 'error') landErrors.push(m.text()); });
  await landPage.goto(`${BASE_URL}/`, { waitUntil: 'networkidle' });
  await scrollRevealAll(landPage);

  // Verify 9 stages in JourneySequence & interactive HeroTraceVisual
  const landText = await landPage.textContent('body');
  const hasNineStages = landText.includes('Stage 01 of 09') && landText.includes('Dismantle') && landText.includes('Complete');
  await landPage.click('button[aria-label="Inspect Material Recovery"]');
  await landPage.waitForTimeout(250);
  const heroText = await landPage.textContent('[aria-label="Conceptual device lifecycle diagram"]');
  const heroInteractive = heroText.includes('Material Recovery') && heroText.includes('05');

  for (const vp of VIEWPORTS) {
    await landPage.setViewportSize({ width: vp.width, height: vp.height });
    await landPage.waitForTimeout(200);
    const overflow = await landPage.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    results.push({ page: 'landing', vp: vp.name, overflow });
    if (vp.name === '1440' || vp.name === '390') {
      await landPage.screenshot({ path: path.join(OUT_DIR, `landing-${vp.name}.png`), fullPage: true });
    }
    if (vp.name === '1440') {
      // Hero above-the-fold capture
      await landPage.screenshot({ path: path.join(OUT_DIR, 'landing-hero-1440.png'), fullPage: false });
    }
  }
  await landCtx.close();

  // 2. CONSUMER DASHBOARD across viewports
  const consCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const consPage = await consCtx.newPage();
  const consErrors = [];
  consPage.on('console', (m) => { if (m.type() === 'error') consErrors.push(m.text()); });
  await login(consPage, 'consumer@demo.local');
  const itemsVisibleAboveFold1280 = await (async () => {
    await consPage.setViewportSize({ width: 1280, height: 800 });
    await consPage.waitForTimeout(250);
    const box = await consPage.locator('text=My Registered Devices').first().boundingBox();
    return Boolean(box && box.y < 520);
  })();

  for (const vp of VIEWPORTS) {
    await consPage.setViewportSize({ width: vp.width, height: vp.height });
    await consPage.waitForTimeout(200);
    const overflow = await consPage.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    results.push({ page: 'consumer', vp: vp.name, overflow });
    if (vp.name === '1440' || vp.name === '390') {
      await consPage.screenshot({ path: path.join(OUT_DIR, `consumer-${vp.name}.png`), fullPage: true });
    }
  }
  await consCtx.close();

  // 3. COLLECTOR DASHBOARD across viewports + search input contrast check
  const colCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const colPage = await colCtx.newPage();
  const colErrors = [];
  const colPageErrs = [];
  colPage.on('console', (m) => { if (m.type() === 'error') colErrors.push(m.text()); });
  colPage.on('pageerror', (e) => colPageErrs.push(e.message));
  await login(colPage, 'collector@demo.local');
  await colPage.waitForTimeout(800);
  if (colPageErrs.length || colErrors.length) console.error('[COL_DEBUG]', { url: colPage.url(), colPageErrs, colErrors });
  await colPage.screenshot({ path: path.join(OUT_DIR, 'collector-debug.png'), fullPage: true });
  const searchColor = await colPage.locator('input[placeholder*="Search ID"]').evaluate((el) => getComputedStyle(el).color);

  for (const vp of VIEWPORTS) {
    await colPage.setViewportSize({ width: vp.width, height: vp.height });
    await colPage.waitForTimeout(200);
    const overflow = await colPage.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    results.push({ page: 'collector', vp: vp.name, overflow });
    if (vp.name === '1440' || vp.name === '390') {
      await colPage.screenshot({ path: path.join(OUT_DIR, `collector-${vp.name}.png`), fullPage: true });
    }
  }
  await colCtx.close();

  await browser.close();

  const anyOverflow = results.some((r) => r.overflow);
  console.log(JSON.stringify({
    hasNineStages,
    heroInteractive,
    itemsVisibleAboveFold1280,
    collectorSearchTextColor: searchColor,
    landErrors,
    consErrors,
    colErrors,
    anyOverflow,
    viewports: results,
  }, null, 2));

  if (!hasNineStages || !heroInteractive || !itemsVisibleAboveFold1280 || anyOverflow || landErrors.length || consErrors.length || colErrors.length) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
