@echo off
setlocal
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0create-keystore.ps1" %*
exit /b %errorlevel%
