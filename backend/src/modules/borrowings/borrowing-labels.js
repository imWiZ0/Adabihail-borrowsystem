/**
 * Arabic presentation of borrowing statuses and day counts.
 * Pure functions: the numbers come from the database (see borrowing_status()
 * in the initial migration); this module only words them correctly.
 */
export const BORROWING_STATUSES = ['pending', 'active', 'due_soon', 'overdue', 'returned', 'cancelled', 'rejected'];

export const STATUS_LABELS = Object.freeze({
  pending: 'بانتظار الموافقة',
  active: 'نشطة',
  due_soon: 'قريبة الاستحقاق',
  overdue: 'متأخرة',
  returned: 'تم الإرجاع',
  cancelled: 'ملغاة',
  rejected: 'مرفوضة',
});

/**
 * Words a number of days following Arabic counting rules:
 * 1 → يوم واحد, 2 → يومين, 3–10 → N أيام, 11–99 → N يومًا, 100, 200… → N يوم.
 */
export function formatArabicDays(count) {
  const n = Math.abs(count);
  if (n === 1) return 'يوم واحد';
  if (n === 2) return 'يومين';
  const lastTwo = n % 100;
  if (lastTwo >= 3 && lastTwo <= 10) return `${n} أيام`;
  if (lastTwo >= 11 && lastTwo <= 99) return `${n} يومًا`;
  return `${n} يوم`;
}

/** Label for the "remaining days" column, e.g. "باقي 5 أيام" or "متأخر 3 أيام". */
export function remainingLabel(status, daysRemaining) {
  switch (status) {
    case 'returned':
      return 'تم الإرجاع';
    case 'cancelled':
      return 'ملغاة';
    case 'rejected':
      return 'مرفوضة';
    case 'pending':
      return 'بانتظار الموافقة';
    default:
      if (daysRemaining === 0) return 'مستحق اليوم';
      if (daysRemaining > 0) return `باقي ${formatArabicDays(daysRemaining)}`;
      return `متأخر ${formatArabicDays(daysRemaining)}`;
  }
}

export function durationLabel(days) {
  return days === 0 ? 'أقل من يوم' : formatArabicDays(days);
}
