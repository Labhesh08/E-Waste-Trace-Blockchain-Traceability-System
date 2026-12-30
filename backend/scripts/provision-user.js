import dotenv from 'dotenv';
import bcrypt from 'bcryptjs';
import db from '../src/db/index.js';
import { ROLES } from '../src/constants/roles.js';

dotenv.config();

/**
 * Secure local CLI tool to provision privileged accounts (admin, authority, recycler, collector, transporter)
 * in PostgreSQL without ever exposing or hardcoding passwords in source code.
 *
 * Usage (PowerShell):
 *   $env:PROVISION_EMAIL="admin@local.test"
 *   $env:PROVISION_NAME="Local Admin"
 *   $env:PROVISION_ROLE="admin"
 *   $env:PROVISION_PASSWORD="<secret>"
 *   node scripts/provision-user.js
 */
async function main() {
  const email = (process.env.PROVISION_EMAIL || '').trim().toLowerCase();
  const fullName = (process.env.PROVISION_NAME || '').trim();
  const role = (process.env.PROVISION_ROLE || '').trim().toLowerCase();
  const password = process.env.PROVISION_PASSWORD || '';
  const orgName = (process.env.PROVISION_ORG_NAME || '').trim() || null;

  const allowedRoles = Object.values(ROLES);
  if (!email || !fullName || !password || !allowedRoles.includes(role)) {
    console.error(`Usage: set PROVISION_EMAIL, PROVISION_NAME, PROVISION_PASSWORD, and PROVISION_ROLE (${allowedRoles.join('|')}).`);
    process.exit(1);
  }
  if (password.length < 8) {
    console.error('PROVISION_PASSWORD must be at least 8 characters long.');
    process.exit(1);
  }
  if (!db.isConfigured()) {
    console.error('DATABASE_URL is not configured.');
    process.exit(1);
  }

  const passwordHash = await bcrypt.hash(password, 10);

  let orgId = null;
  if (orgName) {
    const existingOrg = await db.query(
      'SELECT id FROM organizations WHERE LOWER(name) = LOWER($1) LIMIT 1',
      [orgName]
    );
    if (existingOrg.rows.length > 0) {
      orgId = existingOrg.rows[0].id;
    } else {
      const orgType = role === 'recycler' ? 'recycler' : role === 'transporter' ? 'transporter' : role === 'authority' ? 'authority' : 'collector';
      const insOrg = await db.query(
        `INSERT INTO organizations (name, organization_type, is_active, is_verified)
         VALUES ($1, $2, true, true)
         RETURNING id`,
        [orgName, orgType]
      );
      orgId = insOrg.rows[0].id;
    }
  }

  const res = await db.query(
    `INSERT INTO users (full_name, email, password_hash, role, organization_id, is_active)
     VALUES ($1, $2, $3, $4, $5, true)
     ON CONFLICT (email) DO UPDATE
       SET full_name = EXCLUDED.full_name,
           role = EXCLUDED.role,
           organization_id = COALESCE(EXCLUDED.organization_id, users.organization_id),
           is_active = true,
           updated_at = CURRENT_TIMESTAMP
     RETURNING id, full_name, email, role, organization_id, is_active`,
    [fullName, email, passwordHash, role, orgId]
  );

  console.log('Provisioned user:', JSON.stringify(res.rows[0]));
  await db.closePool();
}

main().catch(async (err) => {
  console.error('Provision error:', err.message);
  await db.closePool().catch(() => {});
  process.exit(1);
});
