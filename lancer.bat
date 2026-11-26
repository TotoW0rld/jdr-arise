@echo off
REM Lanceur Windows : double-cliquer. Necessite Node.js (https://nodejs.org).
cd /d "%~dp0"
where npm >nul 2>nul || (echo Node.js n'est pas installe : https://nodejs.org & pause & exit /b 1)
if not exist node_modules call npm install || (pause & exit /b 1)
call npm run dev -- --open
pause
