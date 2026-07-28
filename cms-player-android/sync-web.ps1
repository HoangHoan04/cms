<#
    Build cms-player roi chep ket qua sang assets/www de dong goi vao APK.
    Dung -SkipBuild neu da build san.
#>
param([switch]$SkipBuild)

$ErrorActionPreference = "Stop"

$androidRoot = $PSScriptRoot
$webProject = Join-Path (Split-Path $androidRoot -Parent) "cms-player"
$source = Join-Path $webProject "dist"
$target = Join-Path $androidRoot "app\src\main\assets\www"

if (-not (Test-Path $webProject)) {
    throw "Khong tim thay du an web tai $webProject"
}

if (-not $SkipBuild) {
    Write-Host "Dang build cms-player..."
    Push-Location $webProject
    try {
        npm run build
        if ($LASTEXITCODE -ne 0) { throw "Build cms-player that bai" }
    } finally {
        Pop-Location
    }
}

if (-not (Test-Path $source)) {
    throw "Khong tim thay thu muc build $source"
}

Remove-Item -Recurse -Force $target -ErrorAction SilentlyContinue
New-Item -ItemType Directory -Force -Path $target | Out-Null
Copy-Item -Path (Join-Path $source "*") -Destination $target -Recurse -Force

Write-Host "Da chep giao dien web sang $target"
