/**
 * End-to-end API tests. Requires the stack to be running:
 *   docker compose up -d
 *   cd backend && npm run test:integration
 *
 * Public borrowing requests are rate-limited per IP (RATE_LIMIT_BORROW_MAX,
 * default 10 per 15 min). This suite sends 8 public requests per run.
 */
import assert from 'node:assert/strict';
import { before, describe, it } from 'node:test';
import { BASE_URL, Client, RUN_ID, addDays, borrower, imageForm, makePng } from './helpers.js';

const admin = new Client();
const visitor = new Client();
let today;
let categoryId;

async function createBook(overrides = {}) {
  const response = await admin.post('/api/admin/books', {
    title: `كتاب اختبار ${RUN_ID} ${Math.random().toString(36).slice(2, 7)}`,
    author: 'مؤلف الاختبار',
    description: 'وصف تجريبي',
    categoryId,
    totalCopies: 1,
    ...overrides,
  });
  assert.equal(response.status, 201, JSON.stringify(response.data));
  return response.data;
}

async function adminBorrowing(bookId, { startOffset = 0, dueOffset = 7, state = 'active', person = borrower() } = {}) {
  const response = await admin.post('/api/admin/borrowings', {
    ...person,
    bookId,
    startDate: addDays(today, startOffset),
    dueDate: addDays(today, dueOffset),
    state,
  });
  return response;
}

before(async () => {
  const health = await fetch(`${BASE_URL}/api/health`).catch(() => null);
  if (!health?.ok) throw new Error(`API is not reachable at ${BASE_URL}. Start it with: docker compose up -d`);
  today = (await visitor.get('/api/borrowings/rules')).data.today;
  await admin.login();
  const category = await admin.post('/api/admin/categories', { name: `تصنيف اختبار ${RUN_ID}` });
  assert.equal(category.status, 201);
  categoryId = category.data.id;
});

describe('authentication & security', () => {
  it('rejects admin API calls without a session', async () => {
    const response = await visitor.get('/api/admin/dashboard');
    assert.equal(response.status, 401);
    assert.equal(response.data.error.code, 'UNAUTHORIZED');
  });

  it('rejects wrong credentials with a generic message', async () => {
    const response = await new Client().post('/api/auth/login', { email: 'nobody@example.com', password: 'wrong-password' });
    assert.equal(response.status, 401);
    assert.equal(response.data.error.code, 'INVALID_CREDENTIALS');
  });

  it('issues an HTTP-only, SameSite=Strict session cookie', async () => {
    const client = new Client();
    const response = await client.login();
    const cookie = response.headers.get('set-cookie');
    assert.match(cookie, /HttpOnly/i);
    assert.match(cookie, /SameSite=Strict/i);
    assert.equal((await client.get('/api/auth/me')).status, 200);
    assert.equal((await client.post('/api/auth/logout')).status, 204);
    client.cookie = response.headers.get('set-cookie').split(';')[0];
    assert.equal((await client.get('/api/auth/me')).status, 401, 'session must be invalid after logout');
  });

  it('blocks cross-site state-changing requests', async () => {
    const response = await admin.post('/api/admin/categories', { name: 'x' }, { headers: { Origin: 'https://evil.example' } });
    assert.equal(response.status, 403);
  });

  it('redirects unauthenticated visitors away from admin pages', async () => {
    const response = await visitor.get('/admin/borrowings', { raw: true });
    assert.equal(response.status, 302);
    assert.equal(response.headers.get('location'), '/admin/login');
  });

  it('sends security headers and hides internals in errors', async () => {
    const response = await visitor.post('/api/borrowings', '{"broken json');
    assert.equal(response.status, 400);
    assert.ok(!JSON.stringify(response.data).includes('at '), 'no stack trace');
    assert.ok(response.headers.get('content-security-policy')?.includes("default-src 'self'"));
    assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(response.headers.get('x-powered-by'), null);
  });

  it('treats SQL in search terms as plain text', async () => {
    const response = await admin.get(`/api/admin/borrowings?search=${encodeURIComponent("' OR 1=1; DROP TABLE books; --")}`);
    assert.equal(response.status, 200);
    assert.equal(response.data.pagination.total, 0);
    assert.equal((await visitor.get('/api/books')).status, 200, 'books table still exists');
  });
});

