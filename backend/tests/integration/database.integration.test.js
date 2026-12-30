import test from 'node:test';
import assert from 'node:assert/strict';
import pg from 'pg';

test('isolated PostgreSQL has ordered migrations and core application relations', async (t) => {
  assert.ok(process.env.DATABASE_URL, 'DATABASE_URL must point at a dedicated integration database.');
  const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  t.after(() => client.end());

  const connection = await client.query('SELECT current_database() AS name, version() AS version');
  assert.match(connection.rows[0].name, /(^|[_-])(test|integration)([_-]|$)/i);
  assert.match(connection.rows[0].version, /PostgreSQL/i);

  const migrations = await client.query('SELECT version FROM schema_migrations ORDER BY id');
  const versions = migrations.rows.map((row) => row.version);
  assert.deepEqual(versions, [...versions].sort((left, right) => Number(left) - Number(right)));
  assert.ok(versions.length >= 11, 'All baseline migrations (001-011) must be applied.');

  const relations = await client.query(`
    SELECT name, to_regclass(name) IS NOT NULL AS present
    FROM unnest(ARRAY['users', 'ewaste_items', 'journey_events', 'blockchain_transactions', 'blockchain_outbox']) AS name
  `);
  assert.deepEqual(relations.rows.filter((row) => row.present).map((row) => row.name).sort(), [
    'blockchain_outbox', 'blockchain_transactions', 'ewaste_items', 'journey_events', 'users',
  ]);

  const constraints = await client.query(`
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'ewaste_items'::regclass AND contype IN ('f', 'u', 'c', 'p')
  `);
  assert.ok(constraints.rows.some((row) => row.conname === 'ewaste_items_pkey'));
  assert.ok(constraints.rows.some((row) => row.conname.toLowerCase().includes('waste_code')));
});
