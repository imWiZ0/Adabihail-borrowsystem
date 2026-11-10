/**
 * Add / edit a book, including its cover image (uploaded to MinIO through the
 * API after the book is saved). Resolves with the saved book or null.
 */
import { html, qs, setHtml } from '/shared/js/core/dom.js';
import { bookCover } from '/shared/js/components/book-cover.js';
import { icon } from '/shared/js/components/icons.js';
import { toast, toastError } from '/shared/js/components/toast.js';
import { booksService } from '../services/admin.service.js';
import { assertValid, field, openFormDialog, textareaField } from './form-dialog.js';

const MAX_COVER_MB = 5;
const ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

function coverError(file) {
  if (!file) return null;
  if (!ACCEPTED_TYPES.includes(file.type)) return 'صيغة الصورة غير مدعومة (JPG أو PNG أو WebP)';
  if (file.size > MAX_COVER_MB * 1024 * 1024) return `حجم الصورة يتجاوز ${MAX_COVER_MB} ميجابايت`;
  return null;
}

export function openBookForm({ book = null, categories = [] } = {}) {
  const isEdit = Boolean(book);
  let removeCover = false;
  let previewUrl = null;

  return openFormDialog({
    title: isEdit ? 'تعديل بيانات الكتاب' : 'إضافة كتاب جديد',
    size: 'lg',
    submitLabel: isEdit ? 'حفظ التعديلات' : 'إضافة الكتاب',
    body: html`<div class="cover-editor">
        <div class="cover-editor__preview" data-cover-preview>${bookCover(book ?? { id: 0, title: 'غلاف الكتاب', author: '' })}</div>
        <div class="cover-editor__controls">
          <label class="label" for="f-cover">صورة الغلاف</label>
          <input class="input" id="f-cover" name="cover" type="file" accept="image/jpeg,image/png,image/webp" />
          <span class="field-hint">JPG أو PNG أو WebP — بحد أقصى ${MAX_COVER_MB} ميجابايت. تُحفظ الصور في MinIO.</span>
          <span class="field-error" data-error-for="cover"></span>
          ${book?.coverUrl ? html`<button type="button" class="btn btn--danger-soft btn--sm" data-remove-cover>${icon('trash')} إزالة الغلاف الحالي</button>` : ''}
        </div>
      </div>
      <div class="form-grid form-grid--2">
        ${field({ name: 'title', label: 'عنوان الكتاب', value: book?.title, required: true, full: true, attrs: { maxlength: 200 } })}
        ${field({ name: 'author', label: 'المؤلف', value: book?.author, required: true, attrs: { maxlength: 150 } })}
        <div class="field">
          <label class="label" for="f-categoryId">التصنيف</label>
          <select class="select" id="f-categoryId" name="categoryId">
            <option value="">بدون تصنيف</option>
            ${categories.map((category) => html`<option value="${category.id}" ${book?.category?.id === category.id ? 'selected' : ''}>${category.name}</option>`)}
          </select>
          <span class="field-error" data-error-for="categoryId"></span>
        </div>
        ${field({ name: 'totalCopies', label: 'عدد النسخ', type: 'number', value: book?.totalCopies ?? 1, required: true, attrs: { min: 1, max: 1000 } })}
        ${field({ name: 'publisher', label: 'الناشر', value: book?.publisher ?? '', attrs: { maxlength: 150 } })}
        ${field({ name: 'publicationYear', label: 'سنة النشر', type: 'number', value: book?.publicationYear ?? '', attrs: { min: 1, max: 2100 } })}
        ${field({ name: 'isbn', label: 'ISBN', value: book?.isbn ?? '', ltr: true, attrs: { maxlength: 20 } })}
        ${textareaField({ name: 'description', label: 'وصف الكتاب', value: book?.description ?? '', rows: 5 })}
      </div>`,
    onOpen(form) {
      const preview = qs('[data-cover-preview]', form);
      form.elements.cover.addEventListener('change', () => {
        const file = form.elements.cover.files[0];
        const error = coverError(file);
        qs('[data-error-for="cover"]', form).textContent = error ?? '';
        if (previewUrl) URL.revokeObjectURL(previewUrl);
        if (file && !error) {
          previewUrl = URL.createObjectURL(file);
          setHtml(preview, html`<div class="cover"><img src="${previewUrl}" alt="معاينة الغلاف" /></div>`);
          removeCover = false;
        }
      });
      qs('[data-remove-cover]', form)?.addEventListener('click', (event) => {
        removeCover = true;
        form.elements.cover.value = '';
        setHtml(preview, bookCover({ ...book, coverUrl: null }));
        event.currentTarget.disabled = true;
      });
    },
    async onSubmit(values, form) {
      const file = form.elements.cover.files[0];
      const errors = {};
      if (!values.title) errors.title = 'يرجى إدخال عنوان الكتاب';
      if (!values.author || values.author.length < 2) errors.author = 'يرجى إدخال اسم المؤلف';
      if (!Number.isInteger(Number(values.totalCopies)) || Number(values.totalCopies) < 1) errors.totalCopies = 'عدد النسخ يجب أن يكون 1 على الأقل';
      const fileError = coverError(file);
      if (fileError) errors.cover = fileError;
      assertValid(errors);

      const payload = {
        title: values.title,
        author: values.author,
        description: values.description,
        categoryId: values.categoryId ? Number(values.categoryId) : null,
        totalCopies: Number(values.totalCopies),
        publisher: values.publisher || null,
        publicationYear: values.publicationYear ? Number(values.publicationYear) : null,
        isbn: values.isbn || null,
      };
      let saved = isEdit ? await booksService.update(book.id, payload) : await booksService.create(payload);

      // The book is saved at this point; a failed image upload is reported but not fatal.
      try {
        if (file) saved = await booksService.uploadCover(saved.id, file);
        else if (removeCover && isEdit) saved = await booksService.removeCover(saved.id);
      } catch (error) {
        toastError(`تم حفظ الكتاب، لكن تعذر تحديث الغلاف: ${error.message}`);
      }
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      toast(isEdit ? 'تم حفظ بيانات الكتاب' : 'تمت إضافة الكتاب');
      return saved;
    },
  });
}
