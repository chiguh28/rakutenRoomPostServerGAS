# エラーハンドリング設計書

## 概要

楽天ROOM自動投稿ツールにおけるエラーハンドリング戦略を定義する。

---

## エラー分類

### レベル別分類

| レベル | 説明 | 影響範囲 | 対応 |
|-------|------|---------|------|
| **Critical** | システム全体に影響 | すべてのジョブ停止 | 即座にアラート、手動対応必要 |
| **Error** | ジョブ全体に影響 | 該当ジョブ失敗 | ログ記録、リトライ可能 |
| **Warning** | 個別商品に影響 | その商品のみスキップ | ログ記録、次の商品へ |
| **Info** | 情報のみ | 影響なし | ログ記録のみ |

### 発生層別分類

```
┌─────────────────────────────────────────────┐
│ Layer 1: GAS (クライアント層)                │
│ - API通信エラー                              │
│ - スプレッドシート読み取りエラー             │
│ - トリガー実行エラー                         │
└─────────────────────────────────────────────┘
                    ↓
┌─────────────────────────────────────────────┐
│ Layer 2: Node.js API (API層)                │
│ - 認証エラー                                 │
│ - バリデーションエラー                       │
│ - レート制限エラー                           │
└─────────────────────────────────────────────┘
                    ↓
┌─────────────────────────────────────────────┐
│ Layer 3: Business Logic (ビジネスロジック層) │
│ - スプレッドシートアクセスエラー             │
│ - データ不整合エラー                         │
│ - ジョブキューエラー                         │
└─────────────────────────────────────────────┘
                    ↓
┌─────────────────────────────────────────────┐
│ Layer 4: Puppeteer (投稿実行層)             │
│ - ログインエラー                             │
│ - 要素検索エラー                             │
│ - タイムアウトエラー                         │
│ - ネットワークエラー                         │
└─────────────────────────────────────────────┘
```

---

## 1. GAS（クライアント層）エラーハンドリング

### 1.1 API通信エラー

#### エラーパターン

| エラー | 発生条件 | HTTPステータス | 対応 |
|-------|---------|---------------|------|
| タイムアウト | API応答が5分以上 | - | リトライ（最大3回） |
| ネットワークエラー | 接続失敗 | - | リトライ（最大3回） |
| サーバーエラー | 5xx系エラー | 500-599 | リトライ（最大3回） |
| クライアントエラー | 4xx系エラー | 400-499 | リトライなし、エラー表示 |

#### 実装例（GAS）

```javascript
function callApiWithRetry(url, options, maxRetries = 3) {
  let lastError;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      const response = UrlFetchApp.fetch(url, options);
      const statusCode = response.getResponseCode();

      // 成功
      if (statusCode >= 200 && statusCode < 300) {
        return JSON.parse(response.getContentText());
      }

      // クライアントエラー（リトライ不要）
      if (statusCode >= 400 && statusCode < 500) {
        throw new Error(`Client error: ${statusCode}`);
      }

      // サーバーエラー（リトライ）
      if (statusCode >= 500) {
        lastError = new Error(`Server error: ${statusCode}`);
        if (attempt < maxRetries) {
          Utilities.sleep(Math.pow(2, attempt) * 1000); // 指数バックオフ
          continue;
        }
      }

    } catch (error) {
      lastError = error;
      if (attempt < maxRetries) {
        Utilities.sleep(Math.pow(2, attempt) * 1000);
        continue;
      }
    }
  }

  // すべてのリトライ失敗
  throw new Error(`API call failed after ${maxRetries} attempts: ${lastError.message}`);
}
```

#### エラーメッセージ表示

```javascript
function showError(title, message) {
  const ui = SpreadsheetApp.getUi();
  ui.alert(title, message, ui.ButtonSet.OK);
}

// 使用例
try {
  callApiWithRetry(apiUrl, options);
} catch (error) {
  showError('投稿エラー', 'サーバーとの通信に失敗しました。\n' + error.message);
}
```

### 1.2 スプレッドシート読み取りエラー

#### エラーパターン

