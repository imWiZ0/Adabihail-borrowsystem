import { html, qs, setHtml } from '/shared/js/core/dom.js';
import { formatNumber } from '/shared/js/core/format.js';
import { bookCover } from '/shared/js/components/book-cover.js';
import { renderSiteLayout } from '../components/site-layout.js';
import { bookCard, bookCardSkeletons } from '../components/book-card.js';
import { catalogService } from '../services/catalog.service.js';

renderSiteLayout('home');

const latest = qs('#latest-books');
const categoriesEl = qs('#category-list');
const stats = qs('#hero-stats');

function setStat(name, value) {
  stats.querySelector(`[data-stat="${name}"]`).textContent = formatNumber(value);
}

async function loadLatestBooks() {
  setHtml(latest, bookCardSkeletons(4));
  try {
    const [page, available] = await Promise.all([
      catalogService.listBooks({ pageSize: 8, sort: 'newest' }),
      catalogService.listBooks({ pageSize: 1, availability: 'available' }),
    ]);
    setStat('total', page.pagination.total);
    setStat('available', available.pagination.total);

    setHtml(
      latest,
      page.items.length
        ? page.items.map(bookCard)
        : html`<div class="empty-state"><p class="empty-state__title">لا توجد كتب بعد</p></div>`,
    );
    setHtml(qs('#hero-shelf'), page.items.slice(0, 6).map((book) => bookCover(book, { eager: true })));
  } catch (error) {
    setHtml(latest, html`<div class="alert alert--error">${error.message}</div>`);
  }
}

async function loadCategories() {
  try {
    const { items } = await catalogService.listCategories();
    setStat('categories', items.length);
    setHtml(
      categoriesEl,
      items.length
        ? items.map(
            (category) => html`<a class="chip" href="/books?categoryId=${category.id}">
              ${category.name} <span class="chip__count">${formatNumber(category.bookCount)}</span>
            </a>`,
          )
        : html`<p class="results-summary">لا توجد تصنيفات بعد.</p>`,
    );
  } catch (error) {
    setHtml(categoriesEl, html`<div class="alert alert--error">${error.message}</div>`);
  }
}

loadLatestBooks();
loadCategories();
