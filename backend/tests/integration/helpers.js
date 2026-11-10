/**
 * Helpers for the end-to-end API tests. They run against a live stack
 * (docker compose up -d) at BASE_URL, using the admin from the project's .env.
 */
import { randomInt } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { crc32, deflateSync } from 'node:zlib';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');

function loadDotEnv() {
  const file = path.join(ROOT, '.env');
  if (!existsSync(file)) return {};
  return Object.fromEntries(
    readFileSync(file, 'utf8')
      .split(/\r?\n/)
      .filter((line) => line && !line.startsWith('#') && line.includes('='))
      .map((line) => [line.slice(0, line.indexOf('=')).trim(), line.slice(line.indexOf('=') + 1).trim()]),
  );
}

const dotEnv = loadDotEnv();
export const BASE_URL = process.env.BASE_URL ?? `http://127.0.0.1:${dotEnv.APP_PORT ?? 8080}`;
const ADMIN_EMAIL = process.env.ADMIN_EMAIL ?? dotEnv.ADMIN_EMAIL;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD ?? dotEnv.ADMIN_PASSWORD;

export const RUN_ID = Date.now().toString(36);

/** Minimal HTTP client that keeps the session cookie between calls. */
export class Client {
  constructor() {
    this.cookie = null;
  }

  async request(method, url, { body, headers = {}, raw = false } = {}) {
    const init = { method, headers: { ...headers }, redirect: 'manual' };
    if (this.cookie) init.headers.Cookie = this.cookie;
    if (body instanceof FormData) init.body = body;
    else if (body !== undefined) {
      init.headers['Content-Type'] = 'application/json';
      init.body = typeof body === 'string' ? body : JSON.stringify(body);
    }
    const response = await fetch(`${BASE_URL}${url}`, init);
    const setCookie = response.headers.get('set-cookie');
    if (setCookie) this.cookie = setCookie.split(';')[0];
    if (raw) return response;
    const text = await response.text();
    let data = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = text;
    }
    return { status: response.status, data, headers: response.headers };
  }

  get(url, options) {
    return this.request('GET', url, options);
  }

  post(url, body, options) {
    return this.request('POST', url, { ...options, body });
  }

  patch(url, body, options) {
    return this.request('PATCH', url, { ...options, body });
  }

  delete(url, options) {
    return this.request('DELETE', url, options);
  }

  async login() {
    if (!ADMIN_EMAIL || !ADMIN_PASSWORD) throw new Error('Set ADMIN_EMAIL and ADMIN_PASSWORD (or keep them in .env)');
    const response = await this.post('/api/auth/login', { email: ADMIN_EMAIL, password: ADMIN_PASSWORD });
    if (response.status !== 200) throw new Error(`Login failed: ${response.status}`);
    return response;
  }
}

export function addDays(isoDate, days) {
  const [y, m, d] = isoDate.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** Random, valid Saudi mobile number in local format (05XXXXXXXX). */
export function randomPhone() {
  return `05${String(randomInt(10_000_000, 99_999_999))}`;
}

export function borrower(label = 'مستعير') {
  const phone = randomPhone();
  return { fullName: `${label} اختبار ${RUN_ID}`, phone, email: `test.${phone}@example.com` };
}

/** Builds a small, valid PNG image in memory (no files needed). */
export function makePng(width = 4, height = 6) {
  const chunk = (type, data) => {
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const typeAndData = Buffer.concat([Buffer.from(type, 'ascii'), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(typeAndData));
    return Buffer.concat([length, typeAndData, crc]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 2, 0, 0, 0], 8); // 8-bit RGB
  const rows = Buffer.alloc((width * 3 + 1) * height, 0x5a);
  for (let y = 0; y < height; y += 1) rows[y * (width * 3 + 1)] = 0; // filter byte
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(rows)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

export function imageForm(buffer, { type = 'image/png', name = 'cover.png' } = {}) {
  const form = new FormData();
  form.append('cover', new Blob([buffer], { type }), name);
  return form;
}
