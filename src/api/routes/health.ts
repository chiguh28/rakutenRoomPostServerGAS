import { Router, Request, Response } from 'express';
import { HealthCheckResponse } from '../../models/ApiTypes';
import { logger } from '../../utils/logger';

const router = Router();

// サーバー起動時刻
const startTime = Date.now();

/**
 * GET /api/health
 * ヘルスチェックエンドポイント
 */
router.get('/', (req: Request, res: Response) => {
  const uptime = Math.floor((Date.now() - startTime) / 1000);

  const response: HealthCheckResponse = {
    success: true,
    status: 'ok',
    timestamp: new Date().toISOString(),
    version: '1.0.0',
    uptime
  };

  logger.debug('ヘルスチェック', { uptime });

  res.json(response);
});

export default router;
