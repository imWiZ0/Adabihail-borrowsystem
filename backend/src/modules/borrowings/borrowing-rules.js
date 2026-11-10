/**
 * Pure date rules for borrowings. They return a field → message map (empty
 * when valid) so they can be unit-tested without a database.
 */
import { addDays, diffDays } from '../../utils/dates.js';
import { formatArabicDays } from './borrowing-labels.js';

/** Hard ceiling for any borrowing period, including admin-entered ones. */
export const ABSOLUTE_MAX_BORROW_DAYS = 365;

/** Rules for requests submitted by visitors on the public website. */
export function checkPublicRequestDates({ startDate, dueDate, today, maxBorrowDays, maxAdvanceDays }) {
  const errors = {};
  if (startDate < today) {
    errors.startDate = 'لا يمكن أن يكون تاريخ بدء الاستعارة في الماضي';
  } else if (startDate > addDays(today, maxAdvanceDays)) {
    errors.startDate = `يمكن الحجز قبل ${formatArabicDays(maxAdvanceDays)} كحد أقصى`;
  }
  if (dueDate <= startDate) {
    errors.dueDate = 'يجب أن يكون تاريخ الإرجاع بعد تاريخ بدء الاستعارة';
  } else if (diffDays(startDate, dueDate) > maxBorrowDays) {
    errors.dueDate = `أقصى مدة للاستعارة ${formatArabicDays(maxBorrowDays)}`;
  }
  return errors;
}

/** Rules for periods entered or edited by an administrator. */
export function checkAdminPeriod({ startDate, dueDate }) {
  const errors = {};
  if (dueDate <= startDate) {
    errors.dueDate = 'يجب أن يكون تاريخ الإرجاع المتوقع بعد تاريخ البدء';
  } else if (diffDays(startDate, dueDate) > ABSOLUTE_MAX_BORROW_DAYS) {
    errors.dueDate = `لا يمكن أن تتجاوز مدة الاستعارة ${formatArabicDays(ABSOLUTE_MAX_BORROW_DAYS)}`;
  }
  return errors;
}

/** The actual return date must fall between the start date and today. */
export function checkReturnDate({ returnedOn, startDate, today }) {
  if (returnedOn < startDate) return { returnedOn: 'لا يمكن أن يسبق تاريخ الإرجاع تاريخ بدء الاستعارة' };
  if (returnedOn > today) return { returnedOn: 'لا يمكن أن يكون تاريخ الإرجاع في المستقبل' };
  return {};
}
