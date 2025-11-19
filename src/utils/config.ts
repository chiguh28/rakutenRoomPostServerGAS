import dotenv from 'dotenv';
import path from 'path';

// .env ファイルを読み込み
dotenv.config();

/**
 * アプリケーション設定
 */
export const config = {
  // サーバー設定
  server: {
    port: parseInt(process.env.PORT || '3000', 10),
    nodeEnv: process.env.NODE_ENV || 'development',
    isDevelopment: process.env.NODE_ENV !== 'production',
    isProduction: process.env.NODE_ENV === 'production'
  },

  // API認証
  auth: {
    apiKey: process.env.GAS_API_KEY || ''
  },

  // 楽天ROOM認証
  rakuten: {
    userId: process.env.USER_ID || '',
    password: process.env.USER_PASSWORD || ''
  },

  // Google Sheets API
  google: {
    serviceAccountEmail: process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL || '',
    privateKey: process.env.GOOGLE_PRIVATE_KEY?.replace(/\\n/g, '\n') || '',
    credentialsPath: process.env.GOOGLE_APPLICATION_CREDENTIALS || ''
  },

  // Puppeteer設定
  puppeteer: {
    executablePath: process.env.PUPPETEER_EXECUTABLE_PATH || undefined,
    skipChromiumDownload: process.env.PUPPETEER_SKIP_CHROMIUM_DOWNLOAD === 'true',
    navigationTimeout: parseInt(process.env.PUPPETEER_NAVIGATION_TIMEOUT || '60000', 10),
    actionTimeout: parseInt(process.env.PUPPETEER_ACTION_TIMEOUT || '30000', 10)
  },

  // タイムアウト設定
  timeout: {
    api: parseInt(process.env.API_TIMEOUT || '300000', 10), // 5分
    job: parseInt(process.env.JOB_TIMEOUT || '3600000', 10) // 1時間
  },

  // レート制限
  rateLimit: {
    windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS || '60000', 10), // 1分
    maxRequests: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS || '10', 10)
  },

  // ログ設定
  log: {
    level: process.env.LOG_LEVEL || 'info'
  },

  // アラート通知（オプション）
  alert: {
    email: process.env.ALERT_EMAIL || '',
    slackWebhookUrl: process.env.SLACK_WEBHOOK_URL || ''
  }
};

/**
 * 必須環境変数の検証
 */
export function validateConfig(): void {
  const requiredVars = [
    'GAS_API_KEY',
    'USER_ID',
    'USER_PASSWORD'
  ];

  // Google認証は、サービスアカウントまたは認証情報ファイルのいずれかが必要
  const hasGoogleAuth =
    (config.google.serviceAccountEmail && config.google.privateKey) ||
    config.google.credentialsPath;

  if (!hasGoogleAuth) {
    throw new Error(
      '環境変数エラー: GOOGLE_SERVICE_ACCOUNT_EMAIL + GOOGLE_PRIVATE_KEY ' +
      'または GOOGLE_APPLICATION_CREDENTIALS が必要です'
    );
  }

  const missing: string[] = [];

  for (const varName of requiredVars) {
    if (!process.env[varName]) {
      missing.push(varName);
    }
  }

  if (missing.length > 0) {
    throw new Error(
      `環境変数エラー: 以下の環境変数が設定されていません: ${missing.join(', ')}`
    );
  }

  // APIキーの長さチェック
  if (config.auth.apiKey.length < 32) {
    throw new Error(
      '環境変数エラー: GAS_API_KEY は32文字以上である必要があります'
    );
  }
}

/**
 * 設定情報を表示（機密情報はマスク）
 */
export function displayConfig(): void {
  console.log('=== Application Configuration ===');
  console.log(`Node Environment: ${config.server.nodeEnv}`);
  console.log(`Port: ${config.server.port}`);
  console.log(`Log Level: ${config.log.level}`);
  console.log(`API Key: ${config.auth.apiKey.substring(0, 8)}...`);
  console.log(`Rakuten User ID: ${config.rakuten.userId}`);
  console.log(`Google Service Account: ${config.google.serviceAccountEmail}`);
  console.log(`Puppeteer Executable: ${config.puppeteer.executablePath || 'default'}`);
  console.log('=================================');
}

export default config;
