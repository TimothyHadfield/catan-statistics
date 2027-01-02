# The training for tables of 5 and 6 (tools/own/big-train.py) with a tiny net and made-up rows: it learns who wins from result rows, learns the moves
# of net C, and as net R keeps the starting network's moves while it learns who wins. Judged on boards held out.
#   python tests/own-big-train.py      FAULT=won (results by chance), FAULT=moves (moves by chance), FAULT=keep (net R taught other moves), FAULT=held (a held-out row is read for learning) must fail
import json, os, shutil, subprocess, sys, tempfile
import numpy as np
import torch
HERE = os.path.dirname(os.path.abspath(__file__)); OWN = os.path.join(HERE, '..', 'tools', 'own'); sys.path.insert(0, OWN)
from model import SIZES, Net
from train import META, held
import importlib.util
spec = importlib.util.spec_from_file_location('bt', os.path.join(OWN, 'big-train.py')); BT = importlib.util.module_from_spec(spec); spec.loader.exec_module(BT)
FAULT = os.environ.get('FAULT', ''); D = tempfile.mkdtemp(); rng = np.random.default_rng(4); torch.manual_seed(3); torch.set_num_threads(2); os.environ['THREADS'] = '2'
INFO = {n: json.loads(subprocess.run(['node', os.path.join(OWN, 'big-net.js'), '--info', str(n)], capture_output=True, text=True, check=True).stdout) for n in (5, 6)}
def high(n): S = INFO[n]['schema']; H, V, E = len(INFO[n]['hexVerts']), INFO[n]['corners'], len(INFO[n]['ends']); h = [f[1] for f in S['table']] + [f[1] for f in S['seat']] * n + [H] + [78] * H + [S['corner']] * V + [S['road']] * E; assert len(h) == INFO[n]['length']; return h
net = Net(INFO[6], SIZES['T'])
for p in net.parameters():
    if p.abs().max() == 0: torch.nn.init.normal_(p, std=0.2)
with torch.no_grad(): net.query.weight *= 6; net.query.bias *= 6
torch.save({'cfg': net.cfg, 'net': net.state_dict()}, D + '/wide.pt'); TURN = [f[0] for f in INFO[6]['schema']['table']].index('turns')


def write(name, n, rows, kind):  # kind: results | moves (the move with the smallest number) | own (the net's own shares)
    x = np.stack([rng.integers(0, h, rows) for h in high(n)], 1).astype(np.uint8); top = high(n)[TURN]; m = np.zeros(rows, META); m['game'] = 41000000 + np.arange(rows) // 4; m['won'] = (x[:, TURN] * 2 > top) ^ (rng.random(rows) < 0.1)
    if FAULT == 'won': m['won'] = rng.random(rows) < 0.5
    b = os.path.join(D, name); os.makedirs(os.path.dirname(b), exist_ok=True); i, q = np.zeros(0, '<u2'), np.zeros(0, np.uint8)
    if kind != 'results':
        m['flags'], m['n'] = 1, 6; i = np.stack([np.sort(rng.permutation(INFO[n]['moves'])[:6]) for _ in range(rows)])
        with torch.no_grad(): l = np.take_along_axis(net(torch.from_numpy(x))[0].numpy(), i, 1)
        if kind == 'own' and FAULT != 'keep': p = np.exp(l - l.max(1, keepdims=True)); p /= p.sum(1, keepdims=True)
        else: p = np.full(l.shape, 1e-6); p[np.arange(rows), rng.integers(0, 6, rows) if FAULT == 'moves' else 0] = 1
        q = np.clip(np.round(-16 * np.log(np.maximum(p, 1e-7))), 0, 255).astype(np.uint8)
    x.tofile(b + '.x'); m.tofile(b + '.m'); i.astype('<u2').tofile(b + '.i'); q.tofile(b + '.q'); json.dump(dict(info=INFO[n]), open(b + '.json', 'w'))


for n in (5, 6): write(f'hard/a{n}', n, 5000, 'results'); write(f'v42/a{n}', n, 5000, 'moves'); write(f'own/a{n}', n, 5000, 'own'); write(f'own/b{n}', n, 1000, 'results')
if FAULT == 'held': BT.held = lambda g: np.zeros(len(g), bool)
for n in (5, 6):
    a, b = BT.Set([D + '/v42'], n, 'moves', 'train'), BT.Set([D + '/v42'], n, 'moves', 'held'); assert not held(a.m['game']).any(), 'a held-out board is learned from'; assert len(a) + len(b) == 5000 and 100 < len(b) < 500
    row, col, p = a.labels(np.array([3, 0, 7])); assert abs(float(p.sum()) - 3) < 1e-4 and col[row == 0].tolist() == a.i[a.at[3]:a.at[4]].tolist()
R = {}
for name, moves in (('C', 'v42'), ('R', 'own')):
    subprocess.run([sys.executable, os.path.join(OWN, 'big-train.py'), '--init', D + '/wide.pt', '--moves', f'{D}/{moves}', '--results', D + '/hard', D + '/own', '--judge', D + '/hard', D + '/own', D + '/v42', '--total', '40000', '--batch', '128', '--lr', '0.006', '--minutes', '4', '--least', '1', '--out', f'{D}/{name}/net'], check=True, stdout=subprocess.DEVNULL); R[name] = json.load(open(f'{D}/{name}/net.json')); print(name, json.dumps({k: v for k, v in R[name]['judge'].items() if k[:4] in ('mean', 'move')}))
for name in R:
    for n in (5, 6):  # a constant gives 0.693, the best possible 0.325; "better than at the start" alone proves nothing, the made-up net starts far worse than a constant
        J = R[name]['judge']; l = [J[f'{k} {n}']['after'] for k in ('hard', 'own', 'v42')]; print(name, n, [round(x, 3) for x in l]); assert J[f'mean {n}'] < -0.15 and max(l) < 0.55, f'{name}, {n} players: who wins was not learned'
for n in (5, 6): c, r = R['C']['judge'][f'moves {n}'], R['R']['judge'][f'moves {n}']; assert c['after'] > c['before'] + 20, 'net C did not learn the moves'; assert r['before'] > 99 and r['after'] > 70, 'net R lost the starting moves'
shutil.rmtree(D); print('all good')
