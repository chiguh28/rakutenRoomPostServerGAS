/**
 * 商品データモデル
 */
export interface Product {
  /** スプレッドシートの行番号 */
  rowNumber: number;

  /** 楽天商品ページURL */
  productUrl: string;

  /** 商品名 */
  productName: string;

  /** 紹介文 */
  description: string;

  /** 投稿済みフラグ */
  posted?: boolean;

  /** 投稿日時 */
  postedAt?: Date;

  /** エラーメッセージ */
  error?: string;

  /** ジョブID */
  jobId?: string;

  /** 優先度（0-10） */
  priority?: number;
}

/**
 * 商品バリデーション結果
 */
export interface ProductValidationResult {
  valid: boolean;
  error?: string;
}

/**
 * 商品URLパターン
 */
export const PRODUCT_URL_PATTERN = /^https:\/\/(item|product)\.rakuten\.co\.jp\/.+/;

/**
 * 商品データをバリデーション
 */
export function validateProduct(product: Product): ProductValidationResult {
  // URL形式チェック
  if (!PRODUCT_URL_PATTERN.test(product.productUrl)) {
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
