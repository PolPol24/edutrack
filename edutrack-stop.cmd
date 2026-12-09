@echo off
setlocal
cd /d "%~dp0"

where node >nul 2>&1
if errorlevel 1 (
  echo [edutrack-stop] Node.js is not installed or not in PATH.
  exit /b 1
)

node "%~dp0scripts\stop-all.mjs" %*
exit /b %ERRORLEVEL%
