import crypto from 'node:crypto';
import db from '../db/index.js';
import { sha256Hex } from './hashing.service.js';
import { deleteWorkspaceEvidenceFiles } from './evidence.service.js';

export const DEMO_SESSION_TTL_MINUTES = 30;
const DEFAULT_CLEANUP_INTERVAL_MS = 5 * 60 * 1000;
const DEFAULT_MAX_ACTIVE_WORKSPACES = 20;

function getMaxActiveWorkspaces() {
  const n = Number.parseInt(process.env.DEMO_MAX_ACTIVE_WORKSPACES || String(DEFAULT_MAX_ACTIVE_WORKSPACES), 10);
  return Number.isFinite(n) && n > 0 ? n : DEFAULT_MAX_ACTIVE_WORKSPACES;
}

let cleanupTimer = null;

function shortCode(bytes = 4) {
  return crypto.randomBytes(bytes).toString('hex').toUpperCase();
}

/**
 * Returns one active collection center and one verified recycler to attach
 * synthetic demo users/items to (directory tables are shared read-only).
 */
async function resolveDirectoryAnchors(client) {
  const ccRes = await client.query(
    `SELECT id, name FROM collection_centers WHERE is_active = true ORDER BY created_at ASC LIMIT 1`
  );
  const recRes = await client.query(
    `SELECT id, organization_name FROM recyclers WHERE is_active = true ORDER BY created_at ASC LIMIT 1`
  );
  return {
    collectionCenterId: ccRes.rows[0]?.id || null,
    collectionCenterName: ccRes.rows[0]?.name || 'Local Demo Collection Hub',
    recyclerId: recRes.rows[0]?.id || null,
    recyclerName: recRes.rows[0]?.organization_name || 'Local Demo Recycling Facility',
  };
}

/**
 * Seeds a completely isolated synthetic dataset inside a single demo workspace.
 * Never fabricates blockchain transaction hashes or real user credentials.
 */
