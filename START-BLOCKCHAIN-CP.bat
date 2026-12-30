@echo off
setlocal
powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0START-BLOCKCHAIN-CP.ps1" -OpenBrowser
exit /b %errorlevel%