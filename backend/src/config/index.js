/**
 * Centralised, validated configuration loaded from environment variables.
 * Every other module imports from here instead of reading process.env directly.
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function readString(name, fallback) {
  const value = process.env[name];
  if (value === undefined || value === '') {
    if (fallback === undefined) {
      throw new Error(`Missing required environment variable: ${name}`);
    }
    return fallback;
  }
  return value;
}

function readInt(name, fallback, { min = -Infinity, max = Infinity } = {}) {
  const raw = process.env[name];
  const value = raw === undefined || raw === '' ? fallback : Number.parseInt(raw, 10);
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new Error(`Environment variable ${name} must be an integer between ${min} and ${max}`);
  }
  return value;
}

function readBool(name, fallback) {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  return ['1', 'true', 'yes', 'on'].includes(raw.toLowerCase());
}

function readList(name) {
  return (process.env[name] || '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

function readTrustProxy() {
  const raw = process.env.TRUST_PROXY;
  if (!raw || raw === 'false') return false;
  if (raw === 'true') return true;
  const asNumber = Number.parseInt(raw, 10);
  return Number.isInteger(asNumber) ? asNumber : raw;
}

const env = readString('NODE_ENV', 'development');

export const config = Object.freeze({
  env,
  isProduction: env === 'production',
  isTest: env === 'test',
  port: readInt('PORT', 3000, { min: 1, max: 65535 }),
  timeZone: readString('APP_TIMEZONE', 'Asia/Riyadh'),
  trustProxy: readTrustProxy(),
  corsOrigins: readList('CORS_ORIGINS'),
  frontendDir: path.resolve(readString('FRONTEND_DIR', path.resolve(__dirname, '../../../frontend'))),

  database: {
    host: readString('POSTGRES_HOST', 'localhost'),
    port: readInt('POSTGRES_PORT', 5432, { min: 1, max: 65535 }),
    database: readString('POSTGRES_DB', 'book_borrowing'),
    user: readString('POSTGRES_USER', 'book_borrowing'),
    password: readString('POSTGRES_PASSWORD', ''),
    poolMax: readInt('POSTGRES_POOL_MAX', 10, { min: 1, max: 100 }),
    autoMigrate: readBool('AUTO_MIGRATE', true),
    seedDemoData: readBool('SEED_DEMO_DATA', false),
  },

  storage: {
    endPoint: readString('MINIO_ENDPOINT', 'localhost'),
    port: readInt('MINIO_PORT', 9000, { min: 1, max: 65535 }),
    useSSL: readBool('MINIO_USE_SSL', false),
    accessKey: readString('MINIO_ACCESS_KEY', ''),
    secretKey: readString('MINIO_SECRET_KEY', ''),
    bucket: readString('MINIO_BUCKET', 'book-covers'),
    region: readString('MINIO_REGION', 'us-east-1'),
    maxUploadBytes: readInt('MAX_UPLOAD_MB', 5, { min: 1, max: 20 }) * 1024 * 1024,
  },

  auth: {
    sessionCookieName: readString('SESSION_COOKIE_NAME', 'bbs_session'),
    sessionTtlHours: readInt('SESSION_TTL_HOURS', 12, { min: 1, max: 24 * 30 }),
    cookieSecure: readBool('COOKIE_SECURE', env === 'production'),
    bcryptRounds: readInt('BCRYPT_ROUNDS', 12, { min: 10, max: 15 }),
    initialAdmin: {
      email: process.env.ADMIN_EMAIL || '',
      password: process.env.ADMIN_PASSWORD || '',
      name: process.env.ADMIN_NAME || 'مدير النظام',
    },
  },

  borrowing: {
    dueSoonDays: readInt('DUE_SOON_DAYS', 3, { min: 0, max: 30 }),
    maxBorrowDays: readInt('MAX_BORROW_DAYS', 30, { min: 1, max: 365 }),
    maxAdvanceDays: readInt('MAX_ADVANCE_DAYS', 60, { min: 0, max: 365 }),
  },

  rateLimit: {
    windowMinutes: readInt('RATE_LIMIT_WINDOW_MINUTES', 15, { min: 1, max: 1440 }),
    apiMax: readInt('RATE_LIMIT_API_MAX', 600, { min: 10, max: 100000 }),
    loginMax: readInt('RATE_LIMIT_LOGIN_MAX', 10, { min: 1, max: 1000 }),
    borrowRequestMax: readInt('RATE_LIMIT_BORROW_MAX', 10, { min: 1, max: 1000 }),
  },
});
