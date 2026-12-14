param(
  [string]$Repo = "C:\Users\south\Documents\40 Tooling\4 Websites\Jollimo\coming-soon"
)

$ErrorActionPreference = "Continue"
$node = (Get-Command node -ErrorAction Stop).Source
$logDir = Join-Path $Repo "logs"
New-Item -ItemType Directory -Force -Path $logDir | Out-Null
$log = Join-Path $logDir "live-monitor.log"
$alert = Join-Path $logDir "live-monitor-alerts.log"
$stamp = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ssZ")

Push-Location $Repo
try {
  $output = & $node "scripts/check-live.mjs" 2>&1
  $status = $LASTEXITCODE
  Add-Content -LiteralPath $log -Encoding utf8 -Value "[$stamp] status=$status`n$($output -join "`n")"
  if ($status -ne 0) {
    $message = "[$stamp] LIVE CHECK FAILED`n$($output -join "`n")"
    Add-Content -LiteralPath $alert -Encoding utf8 -Value $message
    if ($env:JOLLIMO_ALERT_WEBHOOK) {
      try {
        Invoke-RestMethod -Uri $env:JOLLIMO_ALERT_WEBHOOK -Method Post -ContentType "application/json" -Body (@{ text = $message } | ConvertTo-Json) -TimeoutSec 20 | Out-Null
      } catch {
        Add-Content -LiteralPath $alert -Encoding utf8 -Value "[$stamp] webhook failed: $($_.Exception.Message)"
      }
    }
    exit 1
  }
} finally {
  Pop-Location
}