| エラー | 発生条件 | 対応 |
|-------|---------|------|
| シートが見つからない | 指定シート名が存在しない | エラー表示、処理中止 |
| データが空 | データ行が存在しない | 警告表示、処理中止 |
| 必須カラムが不足 | A〜C列がない | エラー表示、処理中止 |

#### 実装例

```javascript
function validateSheet(sheet) {
  if (!sheet) {
    throw new Error('指定されたシートが見つかりません');
  }

  const lastRow = sheet.getLastRow();
  if (lastRow < 2) {
    throw new Error('投稿する商品データがありません');
  }

  // ヘッダー行チェック
  const headers = sheet.getRange(1, 1, 1, 3).getValues()[0];
  const requiredHeaders = ['商品URL', '商品名', '紹介文'];

  for (let i = 0; i < requiredHeaders.length; i++) {
    if (headers[i] !== requiredHeaders[i]) {
      throw new Error(`${requiredHeaders[i]}列が見つかりません`);
    }
  }
}
```

### 1.3 トリガー実行エラー

#### エラーパターン

| エラー | 発生条件 | 対応 |
|-------|---------|------|
| 6分タイムアウト | GAS実行時間超過 | 非同期処理に変更 |
| 同時実行エラー | 同じトリガーが重複実行 | ロック機構実装 |

#### ロック機構実装

```javascript
function executeWithLock(functionToExecute) {
  const lock = LockService.getScriptLock();

  try {
    // 30秒待機してロック取得試行
    lock.waitLock(30000);

    // ロック取得成功、処理実行
    functionToExecute();

  } catch (error) {
    if (error.message.includes('lock')) {
      Logger.log('別の処理が実行中のため、スキップしました');
      return;
    }
    throw error;

  } finally {
    lock.releaseLock();
  }
}
```

---

## 2. Node.js API層エラーハンドリング

### 2.1 認証エラー

#### エラーパターン

| エラー | HTTPステータス | エラーコード | メッセージ |
|-------|---------------|-------------|-----------|
| API Keyなし | 401 | UNAUTHORIZED | Authorization ヘッダーが必要です |
| API Key不正 | 401 | UNAUTHORIZED | 認証に失敗しました |
| API Key期限切れ | 401 | UNAUTHORIZED | API Keyの有効期限が切れています |

#### 実装例

```typescript
// middleware/auth.ts
export function authenticateApiKey(req: Request, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;

  if (!authHeader) {
    return res.status(401).json({
      success: false,
      error: {
        code: 'UNAUTHORIZED',
        message: 'Authorization ヘッダーが必要です'
      }
    });
  }

  const [type, apiKey] = authHeader.split(' ');

  if (type !== 'Bearer') {
    return res.status(401).json({
      success: false,
      error: {
        code: 'UNAUTHORIZED',
        message: '認証タイプは Bearer である必要があります'
      }
    });
  }

  if (apiKey !== process.env.GAS_API_KEY) {
    return res.status(401).json({
      success: false,
      error: {
        code: 'UNAUTHORIZED',
        message: '認証に失敗しました'
      }
    });
  }

  next();
}
```

### 2.2 バリデーションエラー

#### エラーパターン

| エラー | HTTPステータス | エラーコード | 例 |
|-------|---------------|-------------|---|
| 必須パラメータ不足 | 400 | INVALID_REQUEST | mode が必要です |
| 不正な値 | 400 | INVALID_REQUEST | mode は all/selected/direct のいずれか |
| URL形式エラー | 400 | INVALID_URL | 商品URLの形式が正しくありません |

#### 実装例

