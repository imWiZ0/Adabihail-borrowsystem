/**
 * Arabic formatting for dates and numbers (Gregorian calendar, Latin digits).
 * Calendar dates (YYYY-MM-DD) are formatted in UTC so they never shift a day.
 */
const LOCALE = 'ar-SA-u-ca-gregory-nu-latn';

const dateFormatter = new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const shortDateFormatter = new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const dateTimeFormatter = new Intl.DateTimeFormat(LOCALE, { dateStyle: 'medium', timeStyle: 'short' });
const weekdayFormatter = new Intl.DateTimeFormat(LOCALE, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const numberFormatter = new Intl.NumberFormat(LOCALE);

function parseCalendarDate(isoDate) {
  const [year, month, day] = String(isoDate).slice(0, 10).split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

export function formatDate(isoDate, { short = false } = {}) {
  if (!isoDate) return '—';
  return (short ? shortDateFormatter : dateFormatter).format(parseCalendarDate(isoDate));
}

export function formatLongDate(isoDate) {
  return isoDate ? weekdayFormatter.format(parseCalendarDate(isoDate)) : '—';
}

export function formatDateTime(timestamp) {
  return timestamp ? dateTimeFormatter.format(new Date(timestamp)) : '—';
}

export function formatNumber(value) {
  return numberFormatter.format(value ?? 0);
}

/** Adds days to a YYYY-MM-DD date (pure calendar arithmetic). */
export function addDays(isoDate, days) {
  const date = parseCalendarDate(isoDate);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function diffDays(from, to) {
  return Math.round((parseCalendarDate(to) - parseCalendarDate(from)) / 86_400_000);
}

/**
 * Arabic counted noun: forms = { one, two, few, many, hundred }.
 *   countNoun(1, REQUEST) → "طلب واحد", 2 → "طلبان", 5 → "5 طلبات", 12 → "12 طلبًا"
 */
export function countNoun(count, forms) {
  const n = Math.abs(count);
  if (n === 1) return forms.one;
  if (n === 2) return forms.two;
  const lastTwo = n % 100;
  if (lastTwo >= 3 && lastTwo <= 10) return `${formatNumber(n)} ${forms.few}`;
  if (lastTwo >= 11 && lastTwo <= 99) return `${formatNumber(n)} ${forms.many}`;
  return `${formatNumber(n)} ${forms.hundred}`;
}

const DAY_FORMS = { one: 'يوم واحد', two: 'يومين', few: 'أيام', many: 'يومًا', hundred: 'يوم' };

/** Arabic counting for days (mirrors the backend wording). */
export function formatDays(count) {
  return countNoun(count, DAY_FORMS);
}

/** Digits only, for wa.me links (e.g. +966551234567 → 966551234567). */
export function whatsappNumber(phone) {
  return String(phone ?? '').replace(/\D/g, '');
}

/** +966551234567 → 055 123 4567 for display; other numbers are left unchanged. */
export function formatPhone(phone) {
  const match = /^\+966(5\d)(\d{3})(\d{4})$/.exec(phone ?? '');
  return match ? `0${match[1]} ${match[2]} ${match[3]}` : (phone ?? '');
}
