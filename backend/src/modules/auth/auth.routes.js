import { Router } from 'express';
import { loadSession, requireAdmin } from '../../middleware/auth.js';
import { loginLimiter } from '../../middleware/rate-limit.js';
import * as controller from './auth.controller.js';

export const authRouter = Router();

authRouter.post('/login', loginLimiter, controller.login);
authRouter.post('/logout', loadSession, controller.logout);
authRouter.get('/me', loadSession, requireAdmin, controller.me);
