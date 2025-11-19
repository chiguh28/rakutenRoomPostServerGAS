# API仕様書 - GAS ←→ Node.jsサーバー連携

## 概要

本ドキュメントは、Google Apps Script（GAS）とNode.jsサーバー間のAPI通信仕様を定義する。

### システム構成

```
Google Spreadsheet + GAS (クライアント)
    ↓ HTTPS POST
Node.js Server (API サーバー)
    ↓ Puppeteer
楽天ROOM (投稿先)
    ↓ 結果
Node.js Server
    ↓ レスポンス
GAS → Spreadsheet更新
```

---

## 認証・セキュリティ

### 認証方式

**API Key認証**を使用

#### リクエストヘッダー
```
Authorization: Bearer {API_KEY}
Content-Type: application/json
```

#### API Key管理
- Node.js側: 環境変数 `GAS_API_KEY` で管理
- GAS側: スクリプトプロパティ `API_KEY` で管理
- 推奨: 32文字以上のランダム文字列

### セキュリティ対策
- HTTPS通信必須
- CORS設定（GASからのリクエストのみ許可）
- レートリミット: 1分あたり10リクエストまで
- リクエストタイムアウト: 5分

---

## エンドポイント一覧

| エンドポイント | メソッド | 説明 |
|---------------|---------|------|
| `/api/health` | GET | ヘルスチェック |
| `/api/products/post` | POST | 商品投稿実行 |
| `/api/products/status` | GET | 投稿状況確認 |
| `/api/spreadsheet/sync` | POST | スプレッドシート同期 |

---

## 1. ヘルスチェック

### エンドポイント
```
GET /api/health
```

### 説明
サーバーの稼働状況を確認する

### リクエスト

#### ヘッダー
認証不要

#### パラメータ
なし

### レスポンス

#### 成功時 (200 OK)
```json
{
  "status": "ok",
  "timestamp": "2025-11-18T12:00:00.000Z",
  "version": "1.0.0",
  "uptime": 3600
}
```

#### フィールド説明
| フィールド | 型 | 説明 |
|-----------|-----|------|
| status | string | サーバー状態 ("ok" / "error") |
| timestamp | string | 現在時刻 (ISO 8601) |
| version | string | APIバージョン |
| uptime | number | 稼働時間（秒） |

---

## 2. 商品投稿実行

### エンドポイント
```
POST /api/products/post
```

### 説明
スプレッドシートから取得した商品を楽天ROOMに投稿する

### リクエスト

#### ヘッダー
```
Authorization: Bearer {API_KEY}
Content-Type: application/json
```

#### ボディ (JSON)

**パターンA: 全件投稿**
```json
{
  "mode": "all",
  "spreadsheetId": "1A2B3C...",
  "sheetName": "商品リスト"
}
```

**パターンB: 指定行のみ投稿**
```json
{
  "mode": "selected",
  "spreadsheetId": "1A2B3C...",
  "sheetName": "商品リスト",
  "rowNumbers": [2, 3, 5]
}
```

**パターンC: 商品データ直接指定**
```json
{
  "mode": "direct",
  "products": [
    {
      "rowNumber": 2,
      "productUrl": "https://item.rakuten.co.jp/...",
      "productName": "商品名",
      "description": "紹介文"
    }
  ],
  "spreadsheetId": "1A2B3C...",
  "sheetName": "商品リスト"
}
```

#### フィールド説明
| フィールド | 型 | 必須 | 説明 |
|-----------|-----|------|------|
| mode | string | ○ | 投稿モード ("all" / "selected" / "direct") |
| spreadsheetId | string | ○ | スプレッドシートID |
| sheetName | string | ○ | シート名（デフォルト: "商品リスト"） |
| rowNumbers | number[] | △ | 投稿する行番号配列（mode="selected"時必須） |
| products | object[] | △ | 商品データ配列（mode="direct"時必須） |

### レスポンス

#### 成功時（非同期処理開始） (202 Accepted)
```json
{
  "success": true,
  "message": "投稿処理を開始しました",
  "jobId": "job_20251118_120000_abc123",
  "estimatedTime": 180,
  "productCount": 5
}
```