async function seedWorkspaceData(client, workspaceId, workspaceCode) {
  const suffix = workspaceCode.toLowerCase();
  const anchors = await resolveDirectoryAnchors(client);
  const tag = shortCode(2);

  // 1. Create 6 workspace-scoped synthetic users (password_hash = NULL -> cannot password-login)
  const roleDefs = [
    { role: 'customer', fullName: `Demo Consumer (${workspaceCode})` },
    { role: 'collector', fullName: `Demo Collector (${workspaceCode})`, collectionCenterId: anchors.collectionCenterId },
    { role: 'transporter', fullName: `Demo Transporter (${workspaceCode})` },
    { role: 'recycler', fullName: `Demo Recycler (${workspaceCode})`, recyclerId: anchors.recyclerId },
    { role: 'authority', fullName: `Demo Authority (${workspaceCode})` },
    { role: 'admin', fullName: `Demo Admin (${workspaceCode})` },
  ];

  const usersByRole = {};
  for (const def of roleDefs) {
    const email = `${def.role}+${suffix}@demo.internal`;
    const ins = await client.query(
      `INSERT INTO users (
         full_name, email, password_hash, role, city, collection_center_id, recycler_id, is_active, workspace_id
       ) VALUES ($1, $2, NULL, $3, 'Demo City', $4, $5, true, $6)
       RETURNING id, full_name, email, role, city, recycler_id, collection_center_id, is_active, workspace_id`,
      [def.fullName, email, def.role, def.collectionCenterId || null, def.recyclerId || null, workspaceId]
    );
    usersByRole[def.role] = ins.rows[0];
  }

  const consumerId = usersByRole.customer.id;
  const collectorId = usersByRole.collector.id;
  const transporterId = usersByRole.transporter.id;
  const recyclerUserId = usersByRole.recycler.id;

  // 2. Seed 3 synthetic devices at distinct lifecycle stages
  const item1Token = `dtrk_${suffix}_lap1_${shortCode(6).toLowerCase()}`;
  const item1Code = `DM-${tag}-LAP-01`;
  const item1 = (await client.query(
    `INSERT INTO ewaste_items (
       waste_code, public_tracking_token, tracking_token_revoked, owner_id,
       device_type, brand, model, approximate_weight_grams, condition, description,
       current_status, workspace_id
     ) VALUES ($1, $2, false, $3, 'laptop', 'ThinkPad', 'T14 (Demo Sandbox)', 1450, 'not_working',
               'Synthetic demo device awaiting pickup assignment.', 'pickup_requested', $4)
     RETURNING id, waste_code, public_tracking_token`,
    [item1Code, item1Token, consumerId, workspaceId]
  )).rows[0];

  await client.query(
    `INSERT INTO pickup_requests (
       ewaste_item_id, customer_id, collection_center_id, assigned_collector_id,
       requested_pickup_date, pickup_address, status, notes, workspace_id
     ) VALUES ($1, $2, $3, $4, CURRENT_DATE + 1, 'Synthetic Demo Address (Private)', 'assigned',
               'Isolated demo pickup awaiting confirmation.', $5)`,
    [item1.id, consumerId, anchors.collectionCenterId, collectorId, workspaceId]
  );

  const item1Hash = sha256Hex({ itemId: item1.id, eventType: 'REGISTRATION', status: 'registered', workspaceCode });
  await client.query(
    `INSERT INTO journey_events (
       ewaste_item_id, event_type, previous_status, new_status, actor_id,
       location_description, event_description, data_hash, blockchain_status, workspace_id
     ) VALUES ($1, 'REGISTRATION', NULL, 'registered', $2, 'Demo Portal',
               'Synthetic laptop registered in isolated demo workspace (not anchored on-chain).',
               $3, 'not_submitted', $4)`,
    [item1.id, consumerId, item1Hash, workspaceId]
  );

  const item2Token = `dtrk_${suffix}_phn2_${shortCode(6).toLowerCase()}`;
  const item2Code = `DM-${tag}-PHN-02`;
  const item2 = (await client.query(
    `INSERT INTO ewaste_items (
       waste_code, public_tracking_token, tracking_token_revoked, owner_id,
       device_type, brand, model, approximate_weight_grams, condition, description,
       current_status, workspace_id
     ) VALUES ($1, $2, false, $3, 'mobile_phone', 'Pixel', '7 (Demo Sandbox)', 195, 'damaged',
               'Synthetic demo phone currently in inter-facility transit.', 'in_transit', $4)
     RETURNING id, waste_code, public_tracking_token`,
    [item2Code, item2Token, consumerId, workspaceId]
  )).rows[0];

  if (anchors.collectionCenterId && anchors.recyclerId) {
    await client.query(
      `INSERT INTO shipments (
         shipment_reference, ewaste_item_id, origin_collection_center_id,
         destination_recycler_id, assigned_transporter_id, vehicle_number, status,
         dispatched_at, handoff_notes, created_by, workspace_id
       ) VALUES ($1, $2, $3, $4, $5, 'DEMO-TRK-01', 'in_transit', CURRENT_TIMESTAMP,
                 'Synthetic shipment inside isolated demo workspace.', $6, $7)`,
      [`SHP-${tag}-02`, item2.id, anchors.collectionCenterId, anchors.recyclerId, transporterId, collectorId, workspaceId]
    );
  }

  const item2Hash = sha256Hex({ itemId: item2.id, eventType: 'DISPATCH', status: 'in_transit', workspaceCode });
  await client.query(
    `INSERT INTO journey_events (
       ewaste_item_id, event_type, previous_status, new_status, actor_id,
       location_description, event_description, data_hash, blockchain_status, workspace_id
     ) VALUES ($1, 'TRANSPORT_DISPATCHED', 'collected', 'in_transit', $2, 'Demo Hub',
               'Synthetic consignment dispatched to demo recycling plant (DB-only sandbox event).',
               $3, 'not_submitted', $4)`,
    [item2.id, transporterId, item2Hash, workspaceId]
  );

  // 3. Seed 1 completed synthetic recycled laptop with recovery + operational certificate
  const item3Token = `dtrk_${suffix}_lap3_${shortCode(6).toLowerCase()}`;
  const item3Code = `DM-${tag}-LAP-03`;
  const item3 = (await client.query(
    `INSERT INTO ewaste_items (
       waste_code, public_tracking_token, tracking_token_revoked, owner_id,
       device_type, brand, model, approximate_weight_grams, condition, description,
       current_status, workspace_id
     ) VALUES ($1, $2, false, $3, 'laptop', 'Latitude', '5420 (Demo Sandbox)', 1380, 'not_working',
               'Synthetic completed laptop with mass-balanced recovery and demo certificate.', 'recycled', $4)
     RETURNING id, waste_code, public_tracking_token`,
    [item3Code, item3Token, consumerId, workspaceId]
  )).rows[0];

  if (anchors.recyclerId) {
    await client.query(
      `INSERT INTO material_recoveries (ewaste_item_id, recycler_id, material_type, quantity_grams, recorded_by, workspace_id)
       VALUES
         ($1, $2, 'aluminum', 520, $3, $4),
         ($1, $2, 'copper', 190, $3, $4),
         ($1, $2, 'plastics', 280, $3, $4)`,
      [item3.id, anchors.recyclerId, recyclerUserId, workspaceId]
    );

    const certHash = sha256Hex({
      itemId: item3.id,
      wasteCode: item3Code,
      recoveredGrams: 990,
      workspaceCode,
    });
    await client.query(
      `INSERT INTO recycling_certificates (
         ewaste_item_id, recycler_id, certificate_number, completion_date,
         total_processed_weight_grams, verification_hash, workspace_id
       ) VALUES ($1, $2, $3, CURRENT_DATE, 1380, $4, $5)`,
      [item3.id, anchors.recyclerId, `DEMO-CERT-${tag}-03`, certHash, workspaceId]
    );
  }

  const item3Hash = sha256Hex({ itemId: item3.id, eventType: 'RECYCLING_COMPLETED', status: 'recycled', workspaceCode });
  await client.query(
    `INSERT INTO journey_events (
       ewaste_item_id, event_type, previous_status, new_status, actor_id,
       location_description, event_description, data_hash, blockchain_status, workspace_id
     ) VALUES ($1, 'RECYCLING_COMPLETED', 'materials_recovered', 'recycled', $2, $3,
               'Synthetic recycling completion inside isolated demo sandbox (not a regulatory certificate).',
               $4, 'not_submitted', $5)`,
    [item3.id, recyclerUserId, anchors.recyclerName, item3Hash, workspaceId]
  );

  // 4. Seed 1 synthetic complaint scoped strictly to this workspace
  await client.query(
    `INSERT INTO complaints (
       complaint_code, customer_id, ewaste_item_id, category, title, description,
       priority, status, workspace_id
     ) VALUES ($1, $2, $3, 'lifecycle_status_not_updated',
               'Demo SLA check on in-transit handset',
               'Synthetic complaint visible only inside this visitor demo workspace.',
               'medium', 'SUBMITTED', $4)`,
    [`DCMP-${tag}-01`, consumerId, item2.id, workspaceId]
  );

  await client.query(
    `UPDATE demo_workspaces SET seeded_at = CURRENT_TIMESTAMP WHERE id = $1`,
    [workspaceId]
  );

  return { usersByRole, items: [item1, item2, item3] };
}

