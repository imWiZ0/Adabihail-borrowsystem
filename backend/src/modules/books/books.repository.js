import { query } from '../../database/pool.js';
import { SqlParams, whereClause } from '../../database/sql.js';
import { toContainsPattern } from '../../utils/text.js';
import { OCCUPYING_STATES_SQL, effectiveEndSql } from '../borrowings/occupancy.js';

const SORTS = {
  newest: 'created_at DESC, id DESC',
  title: 'title ASC, id ASC',
  author: 'author ASC, title ASC',
  available: 'available_copies DESC, title ASC',
};

/**
 * Base SELECT returning every book column plus live availability for `today`
 * and borrowing-history counters.
 */
function bookSelect(p, today) {
  const t = p.add(today);
  const end = effectiveEndSql('br', t);
  return `
    SELECT b.id, b.title, b.author, b.description, b.category_id, c.name AS category_name,
           b.isbn, b.publisher, b.publication_year, b.total_copies, b.cover_key,
           b.is_archived, b.archived_at, b.created_at, b.updated_at,
           occ.occupied,
           GREATEST(b.total_copies - occ.occupied, 0) AS available_copies,
           occ.next_free_date,
           hist.total_borrowings, hist.open_borrowings
      FROM books b
      LEFT JOIN categories c ON c.id = b.category_id
      CROSS JOIN LATERAL (
        SELECT count(*)::int AS occupied, min(${end}) + 1 AS next_free_date
          FROM borrowings br
         WHERE br.book_id = b.id
           AND br.state IN ${OCCUPYING_STATES_SQL}
           AND br.start_date <= ${t}::date
           AND ${end} >= ${t}::date
      ) occ
      CROSS JOIN LATERAL (
        SELECT count(*)::int AS total_borrowings,
               count(*) FILTER (WHERE h.state IN ${OCCUPYING_STATES_SQL})::int AS open_borrowings
          FROM borrowings h
         WHERE h.book_id = b.id
      ) hist`;
}

export async function list({ today, search, categoryId, availability, archived = 'active', sort = 'newest', limit, offset }) {
  const p = new SqlParams();
  const base = bookSelect(p, today);
  const conditions = [];

  if (archived === 'active') conditions.push('NOT b.is_archived');
  if (archived === 'archived') conditions.push('b.is_archived');
  if (categoryId) conditions.push(`b.category_id = ${p.add(categoryId)}`);
  if (search) {
    const pattern = p.add(toContainsPattern(search));
    conditions.push(
      `(b.title ILIKE ${pattern} OR b.author ILIKE ${pattern} OR b.isbn ILIKE ${pattern} OR b.publisher ILIKE ${pattern})`,
    );
  }

  const outer = [];
  if (availability === 'available') outer.push('available_copies > 0');
  if (availability === 'unavailable') outer.push('available_copies = 0');

  const filtered = `WITH book_rows AS (${base} ${whereClause(conditions)})
                    SELECT * FROM book_rows ${whereClause(outer)}`;
  const countParams = [...p.values];
  const pageSql = `${filtered} ORDER BY ${SORTS[sort] ?? SORTS.newest} LIMIT ${p.add(limit)} OFFSET ${p.add(offset)}`;

  const [{ rows }, countResult] = await Promise.all([
    query(pageSql, p.values),
    query(`SELECT count(*)::int AS total FROM (${filtered}) counted`, countParams),
  ]);
  return { rows, total: countResult.rows[0].total };
}

export async function findById(id, today) {
  const p = new SqlParams();
  const base = bookSelect(p, today);
  const { rows } = await query(`${base} WHERE b.id = ${p.add(id)}`, p.values);
  return rows[0] ?? null;
}

/** Locks the book row for the rest of the transaction (serialises bookings). */
export async function lockById(client, id) {
  const { rows } = await client.query(
    'SELECT id, title, total_copies, is_archived FROM books WHERE id = $1 FOR UPDATE',
    [id],
  );
  return rows[0] ?? null;
}

export async function insert(data) {
  const { rows } = await query(
    `INSERT INTO books (title, author, description, category_id, isbn, publisher, publication_year, total_copies)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     RETURNING id`,
    [
      data.title,
      data.author,
      data.description,
      data.categoryId,
      data.isbn,
      data.publisher,
      data.publicationYear,
      data.totalCopies,
    ],
  );
  return rows[0].id;
}

const UPDATABLE_COLUMNS = {
  title: 'title',
  author: 'author',
  description: 'description',
  categoryId: 'category_id',
  isbn: 'isbn',
  publisher: 'publisher',
  publicationYear: 'publication_year',
  totalCopies: 'total_copies',
};

export async function update(id, changes, db) {
  const p = new SqlParams([id]);
  const sets = Object.entries(changes)
    .filter(([key, value]) => key in UPDATABLE_COLUMNS && value !== undefined)
    .map(([key, value]) => `${UPDATABLE_COLUMNS[key]} = ${p.add(value)}`);
  if (sets.length === 0) return;
  await query(`UPDATE books SET ${sets.join(', ')} WHERE id = $1`, p.values, db);
}

export async function setCoverKey(id, coverKey) {
  const { rows } = await query(
    `UPDATE books b SET cover_key = $2
       FROM (SELECT id, cover_key AS previous_key FROM books WHERE id = $1 FOR UPDATE) old
      WHERE b.id = old.id
      RETURNING old.previous_key`,
    [id, coverKey],
  );
  return rows[0] ?? null;
}

export async function setArchived(id, archived, db) {
  await query(
    `UPDATE books SET is_archived = $2, archived_at = CASE WHEN $2 THEN now() ELSE NULL END WHERE id = $1`,
    [id, archived],
    db,
  );
}

export async function deleteById(id, db) {
  await query('DELETE FROM books WHERE id = $1', [id], db);
}

export async function countBorrowings(id, db) {
  const { rows } = await query(
    `SELECT count(*)::int AS total,
            count(*) FILTER (WHERE state IN ${OCCUPYING_STATES_SQL})::int AS open
       FROM borrowings WHERE book_id = $1`,
    [id],
    db,
  );
  return rows[0];
}

/** Lightweight list used to populate book pickers. */
export async function listOptions({ includeArchived = false } = {}) {
  const { rows } = await query(
    `SELECT id, title, author, is_archived FROM books
      ${includeArchived ? '' : 'WHERE NOT is_archived'}
      ORDER BY title`,
  );
  return rows;
}
