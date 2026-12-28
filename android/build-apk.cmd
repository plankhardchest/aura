@echo off
setlocal
set "JAVA_HOME=%USERPROFILE%\.gradle\jdks\eclipse_adoptium-21-amd64-windows.2"
set "ANDROID_HOME=%LOCALAPPDATA%\Android\Sdk"
set "ANDROID_SDK_ROOT=%LOCALAPPDATA%\Android\Sdk"
cd /d "%~dp0"
call "%USERPROFILE%\.gradle\wrapper\dists\gradle-8.14.3-all\10utluxaxniiv4wxiphsi49nj\gradle-8.14.3\bin\gradle.bat" wrapper assembleRelease --no-daemon
if errorlevel 1 exit /b %errorlevel%
copy /Y "app\build\outputs\apk\release\app-release.apk" "..\AURA-v4.5.apk"
echo APK READY: %~dp0..\AURA-v4.5.apk
