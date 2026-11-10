/** Admin shell: sidebar navigation, mobile top bar and logout. */
import { BRAND, logoSize } from '/shared/js/core/brand.js';
import { html, qs, setHtml } from '/shared/js/core/dom.js';
import { formatNumber } from '/shared/js/core/format.js';
import { icon } from '/shared/js/components/icons.js';
import { toastError } from '/shared/js/components/toast.js';
import { authService, borrowingsService } from '../services/admin.service.js';

const NAV_ITEMS = [
  { key: 'dashboard', href: '/admin/', label: 'لوحة المعلومات', icon: 'dashboard' },
  { key: 'borrowings', href: '/admin/borrowings', label: 'الإعارات', icon: 'swap', badge: true },
  { key: 'books', href: '/admin/books', label: 'الكتب', icon: 'books' },
  { key: 'borrowers', href: '/admin/borrowers', label: 'المستعيرون', icon: 'users' },
];

export function renderLayout(activeKey, admin) {
  const sidebar = document.createElement('aside');
  sidebar.className = 'admin-sidebar';
  sidebar.id = 'admin-sidebar';
  sidebar.setAttribute('aria-label', 'القائمة الجانبية');
  const logo = logoSize(64);
  setHtml(
    sidebar,
    html`<a class="admin-brand" href="/admin/">
        <span class="brand-logo-plate">
          <img class="brand-logo" src="${BRAND.logo}" alt="${BRAND.logoAlt}" width="${logo.width}" height="${logo.height}" />
        </span>
        <div><strong>${BRAND.name}</strong><span>${BRAND.organization} — لوحة الإدارة</span></div>
      </a>
      <nav class="admin-nav" aria-label="أقسام لوحة الإدارة">
        ${NAV_ITEMS.map(
          (item) => html`<a class="admin-nav__link ${item.key === activeKey ? 'is-active' : ''}" href="${item.href}"
              ${item.key === activeKey ? 'aria-current=page' : ''}>
              ${icon(item.icon)}<span>${item.label}</span>
              ${item.badge ? html`<span class="admin-nav__badge" data-pending-badge hidden></span>` : ''}
            </a>`,
        )}
      </nav>
      <div class="admin-sidebar__footer">
        <a class="btn btn--ghost btn--sm" href="/" target="_blank" rel="noopener">${icon('external')} عرض الموقع العام</a>
        <div class="admin-user">
          <span class="admin-user__avatar" aria-hidden="true">${admin.fullName.trim().charAt(0)}</span>
          <div>
            <span class="admin-user__name">${admin.fullName}</span>
            <span class="admin-user__email">${admin.email}</span>
          </div>
        </div>
        <button type="button" class="btn btn--ghost btn--sm" data-logout>${icon('logout')} تسجيل الخروج</button>
      </div>`,
  );

  const topbar = document.createElement('header');
  topbar.className = 'admin-topbar';
  setHtml(
    topbar,
    html`<strong>${BRAND.name} — الإدارة</strong>
      <button type="button" class="btn btn--secondary btn--icon" data-sidebar-toggle aria-controls="admin-sidebar" aria-expanded="false" aria-label="القائمة">${icon('menu')}</button>`,
  );

  const backdrop = document.createElement('div');
  backdrop.className = 'admin-backdrop';

  document.body.prepend(sidebar, backdrop, topbar);

  const toggle = qs('[data-sidebar-toggle]', topbar);
  const setOpen = (open) => {
    document.body.classList.toggle('is-sidebar-open', open);
    toggle.setAttribute('aria-expanded', String(open));
  };
  toggle.addEventListener('click', () => setOpen(!document.body.classList.contains('is-sidebar-open')));
  backdrop.addEventListener('click', () => setOpen(false));

  qs('[data-logout]', sidebar).addEventListener('click', async () => {
    try {
      await authService.logout();
    } catch (error) {
      toastError(error);
    }
    window.location.assign('/admin/login');
  });

  refreshPendingBadge();
}

/** Shows the number of requests waiting for approval next to "الإعارات". */
export async function refreshPendingBadge() {
  const badge = qs('[data-pending-badge]');
  if (!badge) return;
  try {
    const { pagination } = await borrowingsService.list({ status: 'pending', pageSize: 1 });
    badge.textContent = formatNumber(pagination.total);
    badge.hidden = pagination.total === 0;
    badge.title = 'طلبات بانتظار الموافقة';
  } catch {
    badge.hidden = true;
  }
}
