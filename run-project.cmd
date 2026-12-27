@echo off
setlocal
title ecommerceNext - Start Project
set "ROOT=%~dp0"
set "FRONTEND=%ROOT%frontend"
set "XAMPP=C:\xampp8.2"
set "URL=http://localhost:3000"

echo ==========================================
echo   ecommerceNext - Starting project
echo ==========================================

echo [1/3] Checking Apache (port 80) and MySQL (port 3306)...
netstat -ano | findstr /R /C:":80 .*LISTENING" >nul
if errorlevel 1 goto start_xampp
netstat -ano | findstr /R /C:":3306 .*LISTENING" >nul
if errorlevel 1 goto start_xampp
echo       Apache and MySQL are running.
goto check_frontend

:start_xampp
if exist "%XAMPP%\xampp_start.exe" (
  echo       Starting XAMPP Apache and MySQL...
  start "" "%XAMPP%\xampp_start.exe"
  %SystemRoot%\System32\PING.EXE -n 7 127.0.0.1 >nul
) else (
  echo       XAMPP not found at %XAMPP%.
  echo       Start Apache and MySQL yourself, then run this file again.
  pause
  exit /b 1
)
:check_frontend
echo [2/3] Checking frontend (port 3000)...
netstat -ano | findstr /R /C:":3000 .*LISTENING" >nul
if not errorlevel 1 (
  echo       Frontend is already running.
  goto open_browser
)
if not exist "%FRONTEND%\node_modules" (
  echo       Installing frontend packages...
  pushd "%FRONTEND%"
  call npm install
  popd
)
if not exist "%FRONTEND%\.next\BUILD_ID" (
  echo       Building frontend...
  pushd "%FRONTEND%"
  call npm run build
  if errorlevel 1 (
    echo       Build failed. Fix the error and run this file again.
    popd
    pause
    exit /b 1
  )
  popd
)
echo       Starting frontend on %URL% ...
start "ecommerceNext frontend" /D "%FRONTEND%" cmd /k npm run start -- -H 127.0.0.1 -p 3000
%SystemRoot%\System32\PING.EXE -n 5 127.0.0.1 >nul

:open_browser
echo [3/3] Opening %URL% ...
if /i "%~1"=="nobrowser" exit /b 0
start "" "%URL%"
exit /b 0
