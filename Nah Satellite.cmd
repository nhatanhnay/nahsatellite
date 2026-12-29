@echo off
chcp 65001 >nul
title Nah Satellite
pushd "%~dp0"
where node >nul 2>nul
if %errorlevel%==0 (
  node src\main.js %*
  goto het
)
rem Khong co Node.js thi dung chinh file cua Nah Center, vi no chay duoc nhu Node
set "NAH=%LOCALAPPDATA%\Programs\Nah Center\Nah Center.exe"
if not exist "%NAH%" (
  echo Can Node.js 20 tro len: https://nodejs.org
  goto het
)
set ELECTRON_RUN_AS_NODE=1
"%NAH%" src\main.js %*
:het
echo.
pause
