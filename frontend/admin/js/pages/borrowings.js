import { debounce, html, qs, setHtml } from '/shared/js/core/dom.js';
import { formatNumber } from '/shared/js/core/format.js';
import { renderPagination } from '/shared/js/components/pagination.js';
import { toastError } from '/shared/js/components/toast.js';
import { initAdminPage } from '../core/session.js';
import { fillForm, readUrlState, writeUrlState } from '../core/url-state.js';
import { bindBorrowingActions, runBorrowingAction } from '../components/borrowing-actions.js';
import { openCreateBorrowingForm } from '../components/borrowing-form.js';
import { borrowingTable } from '../components/borrowing-table.js';
import { booksService, borrowingsService, dashboardService } from '../services/admin.service.js';

const FILTER_KEYS = ['status', 'search', 'bookId', 'dateField', 'from', 'to', 'sort', 'borrowerId'];
const DEFAULTS = { dateField: 'start_date', sort: 'newest' };

/** Tabs: [status value, label, key in dashboard counts]. */
const TABS = [
  ['', 'الكل', 'total'],
  ['pending', 'بانتظار الموافقة', 'pending'],
  ['borrowed', 'معارة حاليًا', 'active'],
  ['due_soon', 'قريبة الاستحقاق', 'dueSoon'],
  ['overdue', 'متأخرة', 'overdue'],
  ['returned', 'تم الإرجاع', 'returned'],
  ['cancelled', 'ملغاة', 'cancelled'],
  ['rejected', 'مرفوضة', 'rejected'],
];

const form = qs('#filters');
const tableEl = qs('#table');
const paginationEl = qs('#pagination');
// Deep link: /admin/borrowings?view=ID opens one record's details on load.
const viewId = new URLSearchParams(window.location.search).get('view');
let state = readUrlState(FILTER_KEYS, DEFAULTS);
let counts = null;
let controller;

function renderTabs() {
  setHtml(
    qs('#status-tabs'),
    TABS.map(
      ([value, label, countKey]) => html`<button type="button" class="chip ${state.status === value ? 'is-active' : ''}" data-status="${value}"
          ${state.status === value ? 'aria-pressed=true' : 'aria-pressed=false'}>
          ${label}${counts ? html` <span class="chip__count">${formatNumber(counts[countKey])}</span>` : ''}
        </button>`,
    ),
  );
}

async function loadCounts() {
  try {
    counts = (await dashboardService.overview()).borrowings;
  } catch {
    counts = null;
  }
  renderTabs();
}

async function load() {
  writeUrlState(state, DEFAULTS);
  controller?.abort();
  controller = new AbortController();
  tableEl.setAttribute('aria-busy', 'true');
  try {
    const result = await borrowingsService.list({ ...state, pageSize: 20 }, controller.signal);
    setHtml(tableEl, borrowingTable(result.items));
    renderPagination(paginationEl, result.pagination, (page) => {
      state = { ...state, page };
      load();
    });
  } catch (error) {
    if (error.name === 'AbortError') return;
    setHtml(tableEl, html`<div class="alert alert--error">${error.message}</div>`);
    paginationEl.innerHTML = '';
  } finally {
    tableEl.setAttribute('aria-busy', 'false');
  }
}

async function loadBookOptions() {
  try {
    const { items } = await booksService.options();
    const select = form.elements.bookId;
    for (const book of items) select.add(new Option(book.isArchived ? `${book.title} (مؤرشف)` : book.title, book.id));
    select.value = state.bookId;
  } catch (error) {
    toastError(error);
  }
}

function applyFilters() {
  const values = Object.fromEntries(['search', 'bookId', 'dateField', 'from', 'to', 'sort'].map((key) => [key, form.elements[key].value.trim()]));
  state = { ...state, ...values, page: 1 };
  load();
}

function refreshAll() {
  loadCounts();
  return load();
}

await initAdminPage('borrowings');
fillForm(form, state);
renderTabs();

qs('#status-tabs').addEventListener('click', (event) => {
  const tab = event.target.closest('[data-status]');
  if (!tab) return;
  state = { ...state, status: tab.dataset.status, page: 1 };
  renderTabs();
  load();
});
form.addEventListener('submit', (event) => {
  event.preventDefault();
  applyFilters();
});
form.elements.search.addEventListener('input', debounce(applyFilters, 350));
for (const key of ['bookId', 'dateField', 'from', 'to', 'sort']) form.elements[key].addEventListener('change', applyFilters);
qs('#reset-filters').addEventListener('click', () => {
  state = { page: 1, status: state.status, ...DEFAULTS };
  form.reset();
  fillForm(form, { ...DEFAULTS, search: '', bookId: '', from: '', to: '' });
  load();
});
qs('#add-borrowing').addEventListener('click', async () => {
  if (await openCreateBorrowingForm({ bookId: state.bookId })) refreshAll();
});
bindBorrowingActions(tableEl, { onChange: refreshAll });

loadBookOptions();
refreshAll();
if (viewId && /^\d+$/.test(viewId)) runBorrowingAction('view', Number(viewId), { onChange: refreshAll });
