# データモデル設計書

## 概要

楽天ROOM自動投稿ツールで使用するデータモデルを定義する。

---

## 1. スプレッドシートデータモデル

### 1.1 商品リストシート

#### シート名
`商品リスト`

#### カラム定義

| 列 | カラム名 | データ型 | 必須 | デフォルト値 | バリデーション | 説明 |
|----|---------|---------|------|------------|--------------|------|
| A | 商品URL | string | ○ | - | URL形式、楽天ドメイン | 楽天商品ページURL |
| B | 商品名 | string | ○ | - | 1〜100文字 | 商品名 |
| C | 紹介文 | string | ○ | - | 1〜1000文字 | 投稿する紹介文 |
| D | 投稿済み | boolean | - | FALSE | TRUE/FALSE | 投稿済みフラグ |
| E | 投稿日時 | datetime | - | - | ISO 8601形式 | 投稿日時 |
| F | エラー | string | - | - | - | エラーメッセージ |
| G | ジョブID | string | - | - | - | 最後に処理したジョブID |
| H | 優先度 | number | - | 0 | 0〜10 | 投稿優先度（将来拡張用） |

#### サンプルデータ

| 商品URL | 商品名 | 紹介文 | 投稿済み | 投稿日時 | エラー | ジョブID |
|---------|--------|--------|----------|----------|--------|----------|
| https://item.rakuten.co.jp/shop/item001/ | クリスマスケーキ | 今年のクリスマスにおすすめ！ | TRUE | 2025-11-17 10:30:00 | | job_20251117_100000_abc |
| https://item.rakuten.co.jp/shop/item002/ | お正月飾り | 新年を華やかに | FALSE | | | |
| https://item.rakuten.co.jp/shop/item003/ | 福袋 | お得な福袋！ | FALSE | | 商品ページが見つかりませんでした | job_20251117_100000_abc |

#### 行番号の扱い
- **ヘッダー行**: 1行目（A1:H1）
- **データ行**: 2行目以降
- API通信時は「行番号」でデータを特定（例: rowNumber=2 は2行目）

---

### 1.2 設定シート

#### シート名
`設定`

#### カラム定義

| 列 | カラム名 | データ型 | 必須 | デフォルト値 | バリデーション | 説明 |
|----|---------|---------|------|------------|--------------|------|
| A | 実行時刻 | string | ○ | - | HH:MM形式（例: 10:00） | 自動実行時刻 |
| B | 有効/無効 | boolean | ○ | FALSE | TRUE/FALSE | トリガー有効フラグ |
| C | 曜日指定 | string | - | 毎日 | 月,火,水,木,金,土,日,毎日 | 実行曜日 |
| D | 最終実行日時 | datetime | - | - | ISO 8601形式 | 最終実行日時 |
| E | 実行結果 | string | - | - | - | 最終実行結果サマリー |
| F | 次回実行予定 | datetime | - | - | ISO 8601形式 | 次回実行予定日時 |

#### サンプルデータ

| 実行時刻 | 有効/無効 | 曜日指定 | 最終実行日時 | 実行結果 | 次回実行予定 |
|---------|----------|---------|-------------|---------|-------------|
| 10:00 | TRUE | 毎日 | 2025-11-17 10:00:00 | 成功（5件投稿） | 2025-11-18 10:00:00 |
| 15:00 | FALSE | 月,水,金 | - | - | - |
| 20:00 | TRUE | 土,日 | 2025-11-16 20:00:00 | 成功（3件投稿） | 2025-11-18 20:00:00 |

---

### 1.3 履歴シート

#### シート名
`履歴`

#### カラム定義

| 列 | カラム名 | データ型 | 必須 | 説明 |
|----|---------|---------|------|------|
| A | 実行日時 | datetime | ○ | 実行日時 |
| B | 実行方法 | string | ○ | manual/scheduled |
| C | ジョブID | string | ○ | ジョブID |
| D | 投稿件数 | number | ○ | 投稿試行件数 |
| E | 成功件数 | number | ○ | 成功件数 |
| F | 失敗件数 | number | ○ | 失敗件数 |
| G | 処理時間（秒） | number | - | 処理時間 |
| H | メモ | string | - | 備考 |
| I | 詳細ログURL | string | - | サーバー側ログURL（optional） |

