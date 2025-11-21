# 楽天ROOM自動投稿システム 設計ドキュメント

## 概要

楽天ROOMに商品を自動投稿するNode.jsアプリケーションの設計ドキュメントです。楽天APIから商品データを取得し、LM Studio経由でopenai/gpt-oss-20bモデルを使用して商品説明文を生成し、Puppeteerを使用してWebスクレイピングで楽天ROOMに投稿します。

## システムアーキテクチャ

### 全体の処理フロー

```
1. 実行モード判定 (index.ts)
   ├── 定期実行モード: cron + 時間別ジャンル選択
   └── 手動実行モード: コマンドライン引数解析

2. 商品データ取得 (getRakutenRankingData.ts)
   ├── ジャンル別ランキング取得
   └── キーワード検索

3. 商品説明文生成 (generateProductDescription.ts)
   └── LM Studio経由でopenai/gpt-oss-20bモデルによる自動生成

4. 楽天ROOM投稿 (postRakutenRoom.ts + scrapeWebsite.ts)
   └── Puppeteerによる自動投稿
```

## モジュール構成

### 1. エントリーポイント (index.ts)

**責務**: アプリケーションの起点、実行モードの判定

**主要機能**:
- コマンドライン引数の解析による手動実行
- cron jobによる定期実行 (毎時0分)
- 時間帯に基づくジャンル選択

**依存関係**:
- parseCommandLineArgs: コマンドライン解析
- getRakutenRankingData: 商品データ取得
- getGenreIdsByTime: 時間別ジャンル選択
- postRakutenRoom: 投稿処理

### 2. コマンドライン引数解析 (parseCommandLineArgs.ts)

**責務**: 起動時引数の解析

**入力形式**:
```bash
npm start genre 100283    # ジャンル指定
npm start keyword クリスマス # キーワード指定
```

**戻り値**:
```typescript
{ genre?: string; keyword?: string }
```

### 3. 時間別ジャンル選択 (getGenreIdsByTime.ts)

**責務**: 時間帯に応じた対象ジャンルの決定

**ジャンルマッピング**:
```typescript
11時: バッグ・小物・ブランド雑貨 (216131)
12時: レディースファッション (100371)
13時: 靴 (558885)
14時: ジュエリー・アクセサリー (216129)
15時: キッズ・ベビー・マタニティ (100533)
16時: スイーツ・お菓子 (551167)
17時: インテリア・寝具・収納 (100804)
18時: キッチン用品・食器・調理器具 (558944)
19時: 美容・コスメ・香水 (100939)
20時: インナー・下着・ナイトウェア (100433)
```

### 4. 楽天API連携 (getRakutenRankingData.ts)

**責務**: 楽天APIからの商品データ取得

**主要API**:
- `getRakutenRankingDataByGenre`: ジャンル別ランキング取得
- `getRakutenRankingDataByKeyword`: キーワード検索

**APIエンドポイント**:
```
ランキング: https://app.rakuten.co.jp/services/api/IchibaItem/Ranking/20220601
検索: https://app.rakuten.co.jp/services/api/IchibaItem/Search/20220601
```

### 5. 商品説明文生成 (generateProductDescription.ts)

**責務**: LM Studio経由でopenai/gpt-oss-20bモデルを使用した商品紹介文の自動生成

**主要設定**:
- モデル: openai/gpt-oss-20b (LM Studioローカルホスティング)
- エンドポイント: http://127.0.0.1:1234/v1
- 文字数制限: 250字以内
- 出力形式: 絵文字とハッシュタグを含む魅力的な文章

**注意**: LM Studioがhttp://127.0.0.1:1234で起動している必要があります

**プロンプト構成**:
```
システムプロンプト: 楽天ROOM投稿用の文章生成ルール
アシスタント例: 実際の商品紹介例文
ユーザープロンプト: 商品情報（catchcopy + itemName）
```

### 6. 投稿制御 (postRakutenRoom.ts)

