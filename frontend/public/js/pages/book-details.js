import { BRAND } from '/shared/js/core/brand.js';
import { html, qs, setHtml } from '/shared/js/core/dom.js';
import { formatDate, formatNumber } from '/shared/js/core/format.js';
import { bookCover } from '/shared/js/components/book-cover.js';
import { icon } from '/shared/js/components/icons.js';
import { availabilityBadge } from '/shared/js/components/status.js';
import { renderSiteLayout } from '../components/site-layout.js';
import { catalogService } from '../services/catalog.service.js';

renderSiteLayout('books');

const page = qs('#book-page');

function availabilityPanel(book) {
  const borrowUrl = `/borrow?bookId=${book.id}`;
  if (book.isAvailable) {
    return html`<div class="availability-panel availability-panel--available">
      <div class="availability-panel__status">
        ${icon('checkCircle')}
        <div>
          <p class="availability-panel__title">متاح للاستعارة</p>
          <p class="availability-panel__hint">${formatNumber(book.availableCopies)} من ${formatNumber(book.totalCopies)} نسخة متاحة الآن</p>
        </div>
      </div>
      <a class="btn btn--primary btn--lg" href="${borrowUrl}">طلب استعارة هذا الكتاب</a>
    </div>`;
  }
  return html`<div class="availability-panel availability-panel--unavailable">
    <div class="availability-panel__status">
      ${icon('clock')}
      <div>
        <p class="availability-panel__title">غير متاح حاليًا</p>
        <p class="availability-panel__hint">
          ${book.nextAvailableDate
            ? html`يُتوقع أن يتوفر ابتداءً من ${formatDate(book.nextAvailableDate)}. يمكنك حجزه لفترة لاحقة.`
            : 'جميع النسخ معارة حاليًا.'}
        </p>
      </div>
    </div>
    <a class="btn btn--secondary btn--lg" href="${borrowUrl}">حجز لفترة لاحقة</a>
  </div>`;
}

function render(book) {
  document.title = `${book.title} — ${BRAND.fullName}`;
  setHtml(
    page,
    html`<nav class="breadcrumb" aria-label="مسار التنقل">
        <a href="/">الرئيسية</a><span aria-hidden="true">/</span>
        <a href="/books">الكتب</a><span aria-hidden="true">/</span>
        <span>${book.title}</span>
      </nav>
      <article class="book-detail">
        <div class="book-detail__cover">${bookCover(book, { eager: true })}</div>
        <div>
          <header class="book-detail__header">
            <h1 class="book-detail__title">${book.title}</h1>
            <p class="book-detail__author">تأليف: ${book.author}</p>
            <div class="book-detail__tags">
              ${availabilityBadge(book)}
              ${book.category ? html`<a class="chip" href="/books?categoryId=${book.category.id}">${icon('tag')} ${book.category.name}</a>` : ''}
            </div>
          </header>
          ${availabilityPanel(book)}
          <h2 class="section-title">نبذة عن الكتاب</h2>
          <p class="book-detail__description">${book.description || 'لا يوجد وصف لهذا الكتاب بعد.'}</p>
          <dl class="details-list book-detail__facts">
            <div><dt>المؤلف</dt><dd>${book.author}</dd></div>
            <div><dt>التصنيف</dt><dd>${book.category?.name ?? 'غير مصنف'}</dd></div>
            <div><dt>الناشر</dt><dd>${book.publisher ?? '—'}</dd></div>
            <div><dt>سنة النشر</dt><dd>${book.publicationYear ?? '—'}</dd></div>
            <div><dt>ISBN</dt><dd><span class="ltr">${book.isbn ?? '—'}</span></dd></div>
            <div><dt>عدد النسخ</dt><dd>${formatNumber(book.totalCopies)}</dd></div>
          </dl>
        </div>
      </article>`,
  );
}

function renderNotFound(message) {
  setHtml(
    page,
    html`<div class="empty-state">
      ${icon('book')}
      <p class="empty-state__title">${message}</p>
      <p><a class="btn btn--primary" href="/books">العودة إلى الكتب</a></p>
    </div>`,
  );
}

async function init() {
  const id = new URLSearchParams(window.location.search).get('id');
  if (!id || !/^\d+$/.test(id)) {
    renderNotFound('الكتاب المطلوب غير موجود');
  } else {
    try {
      render(await catalogService.getBook(id));
    } catch (error) {
      renderNotFound(error.status === 404 ? 'الكتاب المطلوب غير موجود' : error.message);
    }
  }
  page.setAttribute('aria-busy', 'false');
}

init();
