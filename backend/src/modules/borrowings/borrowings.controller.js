import { parseIdParam } from '../../utils/validator.js';
import * as service from './borrowings.service.js';

// Public ----------------------------------------------------------------------

export async function createRequest(req, res) {
  res.status(201).json(await service.createPublicRequest(req.body));
}

export function rules(_req, res) {
  res.json(service.publicRules());
}

export async function availability(req, res) {
  res.json(await service.checkAvailability(parseIdParam(req.params.id), req.query));
}

// Admin -----------------------------------------------------------------------

export async function list(req, res) {
  res.json(await service.list(req.query));
}

export async function getById(req, res) {
  res.json(await service.getById(parseIdParam(req.params.id)));
}

export async function create(req, res) {
  res.status(201).json(await service.createByAdmin(req.body, req.admin.id));
}

export async function update(req, res) {
  res.json(await service.update(parseIdParam(req.params.id), req.body));
}

export async function approve(req, res) {
  res.json(await service.approve(parseIdParam(req.params.id), req.admin.id));
}

export async function reject(req, res) {
  res.json(await service.reject(parseIdParam(req.params.id), req.admin.id, req.body));
}

export async function cancel(req, res) {
  res.json(await service.cancel(parseIdParam(req.params.id), req.admin.id, req.body));
}

export async function markReturned(req, res) {
  res.json(await service.markReturned(parseIdParam(req.params.id), req.admin.id, req.body));
}

export async function extend(req, res) {
  res.json(await service.extend(parseIdParam(req.params.id), req.body));
}

export async function stats(_req, res) {
  res.json(await service.stats());
}
