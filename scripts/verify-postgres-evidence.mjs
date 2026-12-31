/**
 * Live Integration & Security Verification for PostgreSQL BYTEA Evidence Storage (Migration 015)
 *
 * Tests:
 * 1. Migration 015 schema (`storage_driver` column + `evidence_blobs` ENABLE + FORCE RLS)
 * 2. Demo workspace upload & persistence in `evidence_blobs` (NOT local disk)
 * 3. Authorized download + exact SHA-256 verification header
 * 4. 1-byte tamper inside `evidence_blobs` -> HTTP 409 Conflict
 * 5. Cross-workspace isolation (Visitor B cannot list or download Visitor A evidence)
 * 6. Concurrency-safe 5-file per-workspace cap (7 parallel uploads -> exactly 5 pass, 2 return 429)
 * 7. Size cap > 1 MB rejected with HTTP 400 in demo mode
 * 8. Actual PostgreSQL `pg_total_relation_size('evidence_blobs')` measurement
 * 9. Automatic workspace expiry & reset cascade cleanup (zero orphaned `evidence_blobs`!)
 * 10. Cloudflare Pages Function same-origin API proxy unit check (`onRequest`)
 */
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const { default: pg } = await import(`file:///${path.join(rootDir, 'backend/node_modules/pg/lib/index.js').replace(/\\/g, '/')}`);
const { default: dotenv } = await import(`file:///${path.join(rootDir, 'backend/node_modules/dotenv/lib/main.js').replace(/\\/g, '/')}`);
const { onRequest: pagesProxyOnRequest } = await import(`file:///${path.join(rootDir, 'frontend/functions/api/[[path]].js').replace(/\\/g, '/')}`);
dotenv.config({ path: path.join(rootDir, 'backend/.env') });

const API = 'http://127.0.0.1:5088/api';
const VALID_PDF = Buffer.from('%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\ntrailer <<>>\n%%EOF\n');
const VALID_PDF_B64 = VALID_PDF.toString('base64');
const EXPECTED_SHA = crypto.createHash('sha256').update(VALID_PDF).digest('hex');

function assert(cond, msg) {
  if (!cond) throw new Error(`FAIL: ${msg}`);
  console.log(`PASS: ${msg}`);
}

const pgClient = new pg.Client({ connectionString: process.env.DATABASE_URL });
await pgClient.connect();

let wsAId = null;
let wsBId = null;