describe('book management & MinIO covers', () => {
  let book;

  it('validates book input', async () => {
    const response = await admin.post('/api/admin/books', { title: '', author: '', totalCopies: 0 });
    assert.equal(response.status, 422);
    assert.ok(response.data.error.details.title);
    assert.ok(response.data.error.details.author);
    assert.ok(response.data.error.details.totalCopies);
  });

  it('creates and updates a book', async () => {
    book = await createBook({ totalCopies: 2, publicationYear: 1377 });
    assert.equal(book.availableCopies, 2);
    const updated = await admin.patch(`/api/admin/books/${book.id}`, { description: 'وصف محدث' });
    assert.equal(updated.status, 200);
    assert.equal(updated.data.description, 'وصف محدث');
  });

  it('uploads a cover to MinIO and serves it through the backend', async () => {
    const png = makePng();
    const response = await admin.post(`/api/admin/books/${book.id}/cover`, imageForm(png));
    assert.equal(response.status, 200, JSON.stringify(response.data));
    assert.match(response.data.coverUrl, /^\/media\/covers\/[0-9a-f-]{36}\.png$/);

    const image = await visitor.get(response.data.coverUrl, { raw: true });
    assert.equal(image.status, 200);
    assert.equal(image.headers.get('content-type'), 'image/png');
    assert.deepEqual(Buffer.from(await image.arrayBuffer()), png);
    book = response.data;
  });

  it('rejects files that are not really images', async () => {
    const fake = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
    const response = await admin.post(`/api/admin/books/${book.id}/cover`, imageForm(fake, { type: 'image/png' }));
    assert.equal(response.status, 422);
    const svg = await admin.post(`/api/admin/books/${book.id}/cover`, imageForm(fake, { type: 'image/svg+xml', name: 'x.svg' }));
    assert.equal(svg.status, 400);
  });

  it('rejects oversized uploads', async () => {
    const big = Buffer.concat([makePng(), Buffer.alloc(6 * 1024 * 1024)]);
    const response = await admin.post(`/api/admin/books/${book.id}/cover`, imageForm(big));
    assert.equal(response.status, 400);
  });

  it('replacing a cover removes the previous object', async () => {
    const previousUrl = book.coverUrl;
    const response = await admin.post(`/api/admin/books/${book.id}/cover`, imageForm(makePng(8, 12)));
    assert.equal(response.status, 200);
    assert.notEqual(response.data.coverUrl, previousUrl);
    assert.equal((await visitor.get(previousUrl, { raw: true })).status, 404);
  });

  it('only accepts generated cover keys on the media route', async () => {
    assert.equal((await visitor.get('/media/covers/..%2F..%2Fetc%2Fpasswd', { raw: true })).status, 404);
  });

  it('deletes a never-borrowed book together with its cover', async () => {
    const coverUrl = book.coverUrl;
    const response = await admin.delete(`/api/admin/books/${book.id}`);
    assert.equal(response.status, 200);
    assert.equal(response.data.outcome, 'deleted');
    assert.equal((await visitor.get(coverUrl, { raw: true })).status, 404);
    assert.equal((await admin.get(`/api/admin/books/${book.id}`)).status, 404);
  });
});

