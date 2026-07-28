# Build Windows installer + portable (unsigned — no code signing cert)
$ErrorActionPreference = "Stop"
$env:CSC_IDENTITY_AUTO_DISCOVERY = "false"
Set-Location (Join-Path $PSScriptRoot "..")
npm run build
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
npx electron-builder --win --x64 @args
