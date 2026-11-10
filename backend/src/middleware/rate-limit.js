import { rateLimit } from 'express-rate-limit';
import { config } from '../config/index.js';

const windowMs = config.rateLimit.windowMinutes * 60_000;

function limiter(limit, message, extra = {}) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: { code: 'RATE_LIMITED', message } },
    ...extra,
  });
}

/** General ceiling for every /api request. */
export const apiLimiter = limiter(config.rateLimit.apiMax, 'عدد الطلبات كبير جدًا، يرجى المحاولة لاحقًا');

/** Brute-force protection for the admin login (successful logins don't count). */
export const loginLimiter = limiter(
  config.rateLimit.loginMax,
  'محاولات دخول كثيرة، يرجى الانتظار قليلًا ثم المحاولة مجددًا',
  { skipSuccessfulRequests: true },
);

/** Limits public borrowing requests per IP to discourage spam. */
export const borrowRequestLimiter = limiter(
  config.rateLimit.borrowRequestMax,
  'تم إرسال طلبات كثيرة من هذا الجهاز، يرجى المحاولة لاحقًا',
);
