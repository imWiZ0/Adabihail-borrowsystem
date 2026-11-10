import { Router } from 'express';
import { checkDatabase } from '../../database/pool.js';
import { checkStorage } from '../../services/storage.service.js';
import { logger } from '../../utils/logger.js';

export const healthRouter = Router();

/** Liveness + dependency check used by Docker's HEALTHCHECK. */
healthRouter.get('/', async (_req, res) => {
  const checks = { database: 'ok', storage: 'ok' };
  await checkDatabase().catch((error) => {
    checks.database = 'error';
    logger.warn('Health check: database unavailable', { error: error.message });
  });
  await checkStorage().catch((error) => {
    checks.storage = 'error';
    logger.warn('Health check: storage unavailable', { error: error.message });
  });
  const healthy = Object.values(checks).every((value) => value === 'ok');
  res.status(healthy ? 200 : 503).json({ status: healthy ? 'ok' : 'degraded', checks });
});
