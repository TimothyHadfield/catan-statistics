#!/usr/bin/env bash
# One training job of the chain in .github/workflows/own.yml. "train" (jobs 1-3) and "again" (jobs 4-5, the correction round) in
# .github/own-run.json: { jobs, minutes, start, args: "--size S --total 5e7" }. Job 1 starts anew, or from the weights of netFrom if
# start is true; job 4 starts from the newest weights; the others go on where the last one stopped.
set -euo pipefail
part=train; if [ "$TURN" -gt 3 ]; then part=again; fi
arg() { python3 -c "import json;print(json.load(open('.github/own-run.json'))['$part'].get('$1',''))"; }
last=$(ls -d nets/net-* 2>/dev/null | sort | tail -1 || true); more=()
if [ "$TURN" = 4 ] || { [ "$TURN" = 1 ] && [ "$(arg start)" = True ]; }; then more=(--init "$last/net.pt"); elif [ "$TURN" != 1 ]; then more=(--resume "$last/net.pt"); fi
minutes=$(arg minutes)
# shellcheck disable=SC2046
python3 tools/own/train.py --data data $(arg args) --minutes "${minutes:-315}" --out out/net "${more[@]}"
