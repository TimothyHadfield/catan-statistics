param([string]$Net = 'op2', [string]$Tag = 'z1', [int]$MainSeed = 701, [int]$LoneSeed = 702, [int]$Max = 20)
# Fourth audit, step 1: an opening net on the live Expert, then lone challengers against three of it and against three
# of the live version on the same seed. Launches a run only when it fits under $Max busy Actions jobs; safe to rerun.
# Read with: ares.ps1 <Tag>-<net>-v41,<Tag>-hard-<net>,...
$Repo = 'TimothyHadfield/catan-statistics'
$new = "js/expert.js:expert:b180/o$Net"; $live = 'js/expert.js:expert:b180'
$hard = 'tests/hard-2026-12.js:hard'; $old = 'js/expert.js:expert:b32/v3'
$q = @(
  @{ n="$Net-v41";   g=8000; j=10; s=$MainSeed; t="$new,$live*3" },
  @{ n="hard-$Net";  g=4000; j=5;  s=$LoneSeed; t="$hard,$new*3" },
  @{ n="v41-$Net";   g=4000; j=5;  s=$LoneSeed; t="$live,$new*3" },
  @{ n="v315-$Net";  g=4000; j=5;  s=$LoneSeed; t="$old,$new*3" },
  @{ n='hard-v41';   g=4000; j=5;  s=$LoneSeed; t="$hard,$live*3" },
  @{ n='v315-v41';   g=4000; j=5;  s=$LoneSeed; t="$old,$live*3" }
)
$planned = @{}
foreach ($it in $q) { $planned["arena-run/$Tag-$($it.n)"] = $it.j }
function Get-Runs {
  for ($k = 0; $k -lt 240; $k++) {
    $raw = gh run list -R $Repo -L 60 --json headBranch,status,name
    if ($LASTEXITCODE -eq 0 -and $raw) { return @($raw | ConvertFrom-Json | ForEach-Object { $_ }) }
    Start-Sleep 30
  }
  throw 'gh run list keeps failing'
}
foreach ($it in $q) {
  $branch = "arena-run/$Tag-$($it.n)"
  while ($true) {
    $runs = Get-Runs
    if ($runs | Where-Object { $_.headBranch -eq $branch }) { "$branch already launched"; break }
    $busy = 0
    foreach ($r in $runs) { if ($r.status -ne 'completed') { $busy += $(if ($planned[$r.headBranch]) { $planned[$r.headBranch] } else { 4 }) } }
    if ($busy + $it.j -le $Max) {
      & "$PSScriptRoot/arun.ps1" -Name "$Tag-$($it.n)" -Games $it.g -Jobs $it.j -Table $it.t -Seed $it.s -Nets $Net
      Start-Sleep 45   # let the run appear; the next pass checks it is really there (a failed push gets another try)
      continue
    }
    Start-Sleep 60
  }
}
