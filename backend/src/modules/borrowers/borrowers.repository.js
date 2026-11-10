import { query } from '../../database/pool.js';
import { SqlParams, whereClause } from '../../database/sql.js';
import { toContainsPattern, toLatinDigits } from '../../utils/text.js';

/** Borrower columns plus aggregate counters about their borrowing history. */
function borrowerSelect(p, { today }) {
  const t = p.add(today);
  return `
    SELECT bo.id, bo.full_name, bo.phone, bo.email, bo.notes, bo.created_at, bo.updated_at,
           agg.total_borrowings, agg.open_borrowings, agg.overdue_borrowings, agg.last_borrowed_on
      FROM borrowers bo
      CROSS JOIN LATERAL (
        SELECT count(*)::int AS total_borrowings,
               count(*) FILTER (WHERE br.state IN ('pending', 'active'))::int AS open_borrowings,
               count(*) FILTER (WHERE br.state = 'active' AND br.due_date < ${t}::date)::int AS overdue_borrowings,
               max(br.start_date) AS last_borrowed_on
          FROM borrowings br
         WHERE br.borrower_id = bo.id
      ) agg`;
}

export async function list({ today, search, limit, offset }) {
  const p = new SqlParams();
  const base = borrowerSelect(p, { today });
  const conditions = [];
  if (search) {
    const pattern = p.add(toContainsPattern(search));
    const parts = [`bo.full_name ILIKE ${pattern}`, `bo.email ILIKE ${pattern}`];
    const digits = toLatinDigits(search).replace(/\D/g, '').replace(/^0+/, '');
    if (digits.length >= 3) parts.push(`bo.phone LIKE ${p.add(toContainsPattern(digits))}`);
    conditions.push(`(${parts.join(' OR ')})`);
  }
  const filtered = `${base} ${whereClause(conditions)}`;
  const countParams = [...p.values];
  const pageSql = `${filtered} ORDER BY agg.last_borrowed_on DESC NULLS LAST, bo.id DESC
                   LIMIT ${p.add(limit)} OFFSET ${p.add(offset)}`;

  const [{ rows }, countResult] = await Promise.all([
    query(pageSql, p.values),
    query(`SELECT count(*)::int AS total FROM (${filtered}) counted`, countParams),
  ]);
  return { rows, total: countResult.rows[0].total };
}

export async function findById(id, { today }) {
  const p = new SqlParams();
  const base = borrowerSelect(p, { today });
  const { rows } = await query(`${base} WHERE bo.id = ${p.add(id)}`, p.values);
  return rows[0] ?? null;
}

export async function exists(id, db) {
  const { rows } = await query('SELECT id FROM borrowers WHERE id = $1', [id], db);
  return rows.length > 0;
}

export async function findByPhone(phone, db) {
  const { rows } = await query('SELECT id FROM borrowers WHERE phone = $1', [phone], db);
  return rows[0] ?? null;
}

/**
 * Creates the borrower or, when the mobile number already exists, refreshes
 * their name and e-mail with the most recent details. Returns the borrower id.
 */
export async function upsertByPhone(db, { fullName, phone, email }) {
  const { rows } = await query(
    `INSERT INTO borrowers (full_name, phone, email)
     VALUES ($1, $2, $3)
     ON CONFLICT ON CONSTRAINT borrowers_phone_unique
     DO UPDATE SET full_name = EXCLUDED.full_name, email = EXCLUDED.email
     RETURNING id`,
    [fullName, phone, email],
    db,
  );
  return rows[0].id;
}

const UPDATABLE_COLUMNS = { fullName: 'full_name', phone: 'phone', email: 'email', notes: 'notes' };

export async function update(id, changes) {
  const p = new SqlParams([id]);
  const sets = Object.entries(changes)
    .filter(([key, value]) => key in UPDATABLE_COLUMNS && value !== undefined)
    .map(([key, value]) => `${UPDATABLE_COLUMNS[key]} = ${p.add(value)}`);
  if (sets.length === 0) return;
  await query(`UPDATE borrowers SET ${sets.join(', ')} WHERE id = $1`, p.values);
}
