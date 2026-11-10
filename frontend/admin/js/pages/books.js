import { debounce, delegate, html, qs, setHtml } from '/shared/js/core/dom.js';
import { formatNumber } from '/shared/js/core/format.js';
import { bookCover } from '/shared/js/components/book-cover.js';
import { confirmDialog } from '/shared/js/components/dialog.js';
import { icon } from '/shared/js/components/icons.js';
import { renderPagination } from '/shared/js/components/pagination.js';
import { availabilityBadge } from '/shared/js/components/status.js';
import { toast, toastError } from '/shared/js/components/toast.js';
import { initAdminPage } from '../core/session.js';
import { fillForm, readUrlState, writeUrlState } from '../core/url-state.js';
import { openBookForm } from '../components/book-form.js';
import { openCategoryManager } from '../components/category-manager.js';
import { openHistoryDialog } from '../components/history-dialog.js';
import { booksService, categoriesService } from '../services/admin.service.js';

const FILTER_KEYS = ['search', 'categoryId', 'availability', 'archived', 'sort'];
const DEFAULTS = { archived: 'active', sort: 'newest' };

const form = qs('#filters');
const tableEl = qs('#table');
const paginationEl = qs('#pagination');
const initialParams = new URLSearchParams(window.location.search);
let state = readUrlState(FILTER_KEYS, DEFAULTS);
let categories = [];
let items = [];
let controller;

function bookRow(book) {
  return html`<tr data-id="${book.id}">
    <td>${bookCover(book, { size: 'sm' })}</td>
    <td>
      <span class="cell-strong">${book.title}</span>
      <span class="cell-sub">${book.author}</span>
    </td>
    <td>${book.category?.name ?? html`<span class="cell-sub">بدون تصنيف</span>`}</td>
    <td class="nowrap"><span class="cell-strong">${formatNumber(book.availableCopies)}</span> / ${formatNumber(book.totalCopies)}</td>
    <td>${availabilityBadge(book)}</td>
    <td class="nowrap">
      ${formatNumber(book.totalBorrowings)}
      ${book.openBorrowings ? html`<span class="cell-sub">${formatNumber(book.openBorrowings)} قائمة</span>` : ''}
    </td>
    <td class="cell-actions">
      <button type="button" class="btn btn--ghost btn--sm" data-book-action="history">${icon('history')} السجل</button>
      <button type="button" class="btn btn--secondary btn--sm" data-book-action="edit">${icon('edit')} تعديل</button>
      ${book.isArchived
        ? html`<button type="button" class="btn btn--secondary btn--sm" data-book-action="restore">${icon('restore')} استعادة</button>`
        : html`<button type="button" class="btn btn--ghost btn--sm btn--icon" data-book-action="delete" title="حذف">${icon('trash')}</button>`}
    </td>
  </tr>`;
}

function renderTable() {
  setHtml(
    tableEl,
    items.length
      ? html`<div class="table-wrap"><table class="table">
          <thead><tr>
            <th scope="col">الغلاف</th><th scope="col">الكتاب</th><th scope="col">التصنيف</th>
            <th scope="col">المتاح / النسخ</th><th scope="col">الحالة</th><th scope="col">الإعارات</th>
            <th scope="col"><span class="visually-hidden">إجراءات</span></th>
          </tr></thead>
          <tbody>${items.map(bookRow)}</tbody>
        </table></div>`
      : html`<div class="empty-state">${icon('books')}<p class="empty-state__title">لا توجد كتب مطابقة</p></div>`,
  );
}

async function load() {
  writeUrlState(state, DEFAULTS);
  controller?.abort();
  controller = new AbortController();
  try {
    const result = await booksService.list({ ...state, pageSize: 20 }, controller.signal);
    items = result.items;
    renderTable();
    renderPagination(paginationEl, result.pagination, (page) => {
      state = { ...state, page };
      load();
    });
  } catch (error) {
    if (error.name === 'AbortError') return;
    setHtml(tableEl, html`<div class="alert alert--error">${error.message}</div>`);
  }
}

