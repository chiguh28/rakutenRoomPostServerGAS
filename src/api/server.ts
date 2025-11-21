import express, { Express } from 'express';
import cors from 'cors';
import { config, validateConfig, displayConfig } from '../utils/config';
import { logger } from '../utils/logger';
import { authenticateApiKey } from './middleware/auth';
import { apiLimiter } from './middleware/rateLimit';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import healthRoutes from './routes/health';
import productsRoutes from './routes/products';
import spreadsheetRoutes from './routes/spreadsheet';
import gasRoutes from './routes/gas';
import jobQueueService from '../services/jobQueueService';

/**
 * Expressアプリケーションを作成
 */
function createApp(): Express {
  const app = express();

  // ミドルウェア設定
  app.use(cors());
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));

  // リクエストログ
  app.use((req, res, next) => {
    logger.info(`${req.method} ${req.path}`, {
      ip: req.ip,
      userAgent: req.get('user-agent')
    });
    next();
  });

  // ヘルスチェック（認証不要）
  app.use('/api/health', healthRoutes);

  // 認証ミドルウェア適用
  app.use('/api', authenticateApiKey);

  // レート制限適用
  app.use('/api', apiLimiter);

  // APIルート
  app.use('/api/products', productsRoutes);
  app.use('/api/spreadsheet', spreadsheetRoutes);
  app.use('/api/gas', gasRoutes);

  // 404ハンドラー
  app.use(notFoundHandler);

  // エラーハンドラー
  app.use(errorHandler);

  return app;
}

/**
 * サーバーを起動
 */
async function startServer(): Promise<void> {
  try {
    // 環境変数の検証
    validateConfig();

    // 設定情報を表示
    displayConfig();

    // Expressアプリケーションを作成
    const app = createApp();

    // ポート設定
    const port = config.server.port;

    // サーバー起動
    app.listen(port, () => {
      logger.info(`===========================================`);
      logger.info(`楽天ROOM自動投稿API サーバー起動`);
      logger.info(`環境: ${config.server.nodeEnv}`);
      logger.info(`ポート: ${port}`);
      logger.info(`URL: http://localhost:${port}`);
      logger.info(`===========================================`);
    });

    // 定期的なジョブクリーンアップ（1時間ごと）
    setInterval(() => {
      const deletedCount = jobQueueService.cleanupOldJobs();
      if (deletedCount > 0) {
        logger.info(`古いジョブをクリーンアップしました: ${deletedCount}件`);
      }
    }, 60 * 60 * 1000);

    // シャットダウン処理
    const shutdown = (signal: string) => {
      logger.info(`${signal} 受信 - サーバーをシャットダウンします...`);

      // ジョブ統計を表示
      const stats = jobQueueService.getStatistics();
      logger.info('ジョブ統計', stats);

      process.exit(0);
    };

    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('SIGINT', () => shutdown('SIGINT'));

  } catch (error: any) {
    logger.error('サーバー起動エラー', {
      error: error.message,
      stack: error.stack
    });
    process.exit(1);
  }
}

// サーバー起動（このファイルが直接実行された場合のみ）
if (require.main === module) {
  startServer();
}

export { createApp, startServer };
export default createApp();
