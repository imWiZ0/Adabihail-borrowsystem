/**
 * Borrowing workflows.
 *
 * Every operation that can change how many copies of a book are committed runs
 * in a transaction that first locks the book row (SELECT … FOR UPDATE). Two
 * visitors requesting the last copy at the same moment are therefore processed
 * one after the other, and the second one sees the first one's booking.
 */
import { config } from '../../config/index.js';
import { withTransaction } from '../../database/pool.js';
import { today } from '../../services/clock.js';
import { addDays } from '../../utils/dates.js';
import { HttpError } from '../../utils/http-error.js';
import { paginated } from '../../utils/validator.js';
import * as booksRepo from '../books/books.repository.js';
import * as borrowersRepo from '../borrowers/borrowers.repository.js';
import { STATUS_LABELS } from './borrowing-labels.js';
import { checkAdminPeriod, checkPublicRequestDates, checkReturnDate } from './borrowing-rules.js';
import { toBorrowingDto } from './borrowings.presenter.js';
import * as repo from './borrowings.repository.js';
import * as validation from './borrowings.validation.js';

function context() {
  return { today: today(), dueSoonDays: config.borrowing.dueSoonDays, timeZone: config.timeZone };
}

function assertNoErrors(errors) {
  if (Object.keys(errors).length > 0) throw HttpError.validation(errors);
}

async function loadDto(id, db) {
  const row = await repo.findById(id, context(), db);
  if (!row) throw HttpError.notFound('سجل الإعارة غير موجود');
  return toBorrowingDto(row);
}

/** Locks the book and verifies a copy is free for every day of the period. */
async function reserveCopy(client, { bookId, startDate, dueDate, excludeId = null }) {
  const book = await booksRepo.lockById(client, bookId);
  if (!book) throw HttpError.validation({ bookId: 'الكتاب المحدد غير موجود' });
  if (book.is_archived) {
    throw HttpError.conflict('هذا الكتاب لم يعد متاحًا للاستعارة', 'BOOK_UNAVAILABLE');
  }
  const peak = await repo.peakOccupancy(client, {
    bookId,
    from: startDate,
    to: dueDate,
    today: today(),
    excludeId,
  });
  if (peak >= book.total_copies) {
    throw HttpError.conflict(
      'الكتاب غير متاح في الفترة المحددة، يرجى اختيار تواريخ أخرى',
      'BOOK_UNAVAILABLE',
    );
  }
  return book;
}

async function assertNoOpenDuplicate(client, { borrowerId, bookId, excludeId = null, message }) {
  const existing = await repo.findOpenForBorrowerAndBook(client, { borrowerId, bookId, excludeId });
  if (existing) {
    throw HttpError.conflict(`${message} (${existing.reference})`, 'DUPLICATE_BORROWING');
  }
}

/** Locks a borrowing and checks that it is in one of the allowed states. */
async function lockInState(client, id, allowedStates, actionLabel) {
  const borrowing = await repo.lockById(client, id);
  if (!borrowing) throw HttpError.notFound('سجل الإعارة غير موجود');
  if (!allowedStates.includes(borrowing.state)) {
    throw HttpError.conflict(
      `لا يمكن ${actionLabel} لسجل حالته «${STATUS_LABELS[borrowing.state]}»`,
      'INVALID_STATE',
    );
  }
  return borrowing;
}

// ---------------------------------------------------------------------------
// Public website
// ---------------------------------------------------------------------------

export async function createPublicRequest(body) {
  const input = validation.parsePublicRequest(body, (period) =>
    checkPublicRequestDates({
      ...period,
      today: today(),
      maxBorrowDays: config.borrowing.maxBorrowDays,
      maxAdvanceDays: config.borrowing.maxAdvanceDays,
    }),
  );

  const id = await withTransaction(async (client) => {
    await reserveCopy(client, input);
    const borrowerId = await borrowersRepo.upsertByPhone(client, input);
    await assertNoOpenDuplicate(client, {
      borrowerId,
      bookId: input.bookId,
      message: 'لديك طلب أو إعارة قائمة لهذا الكتاب بالفعل',
    });
    return repo.insert(client, { ...input, borrowerId, state: 'pending', source: 'public' });
  });

  // Visitors only get a confirmation summary, never internal fields.
  const dto = await loadDto(id);
  return {
    reference: dto.reference,
    status: dto.status,
    statusLabel: dto.statusLabel,
    startDate: dto.startDate,
    dueDate: dto.dueDate,
    durationLabel: dto.durationLabel,
    borrowerName: dto.borrower.fullName,
    book: { id: dto.book.id, title: dto.book.title, author: dto.book.author },
  };
}

