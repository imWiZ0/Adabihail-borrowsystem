import { HttpError } from '../../utils/http-error.js';
import { Validator } from '../../utils/validator.js';
import * as repo from './categories.repository.js';

function toDto(row) {
  return { id: row.id, name: row.name, bookCount: row.book_count ?? 0 };
}

function validateName(input) {
  const v = new Validator(input);
  const name = v.string('name', { required: true, min: 2, max: 80 });
  v.assert();
  return name;
}

async function assertUniqueName(name, excludeId) {
  if (await repo.findByName(name, excludeId)) {
    throw HttpError.validation({ name: 'يوجد تصنيف بنفس الاسم' });
  }
}

export async function list({ onlyNonEmpty = false } = {}) {
  const rows = await repo.listAll();
  return rows.filter((row) => !onlyNonEmpty || row.book_count > 0).map(toDto);
}

export async function create(input) {
  const name = validateName(input);
  await assertUniqueName(name, null);
  return toDto(await repo.create(name));
}

export async function update(id, input) {
  const name = validateName(input);
  await assertUniqueName(name, id);
  const updated = await repo.update(id, name);
  if (!updated) throw HttpError.notFound('التصنيف غير موجود');
  return toDto(updated);
}

/** Books in a deleted category simply become uncategorised (ON DELETE SET NULL). */
export async function remove(id) {
  if (!(await repo.remove(id))) throw HttpError.notFound('التصنيف غير موجود');
}

export async function assertExists(id) {
  if (id && !(await repo.findById(id))) {
    throw HttpError.validation({ categoryId: 'التصنيف غير موجود' });
  }
}
