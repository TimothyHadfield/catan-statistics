# Two or more nets that learned the same way but for their input, compared on the same held-out questions (docs/own-aids-plan.md, 3b).
#   python tools/own/twins.py --base A-pairs.npz [A2-pairs.npz] --other B-pairs.npz [B2-pairs.npz] [--name next,win,dev]
# Each file is one net's answer to every question, from train.py --pairs 1. The k-th base goes with the k-th other (same random numbers).
# Gain = log-loss of the real winner, base minus other, averaged over questions; 95% interval from drawing whole boards again, 2,000 times.
import argparse, os
import numpy as np


def loss(d): p = np.clip(d['p'].astype(float), 1e-6, 1 - 1e-6); w = d['won']; return -np.where(w == 1, np.log(p), np.log(1 - p))


def by_board(game, x):  # sums and counts a board
    _, at = np.unique(game, return_inverse=True); return np.bincount(at, x), np.bincount(at)


def interval(s, n, seed=1):
    r = np.random.default_rng(seed); k = r.integers(0, len(s), (2000, len(s))); m = s[k].sum(1) / n[k].sum(1); return s.sum() / n.sum(), np.quantile(m, .025), np.quantile(m, .975)


def compare(a, b):
    A, B = np.load(a), np.load(b); assert all((A[k] == B[k]).all() for k in ('game', 'seat', 'won')), 'other questions'
    s, n = by_board(A['game'], loss(A) - loss(B)); t, _ = by_board(A['game'], 100.0 * (B['same'].astype(float) - A['same'].astype(float))); return dict(boards=len(s), questions=len(A['p']), base=loss(A).mean(), other=loss(B).mean(), gain=interval(s, n), same=interval(t, n)), (s, n)


if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('--base', nargs='+'); ap.add_argument('--other', nargs='+'); ap.add_argument('--name', default='with aids'); o = ap.parse_args(); all_ = []
    out = f'| {o.name} | boards | log-loss without | with | gain (95%) | same move as Good Settler, points (95%) |\n|---|---|---|---|---|---|\n'; f = lambda v, d: f'{v[0]:+.{d}f} ({v[1]:+.{d}f} to {v[2]:+.{d}f})'
    for k, (a, b) in enumerate(zip(o.base, o.other)): r, sn = compare(a, b); all_.append(sn); out += f"| pair {k + 1} | {r['boards']} | {r['base']:.4f} | {r['other']:.4f} | {f(r['gain'], 4)} | {f(r['same'], 2)} |\n"
    if len(all_) > 1: out += f"| both | {len(all_[0][0])} | | | {f(interval(sum(s for s, _ in all_), sum(n for _, n in all_)), 4)} | |\n"
    print(out)
    if os.environ.get('GITHUB_STEP_SUMMARY'): open(os.environ['GITHUB_STEP_SUMMARY'], 'a').write(out + '\n')
