import { parseIdParam } from '../../utils/validator.js';
import * as service from './categories.service.js';

export async function listPublic(_req, res) {
  res.json({ items: await service.list({ onlyNonEmpty: true }) });
}

export async function listAdmin(_req, res) {
  res.json({ items: await service.list() });
}

export async function create(req, res) {
  res.status(201).json(await service.create(req.body));
}

export async function update(req, res) {
  res.json(await service.update(parseIdParam(req.params.id), req.body));
}

export async function remove(req, res) {
  await service.remove(parseIdParam(req.params.id));
  res.status(204).end();
}
