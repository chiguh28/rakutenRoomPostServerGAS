import winston from 'winston';
import path from 'path';

/**
 * ログレベル
 */
const LOG_LEVEL = process.env.LOG_LEVEL || 'info';

/**
 * ログディレクトリ
 */
const LOG_DIR = path.join(process.cwd(), 'logs');

/**
 * Winston Logger インスタンス
 */
export const logger = winston.createLogger({
  level: LOG_LEVEL,
  format: winston.format.combine(
    winston.format.timestamp({
      format: 'YYYY-MM-DD HH:mm:ss'
    }),
    winston.format.errors({ stack: true }),
    winston.format.splat(),
    winston.format.json()
  ),
  defaultMeta: { service: 'rakuten-room-api' },
  transports: [
    // コンソール出力
    new winston.transports.Console({
      format: winston.format.combine(
        winston.format.colorize(),
        winston.format.printf(({ timestamp, level, message, ...meta }) => {
          let msg = `${timestamp} [${level}]: ${message}`;

          // メタデータがある場合は追加
          if (Object.keys(meta).length > 0 && meta.service !== 'rakuten-room-api') {
            msg += ` ${JSON.stringify(meta)}`;
          }

          return msg;
        })
      )
    })
  ]
});

// 本番環境の場合、ファイル出力を追加
if (process.env.NODE_ENV === 'production') {
  // エラーログファイル
  logger.add(new winston.transports.File({
    filename: path.join(LOG_DIR, 'error.log'),
    level: 'error',
    maxsize: 5242880, // 5MB
    maxFiles: 5
  }));

  // 統合ログファイル
  logger.add(new winston.transports.File({
    filename: path.join(LOG_DIR, 'combined.log'),
    maxsize: 5242880, // 5MB
    maxFiles: 5
  }));
}

/**
 * ログヘルパー関数
 */
export const log = {
  debug: (message: string, meta?: any) => logger.debug(message, meta),
  info: (message: string, meta?: any) => logger.info(message, meta),
  warn: (message: string, meta?: any) => logger.warn(message, meta),
  error: (message: string, meta?: any) => logger.error(message, meta),
};

export default logger;
