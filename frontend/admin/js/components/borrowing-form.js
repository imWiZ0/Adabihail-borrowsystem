/**
 * Add a borrowing manually, or edit an existing record's dates and notes.
 * Both resolve with the saved borrowing, or null when dismissed.
 */
import { html, qs } from '/shared/js/core/dom.js';
import { addDays, formatDate } from '/shared/js/core/format.js';
import { isValidEmail, isValidPhone, toLatinDigits } from '/shared/js/core/validators.js';
import { toast } from '/shared/js/components/toast.js';
import { libraryToday } from '../core/library-clock.js';
import { booksService, borrowersService, borrowingsService } from '../services/admin.service.js';
import { assertValid, field, openFormDialog, textareaField } from './form-dialog.js';

function periodErrors(values) {
  const errors = {};
  if (!values.startDate) errors.startDate = 'يرجى تحديد تاريخ البدء';
  if (!values.dueDate) errors.dueDate = 'يرجى تحديد تاريخ الإرجاع المتوقع';
  else if (values.startDate && values.dueDate <= values.startDate) errors.dueDate = 'يجب أن يكون بعد تاريخ البدء';
  return errors;
}

/** Looks up an existing borrower by mobile number and pre-fills their details. */
async function lookupBorrower(form) {
  const note = qs('[data-lookup-note]', form);
  const phone = form.elements.phone.value.trim();
  note.textContent = '';
  if (!isValidPhone(phone)) return;

  const digits = toLatinDigits(phone).replace(/\D/g, '').replace(/^0+/, '').replace(/^966/, '');
  try {
    const { items } = await borrowersService.list({ search: digits, pageSize: 5 });
    const match = items.find((borrower) => borrower.phone.endsWith(digits));
    if (!match) return;
    if (!form.elements.fullName.value.trim()) form.elements.fullName.value = match.fullName;
    if (!form.elements.email.value.trim()) form.elements.email.value = match.email;
    note.textContent = `مستعير مسجل مسبقًا (${match.totalBorrowings} إعارة سابقة) — سيتم تحديث بياناته بما تدخله هنا.`;
  } catch {
    // Lookup is a convenience only.
  }
}

