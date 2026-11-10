/**
 * Client-side checks for instant feedback only. The backend re-validates
 * everything and remains the source of truth.
 */
const ARABIC_DIGITS = /[٠-٩۰-۹]/g;

export function toLatinDigits(value) {
  return String(value).replace(ARABIC_DIGITS, (digit) => {
    const code = digit.charCodeAt(0);
    return String(code >= 0x06f0 ? code - 0x06f0 : code - 0x0660);
  });
}

export function isValidPhone(value) {
  const phone = toLatinDigits(value).replace(/[\s\-().]/g, '').replace(/^00/, '+');
  return /^(?:\+?966|0)?5\d{8}$/.test(phone) || (/^\+[1-9]\d{7,14}$/.test(phone) && !phone.startsWith('+966'));
}

export function isValidEmail(value) {
  return /^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)*\.[A-Za-z]{2,}$/.test(String(value).trim());
}

/** Shows field errors ({ field: message }) next to inputs; returns true when any were shown. */
export function showFieldErrors(form, errors = {}) {
  clearFieldErrors(form);
  let first = null;
  for (const [field, message] of Object.entries(errors)) {
    const input = form.elements.namedItem(field);
    const wrapper = input?.closest?.('.field');
    const slot = form.querySelector(`[data-error-for="${CSS.escape(field)}"]`);
    if (wrapper) wrapper.classList.add('field--error');
    if (slot) slot.textContent = message;
    if (input?.setAttribute) input.setAttribute('aria-invalid', 'true');
    first ??= input;
  }
  first?.focus?.();
  return Object.keys(errors).length > 0;
}

export function clearFieldErrors(form) {
  form.querySelectorAll('.field--error').forEach((el) => el.classList.remove('field--error'));
  form.querySelectorAll('[data-error-for]').forEach((el) => {
    el.textContent = '';
  });
  form.querySelectorAll('[aria-invalid]').forEach((el) => el.removeAttribute('aria-invalid'));
}