/**
 * Deletes all rows belonging to a single demo workspace in strict FK leaf-to-root order.
 * Safe when called with RLS bypass context inside a transaction.
 */
async function deleteWorkspaceRows(client, workspaceId) {
  const evKeysRes = await client.query(
    `SELECT storage_key, storage_driver FROM evidence_attachments WHERE workspace_id = $1`,
    [workspaceId]
  );
  const storageKeys = evKeysRes.rows
    .filter((r) => r.storage_driver !== 'postgres')
    .map((r) => r.storage_key);

  const itemIdsRes = await client.query(
    `SELECT id FROM ewaste_items WHERE workspace_id = $1`,
    [workspaceId]
  );
  const itemIds = itemIdsRes.rows.map((r) => r.id);

  await client.query(`DELETE FROM evidence_blobs WHERE workspace_id = $1`, [workspaceId]);
  await client.query(`DELETE FROM evidence_attachments WHERE workspace_id = $1`, [workspaceId]);
  await client.query(
    `DELETE FROM complaint_evidence WHERE complaint_id IN (SELECT id FROM complaints WHERE workspace_id = $1)`,
    [workspaceId]
  );
  await client.query(`DELETE FROM complaints WHERE workspace_id = $1`, [workspaceId]);

  await client.query(
    `DELETE FROM blockchain_transactions WHERE journey_event_id IN (SELECT id FROM journey_events WHERE workspace_id = $1)`,
    [workspaceId]
  );
  await client.query(`DELETE FROM blockchain_outbox WHERE workspace_id = $1`, [workspaceId]);
  await client.query(`DELETE FROM recycling_certificates WHERE workspace_id = $1`, [workspaceId]);
  await client.query(`DELETE FROM material_recoveries WHERE workspace_id = $1`, [workspaceId]);
  await client.query(`DELETE FROM shipments WHERE workspace_id = $1`, [workspaceId]);
  await client.query(`DELETE FROM pickup_requests WHERE workspace_id = $1`, [workspaceId]);

  if (itemIds.length > 0) {
    await client.query(`DELETE FROM device_specifications WHERE ewaste_item_id = ANY($1::uuid[])`, [itemIds]);
    await client.query(`DELETE FROM ownership_history WHERE ewaste_item_id = ANY($1::uuid[])`, [itemIds]);
  }

  await client.query(`DELETE FROM journey_events WHERE workspace_id = $1`, [workspaceId]);
  await client.query(`DELETE FROM ewaste_items WHERE workspace_id = $1`, [workspaceId]);
  await client.query(`DELETE FROM revoked_tokens WHERE workspace_id = $1`, [workspaceId]);
  await client.query(`DELETE FROM users WHERE workspace_id = $1`, [workspaceId]);

  return storageKeys;
}

