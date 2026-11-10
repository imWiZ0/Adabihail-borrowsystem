import { randomInt } from 'node:crypto';
import { query } from '../../database/pool.js';
import { SqlParams, whereClause } from '../../database/sql.js';
import { toContainsPattern, toLatinDigits } from '../../utils/text.js';
import { OCCUPYING_STATES_SQL, effectiveEndSql } from './occupancy.js';

const SORTS = {
  newest: 'br.created_at DESC, br.id DESC',
  oldest: 'br.created_at ASC, br.id ASC',
  due_asc: 'br.due_date ASC, br.id ASC',
  due_desc: 'br.due_date DESC, br.id DESC',
  start_desc: 'br.start_date DESC, br.id DESC',
  start_asc: 'br.start_date ASC, br.id ASC',
};

/** Date columns that can be filtered on; created_at is converted to the library's calendar day. */
const DATE_FIELDS = {
  start_date: () => 'br.start_date',
  due_date: () => 'br.due_date',
  returned_on: () => 'br.returned_on',
  created_at: (p, timeZone) => `(br.created_at AT TIME ZONE ${p.add(timeZone)})::date`,
};

/**
 * SELECT with the derived columns every consumer needs:
 *   status          — borrowing_status() evaluated for the library's "today"
 *   days_remaining  — due_date - today (only meaningful while active)
 *   duration_days   — (returned_on or due_date) - start_date
 */
function borrowingSelect(p, { today, dueSoonDays }) {
  const t = p.add(today);
  const ds = p.add(dueSoonDays);
  return {
    statusSql: `borrowing_status(br.state, br.due_date, ${t}::date, ${ds}::int)`,
    sql: `
      SELECT br.id, br.reference, br.state, br.source,
             br.start_date, br.due_date, br.original_due_date, br.returned_on,
             br.extension_count, br.notes, br.cancellation_reason,
             br.approved_at, br.closed_at, br.created_at, br.updated_at,
             borrowing_status(br.state, br.due_date, ${t}::date, ${ds}::int) AS status,
             CASE WHEN br.state = 'active' THEN br.due_date - ${t}::date END AS days_remaining,
             COALESCE(br.returned_on, br.due_date) - br.start_date AS duration_days,
             bo.id AS borrower_id, bo.full_name AS borrower_name,
             bo.phone AS borrower_phone, bo.email AS borrower_email,
             b.id AS book_id, b.title AS book_title, b.author AS book_author,
             b.cover_key AS book_cover_key, b.is_archived AS book_is_archived,
             ap.full_name AS approved_by_name, cl.full_name AS closed_by_name
        FROM borrowings br
        JOIN borrowers bo ON bo.id = br.borrower_id
        JOIN books b ON b.id = br.book_id
        LEFT JOIN admins ap ON ap.id = br.approved_by
        LEFT JOIN admins cl ON cl.id = br.closed_by`,
  };
}

function searchCondition(p, search) {
  const pattern = p.add(toContainsPattern(search));
  const parts = [
    `bo.full_name ILIKE ${pattern}`,
    `bo.email ILIKE ${pattern}`,
    `br.reference ILIKE ${pattern}`,
    `b.title ILIKE ${pattern}`,
  ];
  // Phones are stored as +9665XXXXXXXX, so "0551234…" should match "+966551234…".
  const digits = toLatinDigits(search).replace(/\D/g, '').replace(/^0+/, '');
  if (digits.length >= 3) parts.push(`bo.phone LIKE ${p.add(toContainsPattern(digits))}`);
  return `(${parts.join(' OR ')})`;
}

