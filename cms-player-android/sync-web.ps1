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
    throw "Không tìm thấy dự án web tại $webProject"
}

if (-not $SkipBuild) {
    Write-Host "Đang build cms-player..."
    Push-Location $webProject
    try {
        npm run build
        if ($LASTEXITCODE -ne 0) { throw "Build cms-player thất bại" }
    } finally {
        Pop-Location
    }
}

if (-not (Test-Path $source)) {
    throw "Không tìm thấy thư mục build $source"
}

Remove-Item -Recurse -Force $target -ErrorAction SilentlyContinue
New-Item -ItemType Directory -Force -Path $target | Out-Null
Copy-Item -Path (Join-Path $source "*") -Destination $target -Recurse -Force

Write-Host "Đã chép giao diện web sang $target"
