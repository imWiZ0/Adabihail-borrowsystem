/** Non-blocking notifications announced to screen readers. */
import { html, setHtml } from '../core/dom.js';
import { icon } from './icons.js';

let region;

function getRegion() {
  if (!region) {
    region = document.createElement('div');
    region.className = 'toast-region';
    region.setAttribute('role', 'status');
    region.setAttribute('aria-live', 'polite');
    document.body.append(region);
  }
  return region;
}

export function toast(message, type = 'success', { duration = 4000 } = {}) {
  const element = document.createElement('div');
  element.className = `toast toast--${type}`;
  setHtml(element, html`${icon(type === 'error' ? 'alert' : 'checkCircle')}<span>${message}</span>`);
  getRegion().append(element);
  setTimeout(() => {
    element.classList.add('is-leaving');
    setTimeout(() => element.remove(), 220);
  }, duration);
}

export const toastError = (error) => toast(error?.message ?? String(error), 'error', { duration: 6000 });
