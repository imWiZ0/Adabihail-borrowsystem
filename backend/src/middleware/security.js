/**
 * HTTP security middleware: security headers, CORS allow-list and an
 * Origin check that blocks cross-site state-changing requests (CSRF defence
 * in depth on top of SameSite=Strict cookies).
 */
import helmet from 'helmet';
import { config } from '../config/index.js';
import { HttpError } from '../utils/http-error.js';

export const securityHeaders = helmet({
  contentSecurityPolicy: {
    useDefaults: true,
    directives: {
      'default-src': ["'self'"],
      'script-src': ["'self'"],
      'style-src': ["'self'", 'https://fonts.googleapis.com'],
      'font-src': ["'self'", 'https://fonts.gstatic.com'],
      'img-src': ["'self'", 'data:', 'blob:'],
      'connect-src': ["'self'"],
      'form-action': ["'self'"],
      'frame-ancestors': ["'none'"],
      'object-src': ["'none'"],
      // Only force HTTPS sub-resources when the site is actually served over HTTPS.
      'upgrade-insecure-requests': config.auth.cookieSecure ? [] : null,
    },
  },
  // Plain HTTP is allowed for local Docker use; HSTS is enabled with secure cookies.
  strictTransportSecurity: config.auth.cookieSecure,
  crossOriginEmbedderPolicy: false,
});

const allowedOrigins = new Set(config.corsOrigins);

/**
 * The frontend is served from the same origin as the API, so CORS is closed
 * by default. Extra trusted origins can be allowed through CORS_ORIGINS.
 */
export function cors(req, res, next) {
  const origin = req.get('origin');
  if (origin && allowedOrigins.has(origin)) {
    res.set('Access-Control-Allow-Origin', origin);
    res.set('Access-Control-Allow-Credentials', 'true');
    res.set('Vary', 'Origin');
    if (req.method === 'OPTIONS') {
      res.set('Access-Control-Allow-Methods', 'GET,POST,PATCH,PUT,DELETE');
      res.set('Access-Control-Allow-Headers', 'Content-Type');
      res.set('Access-Control-Max-Age', '600');
      return res.status(204).end();
    }
  }
  next();
}

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/** Rejects state-changing requests whose Origin is neither this host nor allow-listed. */
export function sameOriginGuard(req, _res, next) {
  if (SAFE_METHODS.has(req.method)) return next();
  const origin = req.get('origin');
  if (!origin) return next(); // non-browser clients (curl, tests) send no Origin

  let originHost;
  try {
    originHost = new URL(origin).host;
  } catch {
    throw HttpError.forbidden('مصدر الطلب غير موثوق');
  }
  if (originHost === req.get('host') || allowedOrigins.has(origin)) return next();
  throw HttpError.forbidden('مصدر الطلب غير موثوق');
}
