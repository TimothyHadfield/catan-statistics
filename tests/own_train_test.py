# The reading side of tools/own/train.py, without torch training: python tests/own_train_test.py   (needs numpy, torch, node)
# 1. files whose .z holds all groups of numbers (replay.js) and files with three (data.js) give the same columns; 2. shares hold in a short training.
import json, os, subprocess, sys, tempfile
import numpy as np
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); sys.path.insert(0, os.path.join(R, 'tools', 'own'))
import train as T

node = lambda code: json.loads(subprocess.run(['node', '-e', code], cwd=R, capture_output=True, text=True, check=True).stdout)
ON = ['next', 'win', 'dev']
A = node("const A=require('./js/own/own-aids.js');const f=on=>({...A.schema(on),fields:A.FIELDS});console.log(JSON.stringify({all:f(A.GROUPS),three:f(['next','win','dev'])}))")
info = node("console.log(JSON.stringify(require('./tools/own/data.js').info(4)))"); S = dict(info['schema']); S['aids'] = T.aids_of(A['three'], ON)[0]
with tempfile.TemporaryDirectory() as d:
    rng = np.random.default_rng(1); n = 60; names = S['aids']['seat']; true = {(p, g[0]): rng.integers(0, 200, n, np.uint8) for p in range(4) for g in names}; x = rng.integers(0, 3, (n, info['length']), np.uint8); got = {}
    for name in ('three', 'all'):
        a = A[name]; every = [f for g in a['on'] for f in a['fields'].get(g, [])]; z = np.concatenate([np.stack([true.get((p, g[0]), rng.integers(200, 255, n, np.uint8)) for g in every], 1) for p in range(4)] + ([rng.integers(200, 255, (n, info['corners']), np.uint8)] if a['corner'] else []), 1)
        m = np.zeros(n, T.META); m['game'] = 41; m['flags'] = 1; m['n'] = 1; b = os.path.join(d, name); x.tofile(b + '.x'); z.tofile(b + '.z'); m.tofile(b + '.m'); np.zeros(n, '<u2').tofile(b + '.i'); np.zeros(n, np.uint8).tofile(b + '.q'); json.dump(dict(info=info, aids=a), open(b + '.json', 'w'))
        got[name] = T.read(b, S, 'train')[0]
    want = np.concatenate([x] + [np.stack([true[p, g[0]] for g in names], 1) for p in range(4)], 1)
    for name in got: assert got[name].shape == want.shape and (got[name] == want).all(), name
print('ok 1: numbers from replay.js and data.js files land in the same columns')
fs = [f's{i}' for i in range(40)] + [f'o{i}' for i in range(16)] * 4 + [f'w{i}' for i in range(4)] * 4; size = dict(s=125e3, o=75e3, w=150e3); wide = {f: 'sow'.index(f[0]) for f in fs if f[0] != 's'}
for seed in range(50):
    s = dict(s=0, o=0, w=0); order = T.mixed(fs, np.random.default_rng(seed), wide); assert sorted(order) == sorted(fs)
    for f in order:
        s[f[0]] += size[f[0]]
        if sum(s.values()) >= 3e6: break
    assert abs(s['w'] / sum(s.values()) - 0.2) < 0.06 and abs(s['s'] / sum(s.values()) - 0.4) < 0.06, s
print('ok 2: a short training gets the shares asked for')