/**
 * Provisions a brand-new isolated demo workspace and returns its metadata + requested role user.
 */
export async function createDemoWorkspace({ initialRole = 'customer', ttlMinutes = DEMO_SESSION_TTL_MINUTES } = {}) {
  const workspaceCode = `WS${shortCode(4)}`;
  const maxActive = getMaxActiveWorkspaces();
  const { workspace, user } = await db.withRlsContext({ bypassRls: true }, async (client) => {
    const countRes = await client.query(
      `SELECT COUNT(*)::int AS active_count
       FROM demo_workspaces
       WHERE status = 'active' AND expires_at > CURRENT_TIMESTAMP`
    );
    const activeCount = countRes.rows[0]?.active_count || 0;
    if (activeCount >= maxActive) {
      const capErr = new Error(
        `Demo workspace capacity reached (${maxActive} active sandboxes). Please wait a few minutes and try again.`
      );
      capErr.statusCode = 503;
      capErr.code = 'DEMO_CAPACITY_REACHED';
      throw capErr;
    }

    const wsRes = await client.query(
      `INSERT INTO demo_workspaces (workspace_code, status, expires_at, metadata)
       VALUES ($1, 'active', CURRENT_TIMESTAMP + ($2::text || ' minutes')::interval, $3::jsonb)
       RETURNING id, workspace_code, status, created_at, expires_at`,
      [workspaceCode, String(ttlMinutes), JSON.stringify({ isolated: true, synthetic: true })]
    );
    const ws = wsRes.rows[0];
    const { usersByRole } = await seedWorkspaceData(client, ws.id, ws.workspace_code);
    return { workspace: ws, user: usersByRole[initialRole] || usersByRole.customer };
  });

  return { workspace, user };
}

/**
 * Looks up a synthetic role user inside an EXISTING active demo workspace.
 */
export async function getDemoWorkspaceRoleUser(workspaceId, role) {
  return db.withRlsContext({ bypassRls: true }, async (client) => {
    const wsRes = await client.query(
      `SELECT id, workspace_code, status, expires_at
       FROM demo_workspaces
       WHERE id = $1 AND status = 'active' AND expires_at > CURRENT_TIMESTAMP`,
      [workspaceId]
    );
    if (wsRes.rows.length === 0) return null;

    const userRes = await client.query(
      `SELECT u.id, u.full_name, u.email, u.role, u.city, u.recycler_id, u.collection_center_id,
              r.organization_name AS recycler_name, u.is_active, u.workspace_id
       FROM users u
       LEFT JOIN recyclers r ON u.recycler_id = r.id
       WHERE u.workspace_id = $1 AND u.role = $2 AND u.is_active = true
       LIMIT 1`,
      [workspaceId, role]
    );
    if (userRes.rows.length === 0) return null;

    return { workspace: wsRes.rows[0], user: userRes.rows[0] };
  });
}

