import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { loadMigrationFiles, calculateChecksum } from '../src/db/migrate.js';

describe('Database Migration Runner & Tracking Logic', () => {
  it('should discover all SQL migration files in numerical order', () => {
    const migrations = loadMigrationFiles();

    assert.ok(migrations.length >= 3, `Expected at least 3 migrations, found ${migrations.length}`);
    assert.equal(migrations[0].version, '001');
    assert.equal(migrations[1].version, '002');
    assert.equal(migrations[2].version, '003');

    assert.equal(migrations[0].filename, '001_initial_schema.sql');
    assert.equal(migrations[1].filename, '002_indexes_and_constraints.sql');
    assert.equal(migrations[2].filename, '003_row_level_security.sql');
  });

  it('should compute valid 64-character SHA-256 checksums deterministically', () => {
    const testSql = 'CREATE TABLE test_table (id INT);';
    const hash1 = calculateChecksum(testSql);
    const hash2 = calculateChecksum(testSql);

    assert.equal(hash1, hash2);
    assert.equal(hash1.length, 64);
    assert.match(hash1, /^[a-f0-9]{64}$/);
  });

  it('should compute non-empty checksums for each discovered migration file', () => {
    const migrations = loadMigrationFiles();

    for (const mig of migrations) {
      assert.ok(mig.checksum, `Migration ${mig.filename} missing checksum`);
      assert.equal(mig.checksum.length, 64);
      assert.ok(mig.sql.length > 50, `Migration ${mig.filename} appears unexpectedly empty`);
    }
  });

  it('should not contain hardcoded production secrets in any migration file', () => {
    const migrations = loadMigrationFiles();

    for (const mig of migrations) {
      const lowerSql = mig.sql.toLowerCase();
      assert.equal(lowerSql.includes('super_secret_password'), false);
      assert.equal(lowerSql.includes('supabase_service_role_key'), false);
    }
  });
});
