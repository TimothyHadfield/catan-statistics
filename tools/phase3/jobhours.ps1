# Total Actions job-hours of Expert phase 3 (arena-run/p3-*, arena-run/p4-*, net-run/i*, bench-run/expert-v3.*).
$Repo = 'TimothyHadfield/catan-statistics'
$runs = gh run list -R $Repo -L 600 --json databaseId,headBranch | ConvertFrom-Json
$sel = $runs | Where-Object { $_.headBranch -like 'arena-run/p3-*' -or $_.headBranch -like 'arena-run/p4-*' -or $_.headBranch -like 'net-run/i*' -or $_.headBranch -like 'bench-run/expert-v3.*' }
$tot = 0
foreach ($run in $sel) {
  $jobs = gh run view $run.databaseId -R $Repo --json jobs | ConvertFrom-Json
  foreach ($j in $jobs.jobs) { if ($j.startedAt -and $j.completedAt -and $j.completedAt -notlike '0001*') { $tot += ([datetime]$j.completedAt - [datetime]$j.startedAt).TotalHours } }
}
"runs $($sel.Count), job-hours $([math]::Round($tot, 1))"
