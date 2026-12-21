param([string[]]$Names)
# Wait for arena-run/<name> runs to finish (retries through network errors), then print their results (ares.ps1).
# Run it with the PowerShell tool's run_in_background so a turn never ends idle.
$Repo = 'TimothyHadfield/catan-statistics'
foreach ($n in $Names) {
  $id = $null
  for ($i = 0; $i -lt 60 -and -not $id; $i++) { $id = gh run list -R $Repo -b "arena-run/$n" -L 1 --json databaseId --jq '.[0].databaseId' 2>$null; if (-not $id) { Start-Sleep 15 } }
  if (-not $id) { "$n : run not found"; continue }
  for ($k = 0; $k -lt 400; $k++) {
    gh run watch $id -R $Repo --exit-status --interval 60 > $null 2>&1
    $s = gh run view $id -R $Repo --json status --jq .status 2>$null
    if ($s -eq 'completed') { break }
    Start-Sleep 30
  }
}
for ($k = 0; $k -lt 20; $k++) { $res = & "$PSScriptRoot/ares.ps1" $Names; if (-not ($res | Where-Object { $_ -match ': no run' })) { break }; Start-Sleep 30 }
$res
