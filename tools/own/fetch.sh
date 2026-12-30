#!/usr/bin/env bash
# Artifacts of this run and of the runs named in .github/own-run.json, on a runner.
#   fetch.sh data -> data/<artifact>/        fetch.sh nets -> nets/<artifact>/ (this run's nets if it has any, else those of netFrom)
set -euo pipefail
cfg() { python3 -c "import json;c=json.load(open('.github/own-run.json'));v=c.get('$1') or [];print(*(v if isinstance(v,list) else [v]))"; }
get() { # run pattern folder; no such artifact is fine
  local n; n=$(gh api "repos/$GITHUB_REPOSITORY/actions/runs/$1/artifacts?per_page=100" --jq '.artifacts[].name' | grep -c "^$2" || true)
  if [ "$n" -gt 0 ]; then mkdir -p "$3"; gh run download "$1" -R "$GITHUB_REPOSITORY" -p "$2*" -D "$3"; fi
}
if [ "$1" = data ]; then for r in $GITHUB_RUN_ID $(cfg dataFrom); do get "$r" data- "data/$r"; done; du -sh data
else for r in $(cfg twinFrom); do get "$r" part- nets; done # nets of a twins run: nets/part-<id>/<id>.bin, played as own@<id>
  if [ -d nets ]; then ls nets; exit 0; fi
  get "$GITHUB_RUN_ID" net- nets; if [ ! -d nets ]; then for r in $(cfg netFrom); do get "$r" net- nets; done; fi; ls nets 2>/dev/null || true; fi
