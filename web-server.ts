import express from 'express';
import { Server } from 'socket.io';
import http from 'http';
import path from 'path';
import fs from 'fs';
import { configManager } from './src/config';
import { spawn, ChildProcess } from 'child_process';

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

let currentProcess: ChildProcess | null = null;
let isRunning = false;

// Static files
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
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
    const { rakuten, lmStudio, puppeteer } = req.body;
    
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
    const genreFilePath = path.join(__dirname, 'genre.json');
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

app.post('/api/start', (req, res) => {
  if (isRunning) {
    return res.status(400).json({ error: 'Already running' });
  }

  const { type, value } = req.body;
  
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

  currentProcess.kill();
  isRunning = false;
  currentProcess = null;
  
  res.json({ success: true });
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