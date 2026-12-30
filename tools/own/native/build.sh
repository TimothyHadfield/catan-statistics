#!/usr/bin/env bash
# The C++ version of our network for this very machine (runner only): net.node next to net.cc.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd); inc=$(dirname "$(dirname "$(readlink -f "$(command -v node)")")")/include/node
# EXTRA=-mno-avx512f: the version for machines without 512-bit registers
g++ -std=c++17 -O3 -march=native ${EXTRA:-} -ffast-math -fno-finite-math-only -shared -fPIC -Wno-psabi -I"$inc" "$here/net.cc" -o "$here/net.node"
lscpu | grep -E 'Model name|^CPU\(s\)'
