#!/usr/bin/env bash
# The only steps that hold the read-only token; none of Good Settler's code runs here.
#   fetch.sh round <k> <team> <jobs>    the team's copies of round k -> got-<k>/<job>/w.safetensors, waits for them at most 6 minutes
#   fetch.sh nets                       tuned weights of earlier runs named under "get" in the run file -> nets/<name>
set -u
api="repos/$GITHUB_REPOSITORY/actions"
if [ "$1" = nets ]; then
  set -e
  jq -r '(.get // {}) | to_entries[] | "\(.key) \(.value.run) \(.value.artifact)"' .github/gs-tune-run.json | while read -r name run art; do
    mkdir -p "nets/$name"; gh run download "$run" -R "$GITHUB_REPOSITORY" -n "$art" -D "nets/$name" < /dev/null; ls -l "nets/$name"
  done
  exit 0
fi
k=$2; team=$3; n=$4; end=$((SECONDS + 360)); touch gone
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
