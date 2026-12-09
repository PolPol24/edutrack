@echo off
setlocal
cd /d "%~dp0"

where node >nul 2>&1
if errorlevel 1 (
  echo [edutrack-start] Missing dependency: Node.js is not installed or not in PATH.
  where winget >nul 2>&1
  if not errorlevel 1 (
    choice /C YN /M "Download and install Node.js LTS via winget now"
    if errorlevel 2 (
      echo Install Node.js 18+ from https://nodejs.org/ and run edutrack-start again.
      exit /b 1
    )
    winget install --id OpenJS.NodeJS.LTS -e --accept-source-agreements --accept-package-agreements
    echo Node.js installed. Please close and reopen CMD, then run edutrack-start again.
    exit /b 0
  ) else (
    echo Install Node.js 18+ from https://nodejs.org/ and try again.
    exit /b 1
  )
)

node "%~dp0scripts\start-all.mjs" %*
exit /b %ERRORLEVEL%
