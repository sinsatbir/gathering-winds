@echo off
rem Starts Gathering Winds in your browser (a small local server; close the window to stop).
cd /d "%~dp0"
if not exist "dist\index.html" (
  echo The built game is missing: dist\index.html
  pause
  exit /b 1
)
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0tools\serve.ps1"
