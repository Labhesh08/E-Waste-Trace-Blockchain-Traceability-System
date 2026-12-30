@echo off
setlocal
call "%~dp0STOP-BLOCKCHAIN-CP.bat" %*
exit /b %errorlevel%