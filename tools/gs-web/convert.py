"""Good Settler's weights as one flat file for js/gs/gs-net.js, 32-bit and 8-bit. Runs on GitHub Actions only; the files are
passed on as an artifact and never committed (docs/gs-web-plan.md).

    python3 -I tools/gs-web/convert.py <model.safetensors> <output folder>

File: "GSW1", header length (uint32), JSON {bits, tensors: {name: {shape, at, bits, scale}}}, padding to 4 bytes, data.
8-bit: every row of a table is whole numbers -127..127 times one 32-bit scale; bias, norm and small tables stay 32-bit.
"""
import gzip
import json
import struct
import sys
from pathlib import Path

import numpy as np
from safetensors.numpy import load_file


def flat(tensors, bits):
    head, parts, at = {}, [], 0

    def add(a):
        nonlocal at
        b = a.tobytes()
        b += b"\0" * (-len(b) % 4)
        parts.append(b)
        here, at = at, at + len(b)
        return here

    worst = 0.0
    for name in sorted(tensors):
        w = tensors[name].astype("<f4")
        if not np.isfinite(w).all():
            raise SystemExit(f"{name} holds a number that is not finite")
        if bits == 32 or w.ndim != 2 or w.size < 4096:
            head[name] = {"shape": list(w.shape), "bits": 32, "at": add(w)}
            continue
        scale = np.abs(w).max(axis=1) / 127
        scale[scale == 0] = 1
        q = np.clip(np.rint(w / scale[:, None]), -127, 127).astype(np.int8)
        worst = max(worst, float(np.sqrt(((q * scale[:, None] - w) ** 2).mean() / max(1e-30, (w ** 2).mean()))))
        head[name] = {"shape": list(w.shape), "bits": 8, "at": add(q), "scale": add(scale.astype("<f4"))}
    text = json.dumps({"bits": bits, "tensors": head}).encode()
    return b"GSW1" + struct.pack("<I", len(text)) + text + b"\0" * (-(8 + len(text)) % 4) + b"".join(parts), worst


def main():
    tensors, out = load_file(sys.argv[1]), Path(sys.argv[2])
    out.mkdir(parents=True, exist_ok=True)
    print(json.dumps({"tensors": len(tensors), "weights": int(sum(t.size for t in tensors.values())), "types": sorted({str(t.dtype) for t in tensors.values()})}))
    for bits, name in ((32, "gs-f32.bin"), (8, "gs-int8.bin")):
        data, worst = flat(tensors, bits)
        (out / name).write_bytes(data)
        print(json.dumps({"file": name, "bytes": len(data), "gzip": len(gzip.compress(data, 9)), "worstTableError": round(worst, 5)}))


if __name__ == "__main__":
    main()
