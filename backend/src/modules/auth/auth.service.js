import { createHash, randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { config } from '../../config/index.js';
import { HttpError } from '../../utils/http-error.js';
import { logger } from '../../utils/logger.js';
import * as repo from './auth.repository.js';

const INVALID_CREDENTIALS = 'البريد الإلكتروني أو كلمة المرور غير صحيحة';
const MIN_PASSWORD_LENGTH = 10;

// Compared against when the e-mail does not exist so response timing does not
// reveal which admin accounts exist.
let dummyHash;
function getDummyHash() {
  dummyHash ??= bcrypt.hashSync(randomBytes(16).toString('hex'), config.auth.bcryptRounds);
  return dummyHash;
}

export function hashToken(token) {
  return createHash('sha256').update(token).digest('hex');
}

export function hashPassword(password) {
  return bcrypt.hash(password, config.auth.bcryptRounds);
}

function toPublicAdmin(admin) {
  return { id: admin.id, fullName: admin.full_name, email: admin.email };
}

export async function login({ email, password, ipAddress, userAgent }) {
  const admin = await repo.findAdminByEmail(email);
  const passwordMatches = await bcrypt.compare(password, admin?.password_hash ?? getDummyHash());

  if (!admin || !admin.is_active || !passwordMatches) {
    throw new HttpError(401, 'INVALID_CREDENTIALS', INVALID_CREDENTIALS);
  }

  const token = randomBytes(32).toString('base64url');
  const expiresAt = new Date(Date.now() + config.auth.sessionTtlHours * 3_600_000);
  await repo.createSession({
    tokenHash: hashToken(token),
    adminId: admin.id,
    ipAddress: ipAddress?.slice(0, 64) ?? null,
    userAgent: userAgent?.slice(0, 255) ?? null,
    expiresAt,
  });
  await repo.touchLastLogin(admin.id);
  // Opportunistic housekeeping; failures here must not block the login.
  repo.deleteExpiredSessions().catch(() => {});

  return { token, expiresAt, admin: toPublicAdmin(admin) };
}

export async function logout(token) {
  if (token) await repo.deleteSession(hashToken(token));
}

export async function resolveSession(token) {
  if (!token || token.length > 128) return null;
  const admin = await repo.findAdminBySession(hashToken(token));
  return admin ? toPublicAdmin(admin) : null;
}

/**
 * Creates the first administrator from ADMIN_EMAIL / ADMIN_PASSWORD when the
 * admins table is empty. Never overwrites an existing account.
 */
export async function ensureInitialAdmin() {
  if ((await repo.countAdmins()) > 0) return false;

  const { email, password, name } = config.auth.initialAdmin;
  if (!email || !password) {
    logger.warn('No administrator exists. Set ADMIN_EMAIL and ADMIN_PASSWORD to create one.');
    return false;
  }
  if (password.length < MIN_PASSWORD_LENGTH) {
    throw new Error(`ADMIN_PASSWORD must be at least ${MIN_PASSWORD_LENGTH} characters long`);
  }

  await repo.createAdmin({ fullName: name, email: email.trim().toLowerCase(), passwordHash: await hashPassword(password) });
  logger.info('Created initial administrator account', { email });
  return true;
}

export function startSessionCleanup() {
  const timer = setInterval(() => {
    repo.deleteExpiredSessions().catch((error) => logger.warn('Session cleanup failed', { error: error.message }));
  }, 3_600_000);
  timer.unref();
}
