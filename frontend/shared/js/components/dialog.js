/**
 * Modal dialogs built on the native <dialog> element (focus trapping, Esc to
 * close and the top layer come for free).
 *
 *   const dialog = openDialog({ title: 'عنوان', body: html`...`, footer: html`...` });
 *   dialog.element.querySelector(...); dialog.close();
 */
import { html, setHtml } from '../core/dom.js';
import { icon } from './icons.js';

let dialogCounter = 0;

export function openDialog({ title, body, footer, size = 'md', onClose } = {}) {
  const element = document.createElement('dialog');
  const titleId = `dialog-title-${(dialogCounter += 1)}`;
  element.className = `dialog dialog--${size}`;
  element.setAttribute('aria-labelledby', titleId);
  setHtml(
    element,
    html`<header class="dialog__header">
        <h2 class="dialog__title" id="${titleId}">${title}</h2>
        <button type="button" class="dialog__close" data-dialog-close aria-label="إغلاق">${icon('close')}</button>
      </header>
      <div class="dialog__body">${body}</div>
      ${footer ? html`<footer class="dialog__footer">${footer}</footer>` : ''}`,
  );
  document.body.append(element);

  const close = () => {
    if (element.open) element.close();
  };

  element.addEventListener('close', () => {
    onClose?.();
    element.remove();
  });
  element.addEventListener('click', (event) => {
    if (event.target.closest('[data-dialog-close]')) close();
    // A click on the backdrop lands on the <dialog> element itself.
    if (event.target === element) close();
  });

  element.showModal();
  return {
    element,
    body: element.querySelector('.dialog__body'),
    close,
    setBody(content) {
      setHtml(element.querySelector('.dialog__body'), content);
    },
  };
}

/**
 * Promise-based confirmation. With `reasonLabel`, an optional text area is shown
 * and its value is returned as `reason`.
 */
export function confirmDialog({ title, message, confirmLabel = 'تأكيد', tone = 'primary', reasonLabel } = {}) {
  return new Promise((resolve) => {
    let result = { confirmed: false, reason: '' };
    const dialog = openDialog({
      title,
      size: 'sm',
      body: html`<p>${message}</p>
        ${reasonLabel
          ? html`<div class="field">
              <label class="label" for="confirm-reason">${reasonLabel}</label>
              <textarea class="textarea" id="confirm-reason" maxlength="500" rows="3"></textarea>
            </div>`
          : ''}`,
      footer: html`<button type="button" class="btn btn--${tone}" data-confirm>${confirmLabel}</button>
        <button type="button" class="btn btn--secondary" data-dialog-close>تراجع</button>`,
      onClose: () => resolve(result),
    });
    dialog.element.querySelector('[data-confirm]').addEventListener('click', () => {
      result = { confirmed: true, reason: dialog.element.querySelector('#confirm-reason')?.value.trim() ?? '' };
      dialog.close();
    });
  });
}
