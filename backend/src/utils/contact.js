/**
 * Mobile number and e-mail normalisation. Pure functions (no I/O) so they are
 * easy to unit-test and safe to reuse anywhere.
 */
import { toLatinDigits } from './text.js';

const EMAIL_PATTERN = /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)*\.[A-Za-z]{2,}$/;

/**
 * Normalises a mobile number to E.164 (e.g. +966512345678).
 * Accepts Saudi local formats (05XXXXXXXX, 5XXXXXXXX, 9665XXXXXXXX) and
 * international numbers written with a leading + or 00.
 * Returns null when the value is not a valid mobile number.
 */
export function normalizePhone(raw) {
  if (raw === undefined || raw === null) return null;
  let value = toLatinDigits(raw).replace(/[\s\-().]/g, '');
  if (value.startsWith('00')) value = `+${value.slice(2)}`;

  if (/^05\d{8}$/.test(value)) return `+966${value.slice(1)}`;
  if (/^5\d{8}$/.test(value)) return `+966${value}`;
  if (/^9665\d{8}$/.test(value)) return `+${value}`;
  if (/^\+9665\d{8}$/.test(value)) return value;
  if (value.startsWith('+966') || value.startsWith('966')) return null; // Saudi, but not a mobile
  if (/^\+[1-9]\d{7,14}$/.test(value)) return value;
  return null;
}

/** Lower-cases and validates an e-mail address. Returns null when invalid. */
export function normalizeEmail(raw) {
  if (typeof raw !== 'string') return null;
  const value = raw.trim().toLowerCase();
  if (value.length > 254) return null;
  const [local] = value.split('@');
  if (!local || local.length > 64 || local.includes('..')) return null;
  return EMAIL_PATTERN.test(value) ? value : null;
}