```typescript
// validators/requestValidator.ts
export function validatePostRequest(req: Request, res: Response, next: NextFunction) {
  const { mode, spreadsheetId, sheetName } = req.body;

  // 必須パラメータチェック
  if (!mode) {
    return res.status(400).json({
      success: false,
      error: {
        code: 'INVALID_REQUEST',
        message: 'mode パラメータが必要です',
        details: { field: 'mode' }
      }
    });
  }

  // mode値チェック
  if (!['all', 'selected', 'direct'].includes(mode)) {
    return res.status(400).json({
      success: false,
      error: {
        code: 'INVALID_REQUEST',
        message: 'mode は all, selected, direct のいずれかである必要があります',
        details: { field: 'mode', value: mode }
      }
    });
  }

  // スプレッドシートIDチェック
  if (!spreadsheetId) {
    return res.status(400).json({
      success: false,
      error: {
        code: 'INVALID_REQUEST',
        message: 'spreadsheetId パラメータが必要です',
        details: { field: 'spreadsheetId' }
      }
    });
  }

  // mode別のバリデーション
  if (mode === 'selected' && !req.body.rowNumbers) {
    return res.status(400).json({
      success: false,
      error: {
        code: 'INVALID_REQUEST',
        message: 'mode=selected の場合、rowNumbers が必要です',
        details: { field: 'rowNumbers' }
      }
    });
  }

  next();
}
```

### 2.3 レート制限エラー

#### 実装例

```typescript
// middleware/rateLimit.ts
import rateLimit from 'express-rate-limit';

export const apiLimiter = rateLimit({
  windowMs: 60 * 1000, // 1分
  max: 10, // 最大10リクエスト
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => {
    res.status(429).json({
      success: false,
      error: {
        code: 'RATE_LIMIT_EXCEEDED',
        message: 'レート制限を超過しました',
        details: {
          limit: 10,
          window: 60,
          retryAfter: Math.ceil(req.rateLimit.resetTime.getTime() - Date.now()) / 1000
        }
      }
    });
  }
});
```

### 2.4 グローバルエラーハンドラー

```typescript
// middleware/errorHandler.ts
export function errorHandler(err: Error, req: Request, res: Response, next: NextFunction) {
  // ログ記録
  logger.error('Unhandled error:', {
    error: err.message,
    stack: err.stack,
    url: req.url,
    method: req.method,
    body: req.body
  });

  // エラーIDを生成（トラッキング用）
  const errorId = `err_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

  // レスポンス
  res.status(500).json({
    success: false,
    error: {
      code: 'INTERNAL_ERROR',
      message: 'サーバー内部エラーが発生しました',
      details: {
        errorId
      }
    }
  });
}
```

---

## 3. ビジネスロジック層エラーハンドリング

### 3.1 スプレッドシートアクセスエラー

#### エラーパターン

| エラー | 発生条件 | 対応 |
|-------|---------|------|
| 認証エラー | サービスアカウント権限不足 | エラーログ、管理者に通知 |
| スプレッドシート未発見 | IDが不正 | エラー返却 |
| シート未発見 | シート名が不正 | エラー返却 |
| 読み取りタイムアウト | API応答遅延 | リトライ（最大3回） |

#### 実装例

```typescript
// services/spreadsheetService.ts
export class SpreadsheetService {
  async getProducts(spreadsheetId: string, sheetName: string): Promise<Product[]> {
    let lastError;

    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        const response = await this.sheets.spreadsheets.values.get({
          spreadsheetId,
          range: `${sheetName}!A2:C`,
        });

        if (!response.data.values || response.data.values.length === 0) {
          throw new Error('EMPTY_SHEET: シートにデータがありません');
        }

        return this.parseProducts(response.data.values);

      } catch (error: any) {
        lastError = error;

        // リトライ不要なエラー
        if (error.code === 404) {
          throw new Error('SPREADSHEET_NOT_FOUND: スプレッドシートが見つかりません');
        }

        if (error.message.includes('EMPTY_SHEET')) {
          throw error;
        }

        // リトライ
        if (attempt < 3) {
          await this.sleep(Math.pow(2, attempt) * 1000);
          continue;
        }
      }
    }

    throw new Error(`SPREADSHEET_ERROR: ${lastError.message}`);
  }

  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}
