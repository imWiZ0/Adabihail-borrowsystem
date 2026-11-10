import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { addDays, diffDays, isIsoDate, todayIn } from '../../src/utils/dates.js';
import { durationLabel, formatArabicDays, remainingLabel } from '../../src/modules/borrowings/borrowing-labels.js';
import {
  checkAdminPeriod,
  checkPublicRequestDates,
  checkReturnDate,
} from '../../src/modules/borrowings/borrowing-rules.js';

describe('calendar date helpers', () => {
  it('validates real calendar dates only', () => {
    assert.equal(isIsoDate('2026-02-28'), true);
    assert.equal(isIsoDate('2028-02-29'), true); // leap year
    assert.equal(isIsoDate('2026-02-29'), false);
    assert.equal(isIsoDate('2026-13-01'), false);
    assert.equal(isIsoDate('2026-1-01'), false);
    assert.equal(isIsoDate(20260101), false);
  });

  it('counts whole days across months, years and DST changes', () => {
    assert.equal(diffDays('2026-01-30', '2026-02-02'), 3);
    assert.equal(diffDays('2026-12-31', '2027-01-01'), 1);
    assert.equal(diffDays('2026-03-07', '2026-03-10'), 3); // US DST switch weekend
    assert.equal(diffDays('2026-11-10', '2026-11-05'), -5);
    assert.equal(addDays('2026-02-27', 2), '2026-03-01');
    assert.equal(addDays('2026-01-01', -1), '2025-12-31');
  });

  it('computes "today" in the library time zone, not UTC', () => {
    // 22:30 UTC on 10 Nov is already 11 Nov in Riyadh (UTC+3).
    const instant = new Date('2026-11-10T22:30:00Z');
    assert.equal(todayIn('Asia/Riyadh', instant), '2026-11-11');
    assert.equal(todayIn('UTC', instant), '2026-11-10');
  });
});

describe('Arabic day labels', () => {
  it('follows Arabic counting rules', () => {
    assert.equal(formatArabicDays(1), 'يوم واحد');
    assert.equal(formatArabicDays(2), 'يومين');
    assert.equal(formatArabicDays(3), '3 أيام');
    assert.equal(formatArabicDays(10), '10 أيام');
    assert.equal(formatArabicDays(11), '11 يومًا');
    assert.equal(formatArabicDays(30), '30 يومًا');
    assert.equal(formatArabicDays(100), '100 يوم');
    assert.equal(formatArabicDays(103), '103 أيام');
  });

  it('produces the remaining-days wording shown in the dashboard', () => {
    assert.equal(remainingLabel('active', 5), 'باقي 5 أيام');
    assert.equal(remainingLabel('due_soon', 2), 'باقي يومين');
    assert.equal(remainingLabel('due_soon', 1), 'باقي يوم واحد');
    assert.equal(remainingLabel('due_soon', 0), 'مستحق اليوم');
    assert.equal(remainingLabel('overdue', -3), 'متأخر 3 أيام');
    assert.equal(remainingLabel('overdue', -1), 'متأخر يوم واحد');
    assert.equal(remainingLabel('returned', null), 'تم الإرجاع');
    assert.equal(remainingLabel('pending', null), 'بانتظار الموافقة');
    assert.equal(remainingLabel('cancelled', null), 'ملغاة');
  });

  it('labels durations', () => {
    assert.equal(durationLabel(7), '7 أيام');
    assert.equal(durationLabel(14), '14 يومًا');
  });
});

describe('borrowing date rules', () => {
  const base = { today: '2026-11-10', maxBorrowDays: 30, maxAdvanceDays: 60 };

  it('accepts a normal request', () => {
    assert.deepEqual(checkPublicRequestDates({ ...base, startDate: '2026-11-10', dueDate: '2026-11-20' }), {});
  });

  it('rejects past start dates and return dates before the start', () => {
    const errors = checkPublicRequestDates({ ...base, startDate: '2026-11-09', dueDate: '2026-11-09' });
    assert.ok(errors.startDate);
    assert.ok(errors.dueDate);
  });

  it('enforces the maximum period and booking horizon', () => {
    assert.ok(checkPublicRequestDates({ ...base, startDate: '2026-11-10', dueDate: '2026-12-11' }).dueDate);
    assert.deepEqual(checkPublicRequestDates({ ...base, startDate: '2026-11-10', dueDate: '2026-12-10' }), {});
    assert.ok(checkPublicRequestDates({ ...base, startDate: '2027-01-10', dueDate: '2027-01-12' }).startDate);
  });

  it('lets admins backdate but still requires a valid period', () => {
    assert.deepEqual(checkAdminPeriod({ startDate: '2026-01-01', dueDate: '2026-01-15' }), {});
    assert.ok(checkAdminPeriod({ startDate: '2026-01-15', dueDate: '2026-01-15' }).dueDate);
    assert.ok(checkAdminPeriod({ startDate: '2026-01-01', dueDate: '2027-06-01' }).dueDate);
  });

  it('keeps return dates between the start date and today', () => {
    const today = '2026-11-10';
    assert.deepEqual(checkReturnDate({ returnedOn: '2026-11-10', startDate: '2026-11-01', today }), {});
    assert.ok(checkReturnDate({ returnedOn: '2026-10-31', startDate: '2026-11-01', today }).returnedOn);
    assert.ok(checkReturnDate({ returnedOn: '2026-11-11', startDate: '2026-11-01', today }).returnedOn);
  });
});
