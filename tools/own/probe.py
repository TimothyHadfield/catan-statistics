# What does the finished net already know? (docs/own-aids-plan.md, 3a)   python tools/own/probe.py --net NET.pt --data DIR... [--rows 150000]
# The net is frozen. On held-out boards a small readout (ridge regression) goes from what is inside the net to every number of
# js/own/own-aids.js, and to the cards the others really hold (.t files). Fitted on 6 of 10 boards, its strength chosen on 1, scored on 3.
#   inside = seat numbers: that seat's token after the last layer + the net's joint layer; corner numbers: that corner's token + the joint layer
#   raw    = the same readout from the input itself: that seat's fields and the table's fields (corner: its byte and the tiles around it)
# Share explained (R2) 1 = known exactly, 0 = no better than always the average. 0.95 or more from the inside: the net has no need of it.
import argparse, json, os, sys
import numpy as np
import torch
import torch.nn.functional as Fn
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from model import Net, adapt
from train import META, files, read


def inside(net, x):  # what forward() has just before its answers: tokens and joint layer
    got = {}; h = [net.out_norm.register_forward_hook(lambda m, i, o: got.__setitem__('t', o)), net.trunk2.register_forward_hook(lambda m, i, o: got.__setitem__('z', i[0] + Fn.relu(o)))]
    with torch.no_grad(): net(x)
    for k in h: k.remove()
    return got['t'], got['z']


class Ridge:  # sums over batches, so nothing has to be kept
    def __init__(self, d, k): self.xx = [torch.zeros(d + 1, d + 1, dtype=torch.float64) for _ in range(3)]; self.xy = [torch.zeros(d + 1, k, dtype=torch.float64) for _ in range(3)]; self.yy = [torch.zeros(k, dtype=torch.float64) for _ in range(3)]; self.sy = [torch.zeros(k, dtype=torch.float64) for _ in range(3)]; self.n = [0] * 3

    def add(self, part, x, y):
        x = torch.cat([x, torch.ones(len(x), 1)], 1)
        for p in range(3):
            k = part == p
            if k.any(): a, b = x[k].double(), y[k].double(); self.xx[p] += a.t() @ a; self.xy[p] += a.t() @ b; self.yy[p] += (b * b).sum(0); self.sy[p] += b.sum(0); self.n[p] += len(a)

    def score(self):  # R2 on the last part, by number
        d = len(self.xx[0]); best = None
        def r2(w, p): return 1 - (self.yy[p] - 2 * (w * self.xy[p]).sum(0) + (w * (self.xx[p] @ w)).sum(0)) / (self.yy[p] - self.sy[p] ** 2 / self.n[p]).clamp(min=1e-9)
        W, S = [], []
        for lam in (1e-6, 1e-5, 1e-4, 1e-3, 1e-2):
            r = torch.eye(d, dtype=torch.float64) * self.xx[0].diagonal().mean() * lam; r[-1, -1] = 0; w = torch.linalg.solve(self.xx[0] + r + 1e-9 * torch.eye(d, dtype=torch.float64), self.xy[0]); W.append(w); S.append(r2(w, 1))
        S = torch.stack(S); at = S.argmax(0); w = torch.stack([W[int(j)][:, k] for k, j in enumerate(at)], 1); return r2(w, 2)


