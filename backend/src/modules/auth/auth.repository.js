import { query } from '../../database/pool.js';

const ADMIN_COLUMNS = 'id, full_name, email, is_active, last_login_at, created_at';

export async function findAdminByEmail(email) {
  const { rows } = await query(
    `SELECT ${ADMIN_COLUMNS}, password_hash FROM admins WHERE lower(email) = lower($1)`,
    [email],
  );
  return rows[0] ?? null;
}

export async function countAdmins() {
  const { rows } = await query('SELECT count(*)::int AS count FROM admins');
  return rows[0].count;
}

export async function createAdmin({ fullName, email, passwordHash }) {
  const { rows } = await query(
    `INSERT INTO admins (full_name, email, password_hash)
     VALUES ($1, $2, $3)
     RETURNING ${ADMIN_COLUMNS}`,
    [fullName, email, passwordHash],
  );
  return rows[0];
}

export async function touchLastLogin(adminId) {
  await query('UPDATE admins SET last_login_at = now() WHERE id = $1', [adminId]);
}

export async function createSession({ tokenHash, adminId, ipAddress, userAgent, expiresAt }) {
  await query(
    `INSERT INTO admin_sessions (token_hash, admin_id, ip_address, user_agent, expires_at)
     VALUES ($1, $2, $3, $4, $5)`,
    [tokenHash, adminId, ipAddress, userAgent, expiresAt],
  );
}

/** Returns the active admin owning a non-expired session, or null. */
export async function findAdminBySession(tokenHash) {
  const { rows } = await query(
    `SELECT a.id, a.full_name, a.email, s.expires_at
       FROM admin_sessions s
       JOIN admins a ON a.id = s.admin_id
      WHERE s.token_hash = $1
        AND s.expires_at > now()
        AND a.is_active`,
    [tokenHash],
  );
  return rows[0] ?? null;
}

export async function deleteSession(tokenHash) {
  await query('DELETE FROM admin_sessions WHERE token_hash = $1', [tokenHash]);
}

export async function deleteExpiredSessions() {
  const { rowCount } = await query('DELETE FROM admin_sessions WHERE expires_at <= now()');
  return rowCount;
}
