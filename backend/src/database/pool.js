/**
 * PostgreSQL connection pool plus small helpers for queries and transactions.
 * All SQL in the project goes through these helpers with parameterised values.
 */
import pg from 'pg';
import { config } from '../config/index.js';
import { logger } from '../utils/logger.js';

const { Pool, types } = pg;

// Keep DATE columns as plain 'YYYY-MM-DD' strings. The default parser turns
// them into JS Date objects at local midnight, which shifts days across zones.
types.setTypeParser(types.builtins.DATE, (value) => value);
// BIGINT ids / counts fit comfortably in a JS number for this application.
types.setTypeParser(types.builtins.INT8, (value) => Number.parseInt(value, 10));

export const pool = new Pool({
  host: config.database.host,
  port: config.database.port,
  database: config.database.database,
  user: config.database.user,
  password: config.database.password,
  max: config.database.poolMax,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 10_000,
});

pool.on('error', (error) => {
  logger.error('Unexpected PostgreSQL pool error', { error: error.message });
});

/** Runs a parameterised query. `db` may be the pool or a transaction client. */
export function query(text, params = [], db = pool) {
  return db.query(text, params);
}

/**
 * Runs `work(client)` inside a transaction. Commits on success, rolls back on
 * any error and always releases the client.
 */
export async function withTransaction(work) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

export async function checkDatabase() {
  await pool.query('SELECT 1');
}

export function closePool() {
  return pool.end();
}
