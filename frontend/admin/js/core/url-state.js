/**
 * Keeps a page's filters in the URL query string so views can be bookmarked,
 * shared and linked to from the dashboard.
 */
export function readUrlState(keys, defaults = {}) {
  const params = new URLSearchParams(window.location.search);
  const state = { page: Number(params.get('page')) || 1 };
  for (const key of keys) state[key] = params.get(key) ?? defaults[key] ?? '';
  return state;
}

export function writeUrlState(state, defaults = {}) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(state)) {
    if (value === '' || value === undefined || value === null) continue;
    if (key === 'page' && Number(value) === 1) continue;
    if (defaults[key] === value) continue;
    params.set(key, value);
  }
  const query = params.toString();
  window.history.replaceState(null, '', query ? `?${query}` : window.location.pathname);
}

/** Copies state values into same-named form controls. */
export function fillForm(form, state) {
  for (const [key, value] of Object.entries(state)) {
    const control = form.elements.namedItem(key);
    if (control && 'value' in control) control.value = value;
  }
}
