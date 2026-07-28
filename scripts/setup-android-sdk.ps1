<#
    Cài đặt Android SDK tối thiểu để build APK trên máy Windows chưa có
    Android Studio. Chạy lại nhiều lần được, bước nào có rồi thì bỏ qua.
#>
param(
    [string]$SdkRoot = (Join-Path $env:LOCALAPPDATA "Android\Sdk"),
    [string]$CmdlineToolsUrl = "https://dl.google.com/android/repository/commandlinetools-win-11076708_latest.zip",
    [string]$PlatformVersion = "android-35",
    [string]$BuildToolsVersion = "35.0.0"
)

$ErrorActionPreference = "Stop"

$latestDir = Join-Path $SdkRoot "cmdline-tools\latest"
$sdkManager = Join-Path $latestDir "bin\sdkmanager.bat"

if (-not (Test-Path $sdkManager)) {
    Write-Host "Tải Android command line tools..."
    New-Item -ItemType Directory -Force -Path $SdkRoot | Out-Null

    $zipPath = Join-Path $env:TEMP "android-cmdline-tools.zip"
    $extractPath = Join-Path $env:TEMP "android-cmdline-tools"

    Invoke-WebRequest -Uri $CmdlineToolsUrl -OutFile $zipPath -UseBasicParsing
    Remove-Item -Recurse -Force $extractPath -ErrorAction SilentlyContinue
    Expand-Archive -Path $zipPath -DestinationPath $extractPath -Force

    New-Item -ItemType Directory -Force -Path (Split-Path $latestDir) | Out-Null
    Move-Item -Path (Join-Path $extractPath "cmdline-tools") -Destination $latestDir -Force

    Remove-Item $zipPath -Force -ErrorAction SilentlyContinue
    Remove-Item -Recurse -Force $extractPath -ErrorAction SilentlyContinue
}

if (-not (Test-Path $sdkManager)) {
    throw "Khong tim thay sdkmanager tai $sdkManager"
}

$env:ANDROID_HOME = $SdkRoot
$env:ANDROID_SDK_ROOT = $SdkRoot

Write-Host "Chấp nhận giấy phép SDK..."
$licenseAnswers = ("y`n" * 40)
$licenseAnswers | & $sdkManager --sdk_root="$SdkRoot" --licenses | Out-Null

Write-Host "Tải platform-tools, $PlatformVersion, build-tools $BuildToolsVersion..."
& $sdkManager --sdk_root="$SdkRoot" "platform-tools" "platforms;$PlatformVersion" "build-tools;$BuildToolsVersion"

if ($LASTEXITCODE -ne 0) {
    throw "sdkmanager that bai voi ma $LASTEXITCODE"
}

# local.properties để Gradle biết SDK nằm ở đâu mà không phụ thuộc biến môi trường
$androidProject = Join-Path $PSScriptRoot "..\cms-player-android"
if (Test-Path $androidProject) {
    $sdkPath = $SdkRoot -replace '\\', '/'
    Set-Content -Path (Join-Path $androidProject "local.properties") -Value "sdk.dir=$sdkPath" -Encoding ASCII
    Write-Host "Da ghi local.properties tro toi $SdkRoot"
}

Write-Host "Xong. ANDROID_HOME = $SdkRoot"
