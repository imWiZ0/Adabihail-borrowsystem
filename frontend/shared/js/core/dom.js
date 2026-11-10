/**
 * DOM helpers and a safe HTML templating tag.
 *
 * `html` escapes every interpolated value unless it is itself the result of
 * `html` / `raw`, so data from the API can never inject markup (XSS).
 *
 *   setHtml(list, html`<li>${book.title}</li>`);
 */
const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;', '`': '&#96;' };

export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"'`]/g, (char) => ESCAPES[char]);
}

class SafeHtml {
  constructor(value) {
    this.value = value;
  }

  toString() {
    return this.value;
  }
}

/** Marks trusted, already-safe markup (e.g. static SVG icons). */
export function raw(markup) {
  return new SafeHtml(String(markup));
}

function render(value) {
  if (value instanceof SafeHtml) return value.value;
  if (Array.isArray(value)) return value.map(render).join('');
  if (value === null || value === undefined || value === false) return '';
  return escapeHtml(value);
}

export function html(strings, ...values) {
  let output = strings[0];
  values.forEach((value, index) => {
    output += render(value) + strings[index + 1];
  });
  return new SafeHtml(output);
}

export function setHtml(element, content) {
  element.innerHTML = render(content);
}

export const qs = (selector, root = document) => root.querySelector(selector);
export const qsa = (selector, root = document) => [...root.querySelectorAll(selector)];

/** Delegated event listener: handler(event, matchedElement). */
export function delegate(root, eventName, selector, handler) {
  root.addEventListener(eventName, (event) => {
    const target = event.target.closest(selector);
    if (target && root.contains(target)) handler(event, target);
  });
}

export function debounce(fn, wait = 300) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), wait);
  };
}

/** Toggles a button's loading state while an async task runs. */
export async function withLoading(button, task) {
  if (!button) return task();
  button.classList.add('is-loading');
  button.disabled = true;
  try {
    return await task();
  } finally {
    button.classList.remove('is-loading');
    button.disabled = false;
  }
}

/** Reads a form into a plain object of trimmed strings. */
export function formValues(form) {
  const values = {};
  for (const [key, value] of new FormData(form).entries()) {
    if (typeof value === 'string') values[key] = value.trim();
  }
  return values;
}