export async function openCreateBorrowingForm({ bookId } = {}) {
  const [today, { items: books }] = await Promise.all([libraryToday(), booksService.options()]);
  const activeBooks = books.filter((book) => !book.isArchived);

  return openFormDialog({
    title: 'إضافة إعارة يدويًا',
    size: 'lg',
    submitLabel: 'حفظ الإعارة',
    body: html`<h3 class="section-title">بيانات المستعير</h3>
      <div class="form-grid form-grid--2">
        ${field({ name: 'phone', label: 'رقم الجوال', type: 'tel', required: true, ltr: true, hint: 'يُستخدم لتمييز المستعير، وتُملأ بياناته تلقائيًا إن كان مسجلًا', attrs: { maxlength: 20, placeholder: '05XXXXXXXX' } })}
        ${field({ name: 'email', label: 'البريد الإلكتروني', type: 'email', required: true, ltr: true, attrs: { maxlength: 254 } })}
        ${field({ name: 'fullName', label: 'الاسم الكامل', required: true, full: true, attrs: { maxlength: 120 } })}
        <p class="lookup-note field--full" data-lookup-note aria-live="polite"></p>
      </div>
      <h3 class="section-title">الكتاب والفترة</h3>
      <div class="form-grid form-grid--2">
        <div class="field field--full">
          <label class="label" for="f-bookId">الكتاب<span class="required" aria-hidden="true">*</span></label>
          <select class="select" id="f-bookId" name="bookId" required>
            <option value="">اختر كتابًا</option>
            ${activeBooks.map((book) => html`<option value="${book.id}" ${String(book.id) === String(bookId) ? 'selected' : ''}>${book.title} — ${book.author}</option>`)}
          </select>
          <span class="field-error" data-error-for="bookId"></span>
        </div>
        ${field({ name: 'startDate', label: 'تاريخ البدء', type: 'date', value: today, required: true })}
        ${field({ name: 'dueDate', label: 'تاريخ الإرجاع المتوقع', type: 'date', value: addDays(today, 14), required: true })}
        <div class="field field--full">
          <label class="label" for="f-state">حالة السجل</label>
          <select class="select" id="f-state" name="state">
            <option value="active">نشطة — تم تسليم الكتاب للمستعير</option>
            <option value="pending">بانتظار الموافقة — طلب لم يُسلَّم بعد</option>
          </select>
        </div>
        ${textareaField({ name: 'notes', label: 'ملاحظات (اختياري)' })}
      </div>`,
    onOpen(form) {
      form.elements.phone.addEventListener('change', () => lookupBorrower(form));
      form.elements.startDate.addEventListener('change', () => {
        const { startDate, dueDate } = form.elements;
        if (startDate.value && (!dueDate.value || dueDate.value <= startDate.value)) dueDate.value = addDays(startDate.value, 14);
      });
    },
    async onSubmit(values) {
      const errors = periodErrors(values);
      if (!values.bookId) errors.bookId = 'يرجى اختيار الكتاب';
      if (values.fullName.length < 3) errors.fullName = 'يرجى إدخال الاسم الكامل';
      if (!isValidPhone(values.phone)) errors.phone = 'رقم الجوال غير صالح';
      if (!isValidEmail(values.email)) errors.email = 'البريد الإلكتروني غير صالح';
      assertValid(errors);
      const saved = await borrowingsService.create({ ...values, bookId: Number(values.bookId) });
      toast(`تمت إضافة الإعارة ${saved.reference}`);
      return saved;
    },
  });
}

export function openEditBorrowingForm(borrowing) {
  const isOpen = borrowing.state === 'pending' || borrowing.state === 'active';
  const isReturned = borrowing.state === 'returned';
  const canEditDates = isOpen || isReturned;

  return openFormDialog({
    title: `تعديل الإعارة ${borrowing.reference}`,
    submitLabel: 'حفظ التعديلات',
    body: html`<div class="detail-box">
        <strong>${borrowing.book.title}</strong> — ${borrowing.borrower.fullName}
      </div>
      ${canEditDates
        ? html`<div class="form-grid form-grid--2">
            ${field({ name: 'startDate', label: 'تاريخ البدء', type: 'date', value: borrowing.startDate, required: true })}
            ${field({ name: 'dueDate', label: 'تاريخ الإرجاع المتوقع', type: 'date', value: borrowing.dueDate, required: true })}
            ${isReturned ? field({ name: 'returnedOn', label: 'تاريخ الإرجاع الفعلي', type: 'date', value: borrowing.returnedOn, required: true }) : ''}
          </div>`
        : html`<p class="field-hint">لا يمكن تعديل تواريخ سجل ${borrowing.statusLabel}. يمكنك تعديل الملاحظات فقط.</p>`}
      ${textareaField({ name: 'notes', label: 'ملاحظات', value: borrowing.notes })}
      ${borrowing.originalDueDate !== borrowing.dueDate
        ? html`<p class="field-hint">تاريخ الإرجاع الأصلي: ${formatDate(borrowing.originalDueDate)}</p>`
        : ''}`,
    async onSubmit(values) {
      const payload = { notes: values.notes };
      if (canEditDates) {
        assertValid(periodErrors(values));
        if (values.startDate !== borrowing.startDate) payload.startDate = values.startDate;
        if (values.dueDate !== borrowing.dueDate) payload.dueDate = values.dueDate;
        if (isReturned && values.returnedOn !== borrowing.returnedOn) payload.returnedOn = values.returnedOn;
      }
      const saved = await borrowingsService.update(borrowing.id, payload);
      toast('تم حفظ التعديلات');
      return saved;
    },
  });
}
