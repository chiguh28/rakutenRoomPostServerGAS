import fs from 'fs';
import path from 'path';

class StopController {
  private static instance: StopController;
  private stopFilePath: string;

  private constructor() {
    // プロジェクトルートディレクトリにstopファイルを作成
    this.stopFilePath = path.join(process.cwd(), '.stop-request');
  }

  static getInstance(): StopController {
    if (!StopController.instance) {
      StopController.instance = new StopController();
    }
    return StopController.instance;
  }

  requestStop(): void {
    try {
      fs.writeFileSync(this.stopFilePath, new Date().toISOString());
      console.log('停止が要求されました');
    } catch (error) {
      console.error('停止要求ファイルの作成に失敗:', error);
    }
  }

  isStopRequested(): boolean {
    try {
      return fs.existsSync(this.stopFilePath);
    } catch (error) {
      console.error('停止要求ファイルの確認に失敗:', error);
      return false;
    }
  }

  reset(): void {
    try {
      if (fs.existsSync(this.stopFilePath)) {
        fs.unlinkSync(this.stopFilePath);
        console.log('停止要求をリセットしました');
      }
    } catch (error) {
      console.error('停止要求ファイルの削除に失敗:', error);
    }
  }

  async interruptibleDelay(ms: number): Promise<boolean> {
    const checkInterval = 1000; // 1秒ごとにチェック
    const totalChecks = Math.ceil(ms / checkInterval);

    console.log(`${ms}ms待機開始（${Math.ceil(ms/1000)}秒間）`);

    for (let i = 0; i < totalChecks; i++) {
      if (this.isStopRequested()) {
        console.log('待機中に停止要求を受信しました');
        return false; // 停止要求あり
      }

      const remainingTime = ms - (i * checkInterval);
      const waitTime = Math.min(checkInterval, remainingTime);
      const remainingSeconds = Math.ceil(remainingTime / 1000);

      if (remainingSeconds % 10 === 0 || remainingSeconds <= 5) {
        console.log(`待機中... 残り${remainingSeconds}秒`);
      }

      await new Promise(resolve => setTimeout(resolve, waitTime));
    }

    console.log('待機完了');
    return true; // 正常に待機完了
  }
}

export default StopController;