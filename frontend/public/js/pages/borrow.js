import { debounce, formValues, html, qs, setHtml, withLoading } from '/shared/js/core/dom.js';
import { addDays, diffDays, formatDate, formatDays } from '/shared/js/core/format.js';
import { clearFieldErrors, isValidEmail, isValidPhone, showFieldErrors } from '/shared/js/core/validators.js';
import { bookCover } from '/shared/js/components/book-cover.js';
import { icon } from '/shared/js/components/icons.js';
import { availabilityBadge, statusBadge } from '/shared/js/components/status.js';
import { renderSiteLayout } from '../components/site-layout.js';
import { borrowingService } from '../services/borrowing.service.js';
import { catalogService } from '../services/catalog.service.js';

renderSiteLayout('borrow');

const DEFAULT_PERIOD_DAYS = 14;
const form = qs('#borrow-form');
const alertBox = qs('#form-alert');
const availabilityBox = qs('#availability-check');
const durationHint = qs('#duration-hint');
const preview = qs('#book-preview');
const { bookId: bookSelect, startDate, dueDate } = form.elements;

let rules = { today: new Date().toISOString().slice(0, 10), maxBorrowDays: 30, maxAdvanceDays: 60 };
let availabilityController;

function showAlert(message) {
  alertBox.textContent = message;
  alertBox.hidden = !message;
  if (message) alertBox.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

// ---------------------------------------------------------------------------
// Dates
// ---------------------------------------------------------------------------
function applyDateLimits() {
  startDate.min = rules.today;
  startDate.max = addDays(rules.today, rules.maxAdvanceDays);
  const start = startDate.value || rules.today;
  dueDate.min = addDays(start, 1);
  dueDate.max = addDays(start, rules.maxBorrowDays);
}

function updateDurationHint() {
  if (startDate.value && dueDate.value && dueDate.value > startDate.value) {
    durationHint.textContent = `مدة الاستعارة: ${formatDays(diffDays(startDate.value, dueDate.value))} (الحد الأقصى ${formatDays(rules.maxBorrowDays)})`;
  } else {
    durationHint.textContent = `الحد الأقصى لمدة الاستعارة ${formatDays(rules.maxBorrowDays)}`;
  }
}

startDate.addEventListener('change', () => {
  // Keep the return date valid when the start date moves.
  if (startDate.value && (!dueDate.value || dueDate.value <= startDate.value || diffDays(startDate.value, dueDate.value) > rules.maxBorrowDays)) {
    dueDate.value = addDays(startDate.value, Math.min(DEFAULT_PERIOD_DAYS, rules.maxBorrowDays));
  }
  applyDateLimits();
  updateDurationHint();
  checkAvailability();
});

dueDate.addEventListener('change', () => {
  updateDurationHint();
  checkAvailability();
});

// ---------------------------------------------------------------------------
// Live availability for the chosen book and period
// ---------------------------------------------------------------------------
function setAvailability(state, message) {
  availabilityBox.hidden = !state;
  if (!state) return;
  availabilityBox.className = `availability-check availability-check--${state}`;
  const iconName = state === 'ok' ? 'checkCircle' : state === 'no' ? 'alert' : 'clock';
  setHtml(availabilityBox, html`${icon(iconName)}<span>${message}</span>`);
}

const checkAvailability = debounce(async () => {
  const id = bookSelect.value;
  if (!id || !startDate.value || !dueDate.value || dueDate.value <= startDate.value) {
    setAvailability(null);
    return;
  }
  availabilityController?.abort();
  availabilityController = new AbortController();
  setAvailability('checking', 'جارٍ التحقق من توفر الكتاب…');
  try {
    const result = await catalogService.checkAvailability(id, startDate.value, dueDate.value, availabilityController.signal);
    if (result.available) setAvailability('ok', 'الكتاب متاح في الفترة المحددة');
    else setAvailability('no', 'الكتاب غير متاح في هذه الفترة، جرّب تواريخ أخرى');
  } catch (error) {
    if (error.name !== 'AbortError') setAvailability(null);
  }
}, 250);

// ---------------------------------------------------------------------------
// Book selection & preview
// ---------------------------------------------------------------------------
async function renderPreview() {
  const id = bookSelect.value;
  if (!id) {
    setHtml(preview, html`<div class="card card__body borrow-aside__empty"><p>اختر كتابًا لعرض تفاصيله هنا.</p></div>`);
    return;
  }
  try {
    const book = await catalogService.getBook(id);
    if (bookSelect.value !== String(book.id)) return; // selection changed meanwhile
    setHtml(
      preview,
      html`<div class="card card__body preview-card">
        ${bookCover(book)}
        <div>
          <h3>${book.title}</h3>
          <p>${book.author}</p>
          ${availabilityBadge(book)}
        </div>
      </div>`,
    );
  } catch {
    preview.innerHTML = '';
  }
}

bookSelect.addEventListener('change', () => {
  renderPreview();
  checkAvailability();
});

async function loadBooks() {
  const preselected = new URLSearchParams(window.location.search).get('bookId');
  try {
    const { items } = await catalogService.bookOptions();
    bookSelect.innerHTML = '';
    bookSelect.add(new Option(items.length ? 'اختر كتابًا' : 'لا توجد كتب متاحة', ''));
    for (const book of items) bookSelect.add(new Option(`${book.title} — ${book.author}`, book.id));
    if (preselected && items.some((book) => String(book.id) === preselected)) {
      bookSelect.value = preselected;
      renderPreview();
    }
  } catch (error) {
    showAlert(error.message);
  }
}

// ---------------------------------------------------------------------------
// Submission
// ---------------------------------------------------------------------------
function validate(values) {
  const errors = {};
  if (!values.bookId) errors.bookId = 'يرجى اختيار الكتاب';
  if (!values.startDate) errors.startDate = 'يرجى تحديد تاريخ البدء';
  else if (values.startDate < rules.today) errors.startDate = 'لا يمكن أن يكون تاريخ البدء في الماضي';
  if (!values.dueDate) errors.dueDate = 'يرجى تحديد تاريخ الإرجاع';
  else if (values.startDate && values.dueDate <= values.startDate) errors.dueDate = 'يجب أن يكون تاريخ الإرجاع بعد تاريخ البدء';
  else if (values.startDate && diffDays(values.startDate, values.dueDate) > rules.maxBorrowDays) {
    errors.dueDate = `أقصى مدة للاستعارة ${formatDays(rules.maxBorrowDays)}`;
  }
  if (!values.fullName || values.fullName.length < 3) errors.fullName = 'يرجى إدخال الاسم الكامل';
  if (!values.phone) errors.phone = 'يرجى إدخال رقم الجوال';
  else if (!isValidPhone(values.phone)) errors.phone = 'رقم الجوال غير صالح (مثال: 05XXXXXXXX)';
  if (!values.email) errors.email = 'يرجى إدخال البريد الإلكتروني';
  else if (!isValidEmail(values.email)) errors.email = 'البريد الإلكتروني غير صالح';
  return errors;
}

function renderConfirmation(result) {
  const confirmation = qs('#confirmation');
  qs('#form-section').hidden = true;
  preview.hidden = true;
  qs('#borrow-layout').classList.add('is-confirmed');
  confirmation.hidden = false;
  setHtml(
    confirmation,
    html`<span class="confirmation__icon">${icon('check')}</span>
      <h2 id="confirmation-title">تم استلام طلبك بنجاح</h2>
      <p>شكرًا ${result.borrowerName}، سنراجع طلبك ونتواصل معك عبر الجوال أو البريد الإلكتروني لتأكيد الاستلام.</p>
      <p class="field-hint">رقم الطلب — احتفظ به للمتابعة</p>
      <div class="confirmation__reference ltr">${result.reference}</div>
      <dl class="details-list">
        <div><dt>الكتاب</dt><dd>${result.book.title}</dd></div>
        <div><dt>المؤلف</dt><dd>${result.book.author}</dd></div>
        <div><dt>تاريخ البدء</dt><dd>${formatDate(result.startDate)}</dd></div>
        <div><dt>تاريخ الإرجاع المتوقع</dt><dd>${formatDate(result.dueDate)}</dd></div>
        <div><dt>المدة</dt><dd>${result.durationLabel}</dd></div>
        <div><dt>حالة الطلب</dt><dd>${statusBadge(result.status, result.statusLabel)}</dd></div>
      </dl>
      <div class="form-actions">
        <a class="btn btn--primary" href="/books">تصفح كتبًا أخرى</a>
        <a class="btn btn--secondary" href="/borrow">إرسال طلب جديد</a>
      </div>`,
  );
  confirmation.focus();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  showAlert('');
  const values = formValues(form);
  if (showFieldErrors(form, validate(values))) return;

  await withLoading(qs('#submit-button'), async () => {
    try {
      const result = await borrowingService.submitRequest({ ...values, bookId: Number(values.bookId) });
      renderConfirmation(result);
    } catch (error) {
      if (error.details) showFieldErrors(form, error.details);
      showAlert(error.message);
      if (error.code === 'BOOK_UNAVAILABLE') checkAvailability();
    }
  });
});

form.addEventListener('input', (event) => {
  // Clear a field's error as soon as the visitor edits it.
  const field = event.target.closest('.field');
  if (field?.classList.contains('field--error')) {
    field.classList.remove('field--error');
    const slot = field.querySelector('[data-error-for]');
    if (slot) slot.textContent = '';
  }
});

async function init() {
  try {
    rules = await borrowingService.rules();
  } catch {
    // Fall back to browser defaults; the server validates anyway.
  }
  startDate.value = rules.today;
  dueDate.value = addDays(rules.today, Math.min(DEFAULT_PERIOD_DAYS, rules.maxBorrowDays));
  applyDateLimits();
  updateDurationHint();
  clearFieldErrors(form);
  await loadBooks();
  checkAvailability();
}

init();
