param(
  [string]$Repo = "C:\Users\south\Documents\40 Tooling\4 Websites\Jollimo\coming-soon",
  [int]$IntervalSeconds = 300
)

$ErrorActionPreference = "Continue"
$monitor = Join-Path $Repo "scripts\monitor-live.ps1"
while ($true) {
  & powershell.exe -NoProfile -ExecutionPolicy Bypass -File $monitor
  Start-Sleep -Seconds $IntervalSeconds
}
