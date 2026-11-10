import { config } from '../../config/index.js';
import { Validator } from '../../utils/validator.js';
import * as authService from './auth.service.js';

const { sessionCookieName, cookieSecure } = config.auth;

function cookieOptions(expiresAt) {
  return {
    httpOnly: true,
    secure: cookieSecure,
    sameSite: 'strict',
    path: '/',
    ...(expiresAt ? { expires: expiresAt } : {}),
  };
}

export async function login(req, res) {
  const v = new Validator(req.body);
  const email = v.email('email', { required: true });
  const password = v.string('password', { required: true, max: 200 });
  v.assert();

  const session = await authService.login({
    email,
    password,
    ipAddress: req.ip,
    userAgent: req.get('user-agent'),
  });

  res.cookie(sessionCookieName, session.token, cookieOptions(session.expiresAt));
  res.json({ admin: session.admin, expiresAt: session.expiresAt });
}

export async function logout(req, res) {
  await authService.logout(req.sessionToken);
  res.clearCookie(sessionCookieName, cookieOptions());
  res.status(204).end();
}

export function me(req, res) {
  res.json({ admin: req.admin });
}