/** Date limits the request form needs (today is the library's, not the browser's). */
export function publicRules() {
  return {
    today: today(),
    maxBorrowDays: config.borrowing.maxBorrowDays,
    maxAdvanceDays: config.borrowing.maxAdvanceDays,
  };
}

/** Whether a copy is free for the whole period — used by the request form. */
export async function checkAvailability(bookId, query) {
  const input = validation.parseAvailabilityQuery(query);
  const book = await booksRepo.findById(bookId, today());
  if (!book || book.is_archived) throw HttpError.notFound('الكتاب غير موجود');
  if (input.dueDate <= input.startDate) return { available: false };

  const peak = await repo.peakOccupancy(undefined, {
    bookId,
    from: input.startDate,
    to: input.dueDate,
    today: today(),
  });
  return { available: peak < book.total_copies, freeCopies: Math.max(book.total_copies - peak, 0) };
}

// ---------------------------------------------------------------------------
// Administration
// ---------------------------------------------------------------------------

export async function list(query) {
  const filters = validation.parseListQuery(query);
  const { rows, total } = await repo.list({ ...context(), ...filters, limit: filters.pageSize });
  return paginated(rows.map(toBorrowingDto), total, filters);
}

export function getById(id) {
  return loadDto(id);
}

export async function createByAdmin(body, adminId) {
  const input = validation.parseAdminCreate(body, checkAdminPeriod);

  const id = await withTransaction(async (client) => {
    await reserveCopy(client, input);
    let { borrowerId } = input;
    if (borrowerId) {
      if (!(await borrowersRepo.exists(borrowerId, client))) {
        throw HttpError.validation({ borrowerId: 'المستعير المحدد غير موجود' });
      }
    } else {
      borrowerId = await borrowersRepo.upsertByPhone(client, input);
    }
    await assertNoOpenDuplicate(client, {
      borrowerId,
      bookId: input.bookId,
      message: 'لدى هذا المستعير طلب أو إعارة قائمة لهذا الكتاب',
    });
    return repo.insert(client, { ...input, borrowerId, source: 'admin', adminId });
  });
  return loadDto(id);
}

export async function update(id, body) {
  const input = validation.parseUpdate(body);

  await withTransaction(async (client) => {
    const current = await repo.lockById(client, id);
    if (!current) throw HttpError.notFound('سجل الإعارة غير موجود');

    const isOpen = current.state === 'pending' || current.state === 'active';
    const changesDates = input.startDate !== undefined || input.dueDate !== undefined;
    if (!isOpen && current.state !== 'returned' && (changesDates || input.returnedOn !== undefined)) {
      throw HttpError.conflict('لا يمكن تعديل تواريخ طلب ملغى أو مرفوض', 'INVALID_STATE');
    }
    if (input.returnedOn !== undefined && current.state !== 'returned') {
      throw HttpError.validation({ returnedOn: 'تاريخ الإرجاع الفعلي يُحدد عند تسجيل الإرجاع' });
    }

    const startDate = input.startDate ?? current.start_date;
    const dueDate = input.dueDate ?? current.due_date;
    assertNoErrors(checkAdminPeriod({ startDate, dueDate }));
    if (current.state === 'returned') {
      assertNoErrors(checkReturnDate({ returnedOn: input.returnedOn ?? current.returned_on, startDate, today: today() }));
    }
    if (isOpen && changesDates) {
      await reserveCopy(client, { bookId: current.book_id, startDate, dueDate, excludeId: id });
    }

    await repo.update(client, id, {
      startDate: input.startDate,
      dueDate: input.dueDate,
      returnedOn: input.returnedOn,
      notes: input.notes,
    });
  });
  return loadDto(id);
}

