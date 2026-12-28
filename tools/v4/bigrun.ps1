param([Parameter(Mandatory)][string]$Name, [Parameter(Mandatory)][string]$Config)
# 5-6 player net (docs/big-net-plan.md): push branch net-run/<Name> (Name starts with big-) made from local big-net, holding the JSON
# file $Config as .github/net-run.json; the net workflow plays the games and trains. Arenas with a net of such a run need no branch:
#   gh workflow run arena.yml -R TimothyHadfield/catan-statistics --ref big-net -f name=big-a1 -f games=1200 -f jobs=6 -f table=... -f nets=<variant> -f netrun=<run id>
if ($Name -notlike 'big-*') { throw 'the name must start with big-' }
$wt = 'C:/Users/timha/AppData/Local/Temp/claude/wt/catan-big-run'   # spare worktree of the Catan repo, detached
if (-not (Test-Path $wt)) { throw "make it first: git worktree add --detach $wt big-net" }
Get-Content $Config -Raw | ConvertFrom-Json | Out-Null   # stops here if it isn't JSON
git -C $wt checkout -q -b "net-run/$Name" big-net
if (-not $?) { throw 'branch exists already: use a new name for every run' }
Copy-Item $Config "$wt/.github/net-run.json"
git -C $wt add .github/net-run.json
git -C $wt commit -q -m "net run $Name"
git -C $wt push -q origin "net-run/$Name"
git -C $wt checkout -q --detach big-net
"pushed net-run/$Name"
