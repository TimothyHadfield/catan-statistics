#!/usr/bin/env bash
# fast.c -> js/own/own-fast-code.js (both forms). Runs on a GitHub runner; needs clang and wasm-ld.
set -euo pipefail
cd "$(dirname "$0")"; CC=${CC:-clang}
flags=(--target=wasm32 -O3 -ffreestanding -fno-builtin -ffp-contract=off -msimd128 -nostdlib -Wall -Wno-unused-function -Wl,--no-entry -Wl,--export-memory -Wl,-z,stack-size=16384 -Wl,--strip-all)
"$CC" "${flags[@]}" fast.c -o /tmp/simd.wasm
"$CC" "${flags[@]}" -mrelaxed-simd fast.c -o /tmp/relaxed.wasm
{
  echo '// Built from tools/look/fast.c by tools/look/build.sh on GitHub (GENERATED, never hand-edit).'
  echo "(function (root) { const C = { simd: '$(base64 -w0 /tmp/simd.wasm)', relaxed: '$(base64 -w0 /tmp/relaxed.wasm)' };"
  echo "  if (typeof module !== 'undefined' && module.exports) module.exports = C; else root.CatanOwnFastCode = C;"
  echo "})(typeof window !== 'undefined' ? window : globalThis);"
} > ../../js/own/own-fast-code.js
ls -l /tmp/simd.wasm /tmp/relaxed.wasm; "$CC" --version | head -1
