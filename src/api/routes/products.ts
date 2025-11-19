import { Router, Request, Response } from 'express';
import { validatePostRequest } from '../validators/requestValidator';
import { PostProductsRequest, PostProductsResponse, JobStatusResponse, ErrorCode } from '../../models/ApiTypes';
import { logger } from '../../utils/logger';
import SpreadsheetService from '../../services/spreadsheetService';
import jobQueueService from '../../services/jobQueueService';
import PostService from '../../services/postService';
import { Product } from '../../models/Product';

const router = Router();
const spreadsheetService = new SpreadsheetService();
const postService = new PostService();

/**
 * POST /api/products/post
 * 商品投稿実行
 */
router.post('/post', validatePostRequest, async (req: Request, res: Response) => {
  try {
    const request: PostProductsRequest = req.body;

    logger.info('商品投稿リクエスト受信', {
      mode: request.mode,
      spreadsheetId: request.spreadsheetId,
      sheetName: request.sheetName
    });

    // 商品データを取得
    let products: Product[] = [];

    if (request.mode === 'direct') {
      // 直接指定モード
      products = request.products || [];

    } else if (request.mode === 'selected') {
      // 選択行モード
      products = await spreadsheetService.getProducts(
        request.spreadsheetId,
        request.sheetName,
        request.rowNumbers
      );

    } else {
      // 全件モード（未投稿のみ）
      products = await spreadsheetService.getUnpostedProducts(
        request.spreadsheetId,
        request.sheetName
      );
    }

    // 商品がない場合
    if (products.length === 0) {
      res.status(400).json({
        success: false,
        error: {
          code: ErrorCode.EMPTY_SHEET,
          message: '投稿する商品がありません'
        }
      });
      return;
    }

    // ジョブを作成
    const jobId = await jobQueueService.addJob({
      spreadsheetId: request.spreadsheetId,
      sheetName: request.sheetName,
      mode: request.mode,
      products,
      createdBy: 'manual'
    });

    // バックグラウンドで投稿処理を実行
    setImmediate(async () => {
      try {
        await postService.postProducts(
          jobId,
          products,
          request.spreadsheetId,
          request.sheetName
        );
      } catch (error: any) {
        logger.error('投稿処理エラー', {
          jobId,
          error: error.message
        });
        jobQueueService.setJobError(jobId, error.message);
      }
    });

    // 推定処理時間を計算（1商品あたり約60秒）
    const estimatedTime = products.length * 60;

    const response: PostProductsResponse = {
      success: true,
      message: '投稿処理を開始しました',
      jobId,
      estimatedTime,
      productCount: products.length
    };

    logger.info('商品投稿ジョブ作成成功', {
      jobId,
      productCount: products.length
    });

    res.status(202).json(response);

  } catch (error: any) {
    logger.error('商品投稿リクエスト処理エラー', {
      error: error.message,
      stack: error.stack
    });

    // エラーコードを判定
    let code = ErrorCode.INTERNAL_ERROR;
    if (error.message.includes('SPREADSHEET')) {
      code = ErrorCode.SPREADSHEET_ERROR;
    }

    res.status(500).json({
      success: false,
      error: {
        code,
        message: error.message
      }
    });
  }
});

/**
 * GET /api/products/status/:jobId
 * 投稿状況確認
 */
router.get('/status/:jobId', (req: Request, res: Response) => {
  const { jobId } = req.params;

  logger.debug('ジョブステータス確認', { jobId });

  const job = jobQueueService.getJob(jobId);

  if (!job) {
    res.status(404).json({
      success: false,
      error: {
        code: ErrorCode.NOT_FOUND,
        message: '指定されたジョブが見つかりません'
      }
    });
    return;
  }

  const response: JobStatusResponse = {
    success: true,
    jobId: job.jobId,
    status: job.status,
    progress: job.progress,
    startTime: job.startTime.toISOString(),
    completionTime: job.completionTime?.toISOString(),
    duration: job.completionTime
      ? Math.floor((job.completionTime.getTime() - job.startTime.getTime()) / 1000)
      : undefined
  };

  // 完了時は結果を含める
  if (job.status === 'completed' && job.results) {
    response.results = job.results;
  }

  // 処理中の場合は推定完了時刻を計算
  if (job.status === 'processing') {
    const elapsed = Date.now() - job.startTime.getTime();
    const estimated = job.progress.total * 60 * 1000; // 1商品あたり60秒
    const remaining = Math.max(0, estimated - elapsed);
    const estimatedCompletion = new Date(Date.now() + remaining);
    response.estimatedCompletion = estimatedCompletion.toISOString();
  }

  res.json(response);
});

export default router;