def main():
    ap = argparse.ArgumentParser(); A = ap.add_argument; A('--net'); A('--data', nargs='+'); A('--rows', type=int, default=150000); A('--out', default='out/probe.json'); o = ap.parse_args()
    fs = files(o.data); head = json.load(open(fs[0] + '.json')); info = head['info']; S = info['schema']; F = head['aids']['fields']; groups = [g for g in head['aids']['on'] if g != 'race']; names = [(g, f[0]) for g in groups for f in F[g]]; nA = len(names)
    ck = torch.load(o.net, weights_only=False); net = Net(info, ck['cfg']); net.load_state_dict(adapt(net, ck['net'])); net.eval(); nT, nS, nV, nH, nE, n = len(S['table']), len(S['seat']), net.nV, net.nH, net.nE, 4
    R = {}; per = max(1000, o.rows // len(fs)); d, w = ck['cfg']['d'], ck['cfg']['w']; done = 0; truth = ['true points', 'true knights', 'true: holds a point', 'true: holds a knight']; adj = net.vh / net.vh.sum(1, keepdim=True).clamp(min=1)
    for f in fs:
        g = json.load(open(f + '.json'))['info']; m = np.fromfile(f + '.m', META); keep = np.flatnonzero((m['game'] // 40) % 25 == 0); keep = keep[m['phase'][keep] > 3]  # after the opening
        if not len(keep): continue
        keep = keep[np.linspace(0, len(keep) - 1, min(per, len(keep))).astype(int)]; x = torch.from_numpy(np.fromfile(f + '.x', np.uint8).reshape(-1, g['length'])[keep]); z = torch.from_numpy(np.fromfile(f + '.z', np.uint8).reshape(len(m), -1)[keep]); t = torch.from_numpy(np.fromfile(f + '.t', np.uint8).reshape(-1, 6)[keep]).float()
        r = (m['game'][keep].astype(np.int64) * 2654435761 % 2 ** 32) / 2 ** 32; part = torch.from_numpy(np.where(r < .6, 0, np.where(r < .7, 1, 2)))
        for a in range(0, len(keep), 512):
            X, Z, T, P = x[a:a + 512], z[a:a + 512], t[a:a + 512], part[a:a + 512]; B = len(X); done += B; tok, j = inside(net, X); L = X.long(); table = net.table.tab[L[:, :nT] + net.off_t].sum(1)
            for k in range(n):  # me apart: the others are hidden from it, my own cards aren't
                who = 'me' if k == 0 else 'others'; s = L[:, nT + k * nS:nT + (k + 1) * nS]; raw = torch.cat([net.seat.tab[s + net.off_s].sum(1), table], 1); ins = torch.cat([tok[:, nV + nH + k], j], 1); y = Z[:, k * nA:(k + 1) * nA].float()
                if k: y = torch.cat([y, T[:, 2 * k - 2:2 * k], (T[:, 2 * k - 2:2 * k] > 0).float()], 1)
                for name, v in ((who + ' inside', ins), (who + ' raw', raw)): R.setdefault(name, Ridge(v.shape[1], y.shape[1])).add(P, v, y)
                if k:  # how well the aid itself tells the true cards: the same ruler
                    R.setdefault('others aid', Ridge(nA, 4)).add(P, y[:, :nA], y[:, nA:])
            if 'race' in head['aids']['on']:  # corners a town may go on and I can reach: my rolls, and who is first
                c = Z[:, n * nA:]; tiles = L[:, nT + n * nS + 1:nT + n * nS + 1 + nH]; corner = L[:, nT + n * nS + 1 + nH:nT + n * nS + 1 + nH + nV]; tt = adj @ net.tile.tab[tiles]; q = c > 0; b, v = q.nonzero(as_tuple=True); y = torch.stack([(c[b, v].float() - 1).div(7).floor(), (c[b, v].float() - 1) % 7], 1); y[:, 1] = y[:, 1].clamp(max=5)
                for name, u in (('corner inside', torch.cat([tok[b, v], j[b]], 1)), ('corner raw', torch.cat([net.corner.tab[corner[b, v]], tt[b, v], table[b], net.seat.tab[L[b, nT:nT + nS] + net.off_s].sum(1)], 1))): R.setdefault(name, Ridge(u.shape[1], 2)).add(P[b], u, y)
        if done >= o.rows: break
    out = {k: v.score().tolist() for k, v in R.items()}; rows = []; lab = [f'{g}: {a}' for g, a in names]
    for i, a in enumerate(lab): rows.append((a, out['me inside'][i], out['me raw'][i], out['others inside'][i], out['others raw'][i], None))
    for i, a in enumerate(truth): rows.append((a, None, None, out['others inside'][nA + i], out['others raw'][nA + i], out['others aid'][i]))
    if 'corner inside' in out:
        for i, a in enumerate(('race: my rolls to the corner', 'race: who is first')): rows.append((a, out['corner inside'][i], out['corner raw'][i], None, None, None))
    f = lambda v: '' if v is None else f'{v:.3f}'; s = f'{done} questions of held-out boards; share of each number explained\n\n| number | mine: inside the net | from the raw input | others: inside the net | from the raw input | from all our aids |\n|---|---|---|---|---|---|\n' + ''.join('| ' + ' | '.join([r[0]] + [f(v) for v in r[1:]]) + ' |\n' for r in rows)
    print(s); os.makedirs(os.path.dirname(o.out) or '.', exist_ok=True); json.dump(dict(rows=rows, done=done), open(o.out, 'w'))
    if os.environ.get('GITHUB_STEP_SUMMARY'): open(os.environ['GITHUB_STEP_SUMMARY'], 'a').write(s + '\n')


if __name__ == '__main__': main()
