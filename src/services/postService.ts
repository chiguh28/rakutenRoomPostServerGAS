import puppeteer, { Browser, Page } from 'puppeteer';
import os from 'os';
import { Product, validateProduct } from '../models/Product';
import { PostResult, createSuccessResult, createFailureResult } from '../models/PostResult';
import { config } from '../utils/config';
import { logger } from '../utils/logger';
import jobQueueService from './jobQueueService';
import SpreadsheetService from './spreadsheetService';

/**
 * 投稿処理サービス
 */
export class PostService {
  private spreadsheetService: SpreadsheetService;

  constructor() {
    this.spreadsheetService = new SpreadsheetService();
  }

  /**
   * 複数商品を順次投稿
   */
  async postProducts(
    jobId: string,
    products: Product[],
    spreadsheetId: string,
    sheetName: string
  ): Promise<PostResult[]> {
    const results: PostResult[] = [];
    let successCount = 0;
    let failureCount = 0;

    logger.info('商品投稿処理開始', {
      jobId,
      productCount: products.length
    });

    for (let i = 0; i < products.length; i++) {
      const product = products[i];
      const startTime = Date.now();

      try {
        // バリデーション
        const validation = validateProduct(product);
        if (!validation.valid) {
          throw new Error(validation.error);
        }

        // 投稿実行
        await this.postSingleProduct(product);

        // 成功結果
        const duration = Math.round((Date.now() - startTime) / 1000);
        const result = createSuccessResult(product.rowNumber, product.productName, duration);
        results.push(result);
        successCount++;

        // スプレッドシート更新
        await this.spreadsheetService.updateProducts(spreadsheetId, sheetName, [{
          rowNumber: product.rowNumber,
          posted: true,
          postedAt: result.postedAt!.toISOString(),
          error: undefined
        }]);

        logger.info('商品投稿成功', {
          jobId,
          rowNumber: product.rowNumber,
          productName: product.productName,
          duration
        });

      } catch (error: any) {
        // 失敗結果
        const duration = Math.round((Date.now() - startTime) / 1000);
        const result = createFailureResult(
          product.rowNumber,
          product.productName,
          error.message,
          duration
        );
        results.push(result);
        failureCount++;

        // スプレッドシート更新（エラー記録）
        await this.spreadsheetService.updateProducts(spreadsheetId, sheetName, [{
          rowNumber: product.rowNumber,
          posted: false,
          postedAt: undefined,
          error: error.message
        }]);

        logger.error('商品投稿失敗', {
          jobId,
          rowNumber: product.rowNumber,
          productName: product.productName,
          error: error.message,
          duration
        });
      }

      // ジョブ進捗更新
      jobQueueService.updateJobProgress(jobId, successCount, failureCount, i + 1);

      // 次の商品まで1分待機（最後の商品以外）
      if (i < products.length - 1) {
        logger.info('次の商品まで60秒待機', { jobId });
        await this.sleep(60000);
      }
    }

    // ジョブ完了
    jobQueueService.setJobResults(jobId, results);
    jobQueueService.updateJobStatus(jobId, 'completed');

    logger.info('商品投稿処理完了', {
      jobId,
      total: products.length,
      success: successCount,
      failure: failureCount
    });

    return results;
  }

