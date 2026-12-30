@echo off
cd /d "%~dp0"
title PIX Alerts
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is not installed. Opening the download page.
  echo Install the LTS version, then open this file again.
  start "" https://nodejs.org/en/download
  pause
  exit /b 1
)
if not exist node_modules\tiktok-live-connector (
  echo First run: installing, this takes about a minute...
  call npm ci --omit=dev
  if errorlevel 1 (
    echo Installation failed. Check your internet connection and try again.
    pause
    exit /b 1
  )
)
node src/server.mjs
pause
