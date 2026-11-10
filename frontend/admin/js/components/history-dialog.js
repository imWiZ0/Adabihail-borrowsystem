/**
 * Paginated borrowing history in a dialog — used for both a book's history
 * and a borrower's history. `load(query)` returns a paginated API response.
 */
import { html, qs, setHtml } from '/shared/js/core/dom.js';
import { openDialog } from '/shared/js/components/dialog.js';
import { renderPagination } from '/shared/js/components/pagination.js';
import { bindBorrowingActions } from './borrowing-actions.js';
import { borrowingTable } from './borrowing-table.js';

export function openHistoryDialog({ title, header, load, onChange }) {
  const dialog = openDialog({
    title,
    size: 'xl',
    body: html`<div data-history-header>${header ?? ''}</div>
      <div class="card"><div data-history-table><div class="spinner"></div></div><div data-history-pagination></div></div>`,
  });

  const tableEl = qs('[data-history-table]', dialog.element);
  const paginationEl = qs('[data-history-pagination]', dialog.element);
  let page = 1;

  async function refresh() {
    try {
      const result = await load({ page, pageSize: 10, sort: 'newest' });
      setHtml(tableEl, borrowingTable(result.items, { compact: true, emptyMessage: 'لا يوجد سجل إعارات بعد' }));
      renderPagination(paginationEl, result.pagination, (next) => {
        page = next;
        refresh();
      });
    } catch (error) {
      setHtml(tableEl, html`<div class="alert alert--error">${error.message}</div>`);
    }
  }

  bindBorrowingActions(tableEl, {
    onChange: async () => {
      await refresh();
      await onChange?.();
    },
  });

  refresh();
  return {
    dialog,
    refresh,
    setHeader(content) {
      setHtml(qs('[data-history-header]', dialog.element), content);
    },
  };
}
