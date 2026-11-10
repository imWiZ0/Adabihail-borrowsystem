import { withTransaction } from '../../database/pool.js';
import { today } from '../../services/clock.js';
import * as storage from '../../services/storage.service.js';
import { HttpError } from '../../utils/http-error.js';
import { Validator, paginated, parsePagination } from '../../utils/validator.js';
import { peakOccupancy } from '../borrowings/borrowings.repository.js';
import * as categories from '../categories/categories.service.js';
import { toAdminBookDto, toPublicBookDto } from './books.presenter.js';
import * as repo from './books.repository.js';

const FAR_FUTURE = '9999-12-31';

function parseListQuery(query, { admin }) {
  const v = new Validator(query);
  const filters = {
    search: v.string('search', { max: 100 }) || undefined,
    categoryId: v.id('categoryId') || undefined,
    availability: v.oneOf('availability', ['available', 'unavailable']) || undefined,
    sort: v.oneOf('sort', ['newest', 'title', 'author', 'available']) || 'newest',
    archived: admin ? v.oneOf('archived', ['active', 'archived', 'all']) || 'active' : 'active',
  };
  v.assert();
  return { ...filters, ...parsePagination(query, { defaultSize: admin ? 20 : 12, maxSize: 100 }) };
}

/** Validates create (all required) or update (only provided fields) payloads. */
function parseBookInput(body, { partial }) {
  const v = new Validator(body);
  const required = !partial;
  const read = (field, fn) => (partial && !v.has(field) ? undefined : fn());

  const data = {
    title: read('title', () => v.string('title', { required: true, min: 1, max: 200 })),
    author: read('author', () => v.string('author', { required: true, min: 2, max: 150 })),
    description: read('description', () => v.string('description', { max: 5000, multiline: true }) ?? ''),
    categoryId: read('categoryId', () => v.id('categoryId') ?? null),
    isbn: read('isbn', () => {
      const isbn = v.string('isbn', { max: 20 });
      if (isbn && !/^[0-9Xx-]{10,17}$/.test(isbn)) return v.fail('isbn', 'رقم ISBN غير صالح');
      return isbn || null;
    }),
    publisher: read('publisher', () => v.string('publisher', { max: 150 }) || null),
    publicationYear: read('publicationYear', () => v.integer('publicationYear', { min: 1, max: 2100 }) ?? null),
    totalCopies: read('totalCopies', () => v.integer('totalCopies', { required, min: 1, max: 1000 }) ?? 1),
    isArchived: partial ? read('isArchived', () => v.boolean('isArchived') ?? undefined) : undefined,
  };
  v.assert();
  return data;
}

async function loadAdminBook(id) {
  const row = await repo.findById(id, today());
  if (!row) throw HttpError.notFound('الكتاب غير موجود');
  return row;
}

// Public ----------------------------------------------------------------------

export async function listPublic(query) {
  const filters = parseListQuery(query, { admin: false });
  const { rows, total } = await repo.list({ ...filters, today: today(), limit: filters.pageSize });
  return paginated(rows.map(toPublicBookDto), total, filters);
}

export async function getPublic(id) {
  const row = await repo.findById(id, today());
  if (!row || row.is_archived) throw HttpError.notFound('الكتاب غير موجود');
  return toPublicBookDto(row);
}

export async function listOptions() {
  const rows = await repo.listOptions();
  return rows.map((row) => ({ id: row.id, title: row.title, author: row.author }));
}

// Admin -----------------------------------------------------------------------

export async function listAdmin(query) {
  const filters = parseListQuery(query, { admin: true });
  const { rows, total } = await repo.list({ ...filters, today: today(), limit: filters.pageSize });
  return paginated(rows.map(toAdminBookDto), total, filters);
}

export async function getAdmin(id) {
  return toAdminBookDto(await loadAdminBook(id));
}

export async function adminOptions() {
  const rows = await repo.listOptions({ includeArchived: true });
  return rows.map((row) => ({ id: row.id, title: row.title, author: row.author, isArchived: row.is_archived }));
}

export async function create(body) {
  const data = parseBookInput(body, { partial: false });
  await categories.assertExists(data.categoryId);
  const id = await repo.insert(data);
  return getAdmin(id);
}

export async function update(id, body) {
  const data = parseBookInput(body, { partial: true });
  if (data.categoryId) await categories.assertExists(data.categoryId);

  await withTransaction(async (client) => {
    const book = await repo.lockById(client, id);
    if (!book) throw HttpError.notFound('الكتاب غير موجود');

    if (data.totalCopies !== undefined && data.totalCopies < book.total_copies) {
      // Never drop below the copies already committed to current/future borrowings.
      const peak = await peakOccupancy(client, { bookId: id, from: today(), to: FAR_FUTURE, today: today() });
      if (data.totalCopies < peak) {
        throw HttpError.validation({
          totalCopies: `لا يمكن تقليل النسخ إلى أقل من ${peak} لوجود إعارات قائمة أو محجوزة`,
        });
      }
    }

    if (data.isArchived === true && !book.is_archived) {
      const { open } = await repo.countBorrowings(id, client);
      if (open > 0) throw HttpError.conflict('لا يمكن أرشفة كتاب لديه طلبات أو إعارات قائمة', 'BOOK_IN_USE');
      await repo.setArchived(id, true, client);
    } else if (data.isArchived === false && book.is_archived) {
      await repo.setArchived(id, false, client);
    }

    await repo.update(id, data, client);
  });
  return getAdmin(id);
}

/**
 * Deletes a book when it is safe:
 *  - open (pending/active) borrowings → refused
 *  - has past borrowings              → archived, so history is preserved
 *  - never borrowed                   → permanently deleted with its cover
 */
export async function remove(id) {
  const result = await withTransaction(async (client) => {
    const book = await repo.lockById(client, id);
    if (!book) throw HttpError.notFound('الكتاب غير موجود');

    const { total, open } = await repo.countBorrowings(id, client);
    if (open > 0) {
      throw HttpError.conflict('لا يمكن حذف كتاب لديه طلبات أو إعارات قائمة', 'BOOK_IN_USE');
    }
    if (total > 0) {
      await repo.setArchived(id, true, client);
      return { outcome: 'archived' };
    }
    const { rows } = await client.query('SELECT cover_key FROM books WHERE id = $1', [id]);
    await repo.deleteById(id, client);
    return { outcome: 'deleted', coverKey: rows[0]?.cover_key };
  });

  if (result.coverKey) await storage.deleteCover(result.coverKey);
  return { outcome: result.outcome };
}

export async function uploadCover(id, file) {
  if (!file) throw HttpError.validation({ cover: 'يرجى اختيار صورة الغلاف' });
  await loadAdminBook(id);

  const imageType = storage.detectImageType(file.buffer);
  if (!imageType) {
    throw HttpError.validation({ cover: 'الملف ليس صورة صالحة (المسموح: JPG أو PNG أو WebP)' });
  }

  const key = await storage.uploadCover(file.buffer, imageType);
  try {
    const previous = await repo.setCoverKey(id, key);
    if (!previous) throw HttpError.notFound('الكتاب غير موجود');
    await storage.deleteCover(previous.previous_key);
  } catch (error) {
    await storage.deleteCover(key);
    throw error;
  }
  return getAdmin(id);
}

export async function removeCover(id) {
  const previous = await repo.setCoverKey(id, null);
  if (!previous) throw HttpError.notFound('الكتاب غير موجود');
  await storage.deleteCover(previous.previous_key);
  return getAdmin(id);
}
