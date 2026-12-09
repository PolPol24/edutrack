@echo off
setlocal
cd /d "%~dp0"

where node >nul 2>&1
if errorlevel 1 (
  echo [edutrack-restart] Node.js is not installed or not in PATH.
  exit /b 1
)

node "%~dp0scripts\stop-all.mjs"
if errorlevel 1 exit /b %ERRORLEVEL%

echo.
node "%~dp0scripts\start-all.mjs" %*
exit /b %ERRORLEVEL%
