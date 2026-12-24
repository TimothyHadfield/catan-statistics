param([string]$Id, [int]$Minutes = 240)
# Wait for one Actions run by id, retrying through network errors. Run it in the background. Prints the conclusion.
$end = (Get-Date).AddMinutes($Minutes); $c = ''
do {
  Start-Sleep 60
  $j = $null; try { $j = gh run view $Id -R TimothyHadfield/catan-statistics --json status,conclusion 2>$null | ConvertFrom-Json } catch {}
  if ($j -and $j.status -eq 'completed') { $c = $j.conclusion }
} while (-not $c -and (Get-Date) -lt $end)
if ($c) { "run ${Id}: $c" } else { "run ${Id}: still going after $Minutes minutes" }
exit 0