```

### 3.2 データ不整合エラー

#### エラーパターン

| エラー | 発生条件 | 対応 |
|-------|---------|------|
| URL形式エラー | 楽天URLでない | その行をスキップ |
| 必須項目未入力 | 商品名または紹介文が空 | その行をスキップ |
| 重複データ | 同じURLが複数行 | 警告ログ、最初の行のみ処理 |

#### 実装例

```typescript
export function validateProduct(product: Product): { valid: boolean; error?: string } {
  // URL形式チェック
  const urlPattern = /^https:\/\/(item|product)\.rakuten\.co\.jp\/.+/;
  if (!urlPattern.test(product.productUrl)) {
    return {
      valid: false,
      error: '商品URLの形式が正しくありません'
    };
  }

  // 商品名チェック
  if (!product.productName || product.productName.trim() === '') {
    return {
      valid: false,
      error: '商品名が入力されていません'
    };
  }

  if (product.productName.length > 100) {
    return {
      valid: false,
      error: '商品名は100文字以内で入力してください'
    };
  }

  // 紹介文チェック
  if (!product.description || product.description.trim() === '') {
    return {
      valid: false,
      error: '紹介文が入力されていません'
    };
  }

  if (product.description.length > 1000) {
    return {
      valid: false,
      error: '紹介文は1000文字以内で入力してください'
    };
  }

  return { valid: true };
}
```

---

## 4. Puppeteer層エラーハンドリング

### 4.1 ログインエラー

#### エラーパターン

| エラー | 発生条件 | 対応 |
|-------|---------|------|
| 認証情報エラー | ID/パスワード不正 | Critical、即座にアラート |
| ログインページタイムアウト | 30秒以内に読み込めない | リトライ（最大3回） |
| 2段階認証要求 | セキュリティ設定変更 | Critical、手動対応必要 |

#### 実装例

```typescript
export async function loginToRakutenRoom(page: Page): Promise<void> {
  const maxRetries = 3;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      // ログインページに移動
      await page.goto('https://room.rakuten.co.jp/login', {
        waitUntil: 'networkidle2',
        timeout: 30000
      });

      // ID入力
      await page.type('#user_id', process.env.USER_ID!, { delay: 100 });

      // パスワード入力
      await page.type('#password', process.env.USER_PASSWORD!, { delay: 100 });

      // ログインボタンクリック
      await Promise.all([
        page.click('#login_button'),
        page.waitForNavigation({ waitUntil: 'networkidle2', timeout: 30000 })
      ]);

      // ログイン成功確認
      const url = page.url();
      if (url.includes('/myroom')) {
        logger.info('ログイン成功');
        return;
      }

      // エラーメッセージチェック
      const errorElement = await page.$('.error-message');
      if (errorElement) {
        const errorText = await page.evaluate(el => el.textContent, errorElement);
        throw new Error(`LOGIN_FAILED: ${errorText}`);
      }

      throw new Error('LOGIN_FAILED: ログインに失敗しました（原因不明）');

    } catch (error: any) {
      logger.warn(`ログイン試行 ${attempt}/${maxRetries} 失敗: ${error.message}`);

      if (attempt === maxRetries) {
        throw new Error(`LOGIN_FAILED: ${maxRetries}回の試行後もログインに失敗しました`);
      }

      await new Promise(resolve => setTimeout(resolve, 2000 * attempt));
    }
  }
}
```

### 4.2 要素検索エラー

#### エラーパターン

| エラー | 発生条件 | 対応 |
|-------|---------|------|
| 要素が見つからない | セレクタ変更 | 複数セレクタで試行 |
| タイムアウト | ページ読み込み遅延 | タイムアウト時間延長 |

#### 実装例

```typescript
async function waitForElementWithFallback(
  page: Page,
  selectors: string[],
  timeout: number = 10000
): Promise<ElementHandle> {
  const errors: string[] = [];

  for (const selector of selectors) {
    try {
      const element = await page.waitForSelector(selector, { timeout });
      if (element) {
        logger.info(`要素発見: ${selector}`);
        return element;
      }
    } catch (error: any) {
      errors.push(`${selector}: ${error.message}`);
    }
  }

  throw new Error(`ELEMENT_NOT_FOUND: すべてのセレクタで要素が見つかりませんでした\n${errors.join('\n')}`);
}

