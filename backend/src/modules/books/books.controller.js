import { parseIdParam } from '../../utils/validator.js';
import * as borrowings from '../borrowings/borrowings.service.js';
import * as service from './books.service.js';

// Public ----------------------------------------------------------------------

export async function listPublic(req, res) {
  res.json(await service.listPublic(req.query));
}

export async function publicOptions(_req, res) {
  res.json({ items: await service.listOptions() });
}

export async function getPublic(req, res) {
  res.json(await service.getPublic(parseIdParam(req.params.id)));
}

// Admin -----------------------------------------------------------------------

export async function listAdmin(req, res) {
  res.json(await service.listAdmin(req.query));
}

export async function adminOptions(_req, res) {
  res.json({ items: await service.adminOptions() });
}

export async function getAdmin(req, res) {
  res.json(await service.getAdmin(parseIdParam(req.params.id)));
}

export async function create(req, res) {
  res.status(201).json(await service.create(req.body));
}

export async function update(req, res) {
  res.json(await service.update(parseIdParam(req.params.id), req.body));
}

export async function remove(req, res) {
  res.json(await service.remove(parseIdParam(req.params.id)));
}

export async function uploadCover(req, res) {
  res.json(await service.uploadCover(parseIdParam(req.params.id), req.file));
}

export async function removeCover(req, res) {
  res.json(await service.removeCover(parseIdParam(req.params.id)));
}

/** Borrowing history of one book (reuses the borrowing list with a book filter). */
export async function history(req, res) {
  const bookId = parseIdParam(req.params.id);
  await service.getAdmin(bookId); // 404 for unknown books
  res.json(await borrowings.list({ ...req.query, bookId }));
}
