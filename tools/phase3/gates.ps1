param([string]$Net, [string]$Ver)
# The 7 full gates for a candidate net, launched while keeping <= 6 busy Actions jobs, then waits and prints all results.
#   gates.ps1 -Net i17e32q2 -Ver 315     -> runs p4-g315-4p, -3p, -real, -spam, -hater, -hoard, -friendly
# Skips any gate whose arena-run branch already has a run (safe to rerun after a chat reset).
$Repo = 'TimothyHadfield/catan-statistics'
$n = "w$Net"
$q = @(
  @{ name="p4-g$Ver-4p"; games=4000; jobs=3; table="js/expert.js:expert:b32/$n,tests/hard-2026-12.js:hard*3"; target=0; rules='{}' },
  @{ name="p4-g$Ver-3p"; games=3000; jobs=2; table="js/expert.js:expert:b32/$n,tests/hard-2026-12.js:hard*2"; target=0; rules='{}' },
  @{ name="p4-g$Ver-real"; games=2000; jobs=3; table="tests/hard-2026-12.js:hard,js/expert.js:expert:b32/$n*3"; target=0; rules='{}' },
  @{ name="p4-g$Ver-spam"; games=2000; jobs=3; table="tests/bots/trade-spammer.js:hard,js/expert.js:expert:b32/$n*3"; target=0; rules='{}' },
  @{ name="p4-g$Ver-hater"; games=2000; jobs=2; table="tests/bots/robber-hater.js:hard,js/expert.js:expert:b32/$n*3"; target=1; rules='{}' },
  @{ name="p4-g$Ver-hoard"; games=2000; jobs=2; table="tests/bots/seven-hoarder.js:hard,js/expert.js:expert:b32/$n*3"; target=0; rules='{}' },
  @{ name="p4-g$Ver-friendly"; games=800; jobs=2; table="js/expert.js:expert:b32/$n,tests/hard-2026-12.js:hard*3"; target=0; rules='{"friendly":true}' }
)
function Get-BusyJobs {
  $runs = $null
  for ($k = 0; $k -lt 10 -and -not $runs; $k++) { $runs = gh run list -R $Repo -L 30 --json databaseId,status 2>$null | ConvertFrom-Json; if (-not $runs) { Start-Sleep 30 } }
  $busy = 0
  foreach ($run in $runs) {
    if ($run.status -ne 'completed') {
      $j = gh run view $run.databaseId -R $Repo --json jobs 2>$null | ConvertFrom-Json
      if ($j) { $busy += @($j.jobs | Where-Object { $_.status -ne 'completed' }).Count } else { $busy += 3 }
    }
  }
  $busy
}
foreach ($it in $q) {
  $have = gh run list -R $Repo -b "arena-run/$($it.name)" -L 1 --json databaseId --jq '.[0].databaseId' 2>$null
  if ($have) { "$($it.name) already launched ($have)"; continue }
  while ((Get-BusyJobs) + $it.jobs -gt 6) { Start-Sleep 60 }
  & "$PSScriptRoot/arun.ps1" -Name $it.name -Games $it.games -Jobs $it.jobs -Table $it.table -Target $it.target -Rules $it.rules -Nets $Net
  Start-Sleep 45
}
& "$PSScriptRoot/wwait.ps1" ($q | ForEach-Object { $_.name })
