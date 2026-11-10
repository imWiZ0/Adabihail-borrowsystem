import { Router } from 'express';
import * as controller from './categories.controller.js';

export const publicCategoriesRouter = Router();
publicCategoriesRouter.get('/', controller.listPublic);

export const adminCategoriesRouter = Router();
adminCategoriesRouter.get('/', controller.listAdmin);
adminCategoriesRouter.post('/', controller.create);
adminCategoriesRouter.patch('/:id', controller.update);
adminCategoriesRouter.delete('/:id', controller.remove);
