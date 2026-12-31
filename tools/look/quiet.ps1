param([int]$below = 25, [int]$hours = 5, [string]$runs = "slow/1/4,slow/4/6,fast/1/6,fast/4/all", [string]$json = "$env:TEMP\catan-look-rounds.json")
# Waits for a quiet laptop (no test browser of anyone and the processor under $below% for a minute), then times the look-ahead's rounds.
# Start it in the background: powershell -NoProfile -File tools/look/quiet.ps1
$end = (Get-Date).AddHours($hours); $good = 0; $low = 100
while ((Get-Date) -lt $end) {
  $c = [math]::Round((Get-Counter '\Processor(_Total)\% Processor Time' -SampleInterval 12 -MaxSamples 1).CounterSamples[0].CookedValue); if ($c -lt $low) { $low = $c }
  $b = @(Get-CimInstance Win32_Process | Where-Object { $_.Name -match '^(WebKitWebProcess|chrome|chrome-headless-shell)\.exe$' }).Count
  if ($c -lt $below -and $b -eq 0) { $good++ } else { $good = 0 }
  if ($good -ge 5) { break }
}
if ($good -lt 5) { "never quiet; lowest $low%"; exit 1 }
Set-Location (Join-Path $PSScriptRoot '../..')
$p = Get-CimInstance Win32_Battery
"quiet at $(Get-Date -Format HH:mm), battery status $($p.BatteryStatus) (1 = on battery), $($p.EstimatedChargeRemaining)%"
node tools/look/bench.mjs --runs $runs --json $json
"numbers in $json"
