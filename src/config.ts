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
}

export const configManager = new ConfigManager();