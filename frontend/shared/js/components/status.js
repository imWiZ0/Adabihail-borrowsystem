/** Status badges and remaining-days labels (wording comes from the API). */
import { html } from '../core/dom.js';

export const STATUS_OPTIONS = [
  { value: 'pending', label: 'بانتظار الموافقة' },
  { value: 'borrowed', label: 'معارة حاليًا (الكل)' },
  { value: 'active', label: 'نشطة' },
  { value: 'due_soon', label: 'قريبة الاستحقاق' },
  { value: 'overdue', label: 'متأخرة' },
  { value: 'returned', label: 'تم الإرجاع' },
  { value: 'cancelled', label: 'ملغاة' },
  { value: 'rejected', label: 'مرفوضة' },
];

export function statusBadge(status, label) {
  return html`<span class="badge badge--${status}">${label}</span>`;
}

export function remainingText(borrowing) {
  const tone = ['overdue', 'due_soon', 'active'].includes(borrowing.status) ? borrowing.status : 'muted';
  return html`<span class="remaining remaining--${tone}">${borrowing.remainingLabel}</span>`;
}

export function availabilityBadge(book) {
  if (book.isArchived) return html`<span class="badge badge--archived">مؤرشف</span>`;
  return book.isAvailable
    ? html`<span class="badge badge--available">متاح</span>`
    : html`<span class="badge badge--unavailable">غير متاح حاليًا</span>`;
}
