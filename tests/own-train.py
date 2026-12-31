# Learning from the look-ahead's comments (tools/own/train.py --new, tools/own/keep.py), with a tiny net and made-up rows.
#   python tests/own-train.py         FAULT=mask (the old rows teach their move everywhere), FAULT=file (a byte cut off), FAULT=values (scores with the wrong sign),
#   FAULT=scores (wrong sign in the training's scores only, so the loss's own check passes and the training's must catch it), FAULT=mirror (moves not changed with the table) must fail
import json, os, shutil, subprocess, sys, tempfile
import numpy as np
import torch
HERE = os.path.dirname(os.path.abspath(__file__)); OWN = os.path.join(HERE, '..', 'tools', 'own'); sys.path.insert(0, OWN)
import train as T
from model import SIZES, Net
FAULT = os.environ.get('FAULT', ''); D = tempfile.mkdtemp(); info = json.loads(subprocess.run(['node', os.path.join(OWN, 'data.js'), '--info'], capture_output=True, text=True, check=True).stdout); rng = np.random.default_rng(4); torch.manual_seed(3)
F = info['schema']; high = [f[1] for f in F['table']] + [f[1] for f in F['seat']] * 4 + [19] + [78] * 19 + [250] * 54 + [35] * 72; assert len(high) == info['length']; net = Net(info, SIZES['T'])
for p in net.parameters():
    if p.abs().max() == 0: torch.nn.init.normal_(p, std=0.2)
with torch.no_grad(): net.query.weight *= 12; net.query.bias *= 12  # surer of itself: some rows have a move with 90%
torch.save({'cfg': net.cfg, 'net': net.state_dict()}, D + '/first.pt')


def shares(x, moves):  # the starting net's shares over these moves
    with torch.no_grad(): l = net(torch.from_numpy(x))[0].numpy()
    l = l[np.arange(len(x))[:, None], moves]; e = np.exp(l - l.max(1, keepdims=True)) + 1e-7; return e / e.sum(1, keepdims=True)


def write(name, n, first, kind):  # n rows of 6 moves; kind(x, own shares) -> shares, flags
    x = np.stack([rng.integers(0, h, n) for h in high], 1).astype(np.uint8); moves = np.stack([np.sort(rng.permutation(286)[:6]) for _ in range(n)]); p, flags = kind(x, shares(x, moves)); m = np.zeros(n, T.META)
    m['game'], m['n'], m['flags'], m['won'], m['phase'] = first + np.arange(n) // 8, 6, flags | 1, rng.random(n) < 0.25, 8; b = os.path.join(D, name); os.makedirs(os.path.dirname(b), exist_ok=True)
    x.tofile(b + '.x'); m.tofile(b + '.m'); moves.astype('<u2').tofile(b + '.i'); np.clip(np.round(-16 * np.log(p)), 0, 255).astype(np.uint8).tofile(b + '.q'); json.dump(dict(label=True, arm='look', questions=n, choices=n, info=info), open(b + '.json', 'w')); return x, moves, p, m


def comments(x, p):  # half of the rows: looks that all choose the net's second move; the others: one move has 95%
    n = len(x); o = np.argsort(-p, 1); q = np.full_like(p, 0.01); look = np.arange(n) % 2 == 0; k = np.where(look, o[:, 1], o[:, 0]); q[np.arange(n), k] = 0.95; return q, np.where(look, 16 | 32, 0)
def teacher(x, p): o = np.argsort(-p, 1); q = np.full_like(p, 0.01); q[np.arange(len(x)), o[:, 0]] = 0.95; return q, np.zeros(len(x), int)


