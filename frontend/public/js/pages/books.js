import { debounce, html, qs, setHtml } from '/shared/js/core/dom.js';
import { formatNumber } from '/shared/js/core/format.js';
import { icon } from '/shared/js/components/icons.js';
import { renderPagination } from '/shared/js/components/pagination.js';
import { renderSiteLayout } from '../components/site-layout.js';
import { bookCard, bookCardSkeletons } from '../components/book-card.js';
import { catalogService } from '../services/catalog.service.js';

renderSiteLayout('books');

const form = qs('#filters');
const grid = qs('#book-grid');
const summary = qs('#results-summary');
const paginationEl = qs('#pagination');
const FILTER_KEYS = ['search', 'categoryId', 'availability', 'sort'];

/** Filters live in the URL so results can be bookmarked and shared. */
function readState() {
  const params = new URLSearchParams(window.location.search);
  const state = { page: Number(params.get('page')) || 1 };
  for (const key of FILTER_KEYS) state[key] = params.get(key) ?? '';
  return state;
}

function writeState(state) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(state)) {
    if (value && !(key === 'page' && value === 1) && !(key === 'sort' && value === 'newest')) params.set(key, value);
  }
  const query = params.toString();
  window.history.replaceState(null, '', query ? `?${query}` : window.location.pathname);
}

let state = readState();
let controller;

async function load() {
  writeState(state);
  controller?.abort();
  controller = new AbortController();
  setHtml(grid, bookCardSkeletons(8));

  try {
    const result = await catalogService.listBooks({ ...state, pageSize: 12 }, controller.signal);
    summary.textContent = result.pagination.total
      ? `${formatNumber(result.pagination.total)} كتاب`
      : '';
    setHtml(
      grid,
      result.items.length
        ? result.items.map(bookCard)
        : html`<div class="empty-state">
            ${icon('search')}
            <p class="empty-state__title">لا توجد كتب مطابقة</p>
            <p>جرّب كلمات بحث أخرى أو أزل بعض عوامل التصفية.</p>
          </div>`,
    );
    renderPagination(paginationEl, result.pagination, (page) => {
      state = { ...state, page };
      load();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  } catch (error) {
    if (error.name === 'AbortError') return;
    setHtml(grid, html`<div class="alert alert--error">${error.message}</div>`);
    paginationEl.innerHTML = '';
  }
}

async function loadCategories() {
  try {
    const { items } = await catalogService.listCategories();
    const select = form.elements.categoryId;
    for (const category of items) select.add(new Option(category.name, category.id));
    select.value = state.categoryId;
  } catch {
    // The catalogue still works without the category filter.
  }
}

function syncFormFromState() {
  for (const key of FILTER_KEYS) {
    if (form.elements[key]) form.elements[key].value = state[key] || (key === 'sort' ? 'newest' : '');
  }
}

function onFilterChange() {
  state = { ...state, ...Object.fromEntries(FILTER_KEYS.map((key) => [key, form.elements[key].value.trim()])), page: 1 };
  load();
}

form.addEventListener('submit', (event) => {
  event.preventDefault();
  onFilterChange();
});
form.elements.search.addEventListener('input', debounce(onFilterChange, 350));
for (const key of ['categoryId', 'availability', 'sort']) form.elements[key].addEventListener('change', onFilterChange);

syncFormFromState();
loadCategories();
load();