#### サンプルデータ

| 実行日時 | 実行方法 | ジョブID | 投稿件数 | 成功 | 失敗 | 処理時間 | メモ |
|---------|---------|---------|---------|------|------|---------|------|
| 2025-11-17 10:00:00 | scheduled | job_20251117_100000_abc | 5 | 4 | 1 | 320 | 商品1件が404エラー |
| 2025-11-17 12:30:00 | manual | job_20251117_123000_def | 3 | 3 | 0 | 180 | 正常終了 |

---

### 1.4 APIグ設定シート（optional）

#### シート名
`API設定`

#### カラム定義

| 列 | カラム名 | データ型 | 説明 |
|----|---------|---------|------|
| A | 設定項目 | string | 設定キー |
| B | 設定値 | string | 設定値 |

#### サンプルデータ

| 設定項目 | 設定値 |
|---------|--------|
| API_URL | https://your-server.com/api |
| TIMEOUT | 300000 |
| POLLING_INTERVAL | 30000 |
| MAX_RETRY | 3 |

---

## 2. Node.js データモデル

### 2.1 Product（商品）

#### TypeScript定義
```typescript
interface Product {
  rowNumber: number;           // スプレッドシートの行番号
  productUrl: string;          // 商品URL
  productName: string;         // 商品名
  description: string;         // 紹介文
  posted?: boolean;            // 投稿済みフラグ
  postedAt?: Date;             // 投稿日時
  error?: string;              // エラーメッセージ
  jobId?: string;              // ジョブID
  priority?: number;           // 優先度（0-10）
}
```

#### バリデーション
```typescript
const productSchema = {
  rowNumber: {
    type: 'number',
    required: true,
    min: 2  // ヘッダー行の次から
  },
  productUrl: {
    type: 'string',
    required: true,
    pattern: /^https:\/\/(item|product)\.rakuten\.co\.jp\/.+/,
    maxLength: 500
  },
  productName: {
    type: 'string',
    required: true,
    minLength: 1,
    maxLength: 100
  },
  description: {
    type: 'string',
    required: true,
    minLength: 1,
    maxLength: 1000
  },
  priority: {
    type: 'number',
    min: 0,
    max: 10,
    default: 0
  }
};
```

---

### 2.2 Job（ジョブ）

#### TypeScript定義
```typescript
interface Job {
  jobId: string;                    // ジョブID（一意）
  status: JobStatus;                // ジョブステータス
  spreadsheetId: string;            // スプレッドシートID
  sheetName: string;                // シート名
  mode: 'all' | 'selected' | 'direct';  // 実行モード
  products: Product[];              // 投稿する商品リスト
  progress: JobProgress;            // 進捗状況
  startTime: Date;                  // 開始時刻
  completionTime?: Date;            // 完了時刻
  error?: string;                   // エラーメッセージ（ジョブ全体のエラー）
  createdBy: 'manual' | 'scheduled';  // 実行方法
}

type JobStatus = 'queued' | 'processing' | 'completed' | 'failed';

interface JobProgress {
  total: number;        // 総件数
  completed: number;    // 完了件数
  failed: number;       // 失敗件数
  current: number;      // 現在処理中の商品インデックス
  percentage: number;   // 進捗率（0-100）
}
```

#### ジョブID生成ルール
```
job_{YYYYMMDD}_{HHMMSS}_{random6}

例: job_20251117_100000_abc123
```

---

### 2.3 PostResult（投稿結果）

#### TypeScript定義
```typescript
interface PostResult {
  rowNumber: number;           // 行番号
  productName: string;         // 商品名
  status: 'success' | 'failed';  // 投稿結果
  postedAt?: Date;             // 投稿日時（成功時）
  error?: string;              // エラーメッセージ（失敗時）
  duration?: number;           // 処理時間（秒）
  screenshot?: string;         // スクリーンショットURL（optional）
}
```

---

### 2.4 APIRequest（APIリクエスト）

#### 2.4.1 投稿実行リクエスト

