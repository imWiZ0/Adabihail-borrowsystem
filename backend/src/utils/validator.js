/**
 * Small declarative input validator. Each method reads one field from the
 * input object, sanitises it and records an Arabic error message on failure.
 * Call `assert()` at the end to throw a single 422 with every field error.
 *
 *   const v = new Validator(req.body);
 *   const title = v.string('title', { required: true, max: 200 });
 *   v.assert();
 */
import { HttpError } from './http-error.js';
import { cleanText, toLatinDigits } from './text.js';
import { isIsoDate } from './dates.js';
import { normalizeEmail, normalizePhone } from './contact.js';

const REQUIRED = 'هذا الحقل مطلوب';

function isMissing(value) {
  return value === undefined || value === null || (typeof value === 'string' && value.trim() === '');
}

export class Validator {
  constructor(input) {
    this.input = input && typeof input === 'object' ? input : {};
    this.errors = {};
  }

  has(field) {
    return Object.prototype.hasOwnProperty.call(this.input, field);
  }

  fail(field, message) {
    if (!this.errors[field]) this.errors[field] = message;
    return undefined;
  }

  /** Returns undefined for absent optional fields, null for explicitly-empty ones. */
  #read(field, required) {
    const value = this.input[field];
    if (isMissing(value)) {
      if (required) return { done: true, value: this.fail(field, REQUIRED) };
      return { done: true, value: value === undefined ? undefined : null };
    }
    return { done: false, value };
  }

  string(field, { required = false, min = 0, max = 255, multiline = false } = {}) {
    const read = this.#read(field, required);
    if (read.done) return read.value;
    if (typeof read.value !== 'string' && typeof read.value !== 'number') {
      return this.fail(field, 'قيمة غير صالحة');
    }
    const text = cleanText(read.value, { multiline });
    if (required && text.length === 0) return this.fail(field, REQUIRED);
    if (text.length < min) return this.fail(field, `يجب ألا يقل عن ${min} أحرف`);
    if (text.length > max) return this.fail(field, `يجب ألا يتجاوز ${max} حرفًا`);
    return text;
  }

  integer(field, { required = false, min = -2_147_483_648, max = 2_147_483_647 } = {}) {
    const read = this.#read(field, required);
    if (read.done) return read.value;
    const text = toLatinDigits(String(read.value)).trim();
    if (!/^-?\d+$/.test(text)) return this.fail(field, 'يجب إدخال رقم صحيح');
    const number = Number.parseInt(text, 10);
    if (number < min || number > max) return this.fail(field, `يجب أن تكون القيمة بين ${min} و${max}`);
    return number;
  }

  id(field, { required = false } = {}) {
    return this.integer(field, { required, min: 1 });
  }

  date(field, { required = false } = {}) {
    const read = this.#read(field, required);
    if (read.done) return read.value;
    const text = toLatinDigits(String(read.value)).trim();
    if (!isIsoDate(text)) return this.fail(field, 'تاريخ غير صالح');
    return text;
  }

  email(field, { required = false } = {}) {
    const read = this.#read(field, required);
    if (read.done) return read.value;
    const email = normalizeEmail(String(read.value));
    if (!email) return this.fail(field, 'البريد الإلكتروني غير صالح');
    return email;
  }

  phone(field, { required = false } = {}) {
    const read = this.#read(field, required);
    if (read.done) return read.value;
    const phone = normalizePhone(String(read.value));
    if (!phone) return this.fail(field, 'رقم الجوال غير صالح (مثال: 05XXXXXXXX)');
    return phone;
  }

  oneOf(field, allowed, { required = false } = {}) {
    const read = this.#read(field, required);
    if (read.done) return read.value;
    const value = String(read.value).trim();
    if (!allowed.includes(value)) return this.fail(field, 'قيمة غير مسموح بها');
    return value;
  }

  boolean(field, { required = false } = {}) {
    const read = this.#read(field, required);
    if (read.done) return read.value;
    const value = read.value;
    if (value === true || value === 'true' || value === '1' || value === 1) return true;
    if (value === false || value === 'false' || value === '0' || value === 0) return false;
    return this.fail(field, 'قيمة غير صالحة');
  }

  get valid() {
    return Object.keys(this.errors).length === 0;
  }

  assert() {
    if (!this.valid) throw HttpError.validation(this.errors);
  }
}

/** Parses page / pageSize query parameters with safe bounds. */
export function parsePagination(query, { defaultSize = 20, maxSize = 100 } = {}) {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const requested = Number.parseInt(query.pageSize, 10) || defaultSize;
  const pageSize = Math.min(Math.max(1, requested), maxSize);
  return { page, pageSize, offset: (page - 1) * pageSize };
}

export function paginated(items, total, { page, pageSize }) {
  return {
    items,
    pagination: { page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) },
  };
}

/** Validates a numeric route parameter such as :id. */
export function parseIdParam(value) {
  const id = Number.parseInt(value, 10);
  if (!Number.isInteger(id) || id < 1 || String(id) !== String(value)) {
    throw HttpError.notFound();
  }
  return id;
}