describe('public borrowing requests', () => {
  let book;
  let person;
  let requestReference;

  before(async () => {
    book = await createBook();
    person = borrower('زائر');
  });

  it('validates every field with Arabic messages', async () => {
    const response = await visitor.post('/api/borrowings', {
      fullName: 'ab',
      phone: '12345',
      email: 'not-an-email',
      bookId: book.id,
      startDate: addDays(today, -1),
      dueDate: addDays(today, -2),
    });
    assert.equal(response.status, 422);
    const { details } = response.data.error;
    for (const field of ['fullName', 'phone', 'email', 'startDate', 'dueDate']) assert.ok(details[field], field);
    assert.match(details.phone, /رقم الجوال/);
  });

  it('enforces the maximum borrowing period', async () => {
    const response = await visitor.post('/api/borrowings', { ...person, bookId: book.id, startDate: today, dueDate: addDays(today, 31) });
    assert.equal(response.status, 422);
    assert.ok(response.data.error.details.dueDate);
  });

  it('accepts a valid request and returns a confirmation', async () => {
    const response = await visitor.post('/api/borrowings', {
      ...person,
      phone: `+966${person.phone.slice(1)}`, // same person, international format
      bookId: book.id,
      startDate: addDays(today, 1),
      dueDate: addDays(today, 8),
    });
    assert.equal(response.status, 201, JSON.stringify(response.data));
    assert.match(response.data.reference, /^BR-[A-Z2-9]{6}$/);
    assert.equal(response.data.status, 'pending');
    assert.equal(response.data.durationLabel, '7 أيام');
    assert.equal(response.data.borrower, undefined, 'no internal data is exposed');
    requestReference = response.data.reference;
  });

  it('reports the reserved period as unavailable', async () => {
    const taken = await visitor.get(`/api/books/${book.id}/availability?startDate=${addDays(today, 3)}&dueDate=${addDays(today, 5)}`);
    assert.equal(taken.data.available, false);
    const free = await visitor.get(`/api/books/${book.id}/availability?startDate=${addDays(today, 10)}&dueDate=${addDays(today, 12)}`);
    assert.equal(free.data.available, true);
  });

  it('prevents overlapping requests for the last copy', async () => {
    const response = await visitor.post('/api/borrowings', {
      ...borrower('زائر آخر'),
      bookId: book.id,
      startDate: addDays(today, 5),
      dueDate: addDays(today, 12),
    });
    assert.equal(response.status, 409);
    assert.equal(response.data.error.code, 'BOOK_UNAVAILABLE');
  });

  it('prevents a borrower from holding two open records for the same book', async () => {
    const response = await visitor.post('/api/borrowings', {
      ...person,
      bookId: book.id,
      startDate: addDays(today, 20),
      dueDate: addDays(today, 25),
    });
    assert.equal(response.status, 409);
    assert.equal(response.data.error.code, 'DUPLICATE_BORROWING');
    assert.ok(response.data.error.message.includes(requestReference));
  });

  it('rejects requests for archived books', async () => {
    const archived = await createBook();
    await admin.patch(`/api/admin/books/${archived.id}`, { isArchived: true });
    const response = await visitor.post('/api/borrowings', {
      ...borrower(),
      bookId: archived.id,
      startDate: today,
      dueDate: addDays(today, 3),
    });
    assert.equal(response.status, 409);
    assert.equal((await visitor.get(`/api/books/${archived.id}`)).status, 404, 'hidden from the public catalogue');
  });
});

describe('concurrency', () => {
  it('lets exactly one of many simultaneous requests take the last copy', async () => {
    const book = await createBook({ totalCopies: 1 });
    const attempts = await Promise.all(
      Array.from({ length: 12 }, () => adminBorrowing(book.id, { startOffset: 0, dueOffset: 10 })),
    );
    const statuses = attempts.map((response) => response.status).sort();
    assert.equal(statuses.filter((status) => status === 201).length, 1, `statuses: ${statuses}`);
    assert.equal(statuses.filter((status) => status === 409).length, 11);
  });
});