  /**
   * 単一商品を投稿（既存のscrapeWebsiteロジックを使用）
   */
  private async postSingleProduct(product: Product): Promise<void> {
    const maxRetries = 3;
    let lastError: Error | undefined;

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        await this.executeSinglePost(product);
        return; // 成功

      } catch (error: any) {
        lastError = error;

        // リトライ不要なエラー
        if (
          error.message.includes('ALREADY_POSTED') ||
          error.message.includes('PRODUCT_NOT_FOUND') ||
          error.message.includes('INVALID_URL')
        ) {
          throw error;
        }

        // リトライ
        if (attempt < maxRetries) {
          const delay = Math.pow(2, attempt) * 1000;
          logger.warn(`投稿リトライ ${attempt}/${maxRetries} (${delay}ms待機)`, {
            productName: product.productName,
            error: error.message
          });
          await this.sleep(delay);
          continue;
        }
      }
    }

    throw lastError || new Error('投稿失敗（原因不明）');
  }

  /**
   * 投稿実行（既存のscrapeWebsiteロジックをベース）
   */
  private async executeSinglePost(product: Product): Promise<void> {
    let browser: Browser | null = null;

    try {
      // Puppeteer起動
      browser = await puppeteer.launch({
        headless: true,
        executablePath: config.puppeteer.executablePath,
        args: [
          '--no-sandbox',
          '--disable-setuid-sandbox',
          '--disable-dev-shm-usage',
          '--disable-accelerated-2d-canvas',
          '--no-first-run',
          '--no-zygote',
          '--disable-gpu'
        ]
      });

      const page = await browser.newPage();
      const userAgent = this.getUserAgent();
      await page.setUserAgent(userAgent);

      // タイムアウト設定
      page.setDefaultTimeout(config.puppeteer.navigationTimeout);
      page.setDefaultNavigationTimeout(config.puppeteer.navigationTimeout);

      // 商品ページへ移動
      const response = await page.goto(product.productUrl, {
        waitUntil: 'networkidle2',
        timeout: config.puppeteer.navigationTimeout
      });

      if (!response || response.status() === 404) {
        throw new Error('PRODUCT_NOT_FOUND: 商品ページが見つかりませんでした');
      }

      if (response.status() >= 400) {
        throw new Error(`NAVIGATION_FAILED: HTTPステータス ${response.status()}`);
      }

      // ログイン処理
      await this.login(page);

      // 既にコレ済みかチェック
      const isAlreadyPosted = await this.checkAlreadyPosted(page);
      if (isAlreadyPosted) {
        throw new Error('ALREADY_POSTED: この商品は既に投稿済みです');
      }

      // 投稿実行
      await this.executePost(page, product.description);

      logger.info('投稿完了', {
        productName: product.productName,
        productUrl: product.productUrl
      });

    } finally {
      if (browser) {
        await browser.close();
      }
    }
  }

  /**
   * ログイン処理
   */
  private async login(page: Page): Promise<void> {
    try {
      // Step 1: ユーザーID入力
      await page.waitForSelector('#user_id', {
        visible: true,
        timeout: config.puppeteer.actionTimeout
      });
      await page.type('#user_id', config.rakuten.userId, { delay: 100 });

      // 次へボタンをクリック
      await page.waitForSelector('#cta001', { visible: true });
      await page.click('#cta001');

      // Step 2: パスワード入力
      await page.waitForSelector('#password_current', {
        visible: true,
        timeout: config.puppeteer.actionTimeout
      });
      await page.type('#password_current', config.rakuten.password, { delay: 100 });

      // 次へボタンをクリック
      await page.waitForSelector('#cta011', { visible: true });
      await page.click('#cta011');

      // ログイン後のページ遷移を待つ
      await page.waitForSelector('#collect-content', {
        visible: true,
        timeout: config.puppeteer.navigationTimeout
      });

      logger.debug('ログイン成功');

    } catch (error: any) {
      throw new Error(`LOGIN_FAILED: ${error.message}`);
    }
  }

  /**
   * 既にコレ済みかチェック
   */
  private async checkAlreadyPosted(page: Page): Promise<boolean> {
    try {
      await page.waitForSelector('.modal-dialog-container', {
        visible: true,
        timeout: 500
      });
      const modalElement = await page.$('.modal-dialog-container');

      if (modalElement) {
        logger.debug('既にコレ済みの商品');
        return true;
      }
    } catch (error) {
      // モーダルが表示されない場合は未投稿
    }

    return false;
  }

  /**
   * 投稿実行
   */
  private async executePost(page: Page, description: string): Promise<void> {
    try {
      // 紹介文を500文字に制限
      const description500 = description.slice(0, 500);

      // テキストエリアに入力
      await page.waitForSelector('#collect-content', { visible: true });
      await page.click('#collect-content');
      await page.type('#collect-content', description500, { delay: 10 });

      // 完了ボタンをクリック
      await page.waitForSelector('button', { visible: true });
      const buttonToClick = await page.$x("//button[contains(., '完了')]");

      if (buttonToClick.length > 0) {
        // @ts-ignore
        await buttonToClick[0].click();
        await page.waitForTimeout(500);

        logger.debug('投稿ボタンクリック完了');
      } else {
        throw new Error('完了ボタンが見つかりませんでした');
      }

    } catch (error: any) {
      throw new Error(`POST_FAILED: ${error.message}`);
    }
  }

  /**
   * User Agent取得
   */
  private getUserAgent(): string {
    const platform = os.platform();
    switch (platform) {
      case 'win32':
        return 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/110.0.0.0 Safari/537.36';
      case 'darwin':
        return 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Safari/537.36';
      case 'linux':
      default:
        return 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/110.0.0.0 Safari/537.36';
    }
  }

  /**
   * スリープ処理
   */
  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

export default PostService;
