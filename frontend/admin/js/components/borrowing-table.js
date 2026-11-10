/**
 * Borrowing records table. Rows carry data-id; buttons carry data-action, so a
 * page binds behaviour once with bindBorrowingActions().
 */
import { html } from '/shared/js/core/dom.js';
import { formatDate } from '/shared/js/core/format.js';
import { bookCover } from '/shared/js/components/book-cover.js';
import { icon } from '/shared/js/components/icons.js';
import { remainingText, statusBadge } from '/shared/js/components/status.js';
import { emailLink, phoneLink } from './contact.js';

/** Context buttons for a record, depending on its stored state. */
export function quickActions(borrowing) {
  const buttons = [];
  if (borrowing.state === 'pending') {
    buttons.push(html`<button type="button" class="btn btn--success btn--sm" data-action="approve" data-id="${borrowing.id}">${icon('check')} اعتماد</button>`);
    buttons.push(html`<button type="button" class="btn btn--danger-soft btn--sm" data-action="reject" data-id="${borrowing.id}">رفض</button>`);
  }
  if (borrowing.state === 'active') {
    buttons.push(html`<button type="button" class="btn btn--primary btn--sm" data-action="return" data-id="${borrowing.id}">${icon('return')} إرجاع</button>`);
    buttons.push(html`<button type="button" class="btn btn--secondary btn--sm" data-action="extend" data-id="${borrowing.id}">تمديد</button>`);
  }
  return buttons;
}

function row(borrowing, { compact }) {
  return html`<tr data-id="${borrowing.id}">
    <td>
      <span class="cell-strong">${borrowing.borrower.fullName}</span>
      <span class="reference">${borrowing.reference}</span>
    </td>
    <td class="nowrap contact-cell">${phoneLink(borrowing.borrower.phone)}</td>
    ${compact ? '' : html`<td class="contact-cell">${emailLink(borrowing.borrower.email)}</td>`}
    <td>
      <div class="book-cell">
        ${compact ? '' : bookCover(borrowing.book, { size: 'sm' })}
        <span><span class="cell-strong">${borrowing.book.title}</span>
        ${borrowing.book.isArchived ? html`<span class="cell-sub">كتاب مؤرشف</span>` : ''}</span>
      </div>
    </td>
    <td class="nowrap">${formatDate(borrowing.startDate, { short: true })}</td>
    <td class="nowrap">
      ${formatDate(borrowing.dueDate, { short: true })}
      ${borrowing.extensionCount ? html`<span class="cell-sub">مُدّدت ${borrowing.extensionCount} مرة</span>` : ''}
    </td>
    <td class="nowrap">${formatDate(borrowing.returnedOn, { short: true })}</td>
    <td class="nowrap">${borrowing.durationLabel}</td>
    <td>${remainingText(borrowing)}</td>
    <td>${statusBadge(borrowing.status, borrowing.statusLabel)}</td>
    <td class="cell-actions">
      ${compact ? '' : quickActions(borrowing)}
      <button type="button" class="btn btn--ghost btn--sm" data-action="view" data-id="${borrowing.id}" title="عرض التفاصيل">${icon('eye')} التفاصيل</button>
    </td>
  </tr>`;
}

export function borrowingTable(items, { compact = false, emptyMessage = 'لا توجد سجلات إعارة مطابقة' } = {}) {
  if (!items.length) {
    return html`<div class="empty-state">${icon('inbox')}<p class="empty-state__title">${emptyMessage}</p></div>`;
  }
  return html`<div class="table-wrap">
    <table class="table ${compact ? 'table--compact' : ''}">
      <thead>
        <tr>
          <th scope="col">المستعير</th>
          <th scope="col">الجوال</th>
          ${compact ? '' : html`<th scope="col">البريد الإلكتروني</th>`}
          <th scope="col">الكتاب</th>
          <th scope="col">تاريخ البدء</th>
          <th scope="col">الإرجاع المتوقع</th>
          <th scope="col">الإرجاع الفعلي</th>
          <th scope="col">المدة</th>
          <th scope="col">المتبقي</th>
          <th scope="col">الحالة</th>
          <th scope="col"><span class="visually-hidden">إجراءات</span></th>
        </tr>
      </thead>
      <tbody>${items.map((item) => row(item, { compact }))}</tbody>
    </table>
  </div>`;
}
