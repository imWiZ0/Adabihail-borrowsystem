/** Edit a borrower's contact details. Resolves with the updated borrower or null. */
import { html } from '/shared/js/core/dom.js';
import { isValidEmail, isValidPhone } from '/shared/js/core/validators.js';
import { toast } from '/shared/js/components/toast.js';
import { borrowersService } from '../services/admin.service.js';
import { assertValid, field, openFormDialog, textareaField } from './form-dialog.js';

export function openBorrowerForm(borrower) {
  return openFormDialog({
    title: 'تعديل بيانات المستعير',
    body: html`<div class="form-grid form-grid--2">
      ${field({ name: 'fullName', label: 'الاسم الكامل', value: borrower.fullName, required: true, full: true, attrs: { maxlength: 120 } })}
      ${field({ name: 'phone', label: 'رقم الجوال', type: 'tel', value: borrower.phone, required: true, ltr: true, attrs: { maxlength: 20 } })}
      ${field({ name: 'email', label: 'البريد الإلكتروني', type: 'email', value: borrower.email, required: true, ltr: true, attrs: { maxlength: 254 } })}
      ${textareaField({ name: 'notes', label: 'ملاحظات داخلية', value: borrower.notes ?? '' })}
    </div>`,
    async onSubmit(values) {
      const errors = {};
      if (values.fullName.length < 3) errors.fullName = 'يرجى إدخال الاسم الكامل';
      if (!isValidPhone(values.phone)) errors.phone = 'رقم الجوال غير صالح';
      if (!isValidEmail(values.email)) errors.email = 'البريد الإلكتروني غير صالح';
      assertValid(errors);
      const updated = await borrowersService.update(borrower.id, values);
      toast('تم تحديث بيانات المستعير');
      return updated;
    },
  });
}