**責務**: 複数商品の投稿制御とレート制限

**処理フロー**:
1. 商品リストの繰り返し処理
2. 各商品のURL生成 (`https://room.rakuten.co.jp/mix?itemcode=${itemCode}`)
3. scrapeWebsiteの呼び出し
4. 投稿成功時は60秒待機（レート制限対応）

### 7. Webスクレイピング (scrapeWebsite.ts)

**責務**: Puppeteerを使用した楽天ROOMへの自動投稿

**主要処理**:
1. ブラウザ起動とユーザーエージェント設定
2. 楽天ROOMログイン
3. 重複投稿チェック（モーダルダイアログ検出）
4. 商品説明文の入力と投稿実行

**環境変数**:
- `USER_ID`: 楽天ROOMユーザーID
- `USER_PASSWORD`: 楽天ROOMパスワード

**ユーザーエージェント**: OS別の適切なブラウザ識別情報

### 8. ユーティリティ (lib/getNumberToday.ts)

**責務**: 日付ベースのページ番号計算

**計算ロジック**:
```javascript
年間通算日数 % 30 (0の場合は30に変更)
```

## データフロー

### 1. 定期実行時のデータフロー

```
現在時刻 → getGenreIdsByTime → 対象ジャンルリスト
    ↓
各ジャンル → getRakutenRankingDataByGenre → 商品データリスト
    ↓
各商品 → generateProductDescription → 商品紹介文
    ↓
投稿URL + 紹介文 → scrapeWebsite → 投稿完了
```

### 2. 手動実行時のデータフロー

```
コマンドライン引数 → parseCommandLineArgs → {genre/keyword}
    ↓
getRakutenRankingData(ByGenre/ByKeyword) → 商品データリスト
    ↓
（以下、定期実行と同じ）
```

## 設定・環境変数

### 必須環境変数
- `RAKUTEN_API_KEY`: 楽天APIアクセスキー
- `USER_ID`: 楽天ROOMユーザーID
- `USER_PASSWORD`: 楽天ROOMパスワード

### LM Studio設定
- LM Studioがhttp://127.0.0.1:1234で起動していること
- openai/gpt-oss-20bモデルがロードされていること

### cron設定
- 実行間隔: 毎時0分 (`"0 0 * * * *"`)
- タイムゾーン: システムのローカルタイム

## エラーハンドリング

### 1. API呼び出しエラー
- 楽天API: axios例外をキャッチ、処理続行
- OpenAI API: エラー時は空文字列を返却

### 2. スクレイピングエラー
- ログイン失敗: タイムアウトでブラウザ終了
- 重複投稿: モーダル検出で処理スキップ
- 要素未発見: セレクタ待機タイムアウト

### 3. 引数エラー
- 重複指定: 例外スロー、処理停止

## 拡張ポイント

### 1. 新ジャンル追加
- `getGenreIdsByTime.ts`の`genres`オブジェクトに時間とジャンルIDを追加

### 2. 投稿間隔変更
- `postRakutenRoom.ts`の`setTimeout`の値を変更（現在60秒）

### 3. 説明文テンプレート変更
- `generateProductDescription.ts`の`ROLE_CONTENT`と`ASSISTANT_CONTENT`を修正

### 4. 実行スケジュール変更
- `index.ts`のcron式`"0 0 * * * *"`を修正

### 5. ページ数制御
- `getNumberToday`の計算ロジックを変更、またはハードコード値に変更

## セキュリティ考慮事項

- 環境変数による機密情報管理
- ヘッドレスブラウザ使用による画面出力回避
- プラットフォーム別ユーザーエージェント設定
- レート制限による過度なAPI呼び出し防止

## パフォーマンス特性

- 商品1件あたり約60秒の処理時間（投稿間隔含む）
- OpenAI API呼び出しによる数秒の遅延
- Puppeteer起動・終了によるオーバーヘッド
- 楽天APIレスポンス時間に依存