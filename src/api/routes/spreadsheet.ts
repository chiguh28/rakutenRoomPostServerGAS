import { Router, Request, Response } from 'express';
import { validateSyncRequest } from '../validators/requestValidator';
import { SyncSpreadsheetRequest, SyncSpreadsheetResponse, ErrorCode } from '../../models/ApiTypes';
import { logger } from '../../utils/logger';
import SpreadsheetService from '../../services/spreadsheetService';

const router = Router();
const spreadsheetService = new SpreadsheetService();

/**
 * POST /api/spreadsheet/sync
 * スプレッドシート同期
 */
router.post('/sync', validateSyncRequest, async (req: Request, res: Response) => {
  try {
    const request: SyncSpreadsheetRequest = req.body;

    logger.info('スプレッドシート同期リクエスト受信', {
      spreadsheetId: request.spreadsheetId,
      sheetName: request.sheetName,
      updateCount: request.updates.length
    });

    // スプレッドシートを更新
    const updatedRows = await spreadsheetService.updateProducts(
      request.spreadsheetId,
      request.sheetName,
      request.updates
    );

    const response: SyncSpreadsheetResponse = {
      success: true,
      message: 'スプレッドシートを更新しました',
      updatedRows
    };

    logger.info('スプレッドシート同期成功', {
      spreadsheetId: request.spreadsheetId,
      updatedRows
    });

    res.json(response);

  } catch (error: any) {
    logger.error('スプレッドシート同期エラー', {
      error: error.message,
      stack: error.stack
    });

    res.status(500).json({
      success: false,
      error: {
        code: ErrorCode.SPREADSHEET_ERROR,
        message: error.message
      }
    });
  }
});

export default router;