// 使用例
const postButton = await waitForElementWithFallback(page, [
  '#post-button',
  '.post-btn',
  'button[data-action="post"]'
], 15000);
```

### 4.3 ネットワークエラー

#### エラーパターン

| エラー | 発生条件 | 対応 |
|-------|---------|------|
| タイムアウト | ページ読み込みに60秒以上 | リトライ |
| 接続エラー | ネットワーク切断 | リトライ |
| 503エラー | サーバーメンテナンス | 10分待機後リトライ |

#### 実装例

```typescript
async function navigateWithRetry(
  page: Page,
  url: string,
  maxRetries: number = 3
): Promise<void> {
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      const response = await page.goto(url, {
        waitUntil: 'networkidle2',
        timeout: 60000
      });

      if (!response) {
        throw new Error('NAVIGATION_FAILED: レスポンスがありません');
      }

      const status = response.status();

      // 成功
      if (status >= 200 && status < 300) {
        return;
      }

      // メンテナンス中
      if (status === 503) {
        logger.warn('サーバーメンテナンス中。10分後にリトライします');
        await new Promise(resolve => setTimeout(resolve, 10 * 60 * 1000));
        continue;
      }

      throw new Error(`NAVIGATION_FAILED: HTTPステータス ${status}`);

    } catch (error: any) {
      logger.warn(`ナビゲーション試行 ${attempt}/${maxRetries} 失敗: ${error.message}`);

      if (attempt === maxRetries) {
        throw error;
      }

      await new Promise(resolve => setTimeout(resolve, 2000 * attempt));
    }
  }
}
```

### 4.4 商品投稿エラー

#### 個別商品エラー時の対応

```typescript
export async function postProducts(products: Product[]): Promise<PostResult[]> {
  const results: PostResult[] = [];

  for (const product of products) {
    try {
      // 商品投稿処理
      await postSingleProduct(product);

      results.push({
        rowNumber: product.rowNumber,
        productName: product.productName,
        status: 'success',
        postedAt: new Date()
      });

    } catch (error: any) {
      logger.error(`商品投稿失敗 (行${product.rowNumber}): ${error.message}`);

      results.push({
        rowNumber: product.rowNumber,
        productName: product.productName,
        status: 'failed',
        error: error.message
      });

      // エラーでも次の商品へ継続
      continue;
    }

    // 1分待機
    await new Promise(resolve => setTimeout(resolve, 60000));
  }

  return results;
}
```

---

## 5. エラーログ記録

### ログレベルとフォーマット

```typescript
// utils/logger.ts
import winston from 'winston';

export const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.errors({ stack: true }),
    winston.format.json()
  ),
  transports: [
    // コンソール出力
    new winston.transports.Console({
      format: winston.format.combine(
        winston.format.colorize(),
        winston.format.simple()
      )
    }),

    // ファイル出力（エラーのみ）
    new winston.transports.File({
      filename: 'logs/error.log',
      level: 'error'
    }),

    // ファイル出力（すべて）
    new winston.transports.File({
      filename: 'logs/combined.log'
    })
  ]
});
```

### ログ出力例

```typescript
// 情報ログ
logger.info('商品投稿開始', {
  jobId: 'job_xxx',
  productCount: 5
});

// 警告ログ
logger.warn('商品投稿スキップ', {
  rowNumber: 3,
  reason: '商品URLが不正'
});