#### フィールド説明
| フィールド | 型 | 説明 |
|-----------|-----|------|
| success | boolean | 処理開始成功フラグ |
| message | string | メッセージ |
| jobId | string | ジョブID（状況確認用） |
| estimatedTime | number | 推定処理時間（秒） |
| productCount | number | 投稿予定商品数 |

#### エラー時 (400 Bad Request)
```json
{
  "success": false,
  "error": {
    "code": "INVALID_REQUEST",
    "message": "リクエストパラメータが不正です",
    "details": {
      "field": "mode",
      "reason": "mode は 'all', 'selected', 'direct' のいずれかである必要があります"
    }
  }
}
```

#### エラー時 (401 Unauthorized)
```json
{
  "success": false,
  "error": {
    "code": "UNAUTHORIZED",
    "message": "認証に失敗しました"
  }
}
```

#### エラー時 (500 Internal Server Error)
```json
{
  "success": false,
  "error": {
    "code": "INTERNAL_ERROR",
    "message": "サーバー内部エラーが発生しました",
    "details": {
      "errorId": "err_20251118_120000_xyz789"
    }
  }
}
```

---

## 3. 投稿状況確認

### エンドポイント
```
GET /api/products/status/{jobId}
```

### 説明
投稿ジョブの進捗状況を確認する

### リクエスト

#### ヘッダー
```
Authorization: Bearer {API_KEY}
```

#### パスパラメータ
| パラメータ | 型 | 説明 |
|-----------|-----|------|
| jobId | string | ジョブID |

### レスポンス

#### 処理中 (200 OK)
```json
{
  "success": true,
  "jobId": "job_20251118_120000_abc123",
  "status": "processing",
  "progress": {
    "total": 5,
    "completed": 2,
    "failed": 0,
    "current": 3,
    "percentage": 40
  },
  "startTime": "2025-11-18T12:00:00.000Z",
  "estimatedCompletion": "2025-11-18T12:05:00.000Z"
}
```

#### 完了 (200 OK)
```json
{
  "success": true,
  "jobId": "job_20251118_120000_abc123",
  "status": "completed",
  "progress": {
    "total": 5,
    "completed": 4,
    "failed": 1,
    "percentage": 100
  },
  "results": [
    {
      "rowNumber": 2,
      "productName": "商品A",
      "status": "success",
      "postedAt": "2025-11-18T12:01:30.000Z"
    },
    {
      "rowNumber": 3,
      "productName": "商品B",
      "status": "success",
      "postedAt": "2025-11-18T12:02:45.000Z"
    },
    {
      "rowNumber": 4,
      "productName": "商品C",
      "status": "success",
      "postedAt": "2025-11-18T12:03:50.000Z"
    },
    {
      "rowNumber": 5,
      "productName": "商品D",
      "status": "success",
      "postedAt": "2025-11-18T12:04:55.000Z"
    },
    {
      "rowNumber": 6,
      "productName": "商品E",
      "status": "failed",
      "error": "商品ページが見つかりませんでした"
    }
  ],
  "startTime": "2025-11-18T12:00:00.000Z",
  "completionTime": "2025-11-18T12:05:00.000Z",
  "duration": 300
}
```

#### ステータス説明
| ステータス | 説明 |
|-----------|------|
| queued | キュー待機中 |
| processing | 処理中 |
| completed | 完了 |
| failed | 失敗（全体として失敗） |

---

## 4. スプレッドシート同期

### エンドポイント
```
POST /api/spreadsheet/sync
```

### 説明
投稿結果をスプレッドシートに反映する（通常は自動実行されるが、手動同期も可能）

### リクエスト

#### ヘッダー
```
Authorization: Bearer {API_KEY}
Content-Type: application/json
```

#### ボディ (JSON)
```json
{
  "spreadsheetId": "1A2B3C...",
  "sheetName": "商品リスト",
  "updates": [
    {
      "rowNumber": 2,
      "posted": true,
      "postedAt": "2025-11-18T12:01:30.000Z",
      "error": null
    },
    {
      "rowNumber": 3,
      "posted": false,
      "postedAt": null,
      "error": "商品ページが見つかりませんでした"
    }
  ]
}
```

