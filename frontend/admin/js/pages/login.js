import { formValues, qs, withLoading } from '/shared/js/core/dom.js';
import { isValidEmail, showFieldErrors } from '/shared/js/core/validators.js';
import { safeNextUrl } from '../core/session.js';
import { authService } from '../services/admin.service.js';

const form = qs('#login-form');
const alertBox = qs('#login-alert');
const nextUrl = safeNextUrl(new URLSearchParams(window.location.search).get('next'));

// Already signed in? Go straight to the dashboard.
authService.me().then(() => window.location.replace(nextUrl)).catch(() => {});

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  alertBox.hidden = true;
  const { email, password } = formValues(form);

  const errors = {};
  if (!email) errors.email = 'يرجى إدخال البريد الإلكتروني';
  else if (!isValidEmail(email)) errors.email = 'البريد الإلكتروني غير صالح';
  if (!password) errors.password = 'يرجى إدخال كلمة المرور';
  if (showFieldErrors(form, errors)) return;

  await withLoading(qs('#login-button'), async () => {
    try {
      await authService.login(email, password);
      window.location.replace(nextUrl);
    } catch (error) {
      alertBox.textContent = error.message;
      alertBox.hidden = false;
      form.elements.password.value = '';
      form.elements.password.focus();
    }
  });
});