async function loadCategories() {
  try {
    categories = (await categoriesService.list()).items;
    const select = form.elements.categoryId;
    select.length = 1;
    for (const category of categories) select.add(new Option(category.name, category.id));
    select.value = state.categoryId;
  } catch (error) {
    toastError(error);
  }
}

async function editBook(id) {
  const book = id ? await booksService.get(id) : null;
  if (await openBookForm({ book, categories })) load();
}

async function deleteBook(book) {
  const { confirmed } = await confirmDialog({
    title: 'حذف الكتاب',
    message: book.totalBorrowings
      ? `لكتاب «${book.title}» سجل إعارات سابق، لذلك سيُؤرشف بدل حذفه نهائيًا حفاظًا على السجل. متابعة؟`
      : `حذف كتاب «${book.title}» نهائيًا مع صورة غلافه؟`,
    confirmLabel: book.totalBorrowings ? 'أرشفة' : 'حذف نهائي',
    tone: 'danger',
  });
  if (!confirmed) return;
  const { outcome } = await booksService.remove(book.id);
  toast(outcome === 'archived' ? 'تمت أرشفة الكتاب مع الحفاظ على سجل إعاراته' : 'تم حذف الكتاب');
  load();
}

function showHistory(bookId) {
  booksService
    .get(bookId)
    .then((book) =>
      openHistoryDialog({
        title: `سجل إعارات: ${book.title}`,
        header: html`<div class="borrower-summary">
          <div class="detail-hero">${bookCover(book)}<div><h3>${book.title}</h3><p>${book.author}</p><p>${availabilityBadge(book)}</p></div></div>
          <dl class="details-list">
            <div><dt>إجمالي الإعارات</dt><dd>${formatNumber(book.totalBorrowings)}</dd></div>
            <div><dt>القائمة حاليًا</dt><dd>${formatNumber(book.openBorrowings)}</dd></div>
            <div><dt>المتاح / النسخ</dt><dd>${formatNumber(book.availableCopies)} / ${formatNumber(book.totalCopies)}</dd></div>
          </dl>
        </div>`,
        load: (query) => booksService.history(book.id, query),
        onChange: load,
      }),
    )
    .catch(toastError);
}

const ACTIONS = {
  edit: (book) => editBook(book.id),
  history: (book) => showHistory(book.id),
  delete: deleteBook,
  restore: async (book) => {
    await booksService.update(book.id, { isArchived: false });
    toast('تمت استعادة الكتاب');
    load();
  },
};

await initAdminPage('books');
fillForm(form, state);

delegate(tableEl, 'click', '[data-book-action]', async (_event, button) => {
  const book = items.find((item) => item.id === Number(button.closest('tr').dataset.id));
  try {
    await ACTIONS[button.dataset.bookAction]?.(book);
  } catch (error) {
    toastError(error);
  }
});

const applyFilters = () => {
  state = { ...state, ...Object.fromEntries(FILTER_KEYS.map((key) => [key, form.elements[key].value.trim()])), page: 1 };
  load();
};
form.addEventListener('submit', (event) => {
  event.preventDefault();
  applyFilters();
});
form.elements.search.addEventListener('input', debounce(applyFilters, 350));
for (const key of ['categoryId', 'availability', 'archived', 'sort']) form.elements[key].addEventListener('change', applyFilters);

qs('#add-book').addEventListener('click', () => editBook(null).catch(toastError));
qs('#manage-categories').addEventListener('click', () =>
  openCategoryManager({ onChange: () => loadCategories().then(load) }),
);

await loadCategories();
load();

// Deep links: ?new=1 opens the add form, ?history=ID opens a book's history.
if (initialParams.get('new') === '1') editBook(null).catch(toastError);
const historyId = initialParams.get('history');
if (historyId && /^\d+$/.test(historyId)) showHistory(Number(historyId));
