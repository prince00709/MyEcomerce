@echo off
setlocal
cd /d "%~dp0\.."
node "%~dp0install.mjs" %*
set EXITCODE=%ERRORLEVEL%
if %EXITCODE% neq 0 (
  echo.
  echo Install failed. Ensure Node.js is on PATH.
  exit /b %EXITCODE%
)
endlocal
