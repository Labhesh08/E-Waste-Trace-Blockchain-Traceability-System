@echo off
setlocal
powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0STOP-BLOCKCHAIN-CP.ps1"
exit /b %errorlevel%