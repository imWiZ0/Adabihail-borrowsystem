/**
 * Maps borrowing rows from the repository to the API's response shape and
 * adds the Arabic labels for status, remaining days and duration.
 */
import { coverUrl } from '../books/books.presenter.js';
import { STATUS_LABELS, durationLabel, remainingLabel } from './borrowing-labels.js';

export function toBorrowingDto(row) {
  return {
    id: row.id,
    reference: row.reference,
    state: row.state,
    status: row.status,
    statusLabel: STATUS_LABELS[row.status],
    source: row.source,
    startDate: row.start_date,
    dueDate: row.due_date,
    originalDueDate: row.original_due_date,
    returnedOn: row.returned_on,
    extensionCount: row.extension_count,
    durationDays: row.duration_days,
    durationLabel: durationLabel(row.duration_days),
    daysRemaining: row.days_remaining,
    remainingLabel: remainingLabel(row.status, row.days_remaining),
    notes: row.notes,
    cancellationReason: row.cancellation_reason,
    approvedAt: row.approved_at,
    approvedBy: row.approved_by_name ?? null,
    closedAt: row.closed_at,
    closedBy: row.closed_by_name ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    borrower: {
      id: row.borrower_id,
      fullName: row.borrower_name,
      phone: row.borrower_phone,
      email: row.borrower_email,
    },
    book: {
      id: row.book_id,
      title: row.book_title,
      author: row.book_author,
      coverUrl: coverUrl(row.book_cover_key),
      isArchived: row.book_is_archived,
    },
  };
}
