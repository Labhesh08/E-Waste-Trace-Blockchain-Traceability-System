import { test, expect } from '@playwright/test';
import path from 'node:path';

test('desktop landing page renders Blockchain CP and records a real browser screenshot', async ({ page }) => {
  const runtimeErrors = [];
  page.on('pageerror', (error) => runtimeErrors.push(error.message));

  const response = await page.goto('/');
  expect(response?.status()).toBe(200);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Keep each device handoff in the record.');
  await expect(page.getByRole('link', { name: /Create a consumer account/i })).toBeVisible();
  await expect(page.getByRole('link', { name: /Verify a device/i })).toBeVisible();
  expect(runtimeErrors).toEqual([]);
  await page.screenshot({ path: path.resolve(process.cwd(), '..', 'screenshots', 'blockchain-cp-e2e-desktop.png'), fullPage: true });
});

test('registration, login, and public tracking routes render on mobile without horizontal overflow', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const route of ['/register', '/login', '/track']) {
    const response = await page.goto(route);
    expect(response?.status(), `${route} response`).toBe(200);
    await expect(page.locator('#root')).not.toBeEmpty();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), `${route} horizontal overflow`).toBe(true);
  }
  await page.goto('/register');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.screenshot({ path: path.resolve(process.cwd(), '..', 'screenshots', 'blockchain-cp-e2e-mobile-register.png'), fullPage: true });
});
