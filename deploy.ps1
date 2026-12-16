<#
  LEGACY — local build plus Vercel CLI upload. This is not the current production
  path; see DEPLOY.md and docs/CONSOLIDATION.md. Do not use it for production.

  deploy.ps1 — deploy this folder to Vercel without the retry lottery.

  THE PROBLEM IT SOLVES
  Node's fetch, which the Vercel CLI uses, cannot reach api.vercel.com directly from this machine: the connection times
  out (UND_ERR_CONNECT_TIMEOUT). curl works, the live site works, and deploys sometimes work — because the block is
  intermittent. Routing Node through the local Astrill tunnel fixes it: 200 in three seconds instead of a ten-second
  timeout.

  USAGE
    .\deploy.ps1              # deploy through the tunnel, up to 4 attempts
    .\deploy.ps1 -Direct      # bypass the tunnel (for when the VPN is off)
    .\deploy.ps1 -Attempts 8  # more tries
#>
param(
  [switch]$Direct,
  [switch]$SkipBuild,
  [int]$Attempts = 4,
  [string]$Proxy = "http://127.0.0.1:3213"
)

$ErrorActionPreference = "Continue"
Set-Location -LiteralPath $PSScriptRoot

# npx can stall on registry resolution even with --offline. The native binary
# bundled in the npm cache launches immediately and is what the successful
# deploys use.
$vercelExe = Get-ChildItem -LiteralPath "$env:LOCALAPPDATA\npm-cache\_npx" -Recurse -Filter "vercel.exe" -File -ErrorAction SilentlyContinue |
  Where-Object { $_.FullName -match "vc-native-win32-x64" } |
  Sort-Object LastWriteTime -Descending |
  Select-Object -First 1 -ExpandProperty FullName

if (-not $SkipBuild) {
  Write-Host "building reader ..." -NoNewline
  $build = corepack pnpm build:reader --stage 2>&1 | Out-String
  if ($LASTEXITCODE -ne 0) {
    Write-Host " failed" -ForegroundColor Red
    Write-Host $build
    exit 1
  }
  $staged = ($build -split "`n" | Where-Object { $_ -match "staged \d+ catalogue" } | Select-Object -Last 1).Trim()
  Write-Host " $staged" -ForegroundColor Green
}

if ($Direct) {
  Remove-Item Env:NODE_USE_ENV_PROXY -ErrorAction SilentlyContinue
  Remove-Item Env:HTTPS_PROXY -ErrorAction SilentlyContinue
  Remove-Item Env:HTTP_PROXY -ErrorAction SilentlyContinue
  Write-Host "route: direct (no proxy)" -ForegroundColor DarkGray
} else {
  $proxyUp = [bool](Get-NetTCPConnection -LocalPort 3213 -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1)
  if (-not $proxyUp) {
    Write-Host "proxy $Proxy is not listening — falling back to direct" -ForegroundColor Yellow
    Remove-Item Env:NODE_USE_ENV_PROXY -ErrorAction SilentlyContinue
    Remove-Item Env:HTTPS_PROXY -ErrorAction SilentlyContinue
    Remove-Item Env:HTTP_PROXY -ErrorAction SilentlyContinue
  } else {
    # Node 24 reads these when NODE_USE_ENV_PROXY is set; undici otherwise ignores proxies entirely
    $env:NODE_USE_ENV_PROXY = "1"
    $env:HTTPS_PROXY = $Proxy
    $env:HTTP_PROXY = $Proxy
    Write-Host "route: tunnel $Proxy" -ForegroundColor DarkGray
  }
}

for ($attempt = 1; $attempt -le $Attempts; $attempt++) {
  $started = Get-Date
  Write-Host "attempt $attempt ..." -NoNewline
  $output = if ($vercelExe) {
    & $vercelExe deploy --prod --yes --archive=tgz 2>&1 | Out-String
  } else {
    npx --offline --yes vercel deploy --prod --yes --archive=tgz 2>&1 | Out-String
  }
  $seconds = [math]::Round(((Get-Date) - $started).TotalSeconds, 1)

  if ($output -match "https://" -and $output -notmatch "fetch failed") {
    $url = ($output -split "`n" | Where-Object { $_ -match "https://" } | Select-Object -Last 1).Trim()
    Write-Host " done in ${seconds}s" -ForegroundColor Green
    Write-Host "  $url"
    exit 0
  }

  $why = if ($output -match "fetch failed") { "network: the CLI could not reach the API" } elseif ($output -match "Error") { "error" } else { "unknown" }
  Write-Host " failed in ${seconds}s — $why" -ForegroundColor Yellow
  if ($attempt -lt $Attempts) { Start-Sleep -Seconds 5 }
}

Write-Host "every attempt failed. Try -Direct, or check the tunnel." -ForegroundColor Red
exit 1
