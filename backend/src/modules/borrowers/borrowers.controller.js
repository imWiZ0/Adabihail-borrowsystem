import { parseIdParam } from '../../utils/validator.js';
import * as borrowings from '../borrowings/borrowings.service.js';
import * as service from './borrowers.service.js';

export async function list(req, res) {
  res.json(await service.list(req.query));
}

export async function getById(req, res) {
  res.json(await service.getById(parseIdParam(req.params.id)));
}

export async function update(req, res) {
  res.json(await service.update(parseIdParam(req.params.id), req.body));
}

/** Full borrowing history of one borrower. */
export async function history(req, res) {
  const borrowerId = parseIdParam(req.params.id);
  await service.getById(borrowerId); // 404 for unknown borrowers
  res.json(await borrowings.list({ ...req.query, borrowerId }));
}
