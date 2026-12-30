import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('../frontend/node_modules/playwright');

const BASE_URL = 'http://127.0.0.1:5188';
const API_URL = 'http://127.0.0.1:5088/api';
const OUT_DIR = path.resolve('screenshots/phase5c1');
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

async function seedRealDemoWorkflow() {
  const login = async (email) => {
    const r = await apiReq('POST', '/auth/login', null, { email, password: DEMO_PW });
    if (!r.ok) throw new Error(`Seed login failed for ${email}: ${r.status} ${JSON.stringify(r.data)}`);
    return { token: r.data.token, user: r.data.user };
  };

  const consumer = await login('consumer@demo.local');
  const collector = await login('collector@demo.local');
  const transporter = await login('transporter@demo.local');
  const recycler = await login('recycler@demo.local');
  const authority = await login('authority@demo.local');
  const admin = await login('admin@demo.local');

  // Create a device that completes the full lifecycle for populated dashboards & public passport
  const devRes = await apiReq('POST', '/ewaste', consumer.token, {
    deviceType: 'laptop',
    brand: 'Dell',
    model: 'Latitude 7420 (Demo)',
    condition: 'not_working',
    approximateWeightGrams: 1400,
    city: 'Pune',
    description: 'Demonstration record created via authorized API workflow',
  });
  if (!devRes.ok) throw new Error(`Device creation failed: ${devRes.status} ${JSON.stringify(devRes.data)}`);
  const itemId = devRes.data.item.id;
  const publicToken = devRes.data.item.publicTrackingToken;

  const pickupRes = await apiReq('POST', `/ewaste/${itemId}/pickup-requests`, consumer.token, {
    pickupAddress: '21 Demo Lane, Pune',
    city: 'Pune',
    requestedPickupDate: '2026-12-31',
    notes: 'Demo pickup record',
  });
  if (pickupRes.ok) {
    const pickupId = pickupRes.data.pickupRequest.id;
    const centerId = collector.user.collectionCenterId || (await apiReq('GET', '/collection/centers', admin.token)).data?.centers?.[0]?.id;
    const recyclerId = recycler.user.recyclerId || (await apiReq('GET', '/recycler/organizations', admin.token)).data?.organizations?.[0]?.id;
    if (centerId && recyclerId) {
      await apiReq('POST', `/collection/pickups/${pickupId}/assign`, admin.token, {
        collectorId: collector.user.id,
        collectionCenterId: centerId,
        scheduledDate: '2026-12-31',
      });
      await apiReq('POST', `/collection/pickups/${pickupId}/confirm-collection`, collector.token, { notes: 'Collected for demo' });
      await apiReq('POST', `/collection/pickups/${pickupId}/confirm-receipt`, collector.token, { hubId: centerId, intakeNotes: 'Checked in at hub' });
      const shipRes = await apiReq('POST', '/transport/shipments', collector.token, {
        ewasteItemId: itemId,
        originCollectionCenterId: centerId,
        destinationRecyclerId: recyclerId,
        assignedTransporterId: transporter.user.id,
        vehicleNumber: 'MH-12-DEMO-01',
      });
      if (shipRes.ok) {
        const shipId = shipRes.data.shipment.id;
        await apiReq('POST', `/transport/shipments/${shipId}/dispatch`, transporter.token, { dispatchNotes: 'Dispatched' });
        await apiReq('POST', `/transport/shipments/${shipId}/deliver`, transporter.token, { deliveryNotes: 'Delivered' });
        await apiReq('POST', `/transport/shipments/${shipId}/confirm-receipt`, recycler.token, { intakeNotes: 'Received at plant', verifiedWeightGrams: 1400 });
        await apiReq('POST', `/recycler/items/${itemId}/inspect`, recycler.token, {
          inspectionResult: 'accepted',
          deviceCondition: 'Non-working motherboard',
          deviceCategory: 'laptop',
          measuredWeightGrams: 1400,
        });
        await apiReq('POST', `/recycler/items/${itemId}/dismantle`, recycler.token, {
          componentsSeparated: ['PCB', 'Battery', 'Chassis'],
          hazardousMaterialsSafeguarded: true,
        });
        await apiReq('POST', `/recycler/items/${itemId}/recover-materials`, recycler.token, {
          materials: [
            { materialType: 'aluminum', quantityGrams: 550 },
            { materialType: 'copper', quantityGrams: 180 },
            { materialType: 'plastics', quantityGrams: 120 },
          ],
        });
        await apiReq('POST', `/recycler/items/${itemId}/complete-recycling`, recycler.token, {
          totalProcessedWeightGrams: 1400,
          certificateNotes: 'Demo recycling completion record',
        });
      }
    }
  }

  // Create a second active device awaiting pickup so collector/customer queues are populated
  const dev2 = await apiReq('POST', '/ewaste', consumer.token, {
    deviceType: 'mobile_phone',
    brand: 'Samsung',
    model: 'Galaxy S21 (Demo)',
    condition: 'damaged',
    approximateWeightGrams: 200,
    city: 'Pune',
    description: 'Active demo device awaiting collection',
  });
  if (dev2.ok) {
    await apiReq('POST', `/ewaste/${dev2.data.item.id}/pickup-requests`, consumer.token, {
      pickupAddress: '21 Demo Lane, Pune',
      city: 'Pune',
      requestedPickupDate: '2026-12-31',
      notes: 'Pending demo pickup',
    });
  }

  // Submit a consumer complaint for authority queue
  await apiReq('POST', '/complaints', consumer.token, {
    ewasteItemId: itemId,
    title: 'Demo weight discrepancy inquiry',
    category: 'incorrect_recycling_record',
    description: 'Demonstration grievance for authority desk browser verification.',
  });

  return { itemId, publicToken, tokens: { consumer: consumer.token, collector: collector.token, transporter: transporter.token, recycler: recycler.token, authority: authority.token, admin: admin.token } };
}

