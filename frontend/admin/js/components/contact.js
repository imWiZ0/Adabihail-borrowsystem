/** Quick contact links (call, WhatsApp, e-mail) for a borrower. */
import { html } from '/shared/js/core/dom.js';
import { formatPhone, whatsappNumber } from '/shared/js/core/format.js';
import { icon } from '/shared/js/components/icons.js';

export function phoneLink(phone) {
  return html`<a class="ltr" href="tel:${phone}" title="اتصال">${formatPhone(phone)}</a>`;
}

export function emailLink(email) {
  return html`<a class="ltr" href="mailto:${email}" title="إرسال بريد">${email}</a>`;
}

export function contactButtons(borrower) {
  return html`<div class="contact-links">
    <a class="btn btn--secondary btn--sm" href="tel:${borrower.phone}">${icon('phone')} اتصال</a>
    <a class="btn btn--secondary btn--sm" href="https://wa.me/${whatsappNumber(borrower.phone)}" target="_blank" rel="noopener noreferrer">${icon('whatsapp')} واتساب</a>
    <a class="btn btn--secondary btn--sm" href="mailto:${borrower.email}">${icon('mail')} بريد</a>
  </div>`;
}
