param(
    [string]$StorePassword = "",
    [string]$OwnerName = "",
    [string]$Organization = "",
    [string]$CountryCode = "US"
)

$ErrorActionPreference = "Stop"
$AndroidDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$JdkHome = Join-Path $env:USERPROFILE ".gradle\jdks\eclipse_adoptium-21-amd64-windows.2"
$Keytool = Join-Path $JdkHome "bin\keytool.exe"

if (-not (Test-Path $Keytool)) {
    $Keytool = "keytool"
}

$KeystoreFile = "aura-upload-key.jks"
$KeystorePath = Join-Path $AndroidDir $KeystoreFile
$PropsPath = Join-Path $AndroidDir "keystore.properties"
$KeyAlias = "aura-upload"

if (Test-Path $KeystorePath) {
    Write-Host ""
    Write-Host "[!] Upload keystore already exists at: $KeystorePath" -ForegroundColor Yellow
    Write-Host "    Keep this file safe! Google Play ties your app updates to this upload key." -ForegroundColor Yellow
    exit 0
}

Write-Host ""
Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host "  AURA - Google Play Upload Keystore Generator" -ForegroundColor Cyan
Write-Host "==========================================================" -ForegroundColor Cyan

if ([string]::IsNullOrWhiteSpace($StorePassword)) {
    while ($true) {
        $sec1 = Read-Host "Choose a Keystore Password (at least 6 characters)" -AsSecureString
        $sec2 = Read-Host "Confirm Keystore Password" -AsSecureString
        $bstr1 = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($sec1)
        $bstr2 = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($sec2)
        $p1 = [Runtime.InteropServices.Marshal]::PtrToStringAuto($bstr1)
        $p2 = [Runtime.InteropServices.Marshal]::PtrToStringAuto($bstr2)
        if ($p1.Length -lt 6) {
            Write-Host "Password must be at least 6 characters." -ForegroundColor Red
            continue
        }
        if ($p1 -ne $p2) {
            Write-Host "Passwords did not match. Try again." -ForegroundColor Red
            continue
        }
        $StorePassword = $p1
        break
    }
}

if ([string]::IsNullOrWhiteSpace($OwnerName)) {
    $OwnerName = Read-Host "Your Name or Developer Name (e.g. Chad W)"
    if ([string]::IsNullOrWhiteSpace($OwnerName)) { $OwnerName = "AURA Developer" }
}
if ([string]::IsNullOrWhiteSpace($Organization)) {
    $Organization = Read-Host "Studio / Organization Name (press Enter for 'AURA Studio')"
    if ([string]::IsNullOrWhiteSpace($Organization)) { $Organization = "AURA Studio" }
}
if ([string]::IsNullOrWhiteSpace($CountryCode)) {
    $CountryCode = "US"
}

$SafeCN = $OwnerName -replace '[,="/]', ''
$SafeO  = $Organization -replace '[,="/]', ''
$SafeC  = ($CountryCode -replace '[^A-Za-z]', '').ToUpper()
if ([string]::IsNullOrWhiteSpace($SafeC)) { $SafeC = "US" }
$DName = "CN=$SafeCN, O=$SafeO, C=$SafeC"

Write-Host ""
Write-Host "Generating 2048-bit RSA Upload Keystore (10,000-day validity)..." -ForegroundColor Cyan

& $Keytool -genkeypair -v `
    -keystore $KeystorePath `
    -storetype PKCS12 `
    -alias $KeyAlias `
    -keyalg RSA `
    -keysize 2048 `
    -validity 10000 `
    -storepass $StorePassword `
    -keypass $StorePassword `
    -dname $DName

if ($LASTEXITCODE -ne 0 -or -not (Test-Path $KeystorePath)) {
    throw "Failed to generate upload keystore."
}

$EscapedPass = $StorePassword -replace '\\', '\\'
$PropsContent = @"
storeFile=$KeystoreFile
storePassword=$EscapedPass
keyAlias=$KeyAlias
keyPassword=$EscapedPass
"@

Set-Content -Path $PropsPath -Value $PropsContent -Encoding ASCII

Write-Host ""
Write-Host "[OK] Created Upload Keystore: $KeystorePath" -ForegroundColor Green
Write-Host "[OK] Created Signing Config:  $PropsPath" -ForegroundColor Green
Write-Host ""
Write-Host "IMPORTANT: Back up '$KeystoreFile' and your password in a password manager / cloud drive!" -ForegroundColor Yellow
Write-Host "Next step: Run android\build-playstore.cmd to build your signed Google Play .aab bundle." -ForegroundColor Cyan
