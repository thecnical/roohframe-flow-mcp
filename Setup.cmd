@echo off
setlocal
cd /d "%~dp0"
call npm ci --ignore-scripts --no-audit --no-fund && call npm run doctor && call npm run setup
if errorlevel 1 echo Setup incomplete. See the message above.
pause
