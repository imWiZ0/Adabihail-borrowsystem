/** Renders page controls; calls onChange(page) when the user picks a page. */
import { formatNumber } from '../core/format.js';
import { html, raw, setHtml } from '../core/dom.js';

function pageWindow(current, total) {
  const pages = new Set([1, total, current - 1, current, current + 1]);
  const sorted = [...pages].filter((page) => page >= 1 && page <= total).sort((a, b) => a - b);
  const result = [];
  sorted.forEach((page, index) => {
    if (index > 0 && page - sorted[index - 1] > 1) result.push('…');
    result.push(page);
  });
  return result;
}

export function renderPagination(container, pagination, onChange) {
  if (!pagination || pagination.total === 0) {
    container.innerHTML = '';
    return;
  }
  const { page, pageSize, total, totalPages } = pagination;
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);

  setHtml(
    container,
    html`<div class="pagination">
      <span class="pagination__info">عرض ${formatNumber(from)}–${formatNumber(to)} من ${formatNumber(total)}</span>
      ${totalPages > 1
        ? html`<nav class="pagination__pages" aria-label="الصفحات">
            <button type="button" class="pagination__page" data-page="${page - 1}" ${page <= 1 ? 'disabled' : ''} aria-label="السابق">›</button>
            ${pageWindow(page, totalPages).map((item) =>
              item === '…'
                ? html`<span class="pagination__page" aria-hidden="true">…</span>`
                : html`<button type="button" class="pagination__page ${item === page ? 'is-current' : ''}" data-page="${item}" ${item === page ? raw('aria-current="page"') : ''}>${formatNumber(item)}</button>`,
            )}
            <button type="button" class="pagination__page" data-page="${page + 1}" ${page >= totalPages ? 'disabled' : ''} aria-label="التالي">‹</button>
          </nav>`
        : ''}
    </div>`,
  );

  container.querySelectorAll('button[data-page]').forEach((button) => {
    button.addEventListener('click', () => onChange(Number(button.dataset.page)));
  });
}
