param([string[]]$Names)
# Result of arena-run/<name> runs: downloads the arena-report artifact once (to $W/ar/<name>/) and prints
# "<name> : win% (95% interval) games wins | per-seat". Prints "<name> : in_progress" / "no run" otherwise
# ("no run" can also mean a network error: just run it again).
$W = if ($env:P3WORK) { $env:P3WORK } else { 'C:/Users/timha/AppData/Local/Temp/claude/p3work' }
foreach ($n in $Names) {
  $r = gh run list -R TimothyHadfield/catan-statistics -b "arena-run/$n" -L 1 --json databaseId,status | ConvertFrom-Json
  if (-not $r) { $r = @((gh run list -R TimothyHadfield/catan-statistics -w arena -L 60 --json databaseId,status,displayTitle | ConvertFrom-Json) | ? { $_.displayTitle -eq "arena-run/$n" }) } # started by a training run
  if (-not $r) { "$n : no run"; continue }
  if ($r[0].status -ne 'completed') { "$n : $($r[0].status)"; continue }
  if (-not (Test-Path "$W/ar/$n/arena-report.json")) { gh run download $r[0].databaseId -R TimothyHadfield/catan-statistics -n arena-report -D "$W/ar/$n" | Out-Null }
  $j = Get-Content "$W/ar/$n/arena-report.json" -Raw | ConvertFrom-Json
  "$n : $($j.report.winRate) ($($j.report.interval95)) games $($j.report.games) wins $($j.report.wins) | " + (($j.report.entries | % { "$($_.entry)=$($_.winRate)" }) -join ' ')
}