export async function approve(id, adminId) {
  await withTransaction(async (client) => {
    const current = await lockInState(client, id, ['pending'], 'اعتماد طلب');
    if (current.due_date < today()) {
      throw HttpError.conflict('انتهت فترة هذا الطلب، يرجى تعديل التواريخ قبل الاعتماد', 'PERIOD_EXPIRED');
    }
    await reserveCopy(client, {
      bookId: current.book_id,
      startDate: current.start_date,
      dueDate: current.due_date,
      excludeId: id,
    });
    await repo.update(client, id, { state: 'active', approvedBy: adminId }, { stamp: 'approved' });
  });
  return loadDto(id);
}

export async function reject(id, adminId, body) {
  const { reason } = validation.parseReason(body);
  await withTransaction(async (client) => {
    await lockInState(client, id, ['pending'], 'رفض طلب');
    await repo.update(client, id, { state: 'rejected', closedBy: adminId, cancellationReason: reason }, { stamp: 'closed' });
  });
  return loadDto(id);
}

export async function cancel(id, adminId, body) {
  const { reason } = validation.parseReason(body);
  await withTransaction(async (client) => {
    await lockInState(client, id, ['pending', 'active'], 'إلغاء');
    await repo.update(client, id, { state: 'cancelled', closedBy: adminId, cancellationReason: reason }, { stamp: 'closed' });
  });
  return loadDto(id);
}

export async function markReturned(id, adminId, body) {
  const input = validation.parseReturn(body);
  await withTransaction(async (client) => {
    const current = await lockInState(client, id, ['active'], 'تسجيل إرجاع');
    const returnedOn = input.returnedOn ?? today();
    assertNoErrors(checkReturnDate({ returnedOn, startDate: current.start_date, today: today() }));
    await repo.update(client, id, { state: 'returned', returnedOn, closedBy: adminId }, { stamp: 'closed' });
  });
  return loadDto(id);
}

export async function extend(id, body) {
  const input = validation.parseExtend(body);
  await withTransaction(async (client) => {
    const current = await lockInState(client, id, ['active'], 'تمديد');
    const dueDate = input.dueDate ?? addDays(current.due_date, input.days);
    if (dueDate <= current.due_date) {
      throw HttpError.validation({ dueDate: 'يجب أن يكون تاريخ الإرجاع الجديد بعد التاريخ الحالي' });
    }
    assertNoErrors(checkAdminPeriod({ startDate: current.start_date, dueDate }));
    await reserveCopy(client, { bookId: current.book_id, startDate: current.start_date, dueDate, excludeId: id });
    await repo.update(client, id, { dueDate }, { incrementExtension: true });
  });
  return loadDto(id);
}

export async function stats() {
  const ctx = context();
  const [counts, overdue, dueSoon, pending] = await Promise.all([
    repo.stats(ctx),
    repo.list({ ...ctx, status: 'overdue', sort: 'due_asc', limit: 8, offset: 0 }),
    repo.list({ ...ctx, status: 'due_soon', sort: 'due_asc', limit: 8, offset: 0 }),
    repo.list({ ...ctx, status: 'pending', sort: 'oldest', limit: 8, offset: 0 }),
  ]);
  return {
    today: ctx.today,
    dueSoonDays: ctx.dueSoonDays,
    books: {
      total: counts.total_books,
      totalCopies: counts.total_copies,
      available: counts.available_books,
      unavailable: counts.unavailable_books,
      availableCopies: counts.available_copies,
      borrowedCopies: counts.copies_out,
      archived: counts.archived_books,
    },
    borrowings: {
      total: counts.total,
      pending: counts.pending,
      active: counts.active,
      dueSoon: counts.due_soon,
      overdue: counts.overdue,
      returned: counts.returned,
      cancelled: counts.cancelled,
      rejected: counts.rejected,
    },
    borrowers: { total: counts.total_borrowers },
    lists: {
      overdue: { items: overdue.rows.map(toBorrowingDto), total: overdue.total },
      dueSoon: { items: dueSoon.rows.map(toBorrowingDto), total: dueSoon.total },
      pending: { items: pending.rows.map(toBorrowingDto), total: pending.total },
    },
  };
}
