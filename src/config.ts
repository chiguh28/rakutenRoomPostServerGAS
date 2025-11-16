import fs from 'fs';
import path from 'path';

export interface AppConfig {
  rakuten: {
    apiKey: string;
    userId: string;
    userPassword: string;
  };
  lmStudio: {
    url: string;
    model: string;
  };
  puppeteer: {
    headless: boolean;
  };
  prompts: {
    roleContent: string;
    assistantContent: string;
  };
}

const CONFIG_FILE = path.join(__dirname, '..', 'config.json');

const DEFAULT_CONFIG: AppConfig = {
  rakuten: {
    apiKey: process.env.RAKUTEN_API_KEY || '',
    userId: process.env.USER_ID || '',
    userPassword: process.env.USER_PASSWORD || '',
  },
  lmStudio: {
    url: 'http://127.0.0.1:1234',
    model: 'openai/gpt-oss-20b',
  },
  puppeteer: {
    headless: true,
  },
  prompts: {
    roleContent: `楽天ROOMに投稿する文章を商品を購入したくなるように魅力的にフレンドリーに短く書いてください。
- 【と】は文字化けするので絶対に使わないでください。
- 絵文字を使ってください。
- 文章の最後に関連するハッシュタグをつけてください
- 250文字以内でお願いします。
- 投稿する文章以外のことは一切書かないでください。
- 日本語で書いてください。`,
    assistantContent: `🦄✨ ユニコーンが誘う魔法のユートピアへようこそ ✨🦄

🌸💖 ジルスチュアートの限定ホリデーコレクションで、幻想的な雲の上の世界へ一足先にトリップしましょう。ユニコーンユートピアコレクションは、ユートピアに咲く花々の香りとスウィートユートピアガーデンの香りが詰まった、夢見心地のセットです。💖🌸

🌈 自分へのご褒美にも、大切な人への特別なギフトにもぴったり。煌びやかなアイシャドウ、ほんのり色づくチーク、唇を彩るルージュ、指先まで美しくするネイルオイル、そして雲形のキュートなポーチまで、このセット一つでメイクの幅が広がります。🌈

🎁 LINEを新規追加で250円OFFクーポンプレゼント中！今すぐお友だちになって、お得に夢のようなホリデーコレクションを手に入れてくださいね。🎁

#JILLSTUART #ユニコーンユートピア #ホリデーコレクション #限定セット #メイクアップ #ギフトセット #特別なプレゼント #スウィートユートピア #メイクの魔法 #LINEキャンペーン #ビューティー体験`
  },
};

export class ConfigManager {
  private config: AppConfig;

  constructor() {
    this.config = this.loadConfig();
  }

  private loadConfig(): AppConfig {
    try {
      if (fs.existsSync(CONFIG_FILE)) {
        const configData = fs.readFileSync(CONFIG_FILE, 'utf-8');
        const parsedConfig = JSON.parse(configData);
        return { ...DEFAULT_CONFIG, ...parsedConfig };
      }
    } catch (error) {
      console.warn('Failed to load config file, using defaults:', error);
    }
    
    return { ...DEFAULT_CONFIG };
  }

  public saveConfig(newConfig: Partial<AppConfig>): void {
    this.config = { ...this.config, ...newConfig };
    
    try {
      fs.writeFileSync(CONFIG_FILE, JSON.stringify(this.config, null, 2));
    } catch (error) {
      throw new Error(`Failed to save config: ${error}`);
    }
  }

  public getConfig(): AppConfig {
    return { ...this.config };
  }

  public updateRakutenConfig(rakutenConfig: Partial<AppConfig['rakuten']>): void {
    this.config.rakuten = { ...this.config.rakuten, ...rakutenConfig };
    this.saveConfig(this.config);
  }

  public updateLmStudioConfig(lmStudioConfig: Partial<AppConfig['lmStudio']>): void {
    this.config.lmStudio = { ...this.config.lmStudio, ...lmStudioConfig };
    this.saveConfig(this.config);
  }

  public updatePuppeteerConfig(puppeteerConfig: Partial<AppConfig['puppeteer']>): void {
    this.config.puppeteer = { ...this.config.puppeteer, ...puppeteerConfig };
    this.saveConfig(this.config);
  }

  public updatePromptsConfig(promptsConfig: Partial<AppConfig['prompts']>): void {
    this.config.prompts = { ...this.config.prompts, ...promptsConfig };
    this.saveConfig(this.config);
  }
}

export const configManager = new ConfigManager();