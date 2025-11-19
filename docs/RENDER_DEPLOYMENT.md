# Render.com デプロイ手順書

## 概要

楽天ROOM自動投稿API（Node.jsサーバー）をRender.comにデプロイする手順を説明します。

---

## 前提条件

### 必要なアカウント
- [x] Render.comアカウント（https://render.com/）
- [x] Google Cloud Platformアカウント
- [x] GitHubアカウント（リポジトリ連携用）
- [x] 楽天ROOMアカウント

### 準備するもの
- [x] Google Sheets APIサービスアカウント認証情報
- [x] スプレッドシートID
- [x] 楽天ROOMログイン情報

---

## ステップ1: Google Cloud Platform設定

### 1.1 プロジェクト作成

1. Google Cloud Console（https://console.cloud.google.com/）にアクセス
2. 新しいプロジェクトを作成
   - プロジェクト名: `rakuten-room-api`（任意）
   - プロジェクトIDをメモ

### 1.2 Google Sheets API有効化

1. 「APIとサービス」 → 「ライブラリ」
2. 「Google Sheets API」を検索
3. 「有効にする」をクリック

### 1.3 サービスアカウント作成

1. 「APIとサービス」 → 「認証情報」
2. 「認証情報を作成」 → 「サービスアカウント」
3. サービスアカウント情報を入力:
   - 名前: `rakuten-room-sheets-access`
   - ID: 自動生成
   - 「作成して続行」をクリック
4. ロールを設定: **不要**（スプレッドシート単位で権限付与）
5. 「完了」をクリック

### 1.4 サービスアカウントキーを作成

1. 作成したサービスアカウントをクリック
2. 「キー」タブ → 「鍵を追加」 → 「新しい鍵を作成」
3. キーのタイプ: **JSON**
4. 「作成」をクリック
5. **JSONファイルがダウンロードされます**（大切に保管）

### 1.5 サービスアカウントメールアドレスをメモ

JSONファイルを開き、`client_email` の値をコピー:
```
your-service-account@your-project.iam.gserviceaccount.com
```

---

## ステップ2: スプレッドシート設定

### 2.1 スプレッドシート作成

1. Google Sheetsで新しいスプレッドシートを作成
2. シート名を「**商品リスト**」に変更
3. ヘッダー行を作成（1行目）:

| A列 | B列 | C列 | D列 | E列 | F列 |
|-----|-----|-----|-----|-----|-----|
| 商品URL | 商品名 | 紹介文 | 投稿済み | 投稿日時 | エラー |

### 2.2 スプレッドシートに権限付与

1. スプレッドシート右上の「共有」ボタンをクリック
2. **サービスアカウントのメールアドレス**を追加
   - 例: `your-service-account@your-project.iam.gserviceaccount.com`
3. 権限: **編集者**
4. 「送信」をクリック（通知メールは不要）

### 2.3 スプレッドシートIDをメモ

スプレッドシートのURLから IDを取得:
```
https://docs.google.com/spreadsheets/d/{スプレッドシートID}/edit
```
例: `1A2B3C4D5E6F7G8H9I0J...`

---

## ステップ3: GitHub リポジトリ準備

### 3.1 リポジトリをプッシュ

```bash
# ブランチ確認
git branch

# 現在のブランチ: claude/rakuten-room-tool-design-01KZjtbVixH1qYw9MAnq1yZs

# 変更をコミット
git add .
git commit -m "feat: Add API server implementation for Render.com deployment"

# プッシュ
git push -u origin claude/rakuten-room-tool-design-01KZjtbVixH1qYw9MAnq1yZs
```

---

## ステップ4: Render.com デプロイ

### 4.1 Render.comにログイン

1. https://render.com/ にアクセス
2. GitHubアカウントで連携

### 4.2 新しいWebサービスを作成

1. ダッシュボードから「New +」 → 「Web Service」
2. GitHubリポジトリを選択
   - リポジトリ: `chiguh28/rakutenRoomPost`
   - ブランチ: `claude/rakuten-room-tool-design-01KZjtbVixH1qYw9MAnq1yZs`

### 4.3 サービス設定

| 項目 | 値 |
|------|-----|
| Name | rakuten-room-api（任意） |
| Region | Oregon（アメリカ西海岸） |
| Branch | claude/rakuten-room-tool-design-01KZjtbVixH1qYw9MAnq1yZs |
| Root Directory | （空欄） |
| Environment | Node |
| Build Command | `npm ci && npm run api:build` |
| Start Command | `npm run api:start` |
| Plan | Free |

### 4.4 環境変数設定

「Environment」タブで以下の環境変数を追加:

#### 必須環境変数

| キー | 値 | 説明 |
|------|-----|------|
| `NODE_ENV` | `production` | 本番環境 |
| `GAS_API_KEY` | （生成したAPIキー） | GAS認証用（32文字以上） |
| `USER_ID` | （楽天ユーザーID） | 楽天ROOMログインID |
| `USER_PASSWORD` | （楽天パスワード） | 楽天ROOMパスワード |
| `GOOGLE_SERVICE_ACCOUNT_EMAIL` | （サービスアカウントメール） | `client_email`の値 |
| `GOOGLE_PRIVATE_KEY` | （秘密鍵） | `private_key`の値（下記参照） |

#### GOOGLE_PRIVATE_KEY の設定方法

JSONファイルから `private_key` の値をコピー:
```json
{
  "private_key": "-----BEGIN PRIVATE KEY-----\nMIIE...\n-----END PRIVATE KEY-----\n"
}
```

