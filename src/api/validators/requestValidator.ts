import { Request, Response, NextFunction } from 'express';
import { ErrorCode } from '../../models/ApiTypes';

/**
 * 商品投稿リクエストのバリデーション
 */
export function validatePostRequest(req: Request, res: Response, next: NextFunction): void {
  const { mode, spreadsheetId, sheetName } = req.body;

  // 必須パラメータチェック: mode
  if (!mode) {
    res.status(400).json({
      success: false,
      error: {
        code: ErrorCode.INVALID_REQUEST,
        message: 'mode パラメータが必要です',
        details: { field: 'mode' }
      }
    });
    return;
  }

  // mode値チェック
  if (!['all', 'selected', 'direct'].includes(mode)) {
    res.status(400).json({
      success: false,
      error: {
        code: ErrorCode.INVALID_REQUEST,
        message: 'mode は all, selected, direct のいずれかである必要があります',
        details: { field: 'mode', value: mode }
      }
    });
    return;
  }

  // 必須パラメータチェック: spreadsheetId
  if (!spreadsheetId) {
    res.status(400).json({
      success: false,
      error: {
        code: ErrorCode.INVALID_REQUEST,
        message: 'spreadsheetId パラメータが必要です',
        details: { field: 'spreadsheetId' }
      }
    });
    return;
  }

  // シート名のデフォルト値設定
  if (!sheetName) {
    req.body.sheetName = '商品リスト';
  }

  // mode別のバリデーション
  if (mode === 'selected' && !req.body.rowNumbers) {
    res.status(400).json({
      success: false,
      error: {
        code: ErrorCode.INVALID_REQUEST,
        message: 'mode=selected の場合、rowNumbers が必要です',
        details: { field: 'rowNumbers' }
      }
    });
    return;
  }

  if (mode === 'selected' && !Array.isArray(req.body.rowNumbers)) {
    res.status(400).json({
      success: false,
      error: {
        code: ErrorCode.INVALID_REQUEST,
        message: 'rowNumbers は配列である必要があります',
        details: { field: 'rowNumbers' }
      }
    });
    return;
  }

  if (mode === 'direct' && !req.body.products) {
    res.status(400).json({
      success: false,
      error: {
        code: ErrorCode.INVALID_REQUEST,
        message: 'mode=direct の場合、products が必要です',
        details: { field: 'products' }
      }
    });
    return;
  }

  if (mode === 'direct' && !Array.isArray(req.body.products)) {
    res.status(400).json({
      success: false,
      error: {
        code: ErrorCode.INVALID_REQUEST,
        message: 'products は配列である必要があります',
        details: { field: 'products' }
      }
    });
    return;
  }

  next();
}

/**
 * スプレッドシート同期リクエストのバリデーション
 */
export function validateSyncRequest(req: Request, res: Response, next: NextFunction): void {
  const { spreadsheetId, sheetName, updates } = req.body;

  if (!spreadsheetId) {
    res.status(400).json({
      success: false,
      error: {
        code: ErrorCode.INVALID_REQUEST,
        message: 'spreadsheetId パラメータが必要です',
        details: { field: 'spreadsheetId' }
      }
    });
    return;
  }

  if (!sheetName) {
    req.body.sheetName = '商品リスト';
  }

  if (!updates) {
    res.status(400).json({
      success: false,
      error: {
        code: ErrorCode.INVALID_REQUEST,
        message: 'updates パラメータが必要です',
        details: { field: 'updates' }
      }
    });
    return;
  }

  if (!Array.isArray(updates)) {
    res.status(400).json({
      success: false,
      error: {
        code: ErrorCode.INVALID_REQUEST,
        message: 'updates は配列である必要があります',
        details: { field: 'updates' }
      }
    });
    return;
  }

  next();
}
