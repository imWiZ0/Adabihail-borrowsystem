import { Router } from 'express';
import { borrowRequestLimiter } from '../../middleware/rate-limit.js';
import * as controller from './borrowings.controller.js';

/** Public: visitors submit borrowing requests. */
export const publicBorrowingsRouter = Router();
publicBorrowingsRouter.get('/rules', controller.rules);
publicBorrowingsRouter.post('/', borrowRequestLimiter, controller.createRequest);

/** Admin: full borrowing management (mounted behind requireAdmin). */
export const adminBorrowingsRouter = Router();
adminBorrowingsRouter.get('/', controller.list);
adminBorrowingsRouter.post('/', controller.create);
adminBorrowingsRouter.get('/:id', controller.getById);
adminBorrowingsRouter.patch('/:id', controller.update);
adminBorrowingsRouter.post('/:id/approve', controller.approve);
adminBorrowingsRouter.post('/:id/reject', controller.reject);
adminBorrowingsRouter.post('/:id/cancel', controller.cancel);
adminBorrowingsRouter.post('/:id/return', controller.markReturned);
adminBorrowingsRouter.post('/:id/extend', controller.extend);

/** Admin dashboard overview. */
export const adminDashboardRouter = Router();
adminDashboardRouter.get('/', controller.stats);
