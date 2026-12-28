param([string]$Name, [int]$Games, [string]$Table, [int]$Jobs = 3, [int]$Target = 0, [string]$Rules = '{}', [string]$Nets = '', [int]$Seed = 1, [string]$From = 'expert-v4')
# Push branch arena-run/<Name> (made from the local branch -From, normally expert-v4)with .github/arena-run.json; the arena workflow runs it.
# Nets: comma list of candidate nets; each <name> is copied from $W/nets/<name>-w.js into the branch's nets/ folder and
# is loaded in the table by the knob w<name> (e.g. js/expert.js:expert:b32/wi17e32q2). nets/ is never committed to expert-v4.
# Robber-hater tables need -Target 1 (else it has no target and plays like Hard).
$W = if ($env:P3WORK) { $env:P3WORK } else { 'C:/Users/timha/AppData/Local/Temp/claude/p3work' }
$wt = 'C:/Users/timha/AppData/Local/Temp/claude/wt/catan-p3run'   # spare worktree of the Catan repo, detached
Set-Location $wt
git checkout -q -B "arena-run/$Name" $From
$cfg = @{ games = $Games; table = $Table; jobs = $Jobs; seed = $Seed; target = $Target; rules = ($Rules | ConvertFrom-Json) } | ConvertTo-Json -Compress
[IO.File]::WriteAllText("$wt/.github/arena-run.json", $cfg)
git add .github/arena-run.json
if ($Nets) {
  New-Item -ItemType Directory -Force "$wt/nets" | Out-Null
  foreach ($n in $Nets.Split(',')) { Copy-Item "$W/nets/$n-w.js" "$wt/nets/$n-w.js"; git add "nets/$n-w.js" }
}
git commit -q -m "arena run $Name"
git push -q origin "arena-run/$Name"   # no force: use a new name for every run
git checkout -q --detach expert-v4
"pushed arena-run/$Name : $cfg"
