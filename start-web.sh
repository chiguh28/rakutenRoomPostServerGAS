#!/usr/bin/env bash
#
# Rakuten ROOM Auto Post - Web UI (Shell Script)
#

# --- 初期メッセージ ---
echo "========================================"
echo "Rakuten ROOM Auto Post - Web UI"
echo "========================================"
echo ""

# --- 1. node_modulesの存在チェックとインストール ---
if [ ! -d "node_modules" ]; then
    echo "node_modules folder not found."
    echo "Installing packages for first time..."
    echo "(This may take a few minutes)"
    echo ""

    # npm install を実行
    npm install

    # 直前のコマンド ($?) が失敗 (0以外) した場合
    if [ $? -ne 0 ]; then
        echo ""
        echo "[ERROR] Installation failed."
        echo ""
        echo "If you see an error about 'npm' not being recognized,"
        echo "Node.js may not be installed. Please install Node.js from:"
        echo "https://nodejs.org/"
        echo ""
        echo "After installing Node.js, run this file again."
        echo ""
        # batの 'pause' の代わり
        read -p "Press [Enter] to exit."
        exit 1
    fi

    echo ""
    echo "[OK] Installation completed!"
    echo ""
else
    echo "[OK] Packages already installed"
    echo ""
fi

# --- 2. .env ファイルの存在チェック ---
if [ ! -f ".env" ]; then
    echo ""
    echo "========================================"
    echo "[WARNING] Config file not found"
    echo "========================================"
    echo ""
    echo "After Web UI starts, configure your settings in browser:"
    echo "- Rakuten API Key"
    echo "- Rakuten ROOM User ID"
    echo "- Rakuten ROOM Password"
    echo ""
    echo "Or create .env file manually with:"
    echo "RAKUTEN_API_KEY=your_api_key"
    echo "USER_ID=your_user_id"
    echo "USER_PASSWORD=your_password"
    echo ""
    # batの 'timeout /t 5' の代わり
    sleep 5
fi

# --- 3. ポート3002の既存プロセスを強制終了 ---
echo "Checking port 3002..."
# lsof (list open files) コマンドでポート3002をTCPでLISTENしているプロセスのPIDを取得
# -t オプションはPIDのみを出力する
PID=$(lsof -t -i:3002 -sTCP:LISTEN)

if [ -n "$PID" ]; then
    echo "Stopping existing process on port 3002 (PID: $PID)..."
    # batの 'taskkill /F' の代わり (-9は強制終了)
    kill -9 $PID >/dev/null 2>&1
fi
echo ""

# --- 4. サーバー起動とブラウザの自動起動 ---
echo "Starting Web UI..."
echo ""
echo "IMPORTANT: Keep this window open while using Web UI!"
echo "(Closing this window will stop the server)"
echo ""
echo "Browser will open automatically in 3 seconds."
echo "If not, open: http://localhost:3002"
echo ""
echo "[Press Ctrl+C to stop]"
echo ""

# 3秒待機してブラウザを開く処理をバックグラウンド(&)で実行
( \
    sleep 3; \
    # OSを判別してブラウザを開くコマンドを使い分ける
    if [[ "$OSTYPE" == "linux-gnu"* ]]; then \
        # Linuxの場合
        xdg-open http://localhost:3002 >/dev/null 2>&1; \
    elif [[ "$OSTYPE" == "darwin"* ]]; then \
        # macOSの場合
        open http://localhost:3002 >/dev/null 2>&1; \
    elif [[ "$OSTYPE" == "cygwin"* ]] || [[ "$OSTYPE" == "msys"* ]] || [[ "$OSTYPE" == "win32"* ]]; then \
        # Git Bash on Windows の場合
        start http://localhost:3002; \
    else \
        echo "(Could not detect OS to open browser automatically)"; \
    fi \
) &

# Web UIを起動
npm run web

# --- 5. 異常終了時のエラー表示 ---
# npm run web が異常終了した場合
if [ $? -ne 0 ]; then
    echo ""
    echo "========================================"
    echo "[ERROR] Web UI stopped unexpectedly"
    echo "========================================"
    echo ""
    read -p "Press [Enter] to exit."
fi