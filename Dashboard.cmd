@echo off
setlocal
cd /d "%~dp0"
node src/dashboard.js --open
if errorlevel 1 pause
