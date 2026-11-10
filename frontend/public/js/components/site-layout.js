/**
 * Shared header and footer for every public page, so navigation markup lives
 * in one place. Pages call renderSiteLayout('books') with their nav key.
 */
import { BRAND, logoSize } from '/shared/js/core/brand.js';
import { html, qs, setHtml } from '/shared/js/core/dom.js';
import { icon } from '/shared/js/components/icons.js';

function brandLogo(height, className = '') {
  const { width } = logoSize(height);
  return html`<img class="brand-logo ${className}" src="${BRAND.logo}" alt="${BRAND.logoAlt}" width="${width}" height="${height}" />`;
}

const NAV_ITEMS = [
  { key: 'home', href: '/', label: 'الرئيسية' },
  { key: 'books', href: '/books', label: 'تصفح الكتب' },
  { key: 'borrow', href: '/borrow', label: 'طلب استعارة' },
];

export function renderSiteLayout(activeKey) {
  const header = qs('#site-header');
  const footer = qs('#site-footer');

  setHtml(
    header,
    html`<div class="container site-header__inner">
      <a class="brand" href="/" aria-label="${BRAND.fullName} — الصفحة الرئيسية">
        ${brandLogo(52)}
        <span class="brand__text">
          <span class="brand__name">${BRAND.name}</span>
          <span class="brand__tagline">${BRAND.organization}</span>
        </span>
      </a>
      <button type="button" class="site-nav-toggle" aria-expanded="false" aria-controls="site-nav" aria-label="القائمة">
        ${icon('menu')}
      </button>
      <nav class="site-nav" id="site-nav" aria-label="القائمة الرئيسية">
        ${NAV_ITEMS.map(
          (item) => html`<a href="${item.href}" class="site-nav__link ${item.key === activeKey ? 'is-active' : ''}"
            ${item.key === activeKey ? 'aria-current=page' : ''}>${item.label}</a>`,
        )}
      </nav>
    </div>`,
  );

  setHtml(
    footer,
    html`<div class="container site-footer__inner">
      <div class="site-footer__brand">
        <span class="brand-logo-plate">${brandLogo(72)}</span>
        <div>
          <strong>${BRAND.name}</strong>
          <p>${BRAND.organization} — اطلب كتابك واستلمه بعد موافقة المكتبة.</p>
        </div>
      </div>
      <nav class="site-footer__links" aria-label="روابط سريعة">
        ${NAV_ITEMS.map((item) => html`<a href="${item.href}">${item.label}</a>`)}
      </nav>
      <p class="site-footer__copy">© ${new Date().getFullYear()} ${BRAND.organization}. جميع الحقوق محفوظة.</p>
    </div>`,
  );

  const toggle = qs('.site-nav-toggle', header);
  toggle.addEventListener('click', () => {
    const open = header.classList.toggle('is-nav-open');
    toggle.setAttribute('aria-expanded', String(open));
  });
}
