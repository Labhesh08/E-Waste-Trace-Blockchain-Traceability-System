import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import pg from 'pg';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Path to database migrations directory (relative to project root)
const MIGRATIONS_DIR = path.resolve(__dirname, '../../../database/migrations');
const SEED_FILE = path.resolve(__dirname, '../../../database/seed.sql');

/**
 * Calculates SHA-256 checksum of file content.
 * @param {string} content
 * @returns {string}
 */
export function calculateChecksum(content) {
  return crypto.createHash('sha256').update(content, 'utf8').digest('hex');
}

/**
 * Discovers and parses migration files from the migrations directory.
 * @param {string} dirPath
 * @returns {Array<{version: string, name: string, filename: string, filepath: string, sql: string, checksum: string}>}
 */
export function loadMigrationFiles(dirPath = MIGRATIONS_DIR) {
  if (!fs.existsSync(dirPath)) {
    throw new Error(`Migrations directory not found at: ${dirPath}`);
  }

  const files = fs.readdirSync(dirPath)
    .filter(f => f.endsWith('.sql'))
    .sort();

  return files.map(filename => {
    const filepath = path.join(dirPath, filename);
    const sql = fs.readFileSync(filepath, 'utf8');
    const versionMatch = filename.match(/^(\d+)[_-](.+)\.sql$/);
    const version = versionMatch ? versionMatch[1] : filename;
    const name = versionMatch ? versionMatch[2] : filename;
    const checksum = calculateChecksum(sql);

    return {
      version,
      name,
      filename,
      filepath,
      sql,
      checksum
    };
  });
}

/**
 * Bootstraps the schema_migrations table if it does not exist.
 * @param {pg.Client} client
 */
export async function ensureMigrationTable(client) {
  await client.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      id SERIAL PRIMARY KEY,
      version VARCHAR(50) UNIQUE NOT NULL,
      name VARCHAR(255) NOT NULL,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
      checksum VARCHAR(64) NOT NULL
    );
  `);
}

/**
 * Fetches applied migrations from database.
 * @param {pg.Client} client
 * @returns {Promise<Map<string, {version: string, name: string, checksum: string, applied_at: Date}>>}
 */
export async function getAppliedMigrations(client) {
  await ensureMigrationTable(client);
  const result = await client.query('SELECT version, name, checksum, applied_at FROM schema_migrations ORDER BY id ASC');
  const map = new Map();
  for (const row of result.rows) {
    map.set(row.version, row);
  }
  return map;
}

/**
 * Runs pending migrations against PostgreSQL.
 * @param {object} options
 * @param {boolean} [options.dryRun=false]
 * @param {boolean} [options.seed=false]
 * @returns {Promise<{appliedCount: number, migrations: Array<{version: string, name: string, status: string}>}>}
 */
export async function runMigrations({ dryRun = false, seed = false } = {}) {
  const connectionString = process.env.DATABASE_URL;

  if (!connectionString || connectionString.trim().length === 0) {
    throw new Error('DATABASE_URL is not set in environment. Set DATABASE_URL in backend/.env before running migrations.');
  }

  let isLocalhost = false;
  try {
    const hostname = new URL(connectionString).hostname.toLowerCase();
    isLocalhost = ['localhost', '127.0.0.1', '::1', '[::1]'].includes(hostname);
  } catch {
    throw new Error('DATABASE_URL must be a valid PostgreSQL connection URI.');
  }
  const client = new pg.Client({
    connectionString: connectionString.trim(),
    ssl: isLocalhost ? false : { rejectUnauthorized: true }
  });

  try {
    await client.connect();
    console.log('🔗 Connected to PostgreSQL database for migration execution.');

    const migrationFiles = loadMigrationFiles();
    const appliedMap = await getAppliedMigrations(client);

    const report = [];
    let appliedCount = 0;

    for (const mig of migrationFiles) {
      if (appliedMap.has(mig.version)) {
        const applied = appliedMap.get(mig.version);
        if (applied.checksum !== mig.checksum) {
          console.warn(`⚠️ Warning: Checksum mismatch for migration ${mig.version}_${mig.name}. It may have been edited after being applied.`);
        }
        report.push({ version: mig.version, name: mig.name, status: 'already_applied' });
        console.log(`⏩ [ALREADY APPLIED] ${mig.filename}`);
      } else {
        if (dryRun) {
          report.push({ version: mig.version, name: mig.name, status: 'pending_dry_run' });
          console.log(`🔍 [DRY RUN PENDING] ${mig.filename}`);
        } else {
          console.log(`🚀 [APPLYING] ${mig.filename}...`);
          await client.query('BEGIN');
          try {
            await client.query(mig.sql);
            await client.query(
              'INSERT INTO schema_migrations (version, name, checksum) VALUES ($1, $2, $3)',
              [mig.version, mig.name, mig.checksum]
            );
            await client.query('COMMIT');
            appliedCount++;
            report.push({ version: mig.version, name: mig.name, status: 'applied' });
            console.log(`✅ [APPLIED SUCCESS] ${mig.filename}`);
          } catch (err) {
            await client.query('ROLLBACK');
            throw new Error(`Failed to apply migration ${mig.filename}: ${err.message}`);
          }
        }
      }
    }

    if (seed && !dryRun) {
      if (fs.existsSync(SEED_FILE)) {
        console.log('🌱 Applying development seed data from database/seed.sql...');
        const seedSql = fs.readFileSync(SEED_FILE, 'utf8');
        await client.query(seedSql);
        console.log('✅ Seed data inserted successfully.');
      } else {
        console.warn(`Seed file not found at: ${SEED_FILE}`);
      }
    }

    return { appliedCount, migrations: report };
  } finally {
    await client.end().catch(() => {});
  }
}

// Direct CLI execution check
if (process.argv[1] && process.argv[1].endsWith('migrate.js')) {
  const isDryRun = process.argv.includes('--dry-run');
  const isSeed = process.argv.includes('--seed');

  runMigrations({ dryRun: isDryRun, seed: isSeed })
    .then(result => {
      console.log(`\n🎉 Migration process completed. Total newly applied: ${result.appliedCount}`);
      process.exit(0);
    })
    .catch(err => {
      console.error(`\n❌ Migration error:`, err.message);
      process.exit(1);
    });
}
