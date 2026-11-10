/**
 * Session authentication middleware.
 *
 * - loadSession     : reads the HTTP-only cookie and attaches req.admin (or null)
 * - requireAdmin    : rejects API calls without a valid session (401)
 * - guardAdminPages : redirects unauthenticated visitors of /admin pages to login
 */
import { config } from '../config/index.js';
import { HttpError } from '../utils/http-error.js';
import { parseCookies } from '../utils/cookies.js';
import { resolveSession } from '../modules/auth/auth.service.js';

export async function loadSession(req, _res, next) {
  const token = parseCookies(req.headers.cookie)[config.auth.sessionCookieName];
  req.sessionToken = token ?? null;
  req.admin = token ? await resolveSession(token) : null;
  next();
}

export function requireAdmin(req, _res, next) {
  if (!req.admin) throw HttpError.unauthorized();
  next();
}

const PUBLIC_ADMIN_PATHS = new Set(['/login', '/login.html']);

/** Only HTML documents are guarded; CSS/JS/images remain static assets. */
export async function guardAdminPages(req, res, next) {
  const isDocument = req.path === '/' || req.path.endsWith('.html') || !req.path.includes('.');
  if (!isDocument || PUBLIC_ADMIN_PATHS.has(req.path)) return next();

  await loadSession(req, res, () => {});
  if (!req.admin) return res.redirect(302, '/admin/login');
  res.set('Cache-Control', 'no-store');
  next();
}