describe('automatic status and remaining days', () => {
  let book;

  before(async () => {
    book = await createBook({ totalCopies: 10 });
  });

  const cases = [
    { name: 'overdue by 2 days', start: -10, due: -2, status: 'overdue', days: -2, label: 'متأخر يومين' },
    { name: 'overdue by 3 days', start: -10, due: -3, status: 'overdue', days: -3, label: 'متأخر 3 أيام' },
    { name: 'due today', start: -5, due: 0, status: 'due_soon', days: 0, label: 'مستحق اليوم' },
    { name: 'due tomorrow', start: -5, due: 1, status: 'due_soon', days: 1, label: 'باقي يوم واحد' },
    { name: 'due in 2 days', start: -5, due: 2, status: 'due_soon', days: 2, label: 'باقي يومين' },
    { name: 'due in 5 days', start: 0, due: 5, status: 'active', days: 5, label: 'باقي 5 أيام' },
  ];

  for (const testCase of cases) {
    it(`computes "${testCase.label}" (${testCase.name})`, async () => {
      const response = await adminBorrowing(book.id, { startOffset: testCase.start, dueOffset: testCase.due });
      assert.equal(response.status, 201, JSON.stringify(response.data));
      assert.equal(response.data.status, testCase.status);
      assert.equal(response.data.daysRemaining, testCase.days);
      assert.equal(response.data.remainingLabel, testCase.label);
      assert.equal(response.data.durationDays, testCase.due - testCase.start);
    });
  }
});

