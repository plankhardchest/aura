param(
    [switch]$BumpVersion,
    [switch]$AllowDebugFallback
)

$ErrorActionPreference = "Stop"
$AndroidDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$ProjectRoot = Split-Path -Parent $AndroidDir
$JdkHome = Join-Path $env:USERPROFILE ".gradle\jdks\eclipse_adoptium-21-amd64-windows.2"
$AndroidSdk = Join-Path $env:LOCALAPPDATA "Android\Sdk"
$GradleBat = Join-Path $env:USERPROFILE ".gradle\wrapper\dists\gradle-8.14.3-all\10utluxaxniiv4wxiphsi49nj\gradle-8.14.3\bin\gradle.bat"
$Jarsigner = Join-Path $JdkHome "bin\jarsigner.exe"

$env:JAVA_HOME = $JdkHome
$env:ANDROID_HOME = $AndroidSdk
$env:ANDROID_SDK_ROOT = $AndroidSdk

$PropsPath = Join-Path $AndroidDir "keystore.properties"
if (-not (Test-Path $PropsPath) -and -not $AllowDebugFallback) {
    Write-Host ""
    Write-Host "[!] No production upload keystore found yet (android\keystore.properties)." -ForegroundColor Yellow
    Write-Host "    Launching keystore setup now so Google Play accepts your bundle..." -ForegroundColor Cyan
    & powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $AndroidDir "create-keystore.ps1")
    if (-not (Test-Path $PropsPath)) {
        throw "Upload keystore setup was not completed. Run android\create-keystore.cmd first."
    }
}

$BuildGradlePath = Join-Path $AndroidDir "app\build.gradle"
$GradleText = Get-Content -Raw $BuildGradlePath

if ($BumpVersion) {
    if ($GradleText -match 'versionCode\s*=\s*(\d+)') {
        $OldCode = [int]$Matches[1]
        $NewCode = $OldCode + 1
        $GradleText = $GradleText -replace "versionCode\s*=\s*$OldCode", "versionCode = $NewCode"
        Set-Content -Path $BuildGradlePath -Value $GradleText -NoNewline -Encoding UTF8
        Write-Host "[OK] Bumped versionCode: $OldCode -> $NewCode" -ForegroundColor Green
    }
}

$VersionCode = "1"
$VersionName = "1.0.0"
if ($GradleText -match 'versionCode\s*=\s*(\d+)') { $VersionCode = $Matches[1] }
if ($GradleText -match "versionName\s*=\s*'([^']+)'") { $VersionName = $Matches[1] }

Write-Host ""
Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host "  Building AURA Play Store App Bundle (.aab)" -ForegroundColor Cyan
Write-Host "  Version: $VersionName (versionCode $VersionCode)" -ForegroundColor Cyan
Write-Host "==========================================================" -ForegroundColor Cyan

Push-Location $AndroidDir
try {
    & $GradleBat bundleRelease assembleRelease --no-daemon
    if ($LASTEXITCODE -ne 0) {
        throw "Gradle bundleRelease failed with exit code $LASTEXITCODE"
    }
} finally {
    Pop-Location
}

$AabSource = Join-Path $AndroidDir "app\build\outputs\bundle\release\app-release.aab"
$ApkSource = Join-Path $AndroidDir "app\build\outputs\apk\release\app-release.apk"
$MappingSource = Join-Path $AndroidDir "app\build\outputs\mapping\release\mapping.txt"

if (-not (Test-Path $AabSource)) {
    throw "Expected AAB output not found at $AabSource"
}

$OutDir = Join-Path $ProjectRoot "playstore\release"
New-Item -ItemType Directory -Force -Path $OutDir | Out-Null

$AabDest = Join-Path $OutDir "AURA-PlayStore-v$VersionName-code$VersionCode.aab"
$ApkDest = Join-Path $OutDir "AURA-ReleaseTest-v$VersionName-code$VersionCode.apk"
$MappingDest = Join-Path $OutDir "mapping-v$VersionName-code$VersionCode.txt"

Copy-Item -Force $AabSource $AabDest
if (Test-Path $ApkSource) {
    Copy-Item -Force $ApkSource $ApkDest
}
if (Test-Path $MappingSource) {
    Copy-Item -Force $MappingSource $MappingDest
}

if (Test-Path $Jarsigner) {
    Write-Host ""
    Write-Host "Verifying AAB cryptographic signature..." -ForegroundColor Cyan
    $VerifyOut = & $Jarsigner -verify -verbose -certs $AabDest 2>&1 | Out-String
    if ($VerifyOut -match "jar verified") {
        Write-Host "[OK] Signature verified!" -ForegroundColor Green
        if ($VerifyOut -match "Android Debug") {
            Write-Host "[WARNING] Signed with Android Debug key (for local dry-run only). Run android\create-keystore.cmd before uploading to Google Play!" -ForegroundColor Yellow
        } else {
            Write-Host "[OK] Signed with Production Upload Key (Google Play Ready)." -ForegroundColor Green
        }
    } else {
        throw "AAB signature verification failed: $VerifyOut"
    }
}

$SizeKB = [math]::Round((Get-Item $AabDest).Length / 1KB, 1)
Write-Host ""
Write-Host "==========================================================" -ForegroundColor Green
Write-Host "  PLAY STORE BUNDLE READY ($SizeKB KB)" -ForegroundColor Green
Write-Host "  AAB Bundle (Upload to Play Console):" -ForegroundColor Green
Write-Host "    $AabDest"
if (Test-Path $MappingDest) {
    Write-Host "  R8 Deobfuscation Mapping (Upload with AAB in Play Console):" -ForegroundColor Green
    Write-Host "    $MappingDest"
}
Write-Host "==========================================================" -ForegroundColor Green
