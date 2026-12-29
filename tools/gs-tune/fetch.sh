#!/usr/bin/env bash
# fetch.sh <k> <team> <jobs>: the team's copies of round k -> got-<k>/<job>/w.safetensors, waits for them at most 6 minutes.
# Holds the read-only token; none of Good Settler's code runs here.
set -u
api="repos/$GITHUB_REPOSITORY/actions"
k=$1; team=$2; n=$3; end=$((SECONDS + 360)); touch gone
for ((i = 0; i < n; i++)); do
  grep -qx "$i" gone && continue # a job that failed to come once isn't waited for again
  while :; do
    id=$(gh api "$api/runs/$GITHUB_RUN_ID/artifacts?name=w-$team-$i-$k" --jq '.artifacts[0].id // empty' 2>/dev/null)
    if [ -n "$id" ] && gh api "$api/artifacts/$id/zip" > w.zip 2>/dev/null && mkdir -p "got-$k/$i" && unzip -qo w.zip -d "got-$k/$i"; then break; fi
    if [ $SECONDS -ge $end ]; then echo "job $i did not deliver round $k"; echo "$i" >> gone; break; fi
    sleep 5
  done
done
rm -f w.zip; ls "got-$k"
