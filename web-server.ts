import dotenv from 'dotenv';
import path from 'path';
import express from 'express';
import { Server } from 'socket.io';
import http from 'http';
import fs from 'fs';

// .envファイルを最初に読み込む（configManagerより前に実行）
// プロジェクトルートの.envを明示的に指定
// __dirnameがdistフォルダの場合も考慮して、親ディレクトリも探す
let envPath = path.resolve(__dirname, '.env');
if (!fs.existsSync(envPath)) {
  // distフォルダから実行されている場合、親ディレクトリを探す
  envPath = path.resolve(__dirname, '..', '.env');
}
console.log('Loading .env from:', envPath);
const result = dotenv.config({ path: envPath });
if (result.error) {
  console.error('.env file load error:', result.error);
} else {
  console.log('.env file loaded successfully');
  console.log('RAKUTEN_API_KEY:', process.env.RAKUTEN_API_KEY ? 'SET' : 'NOT SET');
  console.log('USER_ID:', process.env.USER_ID ? 'SET' : 'NOT SET');
  console.log('USER_PASSWORD:', process.env.USER_PASSWORD ? 'SET' : 'NOT SET');
}
import { configManager } from './src/config';
import { spawn, ChildProcess } from 'child_process';
import StopController from './src/StopController';
import deleteRoomProducts from './src/deleteRoomProducts';

// プロジェクトルートからのパスを解決するヘルパー関数
// distフォルダから実行される場合も考慮
function resolveProjectPath(...segments: string[]): string {
  let resolvedPath = path.join(__dirname, ...segments);
  if (!fs.existsSync(resolvedPath)) {
    // distフォルダから実行されている場合、親ディレクトリから探す
    resolvedPath = path.join(__dirname, '..', ...segments);
  }
  return resolvedPath;
}

const app = express();
const server = http.createServer(app);
const io = new Server(server);

// publicフォルダのパスを解決
const publicPath = resolveProjectPath('public');
console.log('Public folder path:', publicPath);

app.use(express.json());
app.use(express.static(publicPath));

let currentProcess: ChildProcess | null = null;
let isRunning = false;

// Static files
app.get('/', (req, res) => {
  res.sendFile(path.join(publicPath, 'index.html'));
});

// API Routes
app.get('/api/config', (req, res) => {
  const config = configManager.getConfig();
  // セキュリティのためパスワードは送信しない
  res.json({
    ...config,
    rakuten: {
      ...config.rakuten,
      userPassword: config.rakuten.userPassword ? '***' : ''
    }
  });
});

app.post('/api/config', (req, res) => {
  try {
    const { rakuten, lmStudio, puppeteer, prompts } = req.body;

    if (rakuten) {
      // パスワードが***の場合は既存の値を保持
      if (rakuten.userPassword === '***') {
        delete rakuten.userPassword;
      }
      configManager.updateRakutenConfig(rakuten);
    }

    if (lmStudio) {
      configManager.updateLmStudioConfig(lmStudio);
    }

    if (puppeteer) {
      configManager.updatePuppeteerConfig(puppeteer);
    }

    if (prompts) {
      configManager.updatePromptsConfig(prompts);
    }

    res.json({ success: true });
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    res.status(500).json({ error: errorMessage });
  }
});

app.get('/api/status', (req, res) => {
  res.json({ running: isRunning });
});

