/**
 * Express application: API routes, cover image delivery and the static
 * frontends (public website at /, admin dashboard at /admin).
 */
import path from 'node:path';
import express, { Router } from 'express';
import { config } from './config/index.js';
import { guardAdminPages, loadSession, requireAdmin } from './middleware/auth.js';
import { apiNotFound, errorHandler } from './middleware/error-handler.js';
import { apiLimiter } from './middleware/rate-limit.js';
import { requestLogger } from './middleware/request-logger.js';
import { cors, sameOriginGuard, securityHeaders } from './middleware/security.js';
import { authRouter } from './modules/auth/auth.routes.js';
import { adminBooksRouter, publicBooksRouter } from './modules/books/books.routes.js';
import { adminBorrowersRouter } from './modules/borrowers/borrowers.routes.js';
import {
  adminBorrowingsRouter,
  adminDashboardRouter,
  publicBorrowingsRouter,
} from './modules/borrowings/borrowings.routes.js';
import { adminCategoriesRouter, publicCategoriesRouter } from './modules/categories/categories.routes.js';
import { healthRouter } from './modules/health/health.routes.js';
import { mediaRouter } from './modules/media/media.routes.js';

function buildAdminApi() {
  const admin = Router();
  admin.use(loadSession, requireAdmin);
  admin.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  admin.use('/dashboard', adminDashboardRouter);
  admin.use('/books', adminBooksRouter);
  admin.use('/categories', adminCategoriesRouter);
  admin.use('/borrowers', adminBorrowersRouter);
  admin.use('/borrowings', adminBorrowingsRouter);
  return admin;
}

function buildApi() {
  const api = Router();
  api.use('/health', healthRouter); // before the rate limiter: polled by Docker
  api.use(requestLogger, cors, apiLimiter);
  api.use(express.json({ limit: '100kb' }));
  api.use(sameOriginGuard);

  api.use('/auth', authRouter);
  api.use('/books', publicBooksRouter);
  api.use('/categories', publicCategoriesRouter);
  api.use('/borrowings', publicBorrowingsRouter);
  api.use('/admin', buildAdminApi());
  api.use(apiNotFound);
  return api;
}

function staticFiles(directory) {
  return express.static(directory, {
    extensions: ['html'],
    index: 'index.html',
    // Always revalidate (cheap 304s via ETag) so deployments are picked up immediately.
    setHeaders: (res) => res.set('Cache-Control', 'no-cache'),
  });
}

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', config.trustProxy);
  app.use(securityHeaders);

  app.use('/api', buildApi());
  app.use('/media', mediaRouter);

  const { frontendDir } = config;
  app.use('/shared', staticFiles(path.join(frontendDir, 'shared')));
  app.use('/admin', guardAdminPages, staticFiles(path.join(frontendDir, 'admin')));
  app.use('/', staticFiles(path.join(frontendDir, 'public')));

  app.use((_req, res) => res.status(404).sendFile(path.join(frontendDir, 'public', '404.html')));
  app.use(errorHandler);
  return app;
}
