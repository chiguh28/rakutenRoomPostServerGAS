import { Router, Request, Response } from 'express';
import { logger } from '../../utils/logger';
import gasService from '../../services/gasService';

const router = Router();

/**
 * POST /api/gas/post
 * GASからの投稿リクエスト
 * Body: { url: string, text: string }
 */
router.post('/post', async (req: Request, res: Response) => {
    try {
        const { url, text } = req.body;

        if (!url || !text) {
            res.status(400).json({
                success: false,
                error: 'URL and text are required'
            });
            return;
        }

        logger.info('GAS投稿リクエスト受信', { url });

        // タイムアウト設定を長めにする（Puppeteer処理のため）
        req.setTimeout(300000); // 5分

        const postedUrl = await gasService.postFromGas(url, text);

        res.json({
            success: true,
            postedUrl
        });

    } catch (error: any) {
        logger.error('GAS投稿リクエスト処理エラー', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

/**
 * POST /api/gas/delete
 * GASからの削除リクエスト
 * Body: { productUrl: string }
 */
router.post('/delete', async (req: Request, res: Response) => {
    try {
        const { productUrl } = req.body;

        if (!productUrl) {
            res.status(400).json({
                success: false,
                error: 'productUrl is required'
            });
            return;
        }

        logger.info('GAS削除リクエスト受信', { productUrl });

        // タイムアウト設定を長めにする
        req.setTimeout(300000); // 5分

        await gasService.deleteFromGas(productUrl);

        res.json({
            success: true
        });

    } catch (error: any) {
        logger.error('GAS削除リクエスト処理エラー', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

export default router;
