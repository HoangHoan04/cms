# Build Windows portable only (unsigned)
$ErrorActionPreference = "Stop"

$env:CSC_IDENTITY_AUTO_DISCOVERY = "false"
foreach ($var in @(
    "CSC_LINK", "WIN_CSC_LINK",
    "CSC_KEY_PASSWORD", "WIN_CSC_KEY_PASSWORD",
    "CSC_NAME", "WIN_CSC_NAME"
)) {
    Remove-Item "Env:$var" -ErrorAction SilentlyContinue
}

Set-Location (Join-Path $PSScriptRoot "..")
npm run build
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
$env:CSC_LINK = ""
npx electron-builder --win portable --x64 @args
