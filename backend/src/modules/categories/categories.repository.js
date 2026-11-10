import { query } from '../../database/pool.js';

export async function listAll() {
  const { rows } = await query(
    `SELECT c.id, c.name, c.created_at,
            count(b.id) FILTER (WHERE NOT b.is_archived)::int AS book_count
       FROM categories c
       LEFT JOIN books b ON b.category_id = c.id
      GROUP BY c.id
      ORDER BY c.name`,
  );
  return rows;
}

export async function findById(id) {
  const { rows } = await query('SELECT id, name FROM categories WHERE id = $1', [id]);
  return rows[0] ?? null;
}

export async function findByName(name, excludeId = null) {
  const { rows } = await query(
    'SELECT id FROM categories WHERE lower(name) = lower($1) AND id IS DISTINCT FROM $2::bigint',
    [name, excludeId],
  );
  return rows[0] ?? null;
}

export async function create(name) {
  const { rows } = await query('INSERT INTO categories (name) VALUES ($1) RETURNING id, name', [name]);
  return rows[0];
}

export async function update(id, name) {
  const { rows } = await query('UPDATE categories SET name = $2 WHERE id = $1 RETURNING id, name', [id, name]);
  return rows[0] ?? null;
}

export async function remove(id) {
  const { rowCount } = await query('DELETE FROM categories WHERE id = $1', [id]);
  return rowCount > 0;
}
