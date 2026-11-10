/**
 * Lightweight SQL migration runner.
 *
 * - Migrations are plain `.sql` files in ./migrations, applied in file-name order.
 * - Each file runs inside its own transaction and is recorded in schema_migrations
 *   with a checksum, so edited (already-applied) migrations are detected.
 * - A PostgreSQL advisory lock guarantees only one process migrates at a time,
 *   which makes it safe to run on every container start.
 */
import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pool } from './pool.js';
import { logger } from '../utils/logger.js';

const MIGRATIONS_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), 'migrations');
const LOCK_KEY = 7_405_311; // arbitrary, project-specific advisory lock id

async function loadMigrationFiles() {
  const files = (await readdir(MIGRATIONS_DIR)).filter((file) => file.endsWith('.sql')).sort();
  return Promise.all(
    files.map(async (name) => {
      const sql = await readFile(path.join(MIGRATIONS_DIR, name), 'utf8');
      return { name, sql, checksum: createHash('sha256').update(sql).digest('hex') };
    }),
  );
}

async function ensureMigrationsTable(client) {
  await client.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      name        VARCHAR(255) PRIMARY KEY,
      checksum    CHAR(64)     NOT NULL,
      applied_at  TIMESTAMPTZ  NOT NULL DEFAULT now()
    )
  `);
}

async function getApplied(client) {
  const { rows } = await client.query('SELECT name, checksum, applied_at FROM schema_migrations ORDER BY name');
  return new Map(rows.map((row) => [row.name, row]));
}

export async function runMigrations() {
  const client = await pool.connect();
  try {
    await client.query('SELECT pg_advisory_lock($1)', [LOCK_KEY]);
    await ensureMigrationsTable(client);
    const applied = await getApplied(client);
    const files = await loadMigrationFiles();
    let count = 0;

    for (const migration of files) {
      const existing = applied.get(migration.name);
      if (existing) {
        if (existing.checksum !== migration.checksum) {
          throw new Error(`Migration ${migration.name} was modified after being applied`);
        }
        continue;
      }
      await client.query('BEGIN');
      try {
        await client.query(migration.sql);
        await client.query('INSERT INTO schema_migrations (name, checksum) VALUES ($1, $2)', [
          migration.name,
          migration.checksum,
        ]);
        await client.query('COMMIT');
        count += 1;
        logger.info('Applied migration', { migration: migration.name });
      } catch (error) {
        await client.query('ROLLBACK').catch(() => {});
        throw new Error(`Migration ${migration.name} failed: ${error.message}`);
      }
    }

    logger.info('Database migrations complete', { applied: count, total: files.length });
    return count;
  } finally {
    await client.query('SELECT pg_advisory_unlock($1)', [LOCK_KEY]).catch(() => {});
    client.release();
  }
}

export async function migrationStatus() {
  const client = await pool.connect();
  try {
    await ensureMigrationsTable(client);
    const applied = await getApplied(client);
    const files = await loadMigrationFiles();
    return files.map((file) => ({
      name: file.name,
      applied: applied.has(file.name),
      appliedAt: applied.get(file.name)?.applied_at ?? null,
      modified: applied.has(file.name) && applied.get(file.name).checksum !== file.checksum,
    }));
  } finally {
    client.release();
  }
}
