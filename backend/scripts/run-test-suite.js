import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import dotenv from 'dotenv';

const backendDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
dotenv.config({ path: path.join(backendDir, '.env') });

function blocked(message) {
  console.error(`[BLOCKED] ${message}`);
  process.exit(2);
}

function isolatedLocalDatabase() {
  const value = process.env.DATABASE_URL?.trim();
  if (!value) blocked('Set DATABASE_URL to a dedicated local PostgreSQL integration database.');
  let parsed;
  try { parsed = new URL(value); } catch { blocked('DATABASE_URL is not a valid PostgreSQL URL.'); }
  if (!['localhost', '127.0.0.1', '::1'].includes(parsed.hostname.toLowerCase())) {
    blocked('Integration tests only run against a local PostgreSQL host. Remote databases are refused.');
  }
  const databaseName = decodeURIComponent(parsed.pathname.replace(/^\//, ''));
  if (!/(^|[_-])(test|integration)([_-]|$)/i.test(databaseName)) {
    blocked('Database name must include a separate test or integration segment (for example blockchain_cp_test).');
  }
}

function collectTests(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) return collectTests(file);
    return entry.isFile() && entry.name.endsWith('.test.js') ? [file] : [];
  });
}

function runNodeTests(testFiles, environment) {
  if (!testFiles.length) blocked('No test files were found for this suite.');
  const preload = environment.ALLOW_TEST_FIXTURES === 'true'
    ? ['--import', pathToFileURL(path.join(backendDir, 'tests', 'setup.js')).href]
    : [];
  const result = spawnSync(process.execPath, [...preload, '--test', '--test-concurrency=1', ...testFiles], {
    cwd: backendDir,
    env: { ...process.env, ...environment },
    stdio: 'inherit',
    shell: false,
  });
  if (result.error) throw result.error;
  process.exit(result.status ?? 1);
}

const suite = process.argv[2];
if (suite === 'unit') {
  const files = collectTests(path.join(backendDir, 'tests'))
    .filter((file) => !file.includes(`${path.sep}integration${path.sep}`))
    .filter((file) => !file.endsWith('blockchain_e2e_live.test.js'))
    .filter((file) => !file.endsWith('blockchain-live.test.js'));
  runNodeTests(files, { NODE_ENV: 'test', ALLOW_TEST_FIXTURES: 'true' });
}

if (suite === 'integration') {
  isolatedLocalDatabase();
  const { runMigrations } = await import('../src/db/migrate.js');
  console.log('[INFO] Applying pending migrations to the isolated local integration database.');
  await runMigrations({ dryRun: false, seed: false });
  runNodeTests(collectTests(path.join(backendDir, 'tests', 'integration')), {
    NODE_ENV: 'integration', ALLOW_TEST_FIXTURES: 'false', RUN_DB_INTEGRATION: 'true',
  });
}

if (suite === 'blockchain-live') {
  const rpcUrl = process.env.BLOCKCHAIN_RPC_URL || 'http://127.0.0.1:8588';
  let rpc;
  try { rpc = new URL(rpcUrl); } catch { blocked('BLOCKCHAIN_RPC_URL is not a valid URL.'); }
  if (!['localhost', '127.0.0.1', '::1'].includes(rpc.hostname.toLowerCase())) {
    blocked('Live blockchain tests only run against a local RPC host.');
  }
  const signerFile = path.resolve(backendDir, '..', '.local-run', 'local-signer.key');
  const signerKey = process.env.BLOCKCHAIN_PRIVATE_KEY?.trim() ||
    (fs.existsSync(signerFile) ? fs.readFileSync(signerFile, 'utf8').trim() : '');
  if (!/^0x[0-9a-fA-F]{64}$/.test(signerKey)) {
    blocked('Configure a disposable local BLOCKCHAIN_PRIVATE_KEY or start Blockchain CP once to create its private local signer.');
  }
  runNodeTests([path.join(backendDir, 'tests', 'blockchain-live.test.js')], {
    NODE_ENV: 'test', ALLOW_TEST_FIXTURES: 'false', BLOCKCHAIN_RPC_URL: rpcUrl,
    BLOCKCHAIN_PRIVATE_KEY: signerKey,
    BLOCKCHAIN_CHAIN_ID: process.env.BLOCKCHAIN_CHAIN_ID || '31337',
    BLOCKCHAIN_NETWORK: process.env.BLOCKCHAIN_NETWORK || 'localhost',
  });
}

if (!['unit', 'integration', 'blockchain-live'].includes(suite)) {
  blocked('Usage: node scripts/run-test-suite.js <unit|integration|blockchain-live>.');
}
