/** Full details of one borrowing record (body + contextual action buttons). */
import { html } from '/shared/js/core/dom.js';
import { formatDate, formatDateTime } from '/shared/js/core/format.js';
import { bookCover } from '/shared/js/components/book-cover.js';
import { icon } from '/shared/js/components/icons.js';
import { remainingText, statusBadge } from '/shared/js/components/status.js';
import { contactButtons, emailLink, phoneLink } from './contact.js';

const SOURCE_LABELS = { public: 'الموقع العام', admin: 'لوحة الإدارة' };

export function borrowingDetailsBody(b) {
  return html`<div class="detail-hero">
      ${bookCover(b.book)}
      <div>
        <h3>${b.book.title}</h3>
        <p>${b.book.author}${b.book.isArchived ? ' — كتاب مؤرشف' : ''}</p>
        <p>${statusBadge(b.status, b.statusLabel)} ${remainingText(b)}</p>
      </div>
    </div>

    <h4 class="section-title">المستعير</h4>
    <div class="detail-box">
      <dl class="details-list">
        <div><dt>الاسم</dt><dd>${b.borrower.fullName}</dd></div>
        <div><dt>الجوال</dt><dd>${phoneLink(b.borrower.phone)}</dd></div>
        <div><dt>البريد الإلكتروني</dt><dd>${emailLink(b.borrower.email)}</dd></div>
      </dl>
      <div class="form-actions">
        ${contactButtons(b.borrower)}
        <button type="button" class="btn btn--ghost btn--sm" data-action="edit-borrower" data-id="${b.id}">${icon('edit')} تعديل بيانات المستعير</button>
        <a class="btn btn--ghost btn--sm" href="/admin/borrowers?id=${b.borrower.id}">${icon('history')} سجل المستعير</a>
      </div>
    </div>

    <h4 class="section-title">فترة الإعارة</h4>
    <dl class="details-list">
      <div><dt>تاريخ البدء</dt><dd>${formatDate(b.startDate)}</dd></div>
      <div><dt>تاريخ الإرجاع المتوقع</dt><dd>${formatDate(b.dueDate)}</dd></div>
      <div><dt>تاريخ الإرجاع الفعلي</dt><dd>${formatDate(b.returnedOn)}</dd></div>
      <div><dt>مدة الإعارة</dt><dd>${b.durationLabel}</dd></div>
      <div><dt>المتبقي</dt><dd>${b.remainingLabel}</dd></div>
      <div><dt>التمديدات</dt><dd>${b.extensionCount ? html`${b.extensionCount} (الموعد الأصلي ${formatDate(b.originalDueDate)})` : 'لا يوجد'}</dd></div>
    </dl>

    <h4 class="section-title">معلومات السجل</h4>
    <dl class="details-list">
      <div><dt>رقم المرجع</dt><dd><span class="ltr">${b.reference}</span></dd></div>
      <div><dt>مصدر الطلب</dt><dd>${SOURCE_LABELS[b.source] ?? b.source}</dd></div>
      <div><dt>تاريخ الإنشاء</dt><dd>${formatDateTime(b.createdAt)}</dd></div>
      ${b.approvedAt ? html`<div><dt>تاريخ الاعتماد</dt><dd>${formatDateTime(b.approvedAt)}${b.approvedBy ? html` — ${b.approvedBy}` : ''}</dd></div>` : ''}
      ${b.closedAt ? html`<div><dt>تاريخ الإغلاق</dt><dd>${formatDateTime(b.closedAt)}${b.closedBy ? html` — ${b.closedBy}` : ''}</dd></div>` : ''}
      ${b.cancellationReason ? html`<div><dt>سبب الإلغاء / الرفض</dt><dd>${b.cancellationReason}</dd></div>` : ''}
    </dl>

    ${b.notes ? html`<h4 class="section-title">ملاحظات</h4><p class="detail-notes detail-box">${b.notes}</p>` : ''}
    <p class="field-hint"><a href="/admin/books?history=${b.book.id}">${icon('history')} عرض سجل إعارات هذا الكتاب</a></p>`;
}

export function borrowingDetailsActions(b) {
  const id = b.id;
  return html`
    ${b.state === 'pending'
      ? html`<button type="button" class="btn btn--success" data-action="approve" data-id="${id}">${icon('check')} اعتماد الطلب</button>
          <button type="button" class="btn btn--danger-soft" data-action="reject" data-id="${id}">رفض الطلب</button>`
      : ''}
    ${b.state === 'active'
      ? html`<button type="button" class="btn btn--primary" data-action="return" data-id="${id}">${icon('return')} تسجيل الإرجاع</button>
          <button type="button" class="btn btn--secondary" data-action="extend" data-id="${id}">${icon('extend')} تمديد</button>`
      : ''}
    <button type="button" class="btn btn--secondary" data-action="edit" data-id="${id}">${icon('edit')} تعديل</button>
    ${b.state === 'pending' || b.state === 'active'
      ? html`<button type="button" class="btn btn--ghost" data-action="cancel" data-id="${id}">${icon('ban')} إلغاء</button>`
      : ''}`;
}
