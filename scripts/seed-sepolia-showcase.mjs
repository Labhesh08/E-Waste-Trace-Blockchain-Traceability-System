/**
 * Dedicated Synthetic Read-Only Sepolia Showcase Seeder
 *
 * IMPORTANT:
 * - Do NOT run until Ethereum Sepolia deployment is explicitly approved and
 *   funded with free faucet Sepolia ETH only (zero mainnet funds).
 * - Creates ONE clearly labeled synthetic showcase device (`workspace_id IS NULL`)
 *   anchored genuinely to Ethereum Sepolia (`chainId: 11155111`).
 * - Never affects isolated anonymous demo workspaces (which remain DB-only with
 *   no real on-chain writes).
 *
 * Required environment variables (pass via shell — NEVER commit):
 *   DATABASE_URL, SEPOLIA_RPC_URL (or BLOCKCHAIN_RPC_URL),
 *   BLOCKCHAIN_CONTRACT_ADDRESS, BLOCKCHAIN_PRIVATE_KEY
 */
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const require = createRequire(import.meta.url);

if (process.env.ALLOW_SEPOLIA_SHOWCASE_SEED !== 'true') {
  console.error('Refusing to run without explicit ALLOW_SEPOLIA_SHOWCASE_SEED=true confirmation.');
  process.exit(1);
}

const { default: dotenv } = await import(`file:///${path.join(rootDir, 'backend/node_modules/dotenv/lib/main.js').replace(/\\/g, '/')}`);
dotenv.config({ path: path.join(rootDir, 'backend/.env') });

const { default: db } = await import(`file:///${path.join(rootDir, 'backend/src/db/index.js').replace(/\\/g, '/')}`);
const { blockchainService } = await import(`file:///${path.join(rootDir, 'backend/src/services/blockchain.service.js').replace(/\\/g, '/')}`);
const { anchorItemRegistration, anchorJourneyEvent } = await import(`file:///${path.join(rootDir, 'backend/src/services/anchoring.service.js').replace(/\\/g, '/')}`);
const { computeCanonicalEventHash, sha256Hex } = await import(`file:///${path.join(rootDir, 'backend/src/services/hashing.service.js').replace(/\\/g, '/')}`);

const status = await blockchainService.getStatus();
if (!status.isAvailable || Number(status.chainId) !== 11155111 || !status.isContractDeployed || !status.canSubmitTransactions) {
  console.error('Sepolia verification failed. Status:', JSON.stringify({
    isAvailable: status.isAvailable,
    chainId: status.chainId,
    isContractDeployed: status.isContractDeployed,
    canSubmitTransactions: status.canSubmitTransactions,
    contractAddress: status.contractAddress,
  }));
  process.exit(1);
}

const SHOWCASE_TOKEN = 'showcase_sepolia_ewt_2026_v1';
const SHOWCASE_CODE = 'EW-SEPOLIA-SHOW-01';

await db.withRlsContext({ bypassRls: true }, async (client) => {
  const existing = await client.query(
    `SELECT id, public_tracking_token FROM ewaste_items WHERE public_tracking_token = $1 LIMIT 1`,
    [SHOWCASE_TOKEN]
  );
  if (existing.rows.length > 0) {
    console.log(`Showcase item already exists: ${existing.rows[0].id} (token=${SHOWCASE_TOKEN})`);
    return;
  }

  // Create a synthetic disabled system showcase owner (cannot log in)
  const ownerRes = await client.query(
    `INSERT INTO users (full_name, email, password_hash, role, city, is_active, workspace_id)
     VALUES ('E-Waste Trace Showcase', 'showcase-readonly@ewastetrace.invalid', NULL, 'customer', 'Public Showcase', false, NULL)
     ON CONFLICT (email) DO UPDATE SET is_active = false
     RETURNING id`
  );
  const ownerId = ownerRes.rows[0].id;

  const itemRes = await client.query(
    `INSERT INTO ewaste_items (
       waste_code, public_tracking_token, tracking_token_revoked, owner_id,
       device_type, brand, model, approximate_weight_grams, condition, description,
       current_status, workspace_id
     ) VALUES ($1, $2, false, $3, 'laptop', 'ThinkPad', 'X1 Carbon (Sepolia Showcase)',
               1320, 'not_working',
               'Synthetic read-only showcase device genuinely anchored on Ethereum Sepolia testnet (11155111).',
               'recycled', NULL)
     RETURNING *`,
    [SHOWCASE_CODE, SHOWCASE_TOKEN, ownerId]
  );
  const item = itemRes.rows[0];

  const stages = [
    { type: 'REGISTRATION', prev: null, next: 'registered', loc: 'Public Showcase Portal', desc: 'Synthetic showcase laptop registered for Sepolia verification.' },
    { type: 'COLLECTION_CONFIRMED', prev: 'registered', next: 'collected', loc: 'Showcase Hub (Synthetic)', desc: 'Synthetic handover recorded for testnet lifecycle demonstration.' },
    { type: 'TRANSPORT_DELIVERED', prev: 'collected', next: 'received_by_recycler', loc: 'Showcase Recycling Facility (Synthetic)', desc: 'Synthetic consignment delivery confirmed.' },
    { type: 'RECYCLING_COMPLETED', prev: 'received_by_recycler', next: 'recycled', loc: 'Showcase Recycling Facility (Synthetic)', desc: 'Synthetic recycling completed (not a government or regulatory certificate).' },
  ];

  const createdEvents = [];
  for (const st of stages) {
    const eventId = crypto.randomUUID();
    const occurredAt = new Date().toISOString();
    const canonical = computeCanonicalEventHash({
      eventId,
      ewasteItemId: item.id,
      eventType: st.type,
      previousStatus: st.prev,
      newStatus: st.next,
      occurredAt,
      locationDescription: st.loc,
      metadata: { showcase: true, network: 'sepolia', chainId: 11155111 },
    });
    const ev = (await client.query(
      `INSERT INTO journey_events (
         id, ewaste_item_id, event_type, previous_status, new_status, actor_id,
         location_description, event_description, data_hash, blockchain_status,
         blockchain_network, occurred_at, workspace_id
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'pending', 'sepolia', $10, NULL)
       RETURNING *`,
      [eventId, item.id, st.type, st.prev, st.next, ownerId, st.loc, st.desc, canonical.dataHash, occurredAt]
    )).rows[0];
    createdEvents.push(ev);
  }

  // Anchor item + each event genuinely to Sepolia
  const regAnchor = await anchorItemRegistration(item);
  console.log('ITEM_ANCHOR:', JSON.stringify({ success: regAnchor.success, tx: regAnchor.transactionHash, block: regAnchor.blockNumber }));
  for (const ev of createdEvents) {
    const out = await anchorJourneyEvent(ev);
    console.log(`EVENT_ANCHOR ${ev.event_type}:`, JSON.stringify({ success: out.success, tx: out.transactionHash, block: out.blockNumber }));
  }
  console.log(`SHOWCASE_PUBLIC_PATH: /track/${SHOWCASE_TOKEN}`);
  console.log(`SEPOLIA_EXPLORER: https://sepolia.etherscan.io/address/${status.contractAddress}`);
});

await db.closePool();