```typescript
interface PostProductsRequest {
  mode: 'all' | 'selected' | 'direct';
  spreadsheetId: string;
  sheetName: string;
  rowNumbers?: number[];       // mode='selected'時のみ
  products?: Product[];        // mode='direct'時のみ
  webhook?: WebhookConfig;     // optional
}

interface WebhookConfig {
  url: string;
  method: 'POST' | 'GET';
  headers?: Record<string, string>;
}
```

#### 2.4.2 スプレッドシート同期リクエスト

```typescript
interface SyncSpreadsheetRequest {
  spreadsheetId: string;
  sheetName: string;
  updates: SpreadsheetUpdate[];
}

interface SpreadsheetUpdate {
  rowNumber: number;
  posted: boolean;
  postedAt?: string;  // ISO 8601形式
  error?: string;
}
```

---

### 2.5 APIResponse（APIレスポンス）

#### 2.5.1 成功レスポンス（投稿実行）

```typescript
interface PostProductsResponse {
  success: true;
  message: string;
  jobId: string;
  estimatedTime: number;   // 秒
  productCount: number;
}
```

#### 2.5.2 成功レスポンス（ステータス確認）

```typescript
interface JobStatusResponse {
  success: true;
  jobId: string;
  status: JobStatus;
  progress: JobProgress;
  results?: PostResult[];    // status='completed'時のみ
  startTime: string;         // ISO 8601
  completionTime?: string;   // ISO 8601
  duration?: number;         // 秒
}
```

#### 2.5.3 エラーレスポンス

```typescript
interface ErrorResponse {
  success: false;
  error: {
    code: string;
    message: string;
    details?: any;
  };
}
```

---

## 3. データフロー図

### 3.1 商品データの流れ

```
┌─────────────────────┐
│ Spreadsheet         │
│ （商品リスト）      │
└──────────┬──────────┘
           │ GAS読み取り
           ↓
┌─────────────────────┐
│ GAS                 │
│ Product[]を構築     │
└──────────┬──────────┘
           │ API Request (JSON)
           ↓
┌─────────────────────┐
│ Node.js API         │
│ バリデーション      │
└──────────┬──────────┘
           │
           ↓
┌─────────────────────┐
│ Job Queue           │
│ Job作成・保存       │
└──────────┬──────────┘
           │
           ↓
┌─────────────────────┐
│ PostService         │
│ 各商品を順次処理    │
└──────────┬──────────┘
           │
           ↓
┌─────────────────────┐
│ Puppeteer           │
│ 楽天ROOMに投稿      │
└──────────┬──────────┘
           │
           ↓
┌─────────────────────┐
│ PostResult生成      │
└──────────┬──────────┘
           │
           ↓
┌─────────────────────┐
│ Google Sheets API   │
│ 結果を書き戻し      │
└─────────────────────┘
```

---

## 4. データベース（将来拡張）

現行バージョンではデータベースを使用しないが、将来の拡張を考慮した設計。

### 4.1 jobs テーブル

| カラム名 | データ型 | NULL | デフォルト | 説明 |
|---------|---------|------|-----------|------|
| job_id | VARCHAR(50) | NO | - | ジョブID（PK） |
| status | ENUM | NO | queued | ステータス |
| spreadsheet_id | VARCHAR(100) | NO | - | スプレッドシートID |
| sheet_name | VARCHAR(100) | NO | - | シート名 |
| mode | ENUM | NO | - | 実行モード |
| total_count | INT | NO | 0 | 総件数 |
| completed_count | INT | NO | 0 | 完了件数 |
| failed_count | INT | NO | 0 | 失敗件数 |
| start_time | TIMESTAMP | NO | - | 開始時刻 |
| completion_time | TIMESTAMP | YES | NULL | 完了時刻 |
| created_by | ENUM | NO | - | 実行方法 |
| created_at | TIMESTAMP | NO | CURRENT_TIMESTAMP | 作成日時 |
| updated_at | TIMESTAMP | NO | CURRENT_TIMESTAMP | 更新日時 |

### 4.2 post_results テーブル

