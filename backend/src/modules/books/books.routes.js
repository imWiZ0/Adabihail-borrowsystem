import { Router } from 'express';
import { coverUpload } from '../../middleware/upload.js';
import * as borrowings from '../borrowings/borrowings.controller.js';
import * as controller from './books.controller.js';

export const publicBooksRouter = Router();
publicBooksRouter.get('/', controller.listPublic);
publicBooksRouter.get('/options', controller.publicOptions);
publicBooksRouter.get('/:id', controller.getPublic);
publicBooksRouter.get('/:id/availability', borrowings.availability);

export const adminBooksRouter = Router();
adminBooksRouter.get('/', controller.listAdmin);
adminBooksRouter.get('/options', controller.adminOptions);
adminBooksRouter.post('/', controller.create);
adminBooksRouter.get('/:id', controller.getAdmin);
adminBooksRouter.patch('/:id', controller.update);
adminBooksRouter.delete('/:id', controller.remove);
adminBooksRouter.post('/:id/cover', coverUpload, controller.uploadCover);
adminBooksRouter.delete('/:id/cover', controller.removeCover);
adminBooksRouter.get('/:id/borrowings', controller.history);
