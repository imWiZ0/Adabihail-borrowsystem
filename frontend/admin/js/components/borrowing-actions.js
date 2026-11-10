/**
 * All borrowing actions (view, approve, reject, return, extend, edit, cancel)
 * in one place, so every table and panel behaves the same way.
 *
 *   bindBorrowingActions(container, { onChange: reload });
 */
import { delegate, html } from '/shared/js/core/dom.js';
import { addDays, formatDate, formatDays } from '/shared/js/core/format.js';
import { confirmDialog, openDialog } from '/shared/js/components/dialog.js';
import { toast, toastError } from '/shared/js/components/toast.js';
import { libraryToday } from '../core/library-clock.js';
import { borrowingsService } from '../services/admin.service.js';
import { openBorrowerForm } from './borrower-form.js';
import { openEditBorrowingForm } from './borrowing-form.js';
import { borrowingDetailsActions, borrowingDetailsBody } from './borrowing-details.js';
import { assertValid, field, openFormDialog } from './form-dialog.js';
import { refreshPendingBadge } from './layout.js';

async function approve(b) {
  const { confirmed } = await confirmDialog({
    title: 'اعتماد طلب الاستعارة',
    message: `اعتماد طلب «${b.borrower.fullName}» لاستعارة «${b.book.title}» من ${formatDate(b.startDate)} حتى ${formatDate(b.dueDate)}؟`,
    confirmLabel: 'اعتماد',
    tone: 'success',
  });
  if (!confirmed) return false;
  await borrowingsService.approve(b.id);
  toast('تم اعتماد الطلب وأصبحت الإعارة نشطة');
  return true;
}

async function closeWithReason(b, { title, message, confirmLabel, call, success }) {
  const { confirmed, reason } = await confirmDialog({ title, message, confirmLabel, tone: 'danger', reasonLabel: 'السبب (اختياري)' });
  if (!confirmed) return false;
  await call(b.id, reason);
  toast(success);
  return true;
}

async function markReturned(b) {
  const today = await libraryToday();
  const saved = await openFormDialog({
    title: 'تسجيل إرجاع الكتاب',
    size: 'sm',
    submitLabel: 'تأكيد الإرجاع',
    body: html`<p>«${b.book.title}» — ${b.borrower.fullName}</p>
      ${field({ name: 'returnedOn', label: 'تاريخ الإرجاع الفعلي', type: 'date', value: today, required: true, attrs: { min: b.startDate, max: today } })}`,
    async onSubmit(values) {
      assertValid(values.returnedOn ? {} : { returnedOn: 'يرجى تحديد تاريخ الإرجاع' });
      const result = await borrowingsService.markReturned(b.id, values.returnedOn);
      toast('تم تسجيل إرجاع الكتاب');
      return result;
    },
  });
  return Boolean(saved);
}

async function extend(b) {
  const suggestions = [7, 14, 30];
  const saved = await openFormDialog({
    title: 'تمديد فترة الإعارة',
    size: 'sm',
    submitLabel: 'تمديد',
    body: html`<p>تاريخ الإرجاع الحالي: <strong>${formatDate(b.dueDate)}</strong> (${b.remainingLabel})</p>
      <div class="quick-days">
        ${suggestions.map((days) => html`<button type="button" class="chip" data-days="${days}">+ ${formatDays(days)}</button>`)}
      </div>
      ${field({ name: 'dueDate', label: 'تاريخ الإرجاع الجديد', type: 'date', value: addDays(b.dueDate, 7), required: true, attrs: { min: addDays(b.dueDate, 1) } })}`,
    onOpen(form) {
      form.querySelectorAll('[data-days]').forEach((button) => {
        button.addEventListener('click', () => {
          form.elements.dueDate.value = addDays(b.dueDate, Number(button.dataset.days));
        });
      });
    },
    async onSubmit(values) {
      assertValid(values.dueDate > b.dueDate ? {} : { dueDate: 'يجب أن يكون بعد تاريخ الإرجاع الحالي' });
      const result = await borrowingsService.extend(b.id, { dueDate: values.dueDate });
      toast(`تم التمديد حتى ${formatDate(result.dueDate)}`);
      return result;
    },
  });
  return Boolean(saved);
}

const HANDLERS = {
  approve,
  reject: (b) =>
    closeWithReason(b, {
      title: 'رفض طلب الاستعارة',
      message: `رفض طلب «${b.borrower.fullName}» لكتاب «${b.book.title}»؟`,
      confirmLabel: 'رفض الطلب',
      call: borrowingsService.reject,
      success: 'تم رفض الطلب',
    }),
  cancel: (b) =>
    closeWithReason(b, {
      title: 'إلغاء الإعارة',
      message: `إلغاء سجل «${b.reference}» الخاص بـ«${b.borrower.fullName}»؟ لا يمكن التراجع عن الإلغاء.`,
      confirmLabel: 'إلغاء السجل',
      call: borrowingsService.cancel,
      success: 'تم إلغاء السجل',
    }),
  return: markReturned,
  extend,
  edit: async (b) => Boolean(await openEditBorrowingForm(b)),
  'edit-borrower': async (b) => Boolean(await openBorrowerForm(b.borrower)),
  view: (b, context) => openDetails(b, context),
};

/** Runs an action for a borrowing id. Returns true when data changed. */
export async function runBorrowingAction(action, id, context = {}) {
  const handler = HANDLERS[action];
  if (!handler) return false;
  try {
    const borrowing = await borrowingsService.get(id);
    const changed = await handler(borrowing, context);
    if (changed) {
      refreshPendingBadge();
      await context.onChange?.();
    }
    return changed;
  } catch (error) {
    toastError(error);
    return false;
  }
}

function openDetails(borrowing, context) {
  const dialog = openDialog({
    title: `تفاصيل الإعارة ${borrowing.reference}`,
    size: 'lg',
    body: borrowingDetailsBody(borrowing),
    footer: borrowingDetailsActions(borrowing),
  });
  const render = (b) => {
    dialog.setBody(borrowingDetailsBody(b));
    dialog.element.querySelector('.dialog__footer').innerHTML = borrowingDetailsActions(b).toString();
  };

  delegate(dialog.element, 'click', '[data-action]', async (event, button) => {
    event.preventDefault();
    const changed = await runBorrowingAction(button.dataset.action, Number(button.dataset.id), {
      onChange: context.onChange,
    });
    if (changed && dialog.element.open) {
      try {
        render(await borrowingsService.get(borrowing.id));
      } catch (error) {
        toastError(error);
      }
    }
  });
  return false; // opening details changes nothing by itself
}

/** Delegated click handling for every [data-action][data-id] inside `root`. */
export function bindBorrowingActions(root, context) {
  delegate(root, 'click', '[data-action][data-id]', (event, button) => {
    event.preventDefault();
    if (button.disabled) return;
    runBorrowingAction(button.dataset.action, Number(button.dataset.id), context);
  });
}
