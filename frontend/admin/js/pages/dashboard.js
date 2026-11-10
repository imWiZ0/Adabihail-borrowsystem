import { html, qs, setHtml } from '/shared/js/core/dom.js';
import { countNoun, formatDays, formatLongDate, formatNumber, whatsappNumber } from '/shared/js/core/format.js';
import { icon } from '/shared/js/components/icons.js';
import { remainingText, statusBadge } from '/shared/js/components/status.js';
import { toastError } from '/shared/js/components/toast.js';
import { initAdminPage } from '../core/session.js';
import { bindBorrowingActions } from '../components/borrowing-actions.js';
import { openCreateBorrowingForm } from '../components/borrowing-form.js';
import { phoneLink } from '../components/contact.js';
import { dashboardService } from '../services/admin.service.js';

const REQUEST_FORMS = { one: 'طلب استعارة واحد', two: 'طلبا استعارة', few: 'طلبات استعارة', many: 'طلب استعارة', hundred: 'طلب استعارة' };

function statCard({ label, value, sub, iconName, tone = '', href }) {
  const content = html`<span class="stat-card__icon">${icon(iconName)}</span>
    <span>
      <span class="stat-card__label">${label}</span>
      <span class="stat-card__value">${formatNumber(value)}</span>
      ${sub ? html`<span class="stat-card__sub">${sub}</span>` : ''}
    </span>`;
  return href
    ? html`<a class="stat-card ${tone ? `stat-card--${tone}` : ''}" href="${href}">${content}</a>`
    : html`<div class="stat-card ${tone ? `stat-card--${tone}` : ''}">${content}</div>`;
}

function renderStats({ books, borrowings, dueSoonDays }) {
  setHtml(
    qs('#stats'),
    html`
      ${statCard({ label: 'إجمالي الكتب', value: books.total, sub: `${formatNumber(books.totalCopies)} نسخة`, iconName: 'books', href: '/admin/books' })}
      ${statCard({ label: 'الكتب المتاحة', value: books.available, sub: `${formatNumber(books.availableCopies)} نسخة متاحة الآن`, iconName: 'checkCircle', tone: 'success', href: '/admin/books?availability=available' })}
      ${statCard({ label: 'الكتب المعارة حاليًا', value: books.borrowedCopies, sub: 'نسخ خارج المكتبة', iconName: 'book', tone: 'info', href: '/admin/borrowings?status=borrowed' })}
      ${statCard({ label: 'إجمالي سجلات الإعارة', value: borrowings.total, sub: `${formatNumber(borrowings.cancelled + borrowings.rejected)} ملغاة أو مرفوضة`, iconName: 'layers', href: '/admin/borrowings' })}
      ${statCard({ label: 'الإعارات النشطة', value: borrowings.active, sub: 'تشمل المتأخرة وقريبة الاستحقاق', iconName: 'swap', tone: 'info', href: '/admin/borrowings?status=borrowed' })}
      ${statCard({ label: 'الكتب المُرجعة', value: borrowings.returned, iconName: 'return', tone: 'success', href: '/admin/borrowings?status=returned' })}
      ${statCard({ label: 'الإعارات المتأخرة', value: borrowings.overdue, sub: 'تجاوزت تاريخ الإرجاع', iconName: 'alert', tone: 'danger', href: '/admin/borrowings?status=overdue' })}
      ${statCard({ label: 'قريبة الاستحقاق', value: borrowings.dueSoon, sub: `خلال ${formatDays(dueSoonDays)} أو أقل`, iconName: 'clock', tone: 'warning', href: '/admin/borrowings?status=due_soon' })}
      ${statCard({ label: 'بانتظار الموافقة', value: borrowings.pending, iconName: 'inbox', tone: 'muted', href: '/admin/borrowings?status=pending' })}`,
  );
}

function panelItem(b, kind) {
  const actions =
    kind === 'pending'
      ? html`<button type="button" class="btn btn--success btn--sm" data-action="approve" data-id="${b.id}">اعتماد</button>
          <button type="button" class="btn btn--danger-soft btn--sm" data-action="reject" data-id="${b.id}">رفض</button>`
      : html`<a class="btn btn--ghost btn--sm btn--icon" href="https://wa.me/${whatsappNumber(b.borrower.phone)}" target="_blank" rel="noopener noreferrer" title="واتساب">${icon('whatsapp')}</a>
          <button type="button" class="btn btn--secondary btn--sm" data-action="return" data-id="${b.id}">إرجاع</button>`;
  return html`<li class="panel-item">
    <div class="panel-item__main">
      <button type="button" class="btn btn--ghost btn--sm" data-action="view" data-id="${b.id}">${b.borrower.fullName}</button>
      <span class="panel-item__sub">${b.book.title} — ${phoneLink(b.borrower.phone)}</span>
    </div>
    <div class="panel-item__side">
      ${kind === 'pending' ? statusBadge(b.status, b.statusLabel) : remainingText(b)}
      <div class="panel-item__actions">${actions}</div>
    </div>
  </li>`;
}

const EMPTY = {
  pending: 'لا توجد طلبات جديدة',
  overdue: 'لا توجد إعارات متأخرة',
  dueSoon: 'لا توجد إعارات قريبة الاستحقاق',
};

function renderPanels(lists) {
  for (const [kind, list] of Object.entries(lists)) {
    const el = qs(`[data-panel="${kind}"]`);
    setHtml(
      el,
      list.items.length
        ? html`<ul class="panel-list">${list.items.map((item) => panelItem(item, kind))}</ul>
            ${list.total > list.items.length
              ? html`<p class="card__footer field-hint">يُعرض ${formatNumber(list.items.length)} من أصل ${formatNumber(list.total)}</p>`
              : ''}`
        : html`<div class="empty-state">${icon('checkCircle')}<p>${EMPTY[kind]}</p></div>`,
    );
  }
}

function renderBanner(pending) {
  setHtml(
    qs('#pending-banner'),
    pending > 0
      ? html`<div class="alert alert--warning alert-banner">${icon('inbox')}
          <span>لديك ${countNoun(pending, REQUEST_FORMS)} بانتظار المراجعة. <a href="/admin/borrowings?status=pending">مراجعة الطلبات</a></span>
        </div>`
      : '',
  );
}

async function load() {
  try {
    const data = await dashboardService.overview();
    qs('#today-label').textContent = `اليوم: ${formatLongDate(data.today)}`;
    renderBanner(data.borrowings.pending);
    renderStats(data);
    renderPanels(data.lists);
    qs('#stats').setAttribute('aria-busy', 'false');
  } catch (error) {
    toastError(error);
  }
}

await initAdminPage('dashboard');
bindBorrowingActions(qs('#panels'), { onChange: load });
qs('#add-borrowing').addEventListener('click', async () => {
  if (await openCreateBorrowingForm()) load();
});
load();
