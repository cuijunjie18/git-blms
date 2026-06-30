@echo off
setlocal

cd /d "%~dp0.."

echo [GitBlms] Project root: %CD%
echo [GitBlms] Version file: %CD%\VERSION

where npm >nul 2>nul
if errorlevel 1 (
  echo [GitBlms] npm was not found. Please install Node.js first.
  exit /b 1
)

if not exist node_modules (
  echo [GitBlms] node_modules not found, running npm install...
  call npm install
  if errorlevel 1 goto failed
)

echo [GitBlms] Running lint...
call npm run lint
if errorlevel 1 goto failed

echo [GitBlms] Building VSIX package...
call npm run package:vsix
if errorlevel 1 goto failed

for /f "usebackq delims=" %%F in (`powershell -NoProfile -ExecutionPolicy Bypass -Command "$p = Get-Content package.json -Raw -Encoding utf8 | ConvertFrom-Json; Join-Path (Get-Location) ('{0}-{1}.vsix' -f $p.name, $p.version)"`) do set "VSIX_PATH=%%F"

echo [GitBlms] VSIX package ready:
echo %VSIX_PATH%
exit /b 0

:failed
echo [GitBlms] Package failed.
exit /b 1
