/**
 * Shared SQL building blocks describing when a borrowing "occupies" a copy.
 *
 * A pending or active borrowing occupies one copy from its start date to its
 * effective end date. For an active borrowing that is overdue the copy is still
 * out, so its effective end is extended to today until it is returned.
 */
export const OCCUPYING_STATES_SQL = `('pending', 'active')`;

/** SQL expression for the last day a borrowing (alias `a`) keeps a copy. */
export function effectiveEndSql(alias, todayPlaceholder) {
  return `(CASE WHEN ${alias}.state = 'active'
               THEN GREATEST(${alias}.due_date, ${todayPlaceholder}::date)
               ELSE ${alias}.due_date END)`;
}
