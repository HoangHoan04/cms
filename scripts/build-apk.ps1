<#
    Build APK cho box Android: dong bo giao dien web sang assets roi goi Gradle.

    -Debug      : build ban debug (khong can keystore)
    -SkipWeb    : bo qua buoc build lai cms-player
#>
param(
    [switch]$Debug,
    [switch]$SkipWeb
)

$ErrorActionPreference = "Stop"

$root = Split-Path $PSScriptRoot -Parent
$androidProject = Join-Path $root "cms-player-android"

if (-not (Test-Path $androidProject)) {
    throw "Khong tim thay du an Android tai $androidProject"
}

if (-not $SkipWeb) {
    & (Join-Path $androidProject "sync-web.ps1")
}

# Gradle can biet JDK nam o dau; uu tien JAVA_HOME co san, neu khong thi do tim
if (-not $env:JAVA_HOME) {
    $java = Get-Command java -ErrorAction SilentlyContinue
    if ($java) {
        $env:JAVA_HOME = Split-Path (Split-Path $java.Source -Parent) -Parent
        Write-Host "JAVA_HOME = $env:JAVA_HOME"
    }
}

if (-not $env:ANDROID_HOME) {
    $sdk = Join-Path $env:LOCALAPPDATA "Android\Sdk"
    if (Test-Path $sdk) {
        $env:ANDROID_HOME = $sdk
        $env:ANDROID_SDK_ROOT = $sdk
    }
}

$task = if ($Debug) { "assembleDebug" } else { "assembleRelease" }

Push-Location $androidProject
try {
    & .\gradlew.bat $task --no-daemon
    if ($LASTEXITCODE -ne 0) { throw "Gradle $task that bai voi ma $LASTEXITCODE" }
} finally {
    Pop-Location
}

$outputDir = Join-Path $androidProject "app\build\outputs\apk"
Get-ChildItem -Path $outputDir -Filter "*.apk" -Recurse |
    ForEach-Object { Write-Host "APK: $($_.FullName) ($([math]::Round($_.Length / 1MB, 1)) MB)" }
