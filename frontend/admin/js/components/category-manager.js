/** Dialog for creating, renaming and deleting book categories. */
import { delegate, html, qs, setHtml, withLoading } from '/shared/js/core/dom.js';
import { formatNumber } from '/shared/js/core/format.js';
import { confirmDialog, openDialog } from '/shared/js/components/dialog.js';
import { icon } from '/shared/js/components/icons.js';
import { toast, toastError } from '/shared/js/components/toast.js';
import { categoriesService } from '../services/admin.service.js';

export function openCategoryManager({ onChange } = {}) {
  let changed = false;
  const dialog = openDialog({
    title: 'إدارة التصنيفات',
    body: html`<form class="category-row" data-add-form>
        <label class="visually-hidden" for="new-category">اسم التصنيف الجديد</label>
        <input class="input" id="new-category" name="name" maxlength="80" placeholder="اسم تصنيف جديد" required />
        <button class="btn btn--primary" type="submit">${icon('plus')} إضافة</button>
      </form>
      <p class="field-error" data-category-error></p>
      <div data-category-list><div class="spinner"></div></div>`,
    onClose: () => {
      if (changed) onChange?.();
    },
  });

  const list = qs('[data-category-list]', dialog.element);
  const errorEl = qs('[data-category-error]', dialog.element);

  async function refresh() {
    try {
      const { items } = await categoriesService.list();
      setHtml(
        list,
        items.length
          ? items.map(
              (category) => html`<div class="category-row" data-category-id="${category.id}">
                <input class="input" value="${category.name}" maxlength="80" aria-label="اسم التصنيف" />
                <span class="category-row__count">${formatNumber(category.bookCount)} كتاب</span>
                <button type="button" class="btn btn--secondary btn--sm" data-rename>حفظ</button>
                <button type="button" class="btn btn--ghost btn--sm btn--icon" data-delete title="حذف">${icon('trash')}</button>
              </div>`,
            )
          : html`<p class="field-hint">لا توجد تصنيفات بعد.</p>`,
      );
    } catch (error) {
      toastError(error);
    }
  }

  const run = async (button, task, message) => {
    errorEl.textContent = '';
    await withLoading(button, async () => {
      try {
        await task();
        changed = true;
        toast(message);
        await refresh();
      } catch (error) {
        errorEl.textContent = error.details?.name ?? error.message;
      }
    });
  };

  qs('[data-add-form]', dialog.element).addEventListener('submit', (event) => {
    event.preventDefault();
    const input = event.currentTarget.elements.name;
    run(event.submitter, async () => {
      await categoriesService.create(input.value.trim());
      input.value = '';
    }, 'تمت إضافة التصنيف');
  });

  delegate(list, 'click', '[data-rename]', (_event, button) => {
    const rowEl = button.closest('[data-category-id]');
    run(button, () => categoriesService.update(rowEl.dataset.categoryId, qs('input', rowEl).value.trim()), 'تم تحديث التصنيف');
  });

  delegate(list, 'click', '[data-delete]', async (_event, button) => {
    const rowEl = button.closest('[data-category-id]');
    const { confirmed } = await confirmDialog({
      title: 'حذف التصنيف',
      message: `حذف تصنيف «${qs('input', rowEl).value}»؟ ستصبح كتبه بدون تصنيف.`,
      confirmLabel: 'حذف',
      tone: 'danger',
    });
    if (confirmed) run(button, () => categoriesService.remove(rowEl.dataset.categoryId), 'تم حذف التصنيف');
  });

  refresh();
}
