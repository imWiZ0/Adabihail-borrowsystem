/** Public catalogue API calls. */
import { api } from '/shared/js/core/http.js';

export const catalogService = {
  listBooks: (query, signal) => api.get('/api/books', query, { signal }),
  getBook: (id) => api.get(`/api/books/${encodeURIComponent(id)}`),
  bookOptions: () => api.get('/api/books/options'),
  listCategories: () => api.get('/api/categories'),
  checkAvailability: (id, startDate, dueDate, signal) =>
    api.get(`/api/books/${encodeURIComponent(id)}/availability`, { startDate, dueDate }, { signal }),
};
