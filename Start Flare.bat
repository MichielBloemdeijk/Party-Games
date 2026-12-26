@echo off
title Flare
cd /d "%~dp0"
if not exist node_modules\@rolldown\binding-win32-x64-msvc (call npm install && call npm run setup)
call npm start -- --open flare
echo.
echo Flare has stopped.
pause
