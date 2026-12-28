"""Good Settler's weights as one flat file for js/gs/gs-net.js, 32-bit and 8-bit. Runs on GitHub Actions only; the files are
passed on as an artifact and never committed (docs/gs-web-plan.md).

    python3 -I tools/gs-web/convert.py <model.safetensors> <output folder> [--try]      --try: also the other 8-bit formats

File: "GSW1", header length (uint32), JSON {bits, tensors: {name: {shape, at, bits, scale, block}}}, padding to 4 bytes, data.
8-bit: the numbers of a table row, `block` at a time, are whole numbers -127..127 times one 32-bit scale. Bias, norm and small
tables stay 32-bit, and so do the tables named in KEEP.
"""
import gzip
import json
import re
import struct
import sys
from pathlib import Path

import numpy as np
from safetensors.numpy import load_file

INPUTS = r"in_\w+\.weight|pos"  # 0.2 MB in all: every input goes through these
FORMATS = {  # name: (numbers per scale, 0 = a whole row; tables that stay 32-bit)
    "row": (0, r"^$"),
    "b32": (32, r"^$"),
    "b32in": (32, INPUTS),
    "b16in": (16, INPUTS),
    "b8in": (8, INPUTS),
}
CHOSEN = "b16in"


def flat(tensors, bits, block=0, keep=r"^$"):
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
        if bits == 32 or w.ndim != 2 or w.size < 4096 or re.fullmatch(keep, name):
            head[name] = {"shape": list(w.shape), "bits": 32, "at": add(w)}
            continue
        rows, cols = w.shape
        step = block or cols
        per = -(-cols // step)
        padded = np.zeros((rows, per * step), np.float32)
        padded[:, :cols] = w
        scale = np.abs(padded.reshape(rows, per, step)).max(axis=2) / 127
        scale[scale == 0] = 1
        wide = np.repeat(scale, step, axis=1)[:, :cols]
        q = np.clip(np.rint(w / wide), -127, 127).astype(np.int8)
        worst = max(worst, float(np.sqrt(((q * wide - w) ** 2).mean() / max(1e-30, (w ** 2).mean()))))
        head[name] = {"shape": [rows, cols], "bits": 8, "at": add(q), "scale": add(scale.astype("<f4")), "block": step}
    text = json.dumps({"bits": bits, "tensors": head}).encode()
    return b"GSW1" + struct.pack("<I", len(text)) + text + b"\0" * (-(8 + len(text)) % 4) + b"".join(parts), worst


def main():
    tensors, out = load_file(sys.argv[1]), Path(sys.argv[2])
    out.mkdir(parents=True, exist_ok=True)
    print(json.dumps({"tensors": len(tensors), "weights": int(sum(t.size for t in tensors.values())), "types": sorted({str(t.dtype) for t in tensors.values()})}))
    jobs = [("gs-f32.bin", 32, 0, "^$"), ("gs-int8.bin", 8, *FORMATS[CHOSEN])]
    if "--try" in sys.argv:
        jobs += [(f"gs-{k}.bin", 8, *v) for k, v in FORMATS.items()]
    for name, *how in jobs:
        data, worst = flat(tensors, *how)
        (out / name).write_bytes(data)
        print(json.dumps({"file": name, "bytes": len(data), "gzip": len(gzip.compress(data, 9)), "worstTableError": round(worst, 5)}))


if __name__ == "__main__":
    main()