write('new/l0', 3000, 20000040, comments); ox, omoves, op, om = write('old/w0', 6000, 5000000, teacher)  # boards 5,000,000 to 39 are held out
# the mask: on rows where the starting net isn't sure, the old rows give no weight to the move; where it is, they do
new, old = T.Rows([T.read(D + '/new/l0', info['length'], 'train')]), T.Rows([T.read(D + '/old/w0', info['length'], 'train')]); g = np.random.default_rng(1); real = T.clear
if FAULT == 'mask': T.clear = lambda p, row, n: torch.ones(n, dtype=torch.bool)
feed = T.mixed(new, T.endless(old, g, 60), net, g, 100, [0.3, 0.1, 0.6]); sure = 0
for _ in range(20):
    (x, row, col, p, won), W, count = next(feed); assert len(x) == 100 and (W[:30] == 1).all() and int(row.max()) == 99; own = T.policy(net(x)[0], row, col).exp(); want = real(own, row, 100).float()
    assert torch.equal(W[40:], want[40:]), 'an old row teaches its move where the look-ahead would look'; sure += int(want[40:].sum())
    s = torch.zeros(100).index_add(0, row, p); assert (s - 1).abs().max() < 1e-4
assert 60 < sure < 1140, f'both kinds of old rows must come up: {sure} of 1200'
assert real(torch.tensor([0.95, 0.03, 0.02, 0.6, 0.4, 0.97, 0.01, 0.02, 0.985, 0.015]), torch.tensor([0, 0, 0, 1, 1, 2, 2, 2, 3, 3]), 4).tolist() == [True, False, True, True]
assert real(torch.tensor([0.88] + [0.012] * 10), torch.zeros(11, dtype=torch.int64), 1).tolist() == [True]; T.clear = real  # one move with 2% or more
# a short training: the new move is learned where the look-ahead chose it, on boards held out as well; the questions to stay keep their move
write('new/l1', 3000, 20001000, comments)
subprocess.run([sys.executable, os.path.join(OWN, 'train.py'), '--data', D + '/old', '--new', D + '/new', '--init', D + '/first.pt', '--size', 'T', '--total', '60000', '--batch', '256', '--lr', '0.01', '--minutes', '3', '--out', D + '/out/net'], check=True, stdout=subprocess.DEVNULL)
r = json.load(open(D + '/out/net.json')); a, b = r['judge']['before, boards learned from'], r['judge']['after, boards learned from']; print(json.dumps(r['judge'])); print(r['taught'])
assert a['changed']['same'] < 5 and b['changed']['same'] > a['changed']['same'] + 20, 'the new moves were not learned'; assert r['judge']['after, boards held out']['changed']['n'] > 50
# --values, the loss by itself: free answers for one question seen in two noisy scores settle on old share x e^(average score / T), nothing else
class Free(torch.nn.Module):
    def __init__(self): super().__init__(); self.l = torch.nn.Parameter(torch.zeros(1, 286))
    def forward(self, x): return self.l.expand(len(x), -1), torch.zeros(len(x))
free = Free(); opt = torch.optim.Adam(free.parameters(), 0.05); p0 = torch.tensor([0.5, 0.3, 0.2]); v2 = torch.tensor([0, 0.06, -0.05, 0, -0.02, 0.01]) * (-1 if FAULT == 'values' else 1)
two = (torch.zeros(2, 3), torch.tensor([0, 0, 0, 1, 1, 1]), torch.tensor([4, 9, 250, 4, 9, 250]), p0.repeat(2), torch.zeros(2), v2)
for _ in range(1500): opt.zero_grad(); T.loss_mix(free, two, torch.ones(2), looks=2)[1].backward(); opt.step()
want = p0 * torch.exp(torch.tensor([0, 0.02, -0.02]) / 0.01); want /= want.sum(); got = torch.softmax(free.l[0, [4, 9, 250]], 0).detach(); assert (got - want).abs().max() < 0.01, (got, want)
# --values in a training: every look has scores for the net's first two moves; moves from number 207 on are truly 0.04 better than places, with noise twice as big
def values(x, p): return p, np.where(np.arange(len(x)) % 2 == 0, 16, 0)
def scores(name, x, p, moves_):  # the .v file beside it
    o = np.argsort(-p, 1); v = np.zeros(p.shape); k = np.arange(len(x)); late = lambda j: moves_[k, o[:, j]] >= 207; v[k, o[:, 1]] = 0.04 * (late(1).astype(float) - late(0)) + rng.normal(0, 0.08, len(x)); v[k % 2 == 1] = 0; np.round(1e4 * v * (-1 if FAULT in ('values', 'scores') else 1)).astype('<i2').tofile(os.path.join(D, name + '.v')); return o
