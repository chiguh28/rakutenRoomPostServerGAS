import { Request, Response, NextFunction } from 'express';
import { config } from '../../utils/config';
import { logger } from '../../utils/logger';
import { ErrorCode } from '../../models/ApiTypes';

/**
 * API Key認証ミドルウェア
 */
export function authenticateApiKey(req: Request, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;

  if (!authHeader) {
    logger.warn('認証ヘッダーなし', {
      ip: req.ip,
      path: req.path
    });

    res.status(401).json({
      success: false,
      error: {
        code: ErrorCode.UNAUTHORIZED,
        message: 'Authorization ヘッダーが必要です'
      }
    });
    return;
  }

  const [type, apiKey] = authHeader.split(' ');

  if (type !== 'Bearer') {
    logger.warn('認証タイプが不正', {
      type,
      ip: req.ip,
      path: req.path
    });

    res.status(401).json({
      success: false,
      error: {
        code: ErrorCode.UNAUTHORIZED,
        message: '認証タイプは Bearer である必要があります'
      }
    });
    return;
  }

  if (apiKey !== config.auth.apiKey) {
    logger.warn('API Key不正', {
      ip: req.ip,
      path: req.path
    });

    res.status(401).json({
      success: false,
      error: {
        code: ErrorCode.UNAUTHORIZED,
        message: '認証に失敗しました'
      }
    });
    return;
  }

  logger.debug('認証成功', {
    ip: req.ip,
    path: req.path
  });

  next();
}