async function auditPage(page, name, url, viewport) {
  await page.setViewportSize(viewport);
  const consoleErrors = [];
  const failedRequests = [];

  const onConsole = (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  };
  const onResponse = (res) => {
    if (res.status() >= 400 && !res.url().includes('/auth/me')) {
      failedRequests.push(`${res.status()} ${res.url()}`);
    }
  };
  page.on('console', onConsole);
  page.on('response', onResponse);

  await page.goto(url, { waitUntil: 'networkidle', timeout: 25000 }).catch(() => {});
  await page.waitForTimeout(700);

  const metrics = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
    overflowX: document.documentElement.scrollWidth > window.innerWidth,
    hasH1: Boolean(document.querySelector('h1')),
    bodyTextLen: document.body.innerText.trim().length,
  }));

  const file = path.join(OUT_DIR, `${name}.png`);
  await page.screenshot({ path: file, fullPage: true });

  page.off('console', onConsole);
  page.off('response', onResponse);

  return { name, url, viewport: `${viewport.width}x${viewport.height}`, ...metrics, consoleErrors, failedRequests, file };
}

async function setAuthCookie(context, token) {
  await context.addCookies([
    { name: 'ewaste_token', value: token, domain: '127.0.0.1', path: '/', httpOnly: true, sameSite: 'Lax' },
  ]);
}

async function main() {
  await fs.mkdir(OUT_DIR, { recursive: true });
  const seeded = await seedRealDemoWorkflow();
  console.log('[SEEDED]', JSON.stringify({ itemId: seeded.itemId, publicToken: seeded.publicToken }));

  const browser = await chromium.launch({ headless: true });
  const results = [];

  try {
    // Public populated device passport
    const pubCtx = await browser.newContext();
    const pubPage = await pubCtx.newPage();
    if (seeded.publicToken) {
      results.push(await auditPage(pubPage, 'passport-public-desktop', `${BASE_URL}/track/${encodeURIComponent(seeded.publicToken)}`, { width: 1440, height: 900 }));
      results.push(await auditPage(pubPage, 'passport-public-mobile', `${BASE_URL}/track/${encodeURIComponent(seeded.publicToken)}`, { width: 390, height: 844 }));
    }
    await pubCtx.close();

    // All 6 populated role workspaces
    const roles = [
      ['consumer', '/dashboard/customer'],
      ['collector', '/dashboard/collector'],
      ['transporter', '/dashboard/transporter'],
      ['recycler', '/dashboard/recycler'],
      ['authority', '/dashboard/authority'],
      ['admin', '/dashboard/admin'],
    ];

    for (const [role, route] of roles) {
      const ctx = await browser.newContext();
      await setAuthCookie(ctx, seeded.tokens[role]);
      const pg = await ctx.newPage();
      results.push(await auditPage(pg, `${role}-desktop`, `${BASE_URL}${route}`, { width: 1440, height: 900 }));
      results.push(await auditPage(pg, `${role}-mobile`, `${BASE_URL}${route}`, { width: 390, height: 844 }));
      if (role === 'consumer') {
        results.push(await auditPage(pg, 'passport-auth-desktop', `${BASE_URL}/dashboard/customer/items/${seeded.itemId}`, { width: 1440, height: 900 }));
      }
      await ctx.close();
    }
  } finally {
    await browser.close();
  }

  console.log(JSON.stringify(results, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
