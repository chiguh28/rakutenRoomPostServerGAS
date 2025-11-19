import { Job, JobStatus, generateJobId, createInitialProgress, updateProgress } from '../models/Job';
import { Product } from '../models/Product';
import { PostResult } from '../models/PostResult';
import { logger } from '../utils/logger';

/**
 * ジョブキューサービス（インメモリ実装）
 */
export class JobQueueService {
  private jobs: Map<string, Job> = new Map();
  private processing = false;

  /**
   * ジョブを追加
   */
  async addJob(job: Omit<Job, 'jobId' | 'status' | 'progress' | 'startTime'>): Promise<string> {
    const jobId = generateJobId();

    const newJob: Job = {
      jobId,
      status: 'queued',
      progress: createInitialProgress(job.products.length),
      startTime: new Date(),
      ...job
    };

    this.jobs.set(jobId, newJob);

    logger.info('ジョブを追加', {
      jobId,
      mode: newJob.mode,
      productCount: newJob.products.length
    });

    // キュー処理を開始（非同期）
    this.processQueue();

    return jobId;
  }

  /**
   * ジョブを取得
   */
  getJob(jobId: string): Job | undefined {
    return this.jobs.get(jobId);
  }

  /**
   * すべてのジョブを取得
   */
  getAllJobs(): Job[] {
    return Array.from(this.jobs.values());
  }

  /**
   * ジョブのステータスを更新
   */
  updateJobStatus(jobId: string, status: JobStatus): void {
    const job = this.jobs.get(jobId);
    if (job) {
      job.status = status;

      if (status === 'completed' || status === 'failed') {
        job.completionTime = new Date();
      }

      this.jobs.set(jobId, job);
    }
  }

  /**
   * ジョブの進捗を更新
   */
  updateJobProgress(jobId: string, completed: number, failed: number, current: number): void {
    const job = this.jobs.get(jobId);
    if (job) {
      job.progress = updateProgress({
        total: job.progress.total,
        completed,
        failed,
        current,
        percentage: 0 // updateProgressで計算される
      });

      this.jobs.set(jobId, job);

      logger.debug('ジョブ進捗更新', {
        jobId,
        progress: job.progress
      });
    }
  }

  /**
   * ジョブに結果を設定
   */
  setJobResults(jobId: string, results: PostResult[]): void {
    const job = this.jobs.get(jobId);
    if (job) {
      job.results = results;
      this.jobs.set(jobId, job);
    }
  }

  /**
   * ジョブにエラーを設定
   */
  setJobError(jobId: string, error: string): void {
    const job = this.jobs.get(jobId);
    if (job) {
      job.error = error;
      job.status = 'failed';
      job.completionTime = new Date();
      this.jobs.set(jobId, job);
    }
  }

  /**
   * ジョブを削除（古いジョブのクリーンアップ用）
   */
  deleteJob(jobId: string): boolean {
    return this.jobs.delete(jobId);
  }

  /**
   * 完了したジョブをクリーンアップ（24時間以上前）
   */
  cleanupOldJobs(): number {
    const now = Date.now();
    const oneDayAgo = now - 24 * 60 * 60 * 1000;
    let deletedCount = 0;

    for (const [jobId, job] of this.jobs.entries()) {
      if (
        (job.status === 'completed' || job.status === 'failed') &&
        job.completionTime &&
        job.completionTime.getTime() < oneDayAgo
      ) {
        this.jobs.delete(jobId);
        deletedCount++;
      }
    }

    if (deletedCount > 0) {
      logger.info('古いジョブをクリーンアップ', { deletedCount });
    }

    return deletedCount;
  }

  /**
   * キューを処理（実際の投稿処理は別サービスで実行）
   * ※このメソッドはジョブのステータス管理のみ行う
   */
  private async processQueue(): Promise<void> {
    if (this.processing) {
      logger.debug('キュー処理中のため、新規処理はスキップ');
      return;
    }

    this.processing = true;

    try {
      for (const [jobId, job] of this.jobs) {
        if (job.status === 'queued') {
          logger.info('ジョブ処理開始', { jobId });

          // ステータスを処理中に変更
          this.updateJobStatus(jobId, 'processing');

          // 実際の投稿処理はPostServiceで実行される
          // ここではステータス管理のみ行う
        }
      }
    } finally {
      this.processing = false;
    }
  }

  /**
   * ジョブ統計情報を取得
   */
  getStatistics(): {
    total: number;
    queued: number;
    processing: number;
    completed: number;
    failed: number;
  } {
    const stats = {
      total: this.jobs.size,
      queued: 0,
      processing: 0,
      completed: 0,
      failed: 0
    };

    for (const job of this.jobs.values()) {
      switch (job.status) {
        case 'queued':
          stats.queued++;
          break;
        case 'processing':
          stats.processing++;
          break;
        case 'completed':
          stats.completed++;
          break;
        case 'failed':
          stats.failed++;
          break;
      }
    }

    return stats;
  }
}

// シングルトンインスタンス
export const jobQueueService = new JobQueueService();

export default jobQueueService;
