@echo off
setlocal
cd /d "%~dp0"

where node >nul 2>&1
if errorlevel 1 (
  echo [edutrack-start] Node.js is not installed or not in PATH.
  echo Install Node.js 18+ from https://nodejs.org/ and try again.
  exit /b 1
)

node "%~dp0scripts\start-all.mjs" %*
exit /b %ERRORLEVEL%
