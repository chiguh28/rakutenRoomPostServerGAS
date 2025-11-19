import { Request, Response, NextFunction } from 'express';
import { logger } from '../../utils/logger';
import { ErrorCode } from '../../models/ApiTypes';

/**
 * グローバルエラーハンドラー
 */
export function errorHandler(
  err: Error,
  req: Request,
  res: Response,
  next: NextFunction
): void {
  // エラーIDを生成（トラッキング用）
  const errorId = `err_${Date.now()}_${Math.random().toString(36).substring(2, 11)}`;

  // ログ記録
  logger.error('Unhandled error:', {
    errorId,
    error: err.message,
    stack: err.stack,
    url: req.url,
    method: req.method,
    body: req.body,
    ip: req.ip
  });

  // レスポンス
  res.status(500).json({
    success: false,
    error: {
      code: ErrorCode.INTERNAL_ERROR,
      message: 'サーバー内部エラーが発生しました',
      details: {
        errorId
      }
    }
  });
}

/**
 * 404エラーハンドラー
 */
export function notFoundHandler(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  logger.warn('Not found:', {
    url: req.url,
    method: req.method,
    ip: req.ip
  });

  res.status(404).json({
    success: false,
    error: {
      code: ErrorCode.NOT_FOUND,
      message: 'リソースが見つかりません'
    }
  });
}