### レスポンス

#### 成功時 (200 OK)
```json
{
  "success": true,
  "message": "スプレッドシートを更新しました",
  "updatedRows": 2
}
```

---

## エラーコード一覧

| コード | HTTPステータス | 説明 |
|-------|---------------|------|
| INVALID_REQUEST | 400 | リクエストパラメータが不正 |
| UNAUTHORIZED | 401 | 認証失敗 |
| FORBIDDEN | 403 | アクセス権限なし |
| NOT_FOUND | 404 | リソースが見つからない |
| RATE_LIMIT_EXCEEDED | 429 | レートリミット超過 |
| INTERNAL_ERROR | 500 | サーバー内部エラー |
| SPREADSHEET_ERROR | 500 | スプレッドシート操作エラー |
| RAKUTEN_ROOM_ERROR | 500 | 楽天ROOM投稿エラー |
| TIMEOUT | 504 | タイムアウト |

---

## Webhook通知（オプション機能）

投稿完了時にGAS側にWebhook通知を送ることも可能

### 設定方法
GAS側でWebhook URLを提供し、リクエスト時に含める

#### リクエストに追加
```json
{
  "mode": "all",
  "spreadsheetId": "1A2B3C...",
  "sheetName": "商品リスト",
  "webhook": {
    "url": "https://script.google.com/macros/s/.../exec",
    "method": "POST"
  }
}
```

#### Webhook通知内容
```json
{
  "jobId": "job_20251118_120000_abc123",
  "status": "completed",
  "results": [...]
}
```

---

## レート制限

### 制限内容
- 1分あたり: 10リクエスト
- 1時間あたり: 100リクエスト
- 1日あたり: 500リクエスト

### レート制限超過時のレスポンス
```json
{
  "success": false,
  "error": {
    "code": "RATE_LIMIT_EXCEEDED",
    "message": "レート制限を超過しました",
    "details": {
      "limit": 10,
      "window": 60,
      "retryAfter": 45
    }
  }
}
```

#### レスポンスヘッダー
```
X-RateLimit-Limit: 10
X-RateLimit-Remaining: 0
X-RateLimit-Reset: 1700308800
Retry-After: 45
```

---

## バージョニング

### 現在のバージョン
- **v1.0.0** (初版)

### バージョン管理方針
- メジャーバージョン: 破壊的変更
- マイナーバージョン: 機能追加（後方互換性あり）
- パッチバージョン: バグ修正

### バージョン指定（将来対応）
```
GET /api/v2/products/status/{jobId}
```

---

## 実装時の注意事項

### Node.js側
1. 非同期処理必須（投稿処理は時間がかかるため）
2. ジョブキュー管理（複数リクエストの同時処理）
3. タイムアウト設定（長時間処理の制御）
4. エラーハンドリング（Puppeteerの例外処理）
5. ログ記録（デバッグ・トラブルシューティング用）

### GAS側
1. 6分のタイムアウト制限を考慮
2. 長時間処理は非同期で実行し、ポーリングで状況確認
3. エラー時のリトライロジック実装
4. レスポンスタイムアウトハンドリング

---

## テストケース

### 正常系
1. ヘルスチェックが成功すること
2. API Key認証が成功すること
3. 全件投稿が正常に実行されること
4. 選択行投稿が正常に実行されること
5. 投稿状況確認が正常に取得できること
6. スプレッドシート同期が正常に実行されること

### 異常系
1. API Key不正時に401エラーが返ること
2. 不正なリクエストパラメータで400エラーが返ること
3. 存在しないジョブIDで404エラーが返ること
4. レート制限超過時に429エラーが返ること
5. スプレッドシートアクセスエラー時に500エラーが返ること

---

## 変更履歴

| バージョン | 日付 | 変更内容 |
|-----------|------|----------|
| 1.0.0 | 2025-11-18 | 初版作成 |
