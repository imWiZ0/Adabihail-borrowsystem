/**
 * Central error handling. Known HttpErrors are returned as-is; database
 * constraint violations are translated into friendly messages; anything else
 * is logged with its stack trace server-side and returned as a generic 500.
 */
import multer from 'multer';
import { config } from '../config/index.js';
import { HttpError } from '../utils/http-error.js';
import { logger } from '../utils/logger.js';

const PG_ERRORS = {
  '23505': () => HttpError.conflict('هذا السجل موجود مسبقًا', 'DUPLICATE'),
  '23503': () => HttpError.conflict('لا يمكن تنفيذ العملية لارتباط السجل ببيانات أخرى', 'REFERENCED'),
  '23514': () => HttpError.badRequest('البيانات المدخلة لا تستوفي شروط النظام'),
  '22P02': () => HttpError.badRequest('صيغة البيانات غير صحيحة'),
  '22007': () => HttpError.badRequest('صيغة التاريخ غير صحيحة'),
  '22008': () => HttpError.badRequest('التاريخ خارج النطاق المسموح'),
};

function translate(error) {
  if (error instanceof HttpError) return error;

  if (error instanceof multer.MulterError) {
    if (error.code === 'LIMIT_FILE_SIZE') {
      const mb = Math.round(config.storage.maxUploadBytes / 1024 / 1024);
      return HttpError.badRequest(`حجم الصورة يتجاوز الحد المسموح (${mb} ميجابايت)`);
    }
    return HttpError.badRequest('ملف غير صالح');
  }

  if (error.type === 'entity.parse.failed') return HttpError.badRequest('صيغة JSON غير صحيحة');
  if (error.type === 'entity.too.large') return new HttpError(413, 'PAYLOAD_TOO_LARGE', 'حجم الطلب كبير جدًا');

  const pgError = error.code && PG_ERRORS[error.code];
  if (pgError) return pgError();

  return null;
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(error, req, res, _next) {
  const known = translate(error);

  if (!known) {
    logger.error('Unhandled error', {
      method: req.method,
      path: req.originalUrl,
      error: error.message,
      stack: error.stack,
    });
  }

  const httpError = known ?? new HttpError(500, 'INTERNAL_ERROR', 'حدث خطأ غير متوقع، يرجى المحاولة لاحقًا');
  if (res.headersSent) return;

  res.status(httpError.status).json({
    error: {
      code: httpError.code,
      message: httpError.message,
      ...(httpError.details ? { details: httpError.details } : {}),
    },
  });
}

export function apiNotFound(_req, _res, next) {
  next(new HttpError(404, 'NOT_FOUND', 'المسار المطلوب غير موجود'));
}
