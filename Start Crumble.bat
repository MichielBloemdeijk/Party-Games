@echo off
title Crumble
cd /d "%~dp0"
where npm >nul 2>nul || (echo Install Node.js first, from https://nodejs.org, and then start this again. & pause & exit /b 1)
if not exist node_modules\@rolldown\binding-win32-x64-msvc (call npm install && call npm run setup)
call npm start -- --open crumble
echo.
echo Crumble has stopped.
pause
