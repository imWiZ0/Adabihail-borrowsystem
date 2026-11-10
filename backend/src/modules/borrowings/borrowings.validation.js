/** Input parsing for borrowing endpoints. Each function returns clean values or throws a 422. */
import { HttpError } from '../../utils/http-error.js';
import { Validator, parsePagination } from '../../utils/validator.js';
import { BORROWING_STATUSES } from './borrowing-labels.js';

const LIST_STATUSES = [...BORROWING_STATUSES, 'borrowed', 'open'];
const DATE_FIELDS = ['start_date', 'due_date', 'returned_on', 'created_at'];
const SORTS = ['newest', 'oldest', 'due_asc', 'due_desc', 'start_desc', 'start_asc'];

/** Adds period-rule errors (from borrowing-rules.js) so every problem is reported in one response. */
function applyPeriodRules(v, data, checkPeriod) {
  if (!checkPeriod || !data.startDate || !data.dueDate) return;
  for (const [field, message] of Object.entries(checkPeriod(data))) v.fail(field, message);
}

export function parsePublicRequest(body, checkPeriod) {
  // Honeypot: a hidden field real visitors never fill in.
  if (typeof body?.website === 'string' && body.website.trim() !== '') {
    throw HttpError.badRequest('تعذر إرسال الطلب');
  }
  const v = new Validator(body);
  const data = {
    fullName: v.string('fullName', { required: true, min: 3, max: 120 }),
    phone: v.phone('phone', { required: true }),
    email: v.email('email', { required: true }),
    bookId: v.id('bookId', { required: true }),
    startDate: v.date('startDate', { required: true }),
    dueDate: v.date('dueDate', { required: true }),
  };
  applyPeriodRules(v, data, checkPeriod);
  v.assert();
  return data;
}

export function parseAvailabilityQuery(query) {
  const v = new Validator(query);
  const data = {
    startDate: v.date('startDate', { required: true }),
    dueDate: v.date('dueDate', { required: true }),
  };
  v.assert();
  return data;
}

export function parseAdminCreate(body, checkPeriod) {
  const v = new Validator(body);
  const borrowerId = v.id('borrowerId');
  const data = {
    borrowerId,
    // Borrower details are required only when no existing borrower is selected.
    fullName: v.string('fullName', { required: !borrowerId, min: 3, max: 120 }),
    phone: v.phone('phone', { required: !borrowerId }),
    email: v.email('email', { required: !borrowerId }),
    bookId: v.id('bookId', { required: true }),
    startDate: v.date('startDate', { required: true }),
    dueDate: v.date('dueDate', { required: true }),
    state: v.oneOf('state', ['active', 'pending']) ?? 'active',
    notes: v.string('notes', { max: 2000, multiline: true }) ?? '',
  };
  applyPeriodRules(v, data, checkPeriod);
  v.assert();
  return data;
}

export function parseUpdate(body) {
  const v = new Validator(body);
  const data = {
    startDate: v.date('startDate') ?? undefined,
    dueDate: v.date('dueDate') ?? undefined,
    returnedOn: v.date('returnedOn') ?? undefined,
    notes: v.has('notes') ? (v.string('notes', { max: 2000, multiline: true }) ?? '') : undefined,
  };
  v.assert();
  return data;
}

export function parseExtend(body) {
  const v = new Validator(body);
  const dueDate = v.date('dueDate');
  const days = v.integer('days', { min: 1, max: 365 });
  if (!dueDate && !days) v.fail('dueDate', 'حدد تاريخ الإرجاع الجديد أو عدد أيام التمديد');
  v.assert();
  return { dueDate, days };
}

export function parseReturn(body) {
  const v = new Validator(body);
  const returnedOn = v.date('returnedOn');
  v.assert();
  return { returnedOn };
}

export function parseReason(body) {
  const v = new Validator(body);
  const reason = v.string('reason', { max: 500, multiline: true });
  v.assert();
  return { reason: reason || null };
}

export function parseListQuery(query) {
  const v = new Validator(query);
  const filters = {
    search: v.string('search', { max: 100 }) || undefined,
    status: v.oneOf('status', LIST_STATUSES) || undefined,
    bookId: v.id('bookId') || undefined,
    borrowerId: v.id('borrowerId') || undefined,
    dateField: v.oneOf('dateField', DATE_FIELDS) || 'start_date',
    from: v.date('from') || undefined,
    to: v.date('to') || undefined,
    sort: v.oneOf('sort', SORTS) || 'newest',
  };
  v.assert();
  return { ...filters, ...parsePagination(query) };
}
