param([string]$Name, [int]$Games = 120, [int]$N = 120, [int]$Seed = 1000, [int]$Jobs = 10, [string]$Tool = 'widemap', [string]$Own = '')
# Push branch lossmap-run/<Name> (made from local expert-v4) with .github/lossmap-run.json; lossmap.yml runs it.
# -Tool widemap (tools/v4/widemap.js) or lossmap; -Own end = widemap's control. Read: gh run view <id> --log, or the artifact "lossmap".
$wt = 'C:/Users/timha/AppData/Local/Temp/claude/wt/catan-p3run'
Set-Location $wt
git checkout -q -B "lossmap-run/$Name" expert-v4
$cfg = @{ games = $Games; n = $N; seed = $Seed; jobs = $Jobs; tool = $Tool; own = $Own } | ConvertTo-Json -Compress
[IO.File]::WriteAllText("$wt/.github/lossmap-run.json", $cfg)
git add .github/lossmap-run.json
git commit -q -m "loss map run $Name"
git push -q origin "lossmap-run/$Name"
git checkout -q --detach expert-v4
"pushed lossmap-run/$Name : $cfg"
