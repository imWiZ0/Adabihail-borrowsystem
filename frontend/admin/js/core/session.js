/**
 * Bootstraps every protected admin page: verifies the session, renders the
 * layout and redirects to the login page whenever the session expires.
 */
import { onUnauthorized } from '/shared/js/core/http.js';
import { renderLayout } from '../components/layout.js';
import { authService } from '../services/admin.service.js';

function redirectToLogin() {
  const next = `${window.location.pathname}${window.location.search}`;
  window.location.assign(`/admin/login?next=${encodeURIComponent(next)}`);
}

export async function initAdminPage(activeKey) {
  onUnauthorized(redirectToLogin);
  const { admin } = await authService.me();
  renderLayout(activeKey, admin);
  return admin;
}

/** Only allow redirects back into the admin area (prevents open redirects). */
export function safeNextUrl(value) {
  if (typeof value === 'string' && /^\/admin(\/|$)/.test(value) && !value.startsWith('//')) return value;
  return '/admin/';
}
