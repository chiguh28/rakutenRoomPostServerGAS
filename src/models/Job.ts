import { Product } from './Product';
import { PostResult } from './PostResult';

/**
 * ジョブステータス
 */
export type JobStatus = 'queued' | 'processing' | 'completed' | 'failed';

/**
 * 実行モード
 */
export type ExecutionMode = 'all' | 'selected' | 'direct';

/**
 * 実行方法
 */
export type CreatedBy = 'manual' | 'scheduled';

/**
 * ジョブ進捗状況
 */
export interface JobProgress {
  /** 総件数 */
  total: number;

  /** 完了件数 */
  completed: number;

  /** 失敗件数 */
  failed: number;

  /** 現在処理中の商品インデックス */
  current: number;

  /** 進捗率（0-100） */
  percentage: number;
}

/**
 * ジョブデータモデル
 */
export interface Job {
  /** ジョブID（一意） */
  jobId: string;

  /** ジョブステータス */
  status: JobStatus;

  /** スプレッドシートID */
  spreadsheetId: string;

  /** シート名 */
  sheetName: string;

  /** 実行モード */
  mode: ExecutionMode;

  /** 投稿する商品リスト */
  products: Product[];

  /** 進捗状況 */
  progress: JobProgress;

  /** 開始時刻 */
  startTime: Date;

  /** 完了時刻 */
  completionTime?: Date;

  /** エラーメッセージ（ジョブ全体のエラー） */
  error?: string;

  /** 実行方法 */
  createdBy: CreatedBy;

  /** 投稿結果 */
  results?: PostResult[];
}

/**
 * ジョブID生成
 * フォーマット: job_{YYYYMMDD}_{HHMMSS}_{random6}
 */
export function generateJobId(): string {
  const now = new Date();
  const dateStr = now.toISOString().slice(0, 10).replace(/-/g, '');
  const timeStr = now.toTimeString().slice(0, 8).replace(/:/g, '');
  const random = Math.random().toString(36).substring(2, 8);

  return `job_${dateStr}_${timeStr}_${random}`;
}

/**
 * 初期進捗状況を生成
 */
export function createInitialProgress(total: number): JobProgress {
  return {
    total,
    completed: 0,
    failed: 0,
    current: 0,
    percentage: 0
  };
}

/**
 * 進捗状況を更新
 */
export function updateProgress(progress: JobProgress): JobProgress {
  const percentage = progress.total > 0
    ? Math.round(((progress.completed + progress.failed) / progress.total) * 100)
    : 0;

  return {
    ...progress,
    percentage
  };
}