export async function list(filters) {
  const p = new SqlParams();
  const { sql, statusSql } = borrowingSelect(p, filters);
  const conditions = [];

  if (filters.search) conditions.push(searchCondition(p, filters.search));
  if (filters.status === 'borrowed') conditions.push(`br.state = 'active'`);
  else if (filters.status === 'open') conditions.push(`br.state IN ${OCCUPYING_STATES_SQL}`);
  else if (filters.status) conditions.push(`${statusSql} = ${p.add(filters.status)}`);
  if (filters.bookId) conditions.push(`br.book_id = ${p.add(filters.bookId)}`);
  if (filters.borrowerId) conditions.push(`br.borrower_id = ${p.add(filters.borrowerId)}`);

  if (filters.from || filters.to) {
    const dateColumn = (DATE_FIELDS[filters.dateField] ?? DATE_FIELDS.start_date)(p, filters.timeZone);
    if (filters.from) conditions.push(`${dateColumn} >= ${p.add(filters.from)}::date`);
    if (filters.to) conditions.push(`${dateColumn} <= ${p.add(filters.to)}::date`);
  }

  const filtered = `${sql} ${whereClause(conditions)}`;
  const countParams = [...p.values];
  const pageSql = `${filtered} ORDER BY ${SORTS[filters.sort] ?? SORTS.newest}
                   LIMIT ${p.add(filters.limit)} OFFSET ${p.add(filters.offset)}`;

  const [{ rows }, countResult] = await Promise.all([
    query(pageSql, p.values),
    query(`SELECT count(*)::int AS total FROM (${filtered}) counted`, countParams),
  ]);
  return { rows, total: countResult.rows[0].total };
}

export async function findById(id, context, db) {
  const p = new SqlParams();
  const { sql } = borrowingSelect(p, context);
  const { rows } = await query(`${sql} WHERE br.id = ${p.add(id)}`, p.values, db);
  return rows[0] ?? null;
}

/** Locks a borrowing row for the rest of the transaction. */
export async function lockById(client, id) {
  const { rows } = await client.query(
    `SELECT id, state, book_id, borrower_id, start_date, due_date, returned_on
       FROM borrowings WHERE id = $1 FOR UPDATE`,
    [id],
  );
  return rows[0] ?? null;
}

/**
 * Highest number of copies of a book occupied on any single day in [from, to]
 * by other open borrowings. Occupancy can only rise on a borrowing's start date,
 * so checking `from` plus every start date inside the window is exact.
 */
export async function peakOccupancy(db, { bookId, from, to, today, excludeId = null }) {
  const end = effectiveEndSql('br', '$5');
  const { rows } = await query(
    `WITH relevant AS (
       SELECT br.start_date, ${end} AS end_date
         FROM borrowings br
        WHERE br.book_id = $1
          AND br.state IN ${OCCUPYING_STATES_SQL}
          AND br.id IS DISTINCT FROM $4::bigint
          AND br.start_date <= $3::date
          AND ${end} >= $2::date
     ),
     candidate_days AS (
       SELECT $2::date AS day
       UNION
       SELECT start_date FROM relevant WHERE start_date > $2::date
     )
     SELECT COALESCE(max(occupied), 0)::int AS peak
       FROM (
         SELECT d.day, count(r.start_date) AS occupied
           FROM candidate_days d
           JOIN relevant r ON r.start_date <= d.day AND r.end_date >= d.day
          GROUP BY d.day
       ) per_day`,
    [bookId, from, to, excludeId, today],
    db,
  );
  return rows[0].peak;
}

export async function findOpenForBorrowerAndBook(db, { borrowerId, bookId, excludeId = null }) {
  const { rows } = await query(
    `SELECT id, reference FROM borrowings
      WHERE borrower_id = $1 AND book_id = $2
        AND state IN ${OCCUPYING_STATES_SQL}
        AND id IS DISTINCT FROM $3::bigint
      LIMIT 1`,
    [borrowerId, bookId, excludeId],
    db,
  );
  return rows[0] ?? null;
}

const REFERENCE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function generateReference() {
  let code = '';
  for (let i = 0; i < 6; i += 1) code += REFERENCE_ALPHABET[randomInt(REFERENCE_ALPHABET.length)];
  return `BR-${code}`;
}

