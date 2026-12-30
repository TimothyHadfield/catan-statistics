# Learning from the look-ahead's comments (tools/own/train.py --new, tools/own/keep.py), with a tiny net and made-up rows.
#   python tests/own-train.py         FAULT=mask (the old rows teach their move everywhere), FAULT=file (a byte cut off) must fail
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
# keep.py: whole files pass, a cut one doesn't
json.dump(info, open(D + '/info.json', 'w'))
if FAULT == 'file': open(D + '/old/w0.q', 'r+b').truncate(100)
check = lambda: subprocess.run([sys.executable, os.path.join(OWN, 'keep.py'), D + '/old', '--info', D + '/info.json', '--least', '6000'], capture_output=True, text=True)
k = check(); assert k.returncode == 0, k.stdout; open(D + '/old/w0.i', 'r+b').truncate(100); assert check().returncode == 1; shutil.rmtree(D); print('all good')
