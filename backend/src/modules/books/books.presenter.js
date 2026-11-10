/** Maps book rows to API responses (public and admin variants). */

/** Public URL for a stored cover; images are streamed by the backend, never by MinIO directly. */
export function coverUrl(coverKey) {
  return coverKey ? `/media/${coverKey}` : null;
}

export function toPublicBookDto(row) {
  const availableCopies = row.available_copies;
  return {
    id: row.id,
    title: row.title,
    author: row.author,
    description: row.description,
    category: row.category_id ? { id: row.category_id, name: row.category_name } : null,
    isbn: row.isbn,
    publisher: row.publisher,
    publicationYear: row.publication_year,
    totalCopies: row.total_copies,
    availableCopies,
    isAvailable: availableCopies > 0,
    nextAvailableDate: availableCopies > 0 ? null : row.next_free_date,
    coverUrl: coverUrl(row.cover_key),
  };
}

export function toAdminBookDto(row) {
  return {
    ...toPublicBookDto(row),
    isArchived: row.is_archived,
    archivedAt: row.archived_at,
    totalBorrowings: row.total_borrowings,
    openBorrowings: row.open_borrowings,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}