export async function insert(db, data) {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const { rows } = await query(
      `INSERT INTO borrowings
         (reference, borrower_id, book_id, state, source, start_date, due_date, original_due_date,
          notes, approved_at, approved_by)
       VALUES ($1, $2, $3, $4::varchar, $5, $6, $7, $7, $8,
               CASE WHEN $4::varchar = 'active' THEN now() END,
               CASE WHEN $4::varchar = 'active' THEN $9::bigint END)
       ON CONFLICT ON CONSTRAINT borrowings_reference_unique DO NOTHING
       RETURNING id`,
      [
        generateReference(),
        data.borrowerId,
        data.bookId,
        data.state,
        data.source,
        data.startDate,
        data.dueDate,
        data.notes ?? '',
        data.adminId ?? null,
      ],
      db,
    );
    if (rows[0]) return rows[0].id;
  }
  throw new Error('Could not generate a unique borrowing reference');
}

const UPDATABLE_COLUMNS = {
  state: 'state',
  startDate: 'start_date',
  dueDate: 'due_date',
  returnedOn: 'returned_on',
  notes: 'notes',
  cancellationReason: 'cancellation_reason',
  approvedBy: 'approved_by',
  closedBy: 'closed_by',
};

/**
 * Updates the given fields. Pass `stamp` to set approved_at / closed_at to now(),
 * and `incrementExtension` to bump extension_count.
 */
export async function update(db, id, changes, { stamp, incrementExtension = false } = {}) {
  const p = new SqlParams([id]);
  const sets = Object.entries(changes)
    .filter(([key, value]) => key in UPDATABLE_COLUMNS && value !== undefined)
    .map(([key, value]) => `${UPDATABLE_COLUMNS[key]} = ${p.add(value)}`);
  if (stamp === 'approved') sets.push('approved_at = now()');
  if (stamp === 'closed') sets.push('closed_at = now()');
  if (incrementExtension) sets.push('extension_count = extension_count + 1');
  if (sets.length === 0) return;
  await query(`UPDATE borrowings SET ${sets.join(', ')} WHERE id = $1`, p.values, db);
}

export async function stats({ today, dueSoonDays }) {
  const end = effectiveEndSql('br', '$1');
  const { rows } = await query(
    `WITH book_availability AS (
       SELECT b.id, b.total_copies,
              (SELECT count(*) FROM borrowings br
                WHERE br.book_id = b.id
                  AND br.state IN ${OCCUPYING_STATES_SQL}
                  AND br.start_date <= $1::date
                  AND ${end} >= $1::date) AS occupied
         FROM books b
        WHERE NOT b.is_archived
     ),
     borrowing_counts AS (
       SELECT count(*)::int AS total,
              count(*) FILTER (WHERE state = 'pending')::int   AS pending,
              count(*) FILTER (WHERE state = 'active')::int    AS active,
              count(*) FILTER (WHERE state = 'returned')::int  AS returned,
              count(*) FILTER (WHERE state = 'cancelled')::int AS cancelled,
              count(*) FILTER (WHERE state = 'rejected')::int  AS rejected,
              count(*) FILTER (WHERE borrowing_status(state, due_date, $1::date, $2::int) = 'overdue')::int  AS overdue,
              count(*) FILTER (WHERE borrowing_status(state, due_date, $1::date, $2::int) = 'due_soon')::int AS due_soon,
              count(*) FILTER (WHERE state = 'active' AND start_date <= $1::date)::int AS copies_out
         FROM borrowings
     )
     SELECT (SELECT count(*)::int FROM book_availability) AS total_books,
            (SELECT COALESCE(sum(total_copies), 0)::int FROM book_availability) AS total_copies,
            (SELECT count(*)::int FROM book_availability WHERE total_copies > occupied) AS available_books,
            (SELECT count(*)::int FROM book_availability WHERE total_copies <= occupied) AS unavailable_books,
            (SELECT COALESCE(sum(GREATEST(total_copies - occupied, 0)), 0)::int FROM book_availability) AS available_copies,
            (SELECT count(*)::int FROM books WHERE is_archived) AS archived_books,
            (SELECT count(*)::int FROM borrowers) AS total_borrowers,
            bc.*
       FROM borrowing_counts bc`,
    [today, dueSoonDays],
  );
  return rows[0];
}