// エラーログ
logger.error('商品投稿失敗', {
  rowNumber: 5,
  productUrl: 'https://...',
  error: error.message,
  stack: error.stack
});
```

---

## 6. アラート・通知

### Critical エラー時の通知

```typescript
async function sendCriticalAlert(error: Error, context: any): Promise<void> {
  const message = `
【Critical Error】
エラー: ${error.message}
時刻: ${new Date().toISOString()}
コンテキスト: ${JSON.stringify(context, null, 2)}
  `;

  // メール通知（optional）
  if (process.env.ALERT_EMAIL) {
    await sendEmail({
      to: process.env.ALERT_EMAIL,
      subject: '[楽天ROOM投稿ツール] Critical Error発生',
      body: message
    });
  }

  // Slack通知（optional）
  if (process.env.SLACK_WEBHOOK_URL) {
    await sendSlackNotification({
      webhook: process.env.SLACK_WEBHOOK_URL,
      message
    });
  }

  // ログ記録
  logger.error('CRITICAL ERROR', {
    error: error.message,
    stack: error.stack,
    context
  });
}
```

---

## 7. エラーコード一覧

| コード | レベル | 説明 | リトライ | 通知 |
|-------|-------|------|---------|-----|
| **API層** |
| UNAUTHORIZED | Error | 認証失敗 | 不可 | - |
| INVALID_REQUEST | Warning | リクエスト不正 | 不可 | - |
| RATE_LIMIT_EXCEEDED | Warning | レート制限超過 | 可 | - |
| **ビジネスロジック層** |
| SPREADSHEET_NOT_FOUND | Error | スプレッドシート未発見 | 不可 | - |
| SPREADSHEET_ERROR | Error | スプレッドシートエラー | 可 | ○ |
| EMPTY_SHEET | Warning | データなし | 不可 | - |
| INVALID_URL | Warning | URL不正 | 不可 | - |
| **Puppeteer層** |
| LOGIN_FAILED | Critical | ログイン失敗 | 可 | ○ |
| ELEMENT_NOT_FOUND | Error | 要素未発見 | 可 | ○ |
| NAVIGATION_FAILED | Error | ページ遷移失敗 | 可 | - |
| POST_TIMEOUT | Warning | 投稿タイムアウト | 可 | - |
| PRODUCT_NOT_FOUND | Warning | 商品ページ404 | 不可 | - |
| NETWORK_ERROR | Error | ネットワークエラー | 可 | - |
| ALREADY_POSTED | Info | 重複投稿 | 不可 | - |

---

## 8. リトライ戦略

### 指数バックオフ

```typescript
async function retryWithExponentialBackoff<T>(
  fn: () => Promise<T>,
  maxRetries: number = 3,
  baseDelay: number = 1000
): Promise<T> {
  let lastError: Error;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (error: any) {
      lastError = error;

      if (attempt === maxRetries) {
        throw error;
      }

      const delay = baseDelay * Math.pow(2, attempt - 1);
      logger.warn(`リトライ ${attempt}/${maxRetries} (${delay}ms待機後)`);

      await new Promise(resolve => setTimeout(resolve, delay));
    }
  }

  throw lastError!;
}
```

### リトライ可否判定

```typescript
function shouldRetry(error: Error): boolean {
  const retryableCodes = [
    'SPREADSHEET_ERROR',
    'NAVIGATION_FAILED',
    'NETWORK_ERROR',
    'POST_TIMEOUT',
    'ELEMENT_NOT_FOUND'
  ];

  return retryableCodes.some(code => error.message.includes(code));
}
```

---

## 9. テストケース

### エラーハンドリングテスト

```typescript
describe('Error Handling', () => {
  it('API Key不正時に401エラーを返すこと', async () => {
    const response = await request(app)
      .post('/api/products/post')
      .set('Authorization', 'Bearer invalid_key')
      .send({ mode: 'all', spreadsheetId: '123' });

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('UNAUTHORIZED');
  });

  it('スプレッドシート未発見時に適切なエラーを返すこと', async () => {
    const service = new SpreadsheetService();

    await expect(
      service.getProducts('invalid_id', 'sheet1')
    ).rejects.toThrow('SPREADSHEET_NOT_FOUND');
  });

  it('リトライ可能なエラーで3回リトライすること', async () => {
    let attemptCount = 0;
    const fn = async () => {
      attemptCount++;
      if (attemptCount < 3) {
        throw new Error('NETWORK_ERROR');
      }
      return 'success';
    };

    const result = await retryWithExponentialBackoff(fn);
    expect(result).toBe('success');
    expect(attemptCount).toBe(3);
  });
});
```

---

## 変更履歴

| バージョン | 日付 | 変更内容 |
|-----------|------|----------|
| 1.0.0 | 2025-11-18 | 初版作成 |
