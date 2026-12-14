param(
  [string]$Repo = "C:\Users\south\Documents\40 Tooling\4 Websites\Jollimo\coming-soon"
)

$ErrorActionPreference = "Stop"
$python = "C:\Users\south\Documents\deepseek-harness\default-workspace\tts-venv\Scripts\python.exe"
$envFile = "C:\Users\south\.dsh\secrets\jollimo-retired.env"
$logDir = Join-Path $Repo "logs"
$log = Join-Path $logDir "voice-worker.log"
$err = Join-Path $logDir "voice-worker.err.log"

if (-not (Test-Path $python)) { throw "TTS Python is missing" }
if (-not (Test-Path $envFile)) { throw "TTS environment file is missing" }
New-Item -ItemType Directory -Force -Path $logDir | Out-Null

$running = Get-CimInstance Win32_Process |
  Where-Object { $_.CommandLine -match "worker\.py" -and $_.CommandLine -match "tts-venv" }
if ($running) {
  Write-Output "voice worker already running (pid $($running.ProcessId -join ','))"
  exit 0
}

Get-Content -LiteralPath $envFile -Encoding utf8 | ForEach-Object {
  if ($_ -match '^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$') {
    Set-Item -Path ("Env:" + $matches[1]) -Value ($matches[2].Trim().Trim('"').Trim("'"))
  }
}

$process = Start-Process -FilePath $python -ArgumentList "worker.py" -WorkingDirectory (Join-Path $Repo "voice") -WindowStyle Hidden -PassThru -RedirectStandardOutput $log -RedirectStandardError $err
Write-Output "voice worker started (pid $($process.Id))"
