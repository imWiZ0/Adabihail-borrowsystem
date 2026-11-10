import { debounce, delegate, html, qs, setHtml } from '/shared/js/core/dom.js';
import { formatDate, formatDateTime, formatNumber } from '/shared/js/core/format.js';
import { icon } from '/shared/js/components/icons.js';
import { renderPagination } from '/shared/js/components/pagination.js';
import { toastError } from '/shared/js/components/toast.js';
import { initAdminPage } from '../core/session.js';
import { fillForm, readUrlState, writeUrlState } from '../core/url-state.js';
import { openBorrowerForm } from '../components/borrower-form.js';
import { contactButtons, emailLink, phoneLink } from '../components/contact.js';
import { openHistoryDialog } from '../components/history-dialog.js';
import { borrowersService } from '../services/admin.service.js';

const form = qs('#filters');
const tableEl = qs('#table');
const paginationEl = qs('#pagination');
const openId = new URLSearchParams(window.location.search).get('id');
let state = readUrlState(['search']);
let items = [];
let controller;

function borrowerRow(borrower) {
  return html`<tr data-id="${borrower.id}">
    <td><span class="cell-strong">${borrower.fullName}</span></td>
    <td class="nowrap contact-cell">${phoneLink(borrower.phone)}</td>
    <td class="contact-cell">${emailLink(borrower.email)}</td>
    <td class="nowrap">${formatNumber(borrower.totalBorrowings)}</td>
    <td class="nowrap">${borrower.openBorrowings ? formatNumber(borrower.openBorrowings) : '—'}</td>
    <td class="nowrap">${borrower.overdueBorrowings ? html`<span class="badge badge--overdue">${formatNumber(borrower.overdueBorrowings)} متأخرة</span>` : '—'}</td>
    <td class="nowrap">${formatDate(borrower.lastBorrowedOn, { short: true })}</td>
    <td class="cell-actions">
      <button type="button" class="btn btn--ghost btn--sm" data-borrower-action="history">${icon('history')} السجل</button>
      <button type="button" class="btn btn--secondary btn--sm" data-borrower-action="edit">${icon('edit')} تعديل</button>
    </td>
  </tr>`;
}

async function load() {
  writeUrlState(state);
  controller?.abort();
  controller = new AbortController();
  try {
    const result = await borrowersService.list({ ...state, pageSize: 20 }, controller.signal);
    items = result.items;
    setHtml(
      tableEl,
      items.length
        ? html`<div class="table-wrap"><table class="table">
            <thead><tr>
              <th scope="col">الاسم</th><th scope="col">الجوال</th><th scope="col">البريد الإلكتروني</th>
              <th scope="col">إجمالي الإعارات</th><th scope="col">القائمة</th><th scope="col">المتأخرة</th>
              <th scope="col">آخر إعارة</th><th scope="col"><span class="visually-hidden">إجراءات</span></th>
            </tr></thead>
            <tbody>${items.map(borrowerRow)}</tbody>
          </table></div>`
        : html`<div class="empty-state">${icon('users')}<p class="empty-state__title">لا يوجد مستعيرون مطابقون</p></div>`,
    );
    renderPagination(paginationEl, result.pagination, (page) => {
      state = { ...state, page };
      load();
    });
  } catch (error) {
    if (error.name === 'AbortError') return;
    setHtml(tableEl, html`<div class="alert alert--error">${error.message}</div>`);
  }
}

function summary(borrower) {
  return html`<div class="borrower-summary">
    <dl class="details-list">
      <div><dt>الاسم</dt><dd>${borrower.fullName}</dd></div>
      <div><dt>الجوال</dt><dd>${phoneLink(borrower.phone)}</dd></div>
      <div><dt>البريد الإلكتروني</dt><dd>${emailLink(borrower.email)}</dd></div>
      <div><dt>إجمالي الإعارات</dt><dd>${formatNumber(borrower.totalBorrowings)}</dd></div>
      <div><dt>القائمة / المتأخرة</dt><dd>${formatNumber(borrower.openBorrowings)} / ${formatNumber(borrower.overdueBorrowings)}</dd></div>
      <div><dt>مسجل منذ</dt><dd>${formatDateTime(borrower.createdAt)}</dd></div>
    </dl>
    ${contactButtons(borrower)}
  </div>
  ${borrower.notes ? html`<p class="detail-box detail-notes">${borrower.notes}</p>` : ''}`;
}

async function showHistory(id) {
  try {
    const borrower = await borrowersService.get(id);
    const history = openHistoryDialog({
      title: `سجل إعارات: ${borrower.fullName}`,
      header: summary(borrower),
      load: (query) => borrowersService.history(borrower.id, query),
      onChange: async () => {
        history.setHeader(summary(await borrowersService.get(borrower.id)));
        load();
      },
    });
  } catch (error) {
    toastError(error);
  }
}

async function editBorrower(id) {
  try {
    const borrower = await borrowersService.get(id);
    if (await openBorrowerForm(borrower)) load();
  } catch (error) {
    toastError(error);
  }
}

await initAdminPage('borrowers');
fillForm(form, state);

delegate(tableEl, 'click', '[data-borrower-action]', (_event, button) => {
  const id = Number(button.closest('tr').dataset.id);
  if (button.dataset.borrowerAction === 'history') showHistory(id);
  else editBorrower(id);
});

const applySearch = () => {
  state = { search: form.elements.search.value.trim(), page: 1 };
  load();
};
form.addEventListener('submit', (event) => {
  event.preventDefault();
  applySearch();
});
form.elements.search.addEventListener('input', debounce(applySearch, 350));

load();
if (openId && /^\d+$/.test(openId)) showHistory(Number(openId));