**重要**: 改行は `\n` のままコピーしてください（実際の改行に変換しない）

#### Puppeteer設定（自動設定）

render.yamlに記載されているため、以下は自動設定されます:
- `PUPPETEER_SKIP_CHROMIUM_DOWNLOAD=true`
- `PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium`

#### API KEY生成方法

ターミナルで以下のコマンドを実行:
```bash
openssl rand -hex 32
```

出力された文字列を `GAS_API_KEY` に設定

### 4.5 デプロイ実行

1. 「Create Web Service」をクリック
2. デプロイが自動的に開始されます

---

## ステップ5: デプロイ確認

### 5.1 ビルドログ確認

「Logs」タブでビルドログを確認:
```
==> Cloning from https://github.com/chiguh28/rakutenRoomPost...
==> Running build command 'npm ci && npm run api:build'...
==> Build successful!
==> Starting service with 'npm run api:start'...
楽天ROOM自動投稿API サーバー起動
環境: production
ポート: 10000
```

### 5.2 ヘルスチェック

Render.comが提供するURLにアクセス:
```
https://rakuten-room-api-xxxx.onrender.com/api/health
```

レスポンス例:
```json
{
  "success": true,
  "status": "ok",
  "timestamp": "2025-11-18T12:00:00.000Z",
  "version": "1.0.0",
  "uptime": 120
}
```

### 5.3 URLをメモ

Render.comのダッシュボードから、デプロイされたURLをコピー:
```
https://rakuten-room-api-xxxx.onrender.com
```

このURLをGAS側の設定で使用します。

---

## ステップ6: トラブルシューティング

### ビルドエラー: Chromium dependencies not found

**原因**: render.yamlの`buildCommand`が正しく実行されていない

**解決策**:
1. render.yamlの内容を確認
2. Build Commandを手動で設定:
```bash
apt-get update && apt-get install -y chromium chromium-sandbox fonts-ipafont-gothic fonts-wqy-zenhei fonts-thai-tlwg fonts-kacst fonts-freefont-ttf libxss1 libxtst6 libnss3 libasound2 --no-install-recommends && rm -rf /var/lib/apt/lists/* && npm ci && npm run api:build
```

### 環境変数エラー: GOOGLE_PRIVATE_KEY invalid

**原因**: 秘密鍵の改行が正しくない

**解決策**:
1. JSONファイルから `private_key` を再度コピー
2. **改行を `\n` のまま保持**（実際の改行に変換しない）
3. ダブルクォートは不要

### 認証エラー: Google Sheets API access denied

**原因**: スプレッドシートにサービスアカウントの権限がない

**解決策**:
1. スプレッドシートの共有設定を確認
2. サービスアカウントメールアドレスに**編集者**権限を付与

### タイムアウトエラー: Puppeteer navigation timeout

**原因**: ネットワークが遅い、または楽天ROOMのページ構造が変更された

**解決策**:
1. ログを確認してエラー箇所を特定
2. タイムアウト値を増やす（環境変数）:
   - `PUPPETEER_NAVIGATION_TIMEOUT=120000`（2分）

---

## ステップ7: 自動デプロイ設定（オプション）

### GitHub連携で自動デプロイ

Render.comはデフォルトでGitHubプッシュ時に自動デプロイされます。

**無効化する場合**:
1. Render.comダッシュボード → Settings
2. 「Auto-Deploy」を「No」に変更

---

## ステップ8: モニタリング

### ログ確認

Render.comダッシュボードの「Logs」タブでリアルタイムログを確認:
```
2025-11-18 12:00:00 [info]: 商品投稿リクエスト受信
2025-11-18 12:00:05 [info]: スプレッドシートから商品データ取得成功
2025-11-18 12:01:30 [info]: 商品投稿成功
```

### メトリクス確認

「Metrics」タブで以下を確認:
- CPU使用率
- メモリ使用率
- リクエスト数
- レスポンスタイム

---

## ステップ9: スケーリング（有料プラン）

### 無料プランの制限
- メモリ: 512MB
- スリープ: 15分間リクエストがないとスリープ
- 月間稼働時間: 750時間

### 有料プランへのアップグレード

**スリープを無効化したい場合**:
1. Render.comダッシュボード → Settings
2. 「Instance Type」を「Starter」以上に変更（月$7〜）

---

## API使用方法（GAS側）

Render.comにデプロイ後、GAS側から以下のように呼び出します:

```javascript
// GAS側のコード例
const API_URL = 'https://rakuten-room-api-xxxx.onrender.com/api';
const API_KEY = 'your-generated-api-key';

function postProducts() {
  const response = UrlFetchApp.fetch(`${API_URL}/products/post`, {
    method: 'post',
    headers: {
      'Authorization': `Bearer ${API_KEY}`,
      'Content-Type': 'application/json'
    },
    payload: JSON.stringify({
      mode: 'all',
      spreadsheetId: 'your-spreadsheet-id',
      sheetName: '商品リスト'
    })
  });

  const result = JSON.parse(response.getContentText());
  console.log('Job ID:', result.jobId);
}
```

---

## まとめ

Render.comへのデプロイが完了しました！

次のステップ:
1. GAS側の実装（別ドキュメント参照）
2. スプレッドシートに商品データを登録
3. GASから投稿実行

---

## サポート

問題が発生した場合:
1. Render.comのログを確認
2. 環境変数の設定を再確認
3. Google Sheets APIの権限を確認

---

## 変更履歴

| バージョン | 日付 | 変更内容 |
|-----------|------|----------|
| 1.0.0 | 2025-11-18 | 初版作成 |
