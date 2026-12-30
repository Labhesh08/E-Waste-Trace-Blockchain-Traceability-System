import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import bcrypt from 'bcryptjs';
import db from '../src/db/index.js';

dotenv.config();

/**
 * Reproducible local demonstration account provisioning script for Blockchain CP.
 * Reads DEMO_PASSWORD from environment, or reuses `.local-run/demo-password.txt`
 * (created once with a random value, gitignored, never printed).
 *
 * Refuses to run in production (`NODE_ENV=production`).
 */
async function main() {
  if (process.env.NODE_ENV === 'production') {
    console.error('Refusing to provision demo accounts in production.');
    process.exit(1);
  }
  if (!db.isConfigured()) {
    console.error('DATABASE_URL is not configured.');
    process.exit(1);
  }

  const runDir = path.resolve(process.cwd(), '..', '.local-run');
  const pwFile = path.join(runDir, 'demo-password.txt');
  let demoPassword = (process.env.DEMO_PASSWORD || '').trim();
  if (!demoPassword && fs.existsSync(pwFile)) {
    demoPassword = fs.readFileSync(pwFile, 'utf8').trim();
  }
  if (!demoPassword) {
    demoPassword = crypto.randomBytes(12).toString('base64url') + '!9';
    fs.mkdirSync(runDir, { recursive: true });
    fs.writeFileSync(pwFile, demoPassword, { encoding: 'utf8', mode: 0o600 });
  }
  const pwHash = await bcrypt.hash(demoPassword, 10);

  // Ensure a local collection center & verified recycler exist
  let centerRes = await db.query(
    `SELECT id FROM collection_centers WHERE name = 'Local Demo Collection Hub' LIMIT 1`
  );
  if (centerRes.rows.length === 0) {
    centerRes = await db.query(
      `INSERT INTO collection_centers (name, address, city, state, postal_code, is_active)
       VALUES ('Local Demo Collection Hub', '14 Industrial Estate, Pune', 'Pune', 'Maharashtra', '411001', true)
       RETURNING id`
    );
  }
  const centerId = centerRes.rows[0].id;

  let recRes = await db.query(
    `SELECT id FROM recyclers WHERE organization_name = 'Local Demo Recycling Plant' LIMIT 1`
  );
  if (recRes.rows.length === 0) {
    recRes = await db.query(
      `INSERT INTO recyclers (organization_name, registration_or_license_reference, address, verification_status, is_active)
       VALUES ('Local Demo Recycling Plant', 'DEMO-LOCAL-ONLY', 'Plot 22 Recovery Zone, Pune', 'verified', true)
       RETURNING id`
    );
  }
  const recyclerId = recRes.rows[0].id;

  const accounts = [
    { fullName: 'Demo Consumer', email: 'consumer@demo.local', role: 'customer', collectionCenterId: null, recyclerId: null },
    { fullName: 'Demo Collector', email: 'collector@demo.local', role: 'collector', collectionCenterId: centerId, recyclerId: null },
    { fullName: 'Demo Transporter', email: 'transporter@demo.local', role: 'transporter', collectionCenterId: null, recyclerId: null },
    { fullName: 'Demo Recycler', email: 'recycler@demo.local', role: 'recycler', collectionCenterId: null, recyclerId },
    { fullName: 'Demo Authority', email: 'authority@demo.local', role: 'authority', collectionCenterId: null, recyclerId: null },
    { fullName: 'Demo Admin', email: 'admin@demo.local', role: 'admin', collectionCenterId: null, recyclerId: null },
  ];

  for (const acct of accounts) {
    await db.query(
      `INSERT INTO users (full_name, email, password_hash, role, collection_center_id, recycler_id, is_active)
       VALUES ($1, $2, $3, $4, $5, $6, true)
       ON CONFLICT (email) DO UPDATE
         SET full_name = EXCLUDED.full_name,
             password_hash = EXCLUDED.password_hash,
             role = EXCLUDED.role,
             collection_center_id = COALESCE(EXCLUDED.collection_center_id, users.collection_center_id),
             recycler_id = COALESCE(EXCLUDED.recycler_id, users.recycler_id),
             is_active = true,
             updated_at = CURRENT_TIMESTAMP`,
      [acct.fullName, acct.email, pwHash, acct.role, acct.collectionCenterId, acct.recyclerId]
    );
    console.log(`[READY] ${acct.role.padEnd(11)} -> ${acct.email}`);
  }

  console.log('[INFO] Password was read from DEMO_PASSWORD env or generated randomly (never printed).');
  await db.closePool();
}

main().catch(async (err) => {
  console.error('Demo provisioning failed:', err.message);
  await db.closePool().catch(() => {});
  process.exit(1);
});