describe('admin borrowing workflow', () => {
  let book;
  let otherBook;
  let record;
  const person = borrower('سير العمل');

  before(async () => {
    book = await createBook({ totalCopies: 1 });
    otherBook = await createBook({ totalCopies: 1 });
  });

  it('creates a pending record and approves it', async () => {
    const created = await adminBorrowing(book.id, { startOffset: 0, dueOffset: 10, state: 'pending', person });
    assert.equal(created.status, 201);
    assert.equal(created.data.status, 'pending');
    assert.equal(created.data.remainingLabel, 'بانتظار الموافقة');

    const approved = await admin.post(`/api/admin/borrowings/${created.data.id}/approve`);
    assert.equal(approved.status, 200);
    assert.equal(approved.data.status, 'active');
    assert.equal(approved.data.remainingLabel, 'باقي 10 أيام');
    assert.ok(approved.data.approvedAt);
    record = approved.data;

    const again = await admin.post(`/api/admin/borrowings/${record.id}/approve`);
    assert.equal(again.status, 409);
    assert.equal(again.data.error.code, 'INVALID_STATE');
  });

  it('extends the period and tracks the original due date', async () => {
    const response = await admin.post(`/api/admin/borrowings/${record.id}/extend`, { days: 5 });
    assert.equal(response.status, 200);
    assert.equal(response.data.dueDate, addDays(today, 15));
    assert.equal(response.data.originalDueDate, addDays(today, 10));
    assert.equal(response.data.extensionCount, 1);
    assert.equal(response.data.durationLabel, '15 يومًا');
  });

  it('refuses an extension that collides with another booking', async () => {
    const blocker = await adminBorrowing(book.id, { startOffset: 16, dueOffset: 20, state: 'pending' });
    assert.equal(blocker.status, 201);
    const response = await admin.post(`/api/admin/borrowings/${record.id}/extend`, { dueDate: addDays(today, 18) });
    assert.equal(response.status, 409);
    assert.equal(response.data.error.code, 'BOOK_UNAVAILABLE');
    await admin.post(`/api/admin/borrowings/${blocker.data.id}/reject`, { reason: 'اختبار' });
  });

  it('edits dates with conflict checks and validation', async () => {
    const invalid = await admin.patch(`/api/admin/borrowings/${record.id}`, { dueDate: addDays(today, -1) });
    assert.equal(invalid.status, 422);
    const response = await admin.patch(`/api/admin/borrowings/${record.id}`, { dueDate: addDays(today, 12), notes: 'تم الاتصال بالمستعير' });
    assert.equal(response.status, 200);
    assert.equal(response.data.dueDate, addDays(today, 12));
    assert.equal(response.data.notes, 'تم الاتصال بالمستعير');
  });

  it('refuses a future return date and records the return', async () => {
    const future = await admin.post(`/api/admin/borrowings/${record.id}/return`, { returnedOn: addDays(today, 1) });
    assert.equal(future.status, 422);

    const response = await admin.post(`/api/admin/borrowings/${record.id}/return`, {});
    assert.equal(response.status, 200);
    assert.equal(response.data.status, 'returned');
    assert.equal(response.data.returnedOn, today);
    assert.equal(response.data.remainingLabel, 'تم الإرجاع');
    assert.equal(response.data.daysRemaining, null);

    const bookAfter = await admin.get(`/api/admin/books/${book.id}`);
    assert.equal(bookAfter.data.availableCopies, 1, 'copy is free again');
  });

  it('cannot cancel a returned record but can cancel an active one', async () => {
    const closed = await admin.post(`/api/admin/borrowings/${record.id}/cancel`, {});
    assert.equal(closed.status, 409);

    const active = await adminBorrowing(otherBook.id, { person });
    const cancelled = await admin.post(`/api/admin/borrowings/${active.data.id}/cancel`, { reason: 'لم يحضر المستعير' });
    assert.equal(cancelled.status, 200);
    assert.equal(cancelled.data.status, 'cancelled');
    assert.equal(cancelled.data.cancellationReason, 'لم يحضر المستعير');
  });

  it('searches by local phone format, email and name, and filters by status/book/date', async () => {
    const byPhone = await admin.get(`/api/admin/borrowings?search=${person.phone}`);
    assert.ok(byPhone.data.pagination.total >= 2);
    assert.ok(byPhone.data.items.every((item) => item.borrower.phone === `+966${person.phone.slice(1)}`));

    const byEmail = await admin.get(`/api/admin/borrowings?search=${encodeURIComponent(person.email)}`);
    assert.equal(byEmail.data.pagination.total, byPhone.data.pagination.total);

    const byStatus = await admin.get(`/api/admin/borrowings?status=returned&bookId=${book.id}`);
    assert.equal(byStatus.data.pagination.total, 1);

    const byDate = await admin.get(`/api/admin/borrowings?bookId=${book.id}&dateField=returned_on&from=${today}&to=${today}`);
    assert.equal(byDate.data.pagination.total, 1);
  });

  it('keeps borrower history and edits borrower details', async () => {
    const found = await admin.get(`/api/admin/borrowers?search=${person.phone}`);
    assert.equal(found.data.pagination.total, 1);
    const borrowerId = found.data.items[0].id;

    const history = await admin.get(`/api/admin/borrowers/${borrowerId}/borrowings`);
    assert.ok(history.data.items.length >= 2);

    const updated = await admin.patch(`/api/admin/borrowers/${borrowerId}`, { fullName: `${person.fullName} (معدل)` });
    assert.equal(updated.status, 200);

    const other = (await adminBorrowing(otherBook.id, { startOffset: 40, dueOffset: 45, state: 'pending' })).data.borrower;
    const conflict = await admin.patch(`/api/admin/borrowers/${borrowerId}`, { phone: other.phone });
    assert.equal(conflict.status, 422);
    assert.ok(conflict.data.error.details.phone);
  });

  it('archives (instead of deleting) a book with history and keeps that history', async () => {
    const blocked = await admin.delete(`/api/admin/books/${otherBook.id}`);
    assert.equal(blocked.status, 409, 'book with an open request cannot be removed');

    const response = await admin.delete(`/api/admin/books/${book.id}`);
    assert.equal(response.status, 200);
    assert.equal(response.data.outcome, 'archived');
    const history = await admin.get(`/api/admin/books/${book.id}/borrowings`);
    assert.ok(history.data.items.length >= 1);
    assert.ok(history.data.items.every((item) => item.book.isArchived));
  });
});

describe('dashboard', () => {
  it('returns consistent statistics', async () => {
    const { status, data } = await admin.get('/api/admin/dashboard');
    assert.equal(status, 200);
    assert.equal(data.today, today);
    const b = data.borrowings;
    assert.equal(b.total, b.pending + b.active + b.returned + b.cancelled + b.rejected);
    assert.ok(b.overdue + b.dueSoon <= b.active);
    assert.ok(data.books.available + data.books.unavailable === data.books.total);
    assert.ok(Array.isArray(data.lists.overdue.items));
    assert.ok(data.lists.overdue.items.every((item) => item.status === 'overdue'));
  });
});
