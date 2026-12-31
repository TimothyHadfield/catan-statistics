#!/usr/bin/env bash
# Good Settler's weights for one GitHub job: pinned file, converted here, its sum checked. Every job that plays it does this itself
# (some seconds), so the weights are never stored as a run artifact, which a plain download would fetch and anyone could get.
#   bash tools/gs-web/weights.sh OUTDIR [--try]   (--try: also convert.py's other formats)   needs python 3.12. Only on GitHub's computers; none of its code runs.
set -euo pipefail
[ "${GITHUB_ACTIONS:-}" = true ] || { echo "only on GitHub's computers"; exit 1; }
COMMIT=377c04e0f166986bc3b829cd9e43ed7e2e983b99
SUM=3750c35be178cdac7cd15d375d4a4477984f6f597a85174d85b68bffc8e85c07
here=$(cd "$(dirname "$0")" && pwd); out=$1; tmp=$(mktemp -d); mkdir -p "$out"
python -m pip install -q numpy==2.2.6 safetensors==0.5.3
curl -sSfL --retry 5 --retry-all-errors -o "$tmp/model.safetensors" "https://huggingface.co/GoodStartLabs/good-settler/resolve/$COMMIT/model.safetensors"
echo "$SUM  $tmp/model.safetensors" | sha256sum -c
python -I "$here/convert.py" "$tmp/model.safetensors" "$out" "${@:2}"
rm -rf "$tmp"
# the converted files, as in every run up to 12-31 (weights.sha256 was made from the artifact of run 52950850918)
if [ -f "$here/weights.sha256" ]; then (cd "$out" && sha256sum -c "$here/weights.sha256"); else (cd "$out" && sha256sum *); fi
