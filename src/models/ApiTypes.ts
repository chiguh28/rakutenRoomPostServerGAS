import { Product } from './Product';
import { JobStatus, JobProgress, ExecutionMode } from './Job';
import { PostResult } from './PostResult';

// ========================================
// リクエスト型定義
// ========================================

/**
 * Webhook設定
 */
export interface WebhookConfig {
  url: string;
  method: 'POST' | 'GET';
  headers?: Record<string, string>;
}

/**
 * 商品投稿リクエスト
 */
export interface PostProductsRequest {
  mode: ExecutionMode;
  spreadsheetId: string;
  sheetName: string;
  rowNumbers?: number[];
  products?: Product[];
  webhook?: WebhookConfig;
}

/**
 * スプレッドシート同期リクエスト
 */
export interface SyncSpreadsheetRequest {
  spreadsheetId: string;
  sheetName: string;
  updates: SpreadsheetUpdate[];
}

/**
 * スプレッドシート更新データ
 */
export interface SpreadsheetUpdate {
  rowNumber: number;
  posted: boolean;
  postedAt?: string;
  error?: string;
}

// ========================================
// レスポンス型定義
// ========================================

/**
 * 基本レスポンス
 */
export interface BaseResponse {
  success: boolean;
}

/**
 * ヘルスチェックレスポンス
 */
export interface HealthCheckResponse extends BaseResponse {
  status: 'ok' | 'error';
  timestamp: string;
  version: string;
  uptime: number;
}

/**
 * 商品投稿レスポンス（202 Accepted）
 */
export interface PostProductsResponse extends BaseResponse {
  message: string;
  jobId: string;
  estimatedTime: number;
  productCount: number;
}

/**
 * ジョブステータスレスポンス
 */
export interface JobStatusResponse extends BaseResponse {
  jobId: string;
  status: JobStatus;
  progress: JobProgress;
  results?: PostResult[];
  startTime: string;
  completionTime?: string;
  duration?: number;
  estimatedCompletion?: string;
}

/**
 * スプレッドシート同期レスポンス
 */
export interface SyncSpreadsheetResponse extends BaseResponse {
  message: string;
  updatedRows: number;
}

/**
 * エラーレスポンス
 */
export interface ErrorResponse extends BaseResponse {
  success: false;
  error: {
    code: string;
    message: string;
    details?: any;
  };
}

// ========================================
// エラーコード定義
// ========================================

export enum ErrorCode {
  // API層
  UNAUTHORIZED = 'UNAUTHORIZED',
  INVALID_REQUEST = 'INVALID_REQUEST',
  RATE_LIMIT_EXCEEDED = 'RATE_LIMIT_EXCEEDED',
  NOT_FOUND = 'NOT_FOUND',

  // ビジネスロジック層
  SPREADSHEET_NOT_FOUND = 'SPREADSHEET_NOT_FOUND',
  SPREADSHEET_ERROR = 'SPREADSHEET_ERROR',
  EMPTY_SHEET = 'EMPTY_SHEET',
  INVALID_URL = 'INVALID_URL',

  // Puppeteer層
  LOGIN_FAILED = 'LOGIN_FAILED',
  ELEMENT_NOT_FOUND = 'ELEMENT_NOT_FOUND',
  NAVIGATION_FAILED = 'NAVIGATION_FAILED',
  POST_TIMEOUT = 'POST_TIMEOUT',
  PRODUCT_NOT_FOUND = 'PRODUCT_NOT_FOUND',
  NETWORK_ERROR = 'NETWORK_ERROR',
  ALREADY_POSTED = 'ALREADY_POSTED',

  // その他
  INTERNAL_ERROR = 'INTERNAL_ERROR',
  TIMEOUT = 'TIMEOUT'
}
