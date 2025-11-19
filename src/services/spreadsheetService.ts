import { google, sheets_v4 } from 'googleapis';
import { config } from '../utils/config';
import { logger } from '../utils/logger';
import { Product } from '../models/Product';
import { SpreadsheetUpdate } from '../models/ApiTypes';

/**
 * Google Sheets API クライアント
 */
export class SpreadsheetService {
  private sheets: sheets_v4.Sheets;

  constructor() {
    // Google認証設定
    const auth = new google.auth.GoogleAuth({
      credentials: config.google.credentialsPath
        ? undefined
        : {
            client_email: config.google.serviceAccountEmail,
            private_key: config.google.privateKey
          },
      keyFile: config.google.credentialsPath || undefined,
      scopes: ['https://www.googleapis.com/auth/spreadsheets']
    });

    this.sheets = google.sheets({ version: 'v4', auth });
  }

  /**
   * スプレッドシートから商品データを取得
   */
  async getProducts(
    spreadsheetId: string,
    sheetName: string = '商品リスト',
    rowNumbers?: number[]
  ): Promise<Product[]> {
    logger.info('スプレッドシートから商品データ取得開始', {
      spreadsheetId,
      sheetName,
      rowNumbers
    });

    let lastError: Error | undefined;

    // リトライ処理（最大3回）
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        // データ範囲を取得（A列〜F列）
        const range = `${sheetName}!A2:F`;
        const response = await this.sheets.spreadsheets.values.get({
          spreadsheetId,
          range
        });

        const rows = response.data.values;

        if (!rows || rows.length === 0) {
          throw new Error('EMPTY_SHEET: シートにデータがありません');
        }

        // 商品データをパース
        const products = this.parseProducts(rows, rowNumbers);

        logger.info('商品データ取得成功', {
          totalRows: rows.length,
          parsedProducts: products.length
        });

        return products;

      } catch (error: any) {
        lastError = error;

        // リトライ不要なエラー
        if (error.code === 404) {
          throw new Error('SPREADSHEET_NOT_FOUND: スプレッドシートが見つかりません');
        }

        if (error.code === 403) {
          throw new Error(
            'SPREADSHEET_ERROR: スプレッドシートへのアクセス権限がありません。' +
            'サービスアカウントに編集権限を付与してください。'
          );
        }

        if (error.message.includes('EMPTY_SHEET')) {
          throw error;
        }

        // リトライ
        if (attempt < 3) {
          const delay = Math.pow(2, attempt) * 1000;
          logger.warn(`スプレッドシート取得リトライ ${attempt}/3 (${delay}ms待機)`, {
            error: error.message
          });
          await this.sleep(delay);
          continue;
        }
      }
    }

    throw new Error(`SPREADSHEET_ERROR: ${lastError?.message}`);
  }

  /**
   * 未投稿商品のみを取得
   */
  async getUnpostedProducts(
    spreadsheetId: string,
    sheetName: string = '商品リスト'
  ): Promise<Product[]> {
    const allProducts = await this.getProducts(spreadsheetId, sheetName);

    // 投稿済みフラグがfalseまたは空の商品のみ抽出
    return allProducts.filter(product => !product.posted);
  }

  /**
   * スプレッドシートを更新（投稿結果を反映）
   */
  async updateProducts(
    spreadsheetId: string,
    sheetName: string = '商品リスト',
    updates: SpreadsheetUpdate[]
  ): Promise<number> {
    logger.info('スプレッドシート更新開始', {
      spreadsheetId,
      sheetName,
      updateCount: updates.length
    });

    try {
      // バッチ更新リクエストを構築
      const data: sheets_v4.Schema$ValueRange[] = updates.map(update => {
        const row = update.rowNumber;

        // D列: 投稿済みフラグ, E列: 投稿日時, F列: エラー
        return {
          range: `${sheetName}!D${row}:F${row}`,
          values: [[
            update.posted ? 'TRUE' : 'FALSE',
            update.postedAt || '',
            update.error || ''
          ]]
        };
      });

      // バッチ更新実行
      await this.sheets.spreadsheets.values.batchUpdate({
        spreadsheetId,
        requestBody: {
          valueInputOption: 'USER_ENTERED',
          data
        }
      });

      logger.info('スプレッドシート更新成功', {
        updatedRows: updates.length
      });

      return updates.length;

    } catch (error: any) {
      logger.error('スプレッドシート更新失敗', {
        error: error.message,
        spreadsheetId,
        sheetName
      });

      throw new Error(`SPREADSHEET_ERROR: ${error.message}`);
    }
  }

  /**
   * 履歴シートに記録を追加
   */
  async addHistoryRecord(
    spreadsheetId: string,
    sheetName: string = '履歴',
    record: {
      executionTime: Date;
      executionMethod: 'manual' | 'scheduled';
      jobId: string;
      totalCount: number;
      successCount: number;
      failureCount: number;
      duration: number;
      memo?: string;
    }
  ): Promise<void> {
    try {
      const values = [[
        record.executionTime.toISOString(),
        record.executionMethod,
        record.jobId,
        record.totalCount,
        record.successCount,
        record.failureCount,
        record.duration,
        record.memo || ''
      ]];

      await this.sheets.spreadsheets.values.append({
        spreadsheetId,
        range: `${sheetName}!A:H`,
        valueInputOption: 'USER_ENTERED',
        requestBody: {
          values
        }
      });

      logger.info('履歴シート記録追加成功', { jobId: record.jobId });

    } catch (error: any) {
      logger.error('履歴シート記録追加失敗', {
        error: error.message,
        jobId: record.jobId
      });
    }
  }

  /**
   * 行データを商品オブジェクトにパース
   */
  private parseProducts(rows: any[][], rowNumbers?: number[]): Product[] {
    const products: Product[] = [];

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const rowNumber = i + 2; // データは2行目から開始（ヘッダーが1行目）

      // 特定行のみ取得する場合
      if (rowNumbers && !rowNumbers.includes(rowNumber)) {
        continue;
      }

      // 必須カラムチェック（A〜C列）
      if (!row[0] || !row[1] || !row[2]) {
        logger.warn('必須項目が不足している行をスキップ', { rowNumber });
        continue;
      }

      const product: Product = {
        rowNumber,
        productUrl: row[0],
        productName: row[1],
        description: row[2],
        posted: row[3] === 'TRUE' || row[3] === true,
        postedAt: row[4] ? new Date(row[4]) : undefined,
        error: row[5] || undefined
      };

      products.push(product);
    }

    return products;
  }

  /**
   * スリープ処理
   */
  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

export default SpreadsheetService;