| カラム名 | データ型 | NULL | デフォルト | 説明 |
|---------|---------|------|-----------|------|
| id | BIGINT | NO | AUTO_INCREMENT | ID（PK） |
| job_id | VARCHAR(50) | NO | - | ジョブID（FK） |
| row_number | INT | NO | - | 行番号 |
| product_name | VARCHAR(200) | NO | - | 商品名 |
| product_url | TEXT | NO | - | 商品URL |
| status | ENUM | NO | - | 投稿結果 |
| posted_at | TIMESTAMP | YES | NULL | 投稿日時 |
| error_message | TEXT | YES | NULL | エラーメッセージ |
| duration | INT | YES | NULL | 処理時間（秒） |
| created_at | TIMESTAMP | NO | CURRENT_TIMESTAMP | 作成日時 |

---

## 5. バリデーションルール

### 5.1 商品URL

#### 許可されるパターン
```regex
^https:\/\/(item|product)\.rakuten\.co\.jp\/[a-zA-Z0-9\-_]+\/[a-zA-Z0-9\-_]+\/?$
```

#### 例
- ✅ `https://item.rakuten.co.jp/shopname/itemcode/`
- ✅ `https://product.rakuten.co.jp/shopname/itemcode/`
- ❌ `http://item.rakuten.co.jp/...` （HTTPは不可）
- ❌ `https://www.rakuten.co.jp/...` （商品ページではない）

### 5.2 商品名

- 最小長: 1文字
- 最大長: 100文字
- 許可文字: すべて（制御文字を除く）

### 5.3 紹介文

- 最小長: 1文字
- 最大長: 1000文字
- 改行: 許可
- 特殊文字: 許可（絵文字含む）

---

## 6. エラーメッセージ定義

### 6.1 バリデーションエラー

| エラーコード | メッセージ | 発生条件 |
|-------------|----------|---------|
| INVALID_URL | 商品URLの形式が正しくありません | URL形式エラー |
| INVALID_PRODUCT_NAME | 商品名は1〜100文字で入力してください | 文字数制約違反 |
| INVALID_DESCRIPTION | 紹介文は1〜1000文字で入力してください | 文字数制約違反 |
| MISSING_REQUIRED_FIELD | 必須項目が入力されていません | 必須項目未入力 |

### 6.2 投稿エラー

| エラーコード | メッセージ | 発生条件 |
|-------------|----------|---------|
| LOGIN_FAILED | 楽天ROOMへのログインに失敗しました | ログイン失敗 |
| PRODUCT_NOT_FOUND | 商品ページが見つかりませんでした | 404エラー |
| POST_TIMEOUT | 投稿処理がタイムアウトしました | タイムアウト |
| NETWORK_ERROR | ネットワークエラーが発生しました | ネットワークエラー |
| ALREADY_POSTED | この商品は既に投稿済みです | 重複投稿 |

### 6.3 システムエラー

| エラーコード | メッセージ | 発生条件 |
|-------------|----------|---------|
| SPREADSHEET_ACCESS_ERROR | スプレッドシートへのアクセスに失敗しました | Sheets API エラー |
| JOB_NOT_FOUND | 指定されたジョブが見つかりません | 存在しないジョブID |
| INTERNAL_ERROR | サーバー内部エラーが発生しました | その他のエラー |

---

## 7. テストデータ

### 7.1 正常系テストデータ

```json
{
  "products": [
    {
      "rowNumber": 2,
      "productUrl": "https://item.rakuten.co.jp/testshop/item001/",
      "productName": "テスト商品1",
      "description": "これはテスト用の商品です。"
    },
    {
      "rowNumber": 3,
      "productUrl": "https://item.rakuten.co.jp/testshop/item002/",
      "productName": "テスト商品2",
      "description": "これもテスト用の商品です。\n改行も含まれます。"
    }
  ]
}
```

### 7.2 異常系テストデータ

```json
{
  "products": [
    {
      "rowNumber": 2,
      "productUrl": "http://item.rakuten.co.jp/invalid/",
      "productName": "",
      "description": "商品名が空"
    },
    {
      "rowNumber": 3,
      "productUrl": "https://www.rakuten.co.jp/",
      "productName": "無効なURL",
      "description": "商品ページではないURL"
    }
  ]
}
```

---

## 変更履歴

| バージョン | 日付 | 変更内容 |
|-----------|------|----------|
| 1.0.0 | 2025-11-18 | 初版作成 |
