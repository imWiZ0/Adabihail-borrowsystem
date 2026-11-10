import { Router } from 'express';
import * as controller from './borrowers.controller.js';

export const adminBorrowersRouter = Router();
adminBorrowersRouter.get('/', controller.list);
adminBorrowersRouter.get('/:id', controller.getById);
adminBorrowersRouter.patch('/:id', controller.update);
adminBorrowersRouter.get('/:id/borrowings', controller.history);
