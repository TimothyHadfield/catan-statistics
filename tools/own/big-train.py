# Training for tables of 5 and 6 (docs/big-seats-plan.md, step 1, P2). Starts from the widened 4-player network.
#   python tools/own/big-train.py --init wide.pt --moves DIR --results DIR [DIR...] --total 6e6 --minutes 220 --out out/net [--judge DIR...]
# Every step holds one size of table, two steps of 6 players and one of 5. Half of its rows are MOVES (flags 1: cross-entropy against the shares written
# down: v4.2's move for net C, the starting network's own shares for net R), half RESULTS (flags 0 or any row: did this seat win?). Real results teach the
# win output only. Loss = moves + KV x log-loss over the whole step. 1 of 25 blocks of 40 boards is held out, as in train.py; nothing of it is learned.
# At the end: log-loss of the win output and agreement with the moves, start against end, on the boards held out, by size and by set of games.
import argparse, glob, json, math, os, sys, time
import numpy as np
import torch
import torch.nn.functional as Fn
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from model import Net, export
from train import META, held, policy, say
KV = 0.5


def read(base, L):  # -> x, meta, labels' start in i/q, i, q; rows without a choice have none
    x = np.fromfile(base + '.x', np.uint8).reshape(-1, L); m = np.fromfile(base + '.m', META); i, q = np.fromfile(base + '.i', '<u2'), np.fromfile(base + '.q', np.uint8)
    n = np.where(m['flags'] & 1, m['n'], 0).astype(np.int64); assert len(x) == len(m) and n.sum() == len(i) == len(q), base; return x, m, n, i, q


class Set:  # all rows of some folders at one size: want(flags) chooses, part = 'train' or 'held'
    def __init__(self, dirs, seats, kind, part):
        X, M, N, I, Q = [], [], [], [], []
        for f in sorted(f for d in dirs for f in glob.glob(os.path.join(d, '**', '*.json'), recursive=True)):
            h = json.load(open(f));
            if 'info' not in h or h['info']['seats'] != seats: continue
            x, m, n, i, q = read(f[:-5], h['info']['length']); k = (held(m['game']) == (part == 'held')) & ((n > 0) if kind == 'moves' else (n == 0) if kind == 'results' else np.ones(len(m), bool)); lab = np.repeat(k, n)
            X.append(x[k]); M.append(m[k]); N.append(n[k]); I.append(i[lab]); Q.append(q[lab])
        self.x = np.concatenate(X) if X else np.zeros((0, 1), np.uint8); self.m = np.concatenate(M) if M else np.zeros(0, META); self.n = np.concatenate(N) if N else np.zeros(0, np.int64); self.i = np.concatenate(I) if I else np.zeros(0, '<u2'); self.q = np.concatenate(Q) if Q else np.zeros(0, np.uint8); self.at = np.concatenate([[0], np.cumsum(self.n)])

    def __len__(self): return len(self.x)

    def labels(self, idx):  # row, move, share of every allowed move of these rows
        n = self.n[idx]; row = np.repeat(np.arange(len(idx)), n); first = np.repeat(self.at[idx] - np.concatenate([[0], np.cumsum(n)[:-1]]), n); k = (np.arange(len(row)) + first).astype(np.int64)
        p = np.exp(self.q[k].astype(np.float32) / -16); p = p / np.bincount(row, p, len(idx)).astype(np.float32)[row]; return torch.from_numpy(row), torch.from_numpy(self.i[k].astype(np.int64)), torch.from_numpy(p.astype(np.float32))


def endless(n, size, rng):
    while True:
        o = rng.permutation(n)
        for a in range(0, n - size + 1, size): yield o[a:a + size]


def logloss(net, s):  # of every row
    out = []
    with torch.no_grad():
        for a in range(0, len(s), 1024): out.append(Fn.binary_cross_entropy_with_logits(net(torch.from_numpy(s.x[a:a + 1024]))[1].float(), torch.from_numpy(s.m['won'][a:a + 1024].astype(np.float32)), reduction='none').numpy())
    return np.concatenate(out)


def agree(net, s, limit=60000):  # % of the questions where its best allowed move is the one written down
    hit = n = 0
    with torch.no_grad():
        for a in range(0, min(len(s), limit), 1024):
            idx = np.arange(a, min(len(s), a + 1024)); row, col, p = s.labels(idx); lp = policy(net(torch.from_numpy(s.x[idx]))[0], row, col).numpy(); at = np.concatenate([[0], np.cumsum(s.n[idx])]); p = p.numpy()
            for j in range(len(idx)): u, w = at[j], at[j + 1]; hit += p[u:w][lp[u:w].argmax()] >= 0.999 * p[u:w].max(); n += 1
    return 100 * hit / max(1, n)


def by_game(d, game):  # mean and half a 95% interval, a game = one draw
    _, g = np.unique(game, return_inverse=True); m = d.mean(); s = np.bincount(g, d - m); return float(m), float(1.96 * math.sqrt((s ** 2).sum()) / len(d))