for name, first in (('val/l0', 20000040), ('val/l1', 20001000)): vx, vm, vp, _ = write(name, 6000, first, values); order = scores(name, vx, vp, vm)
subprocess.run(['node', os.path.join(OWN, 'mirror.js'), '--out', D + '/mirrors.json'], check=True)
subprocess.run([sys.executable, os.path.join(OWN, 'train.py'), '--data', D + '/old', '--new', D + '/val', '--init', D + '/first.pt', '--size', 'T', '--total', '120000', '--batch', '256', '--lr', '0.01', '--minutes', '3', '--values', '1', '--out', D + '/out/val'], check=True, stdout=subprocess.DEVNULL)
after = Net(info, SIZES['T']); after.load_state_dict(torch.load(D + '/out/val.pt', weights_only=False)['net']); k = np.arange(len(vx))
with torch.no_grad(): l = after(torch.from_numpy(vx))[0].numpy()[k[:, None], vm]
up = l[k, order[:, 1]] > l[k, order[:, 0]]; first, second = vm[k, order[:, 0]] >= 207, vm[k, order[:, 1]] >= 207; look = k % 2 == 0; a, b = up[look & second & ~first].mean(), up[look & first & ~second].mean(); print('values: second move picked where better, where worse', round(float(a), 2), round(float(b), 2)); assert a > b + 0.4 and a > 0.6, 'the scores were not learned'
# --mirrors: versions drawn evenly, twice the same version is nothing, moves change with the table; --open: the asked share of openings
M = T.Mirrors(D + '/mirrors.json'); r = T.Rows([T.read(D + '/val/l0', info['length'], 'train')]); b = r.batch(np.arange(400)); fix = lambda k: type('R', (), {'integers': lambda s, lo, hi, n: np.full(n, k)})()
for k in range(4):
    c = M(b, fix(k)); d = M(c, fix(k)); assert torch.equal(d[0], b[0]) and torch.equal(d[2], b[2]) and torch.equal(c[1], b[1]) and torch.equal(c[5], b[5]); assert k == 0 or not torch.equal(c[0], b[0])
    if FAULT == 'mirror': c = (c[0], c[1], b[2], *c[3:])
    hand = b[0].clone(); swap = k & 1; assert torch.equal(c[0][:, 0], b[0][:, 1 if swap else 0]); w = b[2] == 60 + 2 * 54 + 72 + 19 + 8; assert (c[2][w] == (61 if swap else 60) + 2 * 54 + 72 + 19 + 8).all() and w.any()
m = M(b, np.random.default_rng(0)); kinds_ = [float((m[0] == M(b, fix(k))[0]).all(1).float().mean()) for k in range(4)]; assert all(0.18 < q < 0.32 for q in kinds_), kinds_
r.m['phase'][:300] = 0; feed = T.mixed(r, T.endless(old, g, 60), net, g, 100, [0.3, 0.1, 0.6], M, 0.5); (x, row, col, p, won, v), W, count = next(feed); assert len(x) == 100 and len(v) == len(p) and float(v[row >= 40].abs().sum()) == 0 and float(v[row < 30].abs().sum()) > 0
rows_ = [T.endless(r, g, 15, np.flatnonzero(((r.m['flags'] & 16) > 0) & (r.m['phase'] < 4)))]; assert (next(feed)[0][0][:15].shape[0]) == 15
# keep.py: whole files pass, a cut one doesn't
json.dump(info, open(D + '/info.json', 'w'))
if FAULT == 'file': open(D + '/old/w0.q', 'r+b').truncate(100)
check = lambda: subprocess.run([sys.executable, os.path.join(OWN, 'keep.py'), D + '/old', '--info', D + '/info.json', '--least', '6000'], capture_output=True, text=True)
k = check(); assert k.returncode == 0, k.stdout; open(D + '/old/w0.i', 'r+b').truncate(100); assert check().returncode == 1; shutil.rmtree(D); print('all good')
