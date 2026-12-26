param([string]$Knobs, [string]$Tag, [int]$Seed = 500, [int]$Max = 20, [string]$Nets = '', [string]$Parent = '')
# Full gates for a v4 candidate (Knobs e.g. b180/all/disc/t12) on seeds no tuning round used; keeps <= Max busy Actions jobs.
# -Nets: the candidate's own nets (p3work/nets), e.g. v5f5. -Parent b180: also 8 and 13 points against 3 of the parent.
#   gates.ps1 -Knobs b180/all/disc/t12 -Tag g1   -> runs v4-g1-4p, -3p, -real, -spam, -hater, -hoard, -friendly, -v315, -v310
# Skips any gate whose branch already has a run (safe to rerun). Read with: wait.ps1 -Prefix v4-<Tag>-
$Repo = 'TimothyHadfield/catan-statistics'
$c = "js/expert.js:expert:$Knobs"; $hard = 'tests/hard-2026-12.js:hard'
$q = @(
  @{ n='v315';     g=8000; j=8; t="$c,js/expert.js:expert:b32/v3*3" },
  @{ n='4p';       g=4000; j=4; t="$c,$hard*3" },
  @{ n='real';     g=2000; j=6; t="$hard,$c*3" },
  @{ n='spam';     g=2000; j=6; t="tests/bots/trade-spammer.js:hard,$c*3" },
  @{ n='hater';    g=2000; j=6; t="tests/bots/robber-hater.js:hard,$c*3"; target=1 },
  @{ n='hoard';    g=2000; j=6; t="tests/bots/seven-hoarder.js:hard,$c*3" },
  @{ n='3p';       g=3000; j=3; t="$c,$hard*2" },
  @{ n='friendly'; g=2000; j=3; t="$c,$hard*3"; rules='{"friendly":true}' },
  @{ n='v310';     g=4000; j=4; t="$c,js/expert.js:expert:b32/v3/wi11e32*3"; nets='i11e32' }   # net i11e32 = the one v3.10 shipped (6273de7, checked)
)
if ($Parent) {
  foreach ($g in 8, 13) { $q += @{ n="vp$g"; g=4000; j=5; t="$c,js/expert.js:expert:$Parent*3"; rules="{`"vp`":$g}" } }
}
function Get-BusyJobs {
  $runs = $null
  for ($k = 0; $k -lt 10 -and -not $runs; $k++) { $runs = gh run list -R $Repo -L 30 --json databaseId,status 2>$null | ConvertFrom-Json; if (-not $runs) { Start-Sleep 20 } }
  $busy = 0
  foreach ($run in $runs) {
    if ($run.status -ne 'completed') {
      $j = gh run view $run.databaseId -R $Repo --json jobs 2>$null | ConvertFrom-Json
      if ($j) { $busy += @($j.jobs | Where-Object { $_.status -ne 'completed' }).Count } else { $busy += 4 }
    }
  }
  $busy
}
foreach ($it in $q) {
  $name = "v4-$Tag-$($it.n)"
  if (gh run list -R $Repo -b "arena-run/$name" -L 1 --json databaseId --jq '.[0].databaseId' 2>$null) { "$name already launched"; continue }
  while ((Get-BusyJobs) + $it.j -gt $Max) { Start-Sleep 30 }
  $rules = if ($it.rules) { $it.rules } else { '{}' }
  & "$PSScriptRoot/arun.ps1" -Name $name -Games $it.g -Jobs $it.j -Table $it.t -Target ([int]$it.target) -Rules $rules -Seed $Seed -Nets ((@($Nets, $it.nets) | Where-Object { $_ }) -join ',')
  Start-Sleep 40   # let the play jobs appear before counting again
}