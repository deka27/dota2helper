@echo off
setlocal
title Dota 2 Helper
cd /d "%~dp0"

where node >nul 2>&1
if errorlevel 1 (
  echo [!] Node.js is not installed or not in PATH. Install it from https://nodejs.org
  pause
  exit /b 1
)

rem Restart semantics: if a helper is already running, replace it with this one.
set "PORTPID="
for /f "tokens=5" %%a in ('netstat -ano ^| findstr /c:":53300 " ^| findstr LISTENING') do set "PORTPID=%%a"
if defined PORTPID (
  echo A helper was already running - PID %PORTPID% - restarting it fresh.
  taskkill /pid %PORTPID% /f >nul 2>&1
  ping -n 2 127.0.0.1 >nul
)

if not exist node_modules (
  echo First run - installing dependencies...
  call npm install
  if errorlevel 1 ( echo [!] npm install failed. & pause & exit /b 1 )
)

rem Self-heal the Dota GSI config (quiet no-op when already installed).
call npm run setup --silent 2>nul
if errorlevel 1 (
  echo [!] Could not auto-install the GSI config. Run manually:
  echo     npm run setup -- "X:\YourSteamLibrary"
  echo     The helper still works, but Dota won't feed it live data until that's done.
)

echo Building UI...
call npm run build --silent
if errorlevel 1 ( echo [!] Build failed. & pause & exit /b 1 )

rem Open the browser once the server has had a moment to come up.
start "" /min cmd /c "timeout /t 2 /nobreak >nul & start "" http://localhost:53300"

echo.
echo Dota 2 Helper running - close this window to stop it.
node server\index.js

echo.
echo Server stopped.
pause
