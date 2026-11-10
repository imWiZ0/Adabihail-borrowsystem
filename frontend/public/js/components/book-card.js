/** Catalogue card used on the home and books pages. */
import { html } from '/shared/js/core/dom.js';
import { bookCover } from '/shared/js/components/book-cover.js';
import { availabilityBadge } from '/shared/js/components/status.js';

export function bookCard(book) {
  const detailsUrl = `/book-details?id=${book.id}`;
  return html`<article class="book-card">
    <a class="book-card__cover" href="${detailsUrl}" tabindex="-1" aria-hidden="true">${bookCover(book)}</a>
    <div class="book-card__body">
      <div class="book-card__meta">
        ${availabilityBadge(book)}
        ${book.category ? html`<span class="book-card__category">${book.category.name}</span>` : ''}
      </div>
      <h3 class="book-card__title"><a href="${detailsUrl}">${book.title}</a></h3>
      <p class="book-card__author">${book.author}</p>
      <p class="book-card__description">${book.description}</p>
    </div>
  </article>`;
}

export function bookCardSkeletons(count) {
  return html`${Array.from(
    { length: count },
    () => html`<div class="book-card book-card--skeleton" aria-hidden="true">
      <div class="skeleton book-card__skeleton-cover"></div>
      <div class="book-card__body">
        <div class="skeleton book-card__skeleton-line"></div>
        <div class="skeleton book-card__skeleton-line book-card__skeleton-line--short"></div>
      </div>
    </div>`,
  )}`;
}
