#!/usr/bin/env bash
# One training job of the chain in .github/workflows/own.yml. "train" in .github/own-run.json: { jobs, minutes, start, args: "--size S --total 5e7" }.
# The first job starts anew, or from the weights of netFrom if start is true (the correction round); later ones go on where the last stopped.
set -euo pipefail
arg() { python3 -c "import json;print(json.load(open('.github/own-run.json'))['train'].get('$1',''))"; }
last=$(ls -d nets/net-* 2>/dev/null | sort | tail -1 || true); more=()
if [ "$TURN" -gt 1 ]; then more=(--resume "$last/net.pt"); elif [ "$(arg start)" = True ]; then more=(--init "$last/net.pt"); fi
minutes=$(arg minutes)
# shellcheck disable=SC2046
python3 tools/own/train.py --data data $(arg args) --minutes "${minutes:-315}" --out out/net "${more[@]}"
