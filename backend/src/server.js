/**
 * Process entry point: prepares the database and storage, then starts HTTP.
 *
 * Start-up order:
 *   1. apply pending migrations (AUTO_MIGRATE=true, advisory-locked)
 *   2. create the first admin from ADMIN_EMAIL / ADMIN_PASSWORD if none exists
 *   3. optionally load demo data into an empty database (SEED_DEMO_DATA=true)
 *   4. make sure the MinIO covers bucket exists
 */
import { createApp } from './app.js';
import { config } from './config/index.js';
import { runMigrations } from './database/migrator.js';
import { closePool } from './database/pool.js';
import { seedDemoData } from './database/seeds/demo-data.js';
import { ensureInitialAdmin, startSessionCleanup } from './modules/auth/auth.service.js';
import { ensureBucket } from './services/storage.service.js';
import { logger } from './utils/logger.js';

async function withRetry(name, task, { attempts = 10, delayMs = 2000 } = {}) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await task();
    } catch (error) {
      if (attempt >= attempts) throw error;
      logger.warn(`${name} not ready, retrying`, { attempt, error: error.message });
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
}

async function start() {
  if (config.database.autoMigrate) await withRetry('Database', runMigrations);
  await ensureInitialAdmin();
  if (config.database.seedDemoData) await seedDemoData();
  await withRetry('Object storage', ensureBucket);
  startSessionCleanup();

  const server = createApp().listen(config.port, () => {
    logger.info('Server started', { port: config.port, env: config.env, timeZone: config.timeZone });
  });

  const shutdown = (signal) => {
    logger.info('Shutting down', { signal });
    server.close(async () => {
      await closePool().catch(() => {});
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10_000).unref();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

start().catch((error) => {
  logger.error('Failed to start server', { error: error.message, stack: error.stack });
  process.exit(1);
});