// ジャンルリストAPIエンドポイント
app.get('/api/genres', (req, res) => {
  try {
    const genreFilePath = resolveProjectPath('genre.json');
    console.log('Looking for genre file at:', genreFilePath);
    
    if (fs.existsSync(genreFilePath)) {
      console.log('Genre file found, reading...');
      const rawData = fs.readFileSync(genreFilePath, 'utf-8');
      const genreData = JSON.parse(rawData);
      
      console.log('Genre data parsed, children length:', genreData.children?.length);
      
      // ジャンルデータを平坦化して使いやすい形に変換
      const flattenGenres = (children: any[]): any[] => {
        let result: any[] = [];
        
        if (!children || !Array.isArray(children)) {
          console.log('No children found or children is not an array');
          return result;
        }
        
        for (const item of children) {
          if (item.child) {
            result.push({
              id: item.child.genreId,
              name: item.child.genreName,
              level: item.child.genreLevel
            });
            
            // 子ジャンルがある場合は再帰的に処理
            if (item.child.children && item.child.children.length > 0) {
              result = result.concat(flattenGenres(item.child.children));
            }
          }
        }
        
        return result;
      };
      
      const genres = flattenGenres(genreData.children || []);
      console.log('Total genres found:', genres.length);
      
      // レベル1のジャンルのみを返す（主要カテゴリ）
      const mainGenres = genres.filter(genre => genre.level === 1);
      console.log('Level 1 genres:', mainGenres.length);
      
      res.json(mainGenres);
    } else {
      console.log('Genre file not found');
      res.json([]);
    }
  } catch (error) {
    console.error('Error loading genres:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    res.status(500).json({ error: `Failed to load genres: ${errorMessage}` });
  }
});

// スケジュール設定API
app.get('/api/schedule', (req, res) => {
  try {
    const scheduleFilePath = resolveProjectPath('schedule-config.json');
    
    if (fs.existsSync(scheduleFilePath)) {
      const rawData = fs.readFileSync(scheduleFilePath, 'utf-8');
      const scheduleData = JSON.parse(rawData);
      res.json(scheduleData);
    } else {
      // デフォルト設定を返す
      const defaultConfig = {
        enabled: false,
        schedule: {
          11: "216131", // バッグ・小物・ブランド雑貨
          12: "100371", // レディースファッション
          13: "558885", // 靴
          14: "216129", // ジュエリー・アクセサリー
          15: "100533", // キッズ・ベビー・マタニティ
          16: "551167", // スイーツ・お菓子
          17: "100804", // インテリア・寝具・収納
          18: "558944", // キッチン用品・食器・調理器具
          19: "100939", // 美容・コスメ・香水
          20: "100433"  // インナー・下着・ナイトウェア
        }
      };
      res.json(defaultConfig);
    }
  } catch (error) {
    console.error('Error loading schedule config:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    res.status(500).json({ error: `Failed to load schedule config: ${errorMessage}` });
  }
});

app.post('/api/schedule', (req, res) => {
  try {
    const scheduleConfig = req.body;
    const scheduleFilePath = resolveProjectPath('schedule-config.json');
    
    // 設定をファイルに保存
    fs.writeFileSync(scheduleFilePath, JSON.stringify(scheduleConfig, null, 2), 'utf-8');
    
    // getGenreIdsByTime.tsファイルも更新
    updateGenreIdsByTimeFile(scheduleConfig.schedule);
    
    res.json({ success: true });
  } catch (error) {
    console.error('Error saving schedule config:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    res.status(500).json({ error: `Failed to save schedule config: ${errorMessage}` });
  }
});

// getGenreIdsByTime.tsファイルを更新する関数
function updateGenreIdsByTimeFile(schedule: any) {
  try {
    const filePath = resolveProjectPath('src', 'getGenreIdsByTime.ts');
    
    // スケジュール設定をTypeScriptファイル用のフォーマットに変換
    const genresMap: { [key: number]: string[] } = {};
    for (const [hour, genreId] of Object.entries(schedule)) {
      genresMap[parseInt(hour)] = [genreId as string];
    }
    
    const fileContent = `type Genres = {
  [key in number]: string[];
};

const genres: Genres = ${JSON.stringify(genresMap, null, 2)};

const getGenreIdsByTime = (hour: number): string[] => {
  return genres[hour] || [];
};

export default getGenreIdsByTime;
`;
    
    fs.writeFileSync(filePath, fileContent, 'utf-8');
    console.log('Updated getGenreIdsByTime.ts file');
  } catch (error) {
    console.error('Error updating getGenreIdsByTime.ts:', error);
  }
}

app.post('/api/start', (req, res) => {
  if (isRunning) {
    return res.status(400).json({ error: 'Already running' });
  }

  const { type, value } = req.body;

  // 停止要求をクリア
  const stopController = StopController.getInstance();
  stopController.reset();

  try {
    const args = ['index.ts'];
    if (type === 'genre') {
      args.push('genre', value);
    } else if (type === 'keyword') {
      args.push('keyword', value);
    }

    // Windowsでの実行を考慮してnpm runを使用
    currentProcess = spawn('npm', ['run', 'start', ...args.slice(1)], {
      cwd: __dirname,
      stdio: ['pipe', 'pipe', 'pipe'],
      shell: true
    });

    isRunning = true;

    currentProcess.stdout?.on('data', (data) => {
      const message = data.toString();
      console.log(message);
      io.emit('log', { type: 'info', message: message.trim() });
    });

    currentProcess.stderr?.on('data', (data) => {
      const message = data.toString();
      console.error(message);
      io.emit('log', { type: 'error', message: message.trim() });
    });

    currentProcess.on('close', (code) => {
      isRunning = false;
      currentProcess = null;
      io.emit('log', { type: 'info', message: `Process finished with code ${code}` });
      io.emit('process-finished', { code });
    });

    res.json({ success: true });
  } catch (error) {
    isRunning = false;
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    res.status(500).json({ error: errorMessage });
  }
});

app.post('/api/stop', (req, res) => {
  if (!isRunning || !currentProcess) {
    return res.status(400).json({ error: 'Not running' });
  }

  // 投稿処理中の停止要求をStopControllerに通知
  const stopController = StopController.getInstance();
  stopController.requestStop();

  io.emit('log', { type: 'info', message: '停止要求を送信しました。投稿処理中の場合は完了を待って停止します。' });

  // プロセスを強制終了（投稿処理中も含む）
  setTimeout(() => {
    if (currentProcess && isRunning) {
      currentProcess.kill('SIGTERM');
      isRunning = false;
      currentProcess = null;
      io.emit('log', { type: 'info', message: 'プロセスを終了しました。' });
    }
  }, 2000); // 2秒後に強制終了

  res.json({ success: true });
});

// 商品削除API
app.post('/api/delete-products', async (req, res) => {
  try {
    const { deleteAll, deleteCount } = req.body;

    io.emit('log', { type: 'info', message: '商品削除処理を開始します...' });

    const options = {
      deleteCount: deleteAll ? undefined : deleteCount,
      onProgress: (deleted: number, total: number) => {
        io.emit('delete-progress', { deleted, total });
        io.emit('log', { type: 'info', message: `削除進捗: ${deleted}/${total}` });
      }
    };

    const result = await deleteRoomProducts(options);

    io.emit('log', {
      type: 'info',
      message: `商品削除が完了しました: ${result.deleted}件を削除`
    });

    res.json({
      success: true,
      deleted: result.deleted,
      total: result.total
    });

  } catch (error) {
    console.error('削除処理中にエラーが発生しました:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    io.emit('log', { type: 'error', message: `削除処理エラー: ${errorMessage}` });
    res.status(500).json({ error: errorMessage });
  }
});

// WebSocket connection
io.on('connection', (socket) => {
  console.log('Client connected');
  
  socket.on('disconnect', () => {
    console.log('Client disconnected');
  });
});

const PORT = process.env.PORT || 3002;
server.listen(PORT, () => {
  console.log(`Web UI is running on http://localhost:${PORT}`);
});