/**
 * Resets ONLY the caller's single demo workspace (zero impact on other visitors).
 */
export async function resetDemoWorkspace(workspaceId, roleToReturn = 'customer') {
  const { workspace, user, storageKeys } = await db.withRlsContext({ bypassRls: true }, async (client) => {
    const wsRes = await client.query(
      `SELECT id, workspace_code, status, expires_at
       FROM demo_workspaces
       WHERE id = $1 AND status = 'active' AND expires_at > CURRENT_TIMESTAMP
       FOR UPDATE`,
      [workspaceId]
    );
    if (wsRes.rows.length === 0) {
      return { workspace: null, user: null, storageKeys: [] };
    }
    const ws = wsRes.rows[0];
    const keys = await deleteWorkspaceRows(client, ws.id);
    const { usersByRole } = await seedWorkspaceData(client, ws.id, ws.workspace_code);
    return {
      workspace: ws,
      user: usersByRole[roleToReturn] || usersByRole.customer,
      storageKeys: keys,
    };
  });

  if (storageKeys.length > 0) {
    await deleteWorkspaceEvidenceFiles(storageKeys).catch(() => {});
  }
  return workspace ? { workspace, user } : null;
}

/**
 * Purges expired demo workspaces and expired JWT revocation rows.
 */
export async function purgeExpiredDemoWorkspaces() {
  if (!db.isConfigured()) return { purgedWorkspaces: 0, prunedTokens: 0 };

  const allStorageKeys = [];
  let purgedWorkspaces = 0;
  let prunedTokens = 0;

  await db.withRlsContext({ bypassRls: true }, async (client) => {
    const expiredRes = await client.query(
      `SELECT id FROM demo_workspaces
       WHERE status = 'active' AND expires_at <= CURRENT_TIMESTAMP
       ORDER BY expires_at ASC
       LIMIT 25
       FOR UPDATE SKIP LOCKED`
    );

    for (const row of expiredRes.rows) {
      const keys = await deleteWorkspaceRows(client, row.id);
      allStorageKeys.push(...keys);
      await client.query(
        `UPDATE demo_workspaces
         SET status = 'purged', purged_at = CURRENT_TIMESTAMP
         WHERE id = $1`,
        [row.id]
      );
      purgedWorkspaces++;
    }

    const tokenRes = await client.query(
      `DELETE FROM revoked_tokens WHERE expires_at <= CURRENT_TIMESTAMP`
    );
    prunedTokens = tokenRes.rowCount || 0;
  });

  if (allStorageKeys.length > 0) {
    await deleteWorkspaceEvidenceFiles(allStorageKeys).catch(() => {});
  }

  return { purgedWorkspaces, prunedTokens };
}

export function startDemoCleanupWorker(intervalMs = Number(process.env.DEMO_CLEANUP_INTERVAL_MS || DEFAULT_CLEANUP_INTERVAL_MS)) {
  if (cleanupTimer || process.env.NODE_ENV === 'test' || process.env.DISABLE_DEMO_CLEANUP === 'true') {
    return false;
  }
  if (!db.isConfigured()) return false;

  cleanupTimer = setInterval(() => {
    purgeExpiredDemoWorkspaces().catch((err) => {
      console.warn('[DemoCleanup] Error purging expired workspaces:', err.message);
    });
  }, Math.max(30_000, intervalMs));
  if (typeof cleanupTimer.unref === 'function') {
    cleanupTimer.unref();
  }
  console.log(`Demo workspace cleanup worker started (interval=${Math.max(30_000, intervalMs)}ms)`);
  return true;
}

export function stopDemoCleanupWorker() {
  if (cleanupTimer) {
    clearInterval(cleanupTimer);
    cleanupTimer = null;
  }
}

export default {
  DEMO_SESSION_TTL_MINUTES,
  createDemoWorkspace,
  getDemoWorkspaceRoleUser,
  resetDemoWorkspace,
  purgeExpiredDemoWorkspaces,
  startDemoCleanupWorker,
  stopDemoCleanupWorker,
};
