/** "Today" in the library's time zone, as reported by the server (cached). */
import { api } from '/shared/js/core/http.js';

let todayPromise;

export function libraryToday() {
  todayPromise ??= api
    .get('/api/borrowings/rules')
    .then((rules) => rules.today)
    .catch(() => new Date().toISOString().slice(0, 10));
  return todayPromise;
}
