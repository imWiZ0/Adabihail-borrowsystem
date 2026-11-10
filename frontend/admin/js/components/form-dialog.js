/**
 * A dialog wrapping a form: handles submit, loading state and API errors
 * (field errors are shown next to inputs, other errors in an alert).
 *
 * `onSubmit(values, form)` may return false to keep the dialog open; any other
 * value closes it and resolves the returned promise with that value. The
 * promise resolves with null when the dialog is dismissed.
 */
import { formValues, html, withLoading } from '/shared/js/core/dom.js';
import { clearFieldErrors, showFieldErrors } from '/shared/js/core/validators.js';
import { openDialog } from '/shared/js/components/dialog.js';

let formCounter = 0;

export function openFormDialog({ title, body, size = 'md', submitLabel = 'حفظ', submitTone = 'primary', onSubmit, onOpen }) {
  return new Promise((resolve) => {
    const formId = `dialog-form-${(formCounter += 1)}`;
    let result = null;

    const dialog = openDialog({
      title,
      size,
      body: html`<form id="${formId}" class="form-grid" novalidate>
        <div class="alert alert--error" data-form-alert role="alert" hidden></div>
        ${body}
      </form>`,
      footer: html`<button type="submit" form="${formId}" class="btn btn--${submitTone}" data-submit>${submitLabel}</button>
        <button type="button" class="btn btn--secondary" data-dialog-close>إلغاء</button>`,
      onClose: () => resolve(result),
    });

    const form = dialog.element.querySelector('form');
    const alertBox = form.querySelector('[data-form-alert]');
    const submitButton = dialog.element.querySelector('[data-submit]');

    const showError = (message) => {
      alertBox.textContent = message;
      alertBox.hidden = !message;
    };

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      clearFieldErrors(form);
      showError('');
      await withLoading(submitButton, async () => {
        try {
          const value = await onSubmit(formValues(form), form);
          if (value === false) return;
          result = value ?? true;
          dialog.close();
        } catch (error) {
          if (error.details) showFieldErrors(form, error.details);
          showError(error.message);
        }
      });
    });

    onOpen?.(form, dialog);
  });
}

/** Throws a form error (shown next to the fields) when client-side checks fail. */
export function assertValid(errors) {
  if (Object.keys(errors).length === 0) return;
  const error = new Error('يرجى تصحيح الحقول المحددة');
  error.details = errors;
  throw error;
}

/** Renders extra input attributes from an object, e.g. { min: '2026-01-01', maxlength: 20 }. */
function attributes(attrs) {
  return Object.entries(attrs)
    .filter(([, value]) => value !== undefined && value !== null && value !== false)
    .map(([key, value]) => html` ${key}="${value}"`);
}

/** Builds a labelled form field with an error slot. */
export function field({ name, label, type = 'text', value = '', required = false, hint = '', attrs = {}, full = false, ltr = false }) {
  return html`<div class="field ${full ? 'field--full' : ''}">
    <label class="label" for="f-${name}">${label}${required ? html`<span class="required" aria-hidden="true">*</span>` : ''}</label>
    <input class="input ${ltr ? 'ltr-input' : ''}" id="f-${name}" name="${name}" type="${type}" value="${value ?? ''}" ${required ? 'required' : ''}${attributes(attrs)} />
    ${hint ? html`<span class="field-hint">${hint}</span>` : ''}
    <span class="field-error" data-error-for="${name}"></span>
  </div>`;
}

export function textareaField({ name, label, value = '', rows = 3 }) {
  return html`<div class="field field--full">
    <label class="label" for="f-${name}">${label}</label>
    <textarea class="textarea" id="f-${name}" name="${name}" rows="${rows}" maxlength="2000">${value ?? ''}</textarea>
    <span class="field-error" data-error-for="${name}"></span>
  </div>`;
}
