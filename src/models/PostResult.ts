/**
 * 投稿結果ステータス
 */
export type PostStatus = 'success' | 'failed';

/**
 * 投稿結果データモデル
 */
export interface PostResult {
  /** 行番号 */
  rowNumber: number;

  /** 商品名 */
  productName: string;

  /** 投稿結果 */
  status: PostStatus;

  /** 投稿日時（成功時） */
  postedAt?: Date;

  /** エラーメッセージ（失敗時） */
  error?: string;

  /** 処理時間（秒） */
  duration?: number;

  /** スクリーンショットURL（optional） */
  screenshot?: string;
}

/**
 * 成功結果を作成
 */
export function createSuccessResult(
  rowNumber: number,
  productName: string,
  duration?: number
): PostResult {
  return {
    rowNumber,
    productName,
    status: 'success',
    postedAt: new Date(),
    duration
  };
}

/**
 * 失敗結果を作成
 */
export function createFailureResult(
  rowNumber: number,
  productName: string,
  error: string,
  duration?: number
): PostResult {
  return {
    rowNumber,
    productName,
    status: 'failed',
    error,
    duration
  };
}
