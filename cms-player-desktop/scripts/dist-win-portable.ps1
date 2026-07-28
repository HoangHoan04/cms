# Build Windows portable only (unsigned)
$ErrorActionPreference = "Stop"
$env:CSC_IDENTITY_AUTO_DISCOVERY = "false"
Set-Location (Join-Path $PSScriptRoot "..")
npm run build
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
npx electron-builder --win portable --x64 @args