try {
  // 1. Verify Migration 015 table + FORCE RLS
  const rls = await pgClient.query(
    `SELECT relrowsecurity, relforcerowsecurity FROM pg_class WHERE relname = 'evidence_blobs'`
  );
  assert(
    rls.rows.length === 1 && rls.rows[0].relrowsecurity && rls.rows[0].relforcerowsecurity,
    'evidence_blobs has ENABLE + FORCE ROW LEVEL SECURITY'
  );

  // 2. Verify Cloudflare Pages Function same-origin API proxy guards
  const misconfResp = await pagesProxyOnRequest({
    request: new Request('https://staging.example.pages.dev/api/health'),
    env: {},
  });
  assert(misconfResp.status === 503, 'Pages proxy fails closed (503) when BACKEND_ORIGIN is missing');

  const openProxyResp = await pagesProxyOnRequest({
    request: new Request('https://staging.example.pages.dev/api/health?next=https://evil.test'),
    env: { BACKEND_ORIGIN: 'http://evil.test' },
  });
  assert(openProxyResp.status === 503, 'Pages proxy rejects non-HTTPS untrusted BACKEND_ORIGIN');

  const liveProxyResp = await pagesProxyOnRequest({
    request: new Request('https://staging.example.pages.dev/api/health'),
    env: { BACKEND_ORIGIN: 'http://127.0.0.1:5088' },
  });
  assert(
    liveProxyResp.status === 200 && liveProxyResp.headers.get('cache-control') === 'no-store, private',
    'Pages proxy forwards /api/health with Cache-Control: no-store, private'
  );

  // 3. Create two isolated demo workspaces A and B
  const sA = await (await fetch(`${API}/auth/demo-session`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ role: 'customer', newWorkspace: true }),
  })).json();
  const sB = await (await fetch(`${API}/auth/demo-session`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ role: 'customer', newWorkspace: true }),
  })).json();
  wsAId = sA.user.workspaceId;
  wsBId = sB.user.workspaceId;
  const tokA = sA.token;
  const tokB = sB.token;
  assert(wsAId && wsBId && wsAId !== wsBId, 'Created two isolated workspaces for BYTEA tests');

  // Get Visitor A item
  const itemsA = await (await fetch(`${API}/ewaste`, { headers: { Authorization: `Bearer ${tokA}` } })).json();
  const itemAId = (itemsA.items || itemsA.data || [])[0]?.id;
  assert(Boolean(itemAId), 'Resolved Visitor A seeded item');

  // 4. Reject > 1 MB demo upload with HTTP 400
  const oversized = Buffer.concat([VALID_PDF, Buffer.alloc(1024 * 1024 + 16, 0x20)]);
  const bigResp = await fetch(`${API}/evidence/upload`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokA}` },
    body: JSON.stringify({
      ewasteItemId: itemAId, scope: 'device', originalFilename: 'huge.pdf',
      mimeType: 'application/pdf', contentBase64: oversized.toString('base64'),
    }),
  });
  assert(bigResp.status === 400, `Oversized demo upload (>1 MB) rejected (HTTP ${bigResp.status})`);

  // 5. Upload 1 valid PDF -> verify storage_driver='postgres', blob stored, download returns exact bytes + SHA
  const up1Resp = await fetch(`${API}/evidence/upload`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokA}` },
    body: JSON.stringify({
      ewasteItemId: itemAId, scope: 'device', originalFilename: 'receipt-1.pdf',
      mimeType: 'application/pdf', contentBase64: VALID_PDF_B64,
    }),
  });
  const up1Body = await up1Resp.json();
  assert(up1Resp.status === 201 && up1Body.evidence.storage_driver === 'postgres', 'Evidence stored via postgres BYTEA driver');
  const ev1Id = up1Body.evidence.id;

  const dl1 = await fetch(`${API}/evidence/${ev1Id}/download`, { headers: { Authorization: `Bearer ${tokA}` } });
  const dl1Buf = Buffer.from(await dl1.arrayBuffer());
  assert(
    dl1.status === 200 && dl1Buf.equals(VALID_PDF) && dl1.headers.get('x-content-sha256') === EXPECTED_SHA,
    'Authorized download matches exact bytes and SHA-256 digest'
  );

  // 6. Cross-workspace negative check: Visitor B cannot list or download Visitor A evidence
  const bList = await fetch(`${API}/evidence/item/${itemAId}`, { headers: { Authorization: `Bearer ${tokB}` } });
  assert(bList.status === 404 || bList.status === 403, `Visitor B blocked from listing Visitor A evidence (HTTP ${bList.status})`);
  const bDl = await fetch(`${API}/evidence/${ev1Id}/download`, { headers: { Authorization: `Bearer ${tokB}` } });
  assert(bDl.status === 404 || bDl.status === 403, `Visitor B blocked from downloading Visitor A evidence (HTTP ${bDl.status})`);

  // 7. Tamper 1 byte inside evidence_blobs -> download MUST return HTTP 409 Conflict
  await pgClient.query(`SELECT set_config('app.bypass_rls', 'true', false)`);
  const tampered = Buffer.from(VALID_PDF);
  tampered[tampered.length - 1] ^= 0xff;
  await pgClient.query(`UPDATE evidence_blobs SET content = $1 WHERE evidence_id = $2`, [tampered, ev1Id]);
  const dlTamper = await fetch(`${API}/evidence/${ev1Id}/download`, { headers: { Authorization: `Bearer ${tokA}` } });
  assert(dlTamper.status === 409, `1-byte tamper in BYTEA detected with HTTP 409 (got ${dlTamper.status})`);

  // 8. Concurrency-safe 5-file per-workspace cap (already have 1; fire 6 concurrent uploads -> exactly 4 pass, 2 return 429!)
  const concurrent = await Promise.all(
    Array.from({ length: 6 }, (_, i) =>
      fetch(`${API}/evidence/upload`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokA}` },
        body: JSON.stringify({
          ewasteItemId: itemAId, scope: 'event', originalFilename: `race-${i}.pdf`,
          mimeType: 'application/pdf', contentBase64: VALID_PDF_B64,
        }),
      }).then((r) => r.status)
    )
  );
  const okCount = concurrent.filter((s) => s === 201).length;
  const capCount = concurrent.filter((s) => s === 429).length;
  assert(okCount === 4 && capCount === 2, `Concurrent quota lock enforced: 4 succeeded (total 5), 2 got HTTP 429 (statuses=${JSON.stringify(concurrent)})`);

  // 9. Measure actual PostgreSQL storage usage (`pg_total_relation_size`)
  const sizeRes = await pgClient.query(
    `SELECT pg_total_relation_size('evidence_blobs')::bigint AS total_bytes,
            COALESCE(SUM(byte_size), 0)::bigint AS raw_bytes,
            COUNT(*)::int AS row_count
     FROM evidence_blobs WHERE workspace_id = $1`,
    [wsAId]
  );
  console.log('STORAGE_TELEMETRY:', JSON.stringify(sizeRes.rows[0]));
  assert(sizeRes.rows[0].row_count === 5 && Number(sizeRes.rows[0].total_bytes) > 0, 'Measured actual PostgreSQL BYTEA relation size');

  // 10. Verify automatic expiry purge deletes evidence_blobs with zero orphans
  await pgClient.query(`UPDATE demo_workspaces SET expires_at = CURRENT_TIMESTAMP - INTERVAL '1 minute' WHERE id = ANY($1::uuid[])`, [[wsAId, wsBId]]);
  const { purgeExpiredDemoWorkspaces } = await import(`file:///${path.join(rootDir, 'backend/src/services/demo-workspace.service.js').replace(/\\/g, '/')}`);
  const purged = await purgeExpiredDemoWorkspaces();
  const leftover = await pgClient.query(`SELECT COUNT(*)::int AS c FROM evidence_blobs WHERE workspace_id = ANY($1::uuid[])`, [[wsAId, wsBId]]);
  assert(purged.purgedWorkspaces >= 2 && leftover.rows[0].c === 0, `Expiry cleanup purged workspaces with 0 orphaned blobs (${JSON.stringify(purged)})`);

  console.log('\nALL POSTGRESQL BYTEA & PAGES PROXY CHECKS PASSED');
} finally {
  await pgClient.query(`SELECT set_config('app.bypass_rls', 'true', false)`).catch(() => {});
  for (const id of [wsAId, wsBId].filter(Boolean)) {
    await pgClient.query(`UPDATE demo_workspaces SET expires_at = CURRENT_TIMESTAMP - INTERVAL '5 minutes' WHERE id = $1`, [id]).catch(() => {});
  }
  await pgClient.end().catch(() => {});
}
