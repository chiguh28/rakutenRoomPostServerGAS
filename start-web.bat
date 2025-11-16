@echo off
REM Set UTF-8 encoding
chcp 65001 > nul 2>&1

echo ========================================
echo Rakuten ROOM Auto Post - Web UI
echo ========================================
echo.

REM Add common Node.js paths to PATH
set "PATH=%PATH%;C:\Program Files\nodejs;C:\Program Files (x86)\nodejs;%APPDATA%\npm"

REM Check if node_modules exists
if not exist node_modules\ (
    echo node_modules folder not found.
    echo Installing packages for first time...
    echo (This may take a few minutes)
    echo.

    call npm install

    if %ERRORLEVEL% NEQ 0 (
        echo.
        echo [ERROR] Installation failed.
        echo.
        echo If you see an error about 'npm' not being recognized,
        echo Node.js may not be installed. Please install Node.js from:
        echo https://nodejs.org/
        echo.
        echo After installing Node.js, run this file again.
        echo.
        pause
        exit /b 1
    )

    echo.
    echo [OK] Installation completed!
    echo.
) else (
    echo [OK] Packages already installed
    echo.
)

REM Check if .env file exists
if not exist .env (
    echo.
    echo ========================================
    echo [WARNING] Config file not found
    echo ========================================
    echo.
    echo After Web UI starts, configure your settings in browser:
    echo - Rakuten API Key
    echo - Rakuten ROOM User ID
    echo - Rakuten ROOM Password
    echo.
    echo Or create .env file manually with:
    echo RAKUTEN_API_KEY=your_api_key
    echo USER_ID=your_user_id
    echo USER_PASSWORD=your_password
    echo.
    timeout /t 5 /nobreak >nul
)

REM Kill any existing process on port 3002
echo Checking port 3002...
for /f "tokens=5" %%a in ('netstat -ano ^| findstr :3002 ^| findstr LISTENING') do (
    echo Stopping existing process on port 3002...
    taskkill /F /PID %%a >nul 2>&1
)
echo.

echo Starting Web UI...
echo.
echo IMPORTANT: Keep this window open while using Web UI!
echo (Closing this window will stop the server)
echo.
echo Browser will open automatically in 3 seconds.
echo If not, open: http://localhost:3002
echo.
echo [Press Ctrl+C to stop]
echo.

REM Open browser after 3 seconds
start /b cmd /c "timeout /t 3 /nobreak >nul && start http://localhost:3002"

REM Start Web UI
npm run web

REM If npm run web exits, pause to show error
if %ERRORLEVEL% NEQ 0 (
    echo.
    echo ========================================
    echo [ERROR] Web UI stopped unexpectedly
    echo ========================================
    echo.
    pause
)
