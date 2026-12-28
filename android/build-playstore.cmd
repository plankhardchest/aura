@echo off
setlocal
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0build-playstore.ps1" %*
exit /b %errorlevel%