def main():
    ap = argparse.ArgumentParser(); A = ap.add_argument
    A('--init', required=True); A('--moves', nargs='+', required=True); A('--results', nargs='+', required=True); A('--judge', nargs='*', default=[]); A('--total', type=float, default=6e6); A('--minutes', type=float, default=220); A('--batch', type=int, default=512); A('--lr', type=float, default=5e-4); A('--wd', type=float, default=0.02); A('--seed', type=int, default=1); A('--out', default='out/net'); A('--bf16', type=int, default=-1); A('--least', type=int, default=1000)
    o = ap.parse_args(); torch.set_num_threads(int(os.environ.get('THREADS', os.cpu_count()))); torch.manual_seed(o.seed); rng = np.random.default_rng(o.seed); half = o.batch // 2
    M = {n: Set(o.moves, n, 'moves', 'train') for n in (5, 6)}; R = {n: Set(o.results, n, 'results', 'train') for n in (5, 6)}
    say(f"to learn from, 5 / 6 players: moves {len(M[5])} / {len(M[6])}, results {len(R[5])} / {len(R[6])}"); assert min(len(s) for s in (*M.values(), *R.values())) >= max(half, o.least), 'too few rows'
    info = json.loads(next(t for t in (open(f).read() for d in o.moves for f in glob.glob(os.path.join(d, '**', '*.json'), recursive=True)) if '"info"' in t))['info']
    ck = torch.load(o.init, weights_only=False); first, net, keep = (Net(info, ck['cfg']) for _ in range(3))
    for k in (first, net, keep): k.load_state_dict(ck['net'])
    first.eval(); keep.eval(); fast, slow = [p for k, p in net.named_parameters() if p.dim() > 1 and 'rel' not in k], [p for k, p in net.named_parameters() if not (p.dim() > 1 and 'rel' not in k)]
    opt = torch.optim.AdamW([{'params': fast, 'weight_decay': o.wd}, {'params': slow, 'weight_decay': 0.0}], o.lr, betas=(0.9, 0.98)); flags = open('/proc/cpuinfo').read() if os.path.exists('/proc/cpuinfo') else ''; bf = o.bf16 == 1 or (o.bf16 < 0 and 'avx512_bf16' in flags)
    steps = int(o.total // o.batch); warm = min(500, steps // 20 + 1); P, K = list(net.parameters()), list(keep.parameters()); fm = {n: endless(len(M[n]), half, rng) for n in (5, 6)}; fr = {n: endless(len(R[n]), o.batch - half, rng) for n in (5, 6)}; t0 = time.time(); acc, log = torch.zeros(2), []; step = 0
    while step < steps and time.time() - t0 < o.minutes * 60:
        n = 5 if step % 3 == 2 else 6; a, b = next(fm[n]), next(fr[n]); row, col, p = M[n].labels(a); x = torch.from_numpy(np.concatenate([M[n].x[a], R[n].x[b]])); won = torch.from_numpy(np.concatenate([M[n].m['won'][a], R[n].m['won'][b]]).astype(np.float32))
        done = max(step / steps, (time.time() - t0) / (o.minutes * 60)); lr = o.lr * (step / warm if step < warm else 0.02 + 0.98 * 0.5 * (1 + math.cos(math.pi * min(1, done))))  # the rate has come down when the time is up, too
        for g in opt.param_groups: g['lr'] = lr
        with torch.autocast('cpu', torch.bfloat16, enabled=bf): out, v = net(x)
        pl = -(p * policy(out[:half], row, col)).sum() / half; vl = Fn.binary_cross_entropy_with_logits(v.float(), won); l = pl + KV * vl
        opt.zero_grad(set_to_none=True); l.backward(); torch.nn.utils.clip_grad_norm_(P, 1.0); opt.step(); step += 1; assert math.isfinite(float(l.detach())), 'the loss is not a number'
        with torch.no_grad(): torch._foreach_lerp_(K, P, 1 - min(0.999, (step + 1) / (step + 10)))
        acc += torch.stack([pl, vl]).detach()
        if step % 200 == 0: u = (acc / 200).tolist(); acc.zero_(); log.append([step, round(u[0], 4), round(u[1], 4)]); print(f'step {step} of {steps}: moves {u[0]:.4f} win {u[1]:.4f} lr {lr:.1e} {step * o.batch / (time.time() - t0):.0f}/s', flush=True)
    sec = time.time() - t0; os.makedirs(os.path.dirname(o.out) or '.', exist_ok=True); torch.save({'cfg': ck['cfg'], 'net': keep.state_dict()}, o.out + '.pt'); export(keep, o.out + '.bin')
    res = dict(step=step, steps=steps, rows=step * o.batch, seconds=round(sec), log=log, judge={}); lines = ['| players | games of | held-out rows | log-loss before | after | after minus before, 95% by game |', '|---|---|---|---|---|---|']
    for n in (5, 6):
        d_all = []
        for d in o.judge or o.results:  # a folder = a set of games
            s = Set([d], n, 'all', 'held')
            if not len(s): continue
            u, w = logloss(first, s), logloss(keep, s); m, e = by_game(w - u, s.m['game']); d_all.append(m); res['judge'][f'{os.path.basename(d.rstrip("/"))} {n}'] = dict(rows=len(s), before=float(u.mean()), after=float(w.mean()), difference=m, margin=e); lines.append(f'| {n} | {os.path.basename(d.rstrip("/"))} | {len(s)} | {u.mean():.4f} | {w.mean():.4f} | {m:+.4f} ({m - e:+.4f} to {m + e:+.4f}) |')
        s = Set(o.moves, n, 'moves', 'held'); a0, a1 = (agree(k, s) for k in (first, keep)); res['judge'][f'mean {n}'] = float(np.mean(d_all)) if d_all else None; res['judge'][f'moves {n}'] = dict(before=a0, after=a1); lines.append(f'| {n} | **mean of the sets** | | | | **{np.mean(d_all) if d_all else float("nan"):+.4f}** |'); lines.append(f'| {n} | same move as written down, % | {min(len(s), 60000)} | {a0:.1f} | {a1:.1f} | {a1 - a0:+.1f} |')
    json.dump(res, open(o.out + '.json', 'w')); say(f'{step} of {steps} steps, {step * o.batch} rows in {sec / 60:.0f} minutes\n\n' + '\n'.join(lines))


if __name__ == '__main__': main()
