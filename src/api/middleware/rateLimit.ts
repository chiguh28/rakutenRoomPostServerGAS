import rateLimit from 'express-rate-limit';
import { config } from '../../utils/config';
import { ErrorCode } from '../../models/ApiTypes';

/**
 * APIレート制限ミドルウェア
 */
export const apiLimiter = rateLimit({
  windowMs: config.rateLimit.windowMs,
  max: config.rateLimit.maxRequests,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => {
    const resetTime = req.rateLimit?.resetTime || new Date();
    const retryAfter = Math.ceil((resetTime.getTime() - Date.now()) / 1000);

    res.status(429).json({
      success: false,
      error: {
        code: ErrorCode.RATE_LIMIT_EXCEEDED,
        message: 'レート制限を超過しました',
        details: {
          limit: config.rateLimit.maxRequests,
          window: config.rateLimit.windowMs / 1000,
          retryAfter
        }
      }
    });
  }
});
