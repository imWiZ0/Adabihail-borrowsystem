/** Public borrowing-request API calls. */
import { api } from '/shared/js/core/http.js';

export const borrowingService = {
  rules: () => api.get('/api/borrowings/rules'),
  submitRequest: (payload) => api.post('/api/borrowings', payload),
};
