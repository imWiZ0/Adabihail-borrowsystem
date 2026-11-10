/**
 * Admin API calls grouped by resource. Components and pages never call fetch
 * directly — they go through these services.
 */
import { api } from '/shared/js/core/http.js';

const id = (value) => encodeURIComponent(value);

export const authService = {
  login: (email, password) => api.post('/api/auth/login', { email, password }),
  logout: () => api.post('/api/auth/logout'),
  me: () => api.get('/api/auth/me'),
};

export const dashboardService = {
  overview: () => api.get('/api/admin/dashboard'),
};

export const borrowingsService = {
  list: (query, signal) => api.get('/api/admin/borrowings', query, { signal }),
  get: (borrowingId) => api.get(`/api/admin/borrowings/${id(borrowingId)}`),
  create: (payload) => api.post('/api/admin/borrowings', payload),
  update: (borrowingId, payload) => api.patch(`/api/admin/borrowings/${id(borrowingId)}`, payload),
  approve: (borrowingId) => api.post(`/api/admin/borrowings/${id(borrowingId)}/approve`),
  reject: (borrowingId, reason) => api.post(`/api/admin/borrowings/${id(borrowingId)}/reject`, { reason }),
  cancel: (borrowingId, reason) => api.post(`/api/admin/borrowings/${id(borrowingId)}/cancel`, { reason }),
  markReturned: (borrowingId, returnedOn) => api.post(`/api/admin/borrowings/${id(borrowingId)}/return`, { returnedOn }),
  extend: (borrowingId, payload) => api.post(`/api/admin/borrowings/${id(borrowingId)}/extend`, payload),
};

export const booksService = {
  list: (query, signal) => api.get('/api/admin/books', query, { signal }),
  options: () => api.get('/api/admin/books/options'),
  get: (bookId) => api.get(`/api/admin/books/${id(bookId)}`),
  create: (payload) => api.post('/api/admin/books', payload),
  update: (bookId, payload) => api.patch(`/api/admin/books/${id(bookId)}`, payload),
  remove: (bookId) => api.delete(`/api/admin/books/${id(bookId)}`),
  uploadCover: (bookId, file) => {
    const data = new FormData();
    data.append('cover', file);
    return api.upload(`/api/admin/books/${id(bookId)}/cover`, data);
  },
  removeCover: (bookId) => api.delete(`/api/admin/books/${id(bookId)}/cover`),
  history: (bookId, query) => api.get(`/api/admin/books/${id(bookId)}/borrowings`, query),
};

export const categoriesService = {
  list: () => api.get('/api/admin/categories'),
  create: (name) => api.post('/api/admin/categories', { name }),
  update: (categoryId, name) => api.patch(`/api/admin/categories/${id(categoryId)}`, { name }),
  remove: (categoryId) => api.delete(`/api/admin/categories/${id(categoryId)}`),
};

export const borrowersService = {
  list: (query, signal) => api.get('/api/admin/borrowers', query, { signal }),
  get: (borrowerId) => api.get(`/api/admin/borrowers/${id(borrowerId)}`),
  update: (borrowerId, payload) => api.patch(`/api/admin/borrowers/${id(borrowerId)}`, payload),
  history: (borrowerId, query) => api.get(`/api/admin/borrowers/${id(borrowerId)}/borrowings`, query),
};
