import { today } from '../../services/clock.js';
import { HttpError } from '../../utils/http-error.js';
import { Validator, paginated, parsePagination } from '../../utils/validator.js';
import * as repo from './borrowers.repository.js';

function toDto(row) {
  return {
    id: row.id,
    fullName: row.full_name,
    phone: row.phone,
    email: row.email,
    notes: row.notes,
    totalBorrowings: row.total_borrowings,
    openBorrowings: row.open_borrowings,
    overdueBorrowings: row.overdue_borrowings,
    lastBorrowedOn: row.last_borrowed_on,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function list(query) {
  const v = new Validator(query);
  const search = v.string('search', { max: 100 }) || undefined;
  v.assert();
  const pagination = parsePagination(query);
  const { rows, total } = await repo.list({ today: today(), search, limit: pagination.pageSize, offset: pagination.offset });
  return paginated(rows.map(toDto), total, pagination);
}

export async function getById(id) {
  const row = await repo.findById(id, { today: today() });
  if (!row) throw HttpError.notFound('المستعير غير موجود');
  return toDto(row);
}

export async function update(id, body) {
  const v = new Validator(body);
  const changes = {
    fullName: v.has('fullName') ? v.string('fullName', { required: true, min: 3, max: 120 }) : undefined,
    phone: v.has('phone') ? v.phone('phone', { required: true }) : undefined,
    email: v.has('email') ? v.email('email', { required: true }) : undefined,
    notes: v.has('notes') ? (v.string('notes', { max: 2000, multiline: true }) ?? '') : undefined,
  };
  v.assert();

  await getById(id);
  if (changes.phone) {
    const owner = await repo.findByPhone(changes.phone);
    if (owner && owner.id !== id) {
      throw HttpError.validation({ phone: 'رقم الجوال مسجل لمستعير آخر' });
    }
  }
  await repo.update(id, changes);
  return getById(id);
}
