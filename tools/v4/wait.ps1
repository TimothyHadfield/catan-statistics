param([string]$Prefix, [int]$Minutes = 90)
# Wait until every arena-run/<Prefix>* run is done, then print the results (ares.ps1). Run it in the background, one at a time.
$end = (Get-Date).AddMinutes($Minutes); $names = @()
do {
  Start-Sleep 45
  $all = (gh run list -R TimothyHadfield/catan-statistics -L 40 --json headBranch,status | ConvertFrom-Json) | Where-Object { $_.headBranch -like "arena-run/$Prefix*" }
  if ($all) { $names = @($all | ForEach-Object { $_.headBranch -replace '^arena-run/', '' } | Sort-Object -Unique) }
  $open = @($all | Where-Object { $_.status -ne 'completed' }).Count
} while ((-not $all -or $open) -and (Get-Date) -lt $end)
& "$PSScriptRoot/ares.ps1" $names
