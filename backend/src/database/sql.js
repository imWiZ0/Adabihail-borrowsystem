/**
 * Tiny helper for building parameterised SQL with optional filters without
 * hand-numbering placeholders. Values are always sent as bind parameters —
 * user input is never concatenated into SQL text.
 *
 *   const p = new SqlParams();
 *   const where = [`b.title ILIKE ${p.add(pattern)}`];
 *   await query(`SELECT ... WHERE ${where.join(' AND ')}`, p.values);
 */
export class SqlParams {
  constructor(initial = []) {
    this.values = [...initial];
  }

  /** Adds a value and returns its placeholder, e.g. "$3". */
  add(value) {
    this.values.push(value);
    return `$${this.values.length}`;
  }
}

export function whereClause(conditions) {
  return conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
}
