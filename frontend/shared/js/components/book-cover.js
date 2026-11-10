/** Book cover image, or a generated typographic cover when none was uploaded. */
import { html } from '../core/dom.js';

export function bookCover(book, { size = '', eager = false } = {}) {
  const sizeClass = size ? `cover--${size}` : '';
  if (book.coverUrl) {
    return html`<div class="cover ${sizeClass}">
      <img src="${book.coverUrl}" alt="غلاف كتاب ${book.title}" loading="${eager ? 'eager' : 'lazy'}" decoding="async" />
    </div>`;
  }
  const hue = Number(book.id ?? 0) % 6;
  return html`<div class="cover cover--placeholder cover--hue-${hue} ${sizeClass}" role="img" aria-label="غلاف كتاب ${book.title}">
    <span class="cover__title">${book.title}</span>
    <span class="cover__author">${book.author ?? ''}</span>
  </div>`;
}
