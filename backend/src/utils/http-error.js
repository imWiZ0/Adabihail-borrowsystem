/**
 * Application error carrying an HTTP status, a stable machine code and an
 * Arabic, user-facing message. Anything that is not an HttpError is treated as
 * an internal error and never leaked to the client.
 */
export class HttpError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.code = code;
    this.details = details;
  }

  static badRequest(message = 'الطلب غير صالح', details) {
    return new HttpError(400, 'BAD_REQUEST', message, details);
  }

  static validation(details, message = 'يرجى تصحيح الحقول المحددة') {
    return new HttpError(422, 'VALIDATION_ERROR', message, details);
  }

  static unauthorized(message = 'يجب تسجيل الدخول للمتابعة') {
    return new HttpError(401, 'UNAUTHORIZED', message);
  }

  static forbidden(message = 'غير مسموح بتنفيذ هذا الإجراء') {
    return new HttpError(403, 'FORBIDDEN', message);
  }

  static notFound(message = 'العنصر المطلوب غير موجود') {
    return new HttpError(404, 'NOT_FOUND', message);
  }

  static conflict(message, code = 'CONFLICT', details) {
    return new HttpError(409, code, message, details);
  }
}
