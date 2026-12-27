# Train the Expert value net (docs/expert-computer-plan.md, phase 2) on tools/net-data.js records.
#   python tools/net-train.py DATA_DIR_OR_FILES... [--derived 1|0] [--epochs 8] [--out out/net-d1] [--threads 4]
# Same maths as js/expert-net.js forward(): per player, first layer = board one-hots (shared) + ownership one-hots
# from that player's side + its numbers (raw, and with --derived 1 the site's derived numbers) -> 128 -> 64 = h;
# score from [h, mean of the others' h] -> 64 -> 1; softmax over the table's players; loss = log-loss on the winner.
# Held out: every game whose id % 10 == 0 (whole games, never split). Writes:
#   <out>.json         metrics: held-out log-loss (all / setup-end / mid-game / 3p / 4p) for the net, js/winodds.js,
#                      a fitted softmax over Hard's evalX, and the uniform guess; train time; sizes
#   <out>-w.js         weights for the page (float16 in base64; CatanExpertNetW)
#   <out>-check.json   20 held-out records (raw bytes, base64) + this net's chances, for tests/expert-net.test.js
import argparse, base64, glob, json, math, os, sys, time
import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as Fn
import subprocess

def sizes(nt=19, nv=54, ne=72, seats=4):  # tiles, corners, edges, seats (base board unless the data says otherwise) -> first-layer columns
    global NT, NV, NE, SEATS, C_TRES, C_TNUM, C_ROB, C_PORT, NSHARED, O_V, O_E, NOWN
    NT, NV, NE, SEATS = nt, nv, ne, seats
    C_TRES, C_TNUM = 0, NT * 6
    C_ROB = C_TNUM + NT * 13
    C_PORT = C_ROB + NT
    NSHARED = C_PORT + NV * 6
    O_V, O_E = 0, NV * 4
    NOWN = O_E + NE * 2


sizes()


def load(paths, fresh=0, oldfrac=1.0):  # oldfrac: share kept of the data whose seed is below fresh
    files = []
    for p in paths:
        files += sorted(glob.glob(os.path.join(p, '**', '*.bin'), recursive=True)) if os.path.isdir(p) else [p]
    if json.load(open(files[0][:-4] + '.json')).get('seats', 4) != 4: return load_big(files, fresh, oldfrac)
    metas, arrs = [], []
    for f in files:
        m = json.load(open(f[:-4] + '.json'))
        a = np.fromfile(f, dtype=np.uint8)
        if a.size == 0:
            continue
        a = a.reshape(-1, m['recBytes'])
        if m.get('version', 1) < 2:  # version 1: no search value q -> 4 float16 NaN (bytes 00 7e) at the end
            pad = np.tile(np.array([0, 0x7e], dtype=np.uint8), (a.shape[0], 4))
            a = np.concatenate([a, pad], axis=1)
            m = dict(m, recBytes=m['recBytes'] + 8, version=2)
        if oldfrac < 1 and m['seed'] < fresh:
            a = a[np.random.rand(a.shape[0]) < oldfrac]
        m = dict(m, kept_rows=int(a.shape[0]))
        arrs.append(a); metas.append(m)
    m0 = metas[0]
    for m in metas:
        assert m['recBytes'] == m0['recBytes'] and m['nf'] == m0['nf'], 'mixed data layouts'
    return np.concatenate(arrs), m0, metas


def load_big(files, fresh, oldfrac):  # 5-6 player records are 2 KB each: read into one array, never two copies in memory
    m0 = json.load(open(files[0][:-4] + '.json')); size = m0['recBytes']
    R = np.empty((sum(os.path.getsize(f) for f in files) // size, size), dtype=np.uint8); k, metas = 0, []
    for f in files:
        m = json.load(open(f[:-4] + '.json'))
        a = np.fromfile(f, dtype=np.uint8)
        if a.size == 0: continue
        assert all(m.get(x) == m0[x] for x in ('recBytes', 'nf', 'nt', 'nv', 'ne', 'seats')), 'mixed data layouts'
        a = a.reshape(-1, size)
        if oldfrac < 1 and m['seed'] < fresh: a = a[np.random.rand(a.shape[0]) < oldfrac]
        R[k:k + len(a)] = a; k += len(a); metas.append(dict(m, kept_rows=int(len(a))))
    return R[:k], m0, metas


class Data:
    def __init__(self, R, meta):
        nf, ng, H = meta['nf'], meta['ng'], meta['head']
        S = SEATS
        self.meta = meta
        self.n = R[:, 0].astype(np.int64)
        self.win = R[:, 1].astype(np.int64)
        self.stage = R[:, 2].astype(np.int64)
        self.gid = R[:, 4:8].copy().view('<u4')[:, 0].astype(np.int64)
        self.kind = R[:, 10].astype(np.int64)
        p = H
        self.tRes = R[:, p:p + NT]; p += NT
        self.tNum = R[:, p:p + NT]; p += NT
        self.rob = R[:, p]; p += 1
        self.port = R[:, p:p + NV]; p += NV
        self.vRel = R[:, p:p + NV]; p += NV
        self.vLvl = R[:, p:p + NV]; p += NV
        self.eRel = R[:, p:p + NE]; p += NE
        if S == 4: fl = R[:, meta['floatOffset']:].copy().view('<f2')
        else: fl = np.lib.stride_tricks.as_strided(R[:, meta['floatOffset']:meta['floatOffset'] + 2].view('<f2'), (R.shape[0], (R.shape[1] - meta['floatOffset']) // 2), (R.shape[1], 2))  # the same bytes, no copy
        goal = R[:, 11].astype(np.float32); goal[goal == 0] = 10  # points to win (header byte 11, 0 = 10)
        self.goal = goal.astype(np.int64)
        self.G = np.concatenate([fl[:, :ng].astype(np.float32), ((goal - 10) / 5)[:, None]], axis=1)
        self.F = fl[:, ng:ng + S * nf].reshape(-1, S, nf) if S == 4 else np.lib.stride_tricks.as_strided(fl[:, ng:], (R.shape[0], S, nf), (R.shape[1], 2 * nf, 2))
        self.wo = fl[:, ng + S * nf:ng + S * nf + S].astype(np.float64)
        self.q = fl[:, ng + S * nf + S:ng + S * nf + 2 * S].astype(np.float32)  # search value (NaN = none)
        self.hasq = ~np.isnan(self.q[:, 0])
        self.N = R.shape[0]


SYM = None  # the board's 12 symmetries (tools/net-sym.js): index maps for tiles, corners, edges


def sym():
    global SYM
    if SYM is None:
        js = subprocess.check_output(['node', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'net-sym.js'), str(NT)])
        m = json.loads(js)
        SYM = {k: np.array(m[k], dtype=np.int64) for k in ('hex', 'v', 'e')}
    return SYM


def permute(a, maps, s):  # a (B, K): value at index i moves to index maps[s][i]
    out = np.empty_like(a)
    np.put_along_axis(out, maps[s], a, axis=1)
    return out


FLAT = True  # --flat 0: no one-hots of tiles, corners and edges at all, only the numbers


def batch(D, idx, nfu, aug=False, qmix=0.0):
    """tensors for records idx: shared one-hot (B, NSHARED), own one-hot (B, SEATS, NOWN), F (B,SEATS,nfu), G, mask, y.
    aug: each record turned/mirrored by a random one of the board's symmetries (the numbers don't change)"""
    B = len(idx)
    sh, own = onehots(D, idx, aug) if FLAT else (None, None)
    F = torch.from_numpy(D.F[idx][:, :, :nfu].astype(np.float32))
    G = torch.from_numpy(D.G[idx].astype(np.float32))
    n = torch.from_numpy(D.n[idx])
    mask = torch.arange(SEATS).unsqueeze(0) < n.unsqueeze(1)
    y = torch.from_numpy(D.win[idx])
    if qmix > 0:  # soft target: (1 - qmix) x the winner + qmix x the search's value where there is one
        t = Fn.one_hot(y, SEATS).float()
        hq = torch.from_numpy(D.hasq[idx]); q = torch.from_numpy(np.nan_to_num(D.q[idx], nan=0.0))
        q = q * mask.float(); q = q / q.sum(1, keepdim=True).clamp_min(1e-6)
        t = torch.where(hq.unsqueeze(1), (1 - qmix) * t + qmix * q, t)
        return sh, own, F, G, mask, t
    return sh, own, F, G, mask, y


def onehots(D, idx, aug):
    B = len(idx)
    tR, tN, rb, pt, vR, vL, eR = D.tRes[idx], D.tNum[idx], D.rob[idx], D.port[idx], D.vRel[idx], D.vLvl[idx], D.eRel[idx]
    if aug:
        S = sym(); s = np.random.randint(0, len(S['hex']), size=B)
        tR, tN = permute(tR, S['hex'], s), permute(tN, S['hex'], s)
        rb = S['hex'][s, rb.astype(np.int64)]
        pt, vR, vL = permute(pt, S['v'], s), permute(vR, S['v'], s), permute(vL, S['v'], s)
        eR = permute(eR, S['e'], s)
    tRes = torch.from_numpy(tR.astype(np.int64)); tNum = torch.from_numpy(tN.astype(np.int64))
    rob = torch.from_numpy(np.asarray(rb).astype(np.int64)); port = torch.from_numpy(pt.astype(np.int64))
    h = torch.arange(NT)
    sh = torch.zeros(B, NSHARED + 1)
    sh.scatter_(1, C_TRES + h * 6 + tRes, 1.0)
    sh.scatter_(1, C_TNUM + h * 13 + tNum, 1.0)
    sh.scatter_(1, (C_ROB + rob).unsqueeze(1), 1.0)
    v = torch.arange(NV)
    pc = torch.where(port > 0, C_PORT + v * 6 + port - 1, torch.full_like(port, NSHARED))
    sh.scatter_(1, pc, 1.0)
    sh = sh[:, :NSHARED]
    vRel = torch.from_numpy(vR.astype(np.int64)); vLvl = torch.from_numpy(vL.astype(np.int64))
    eRel = torch.from_numpy(eR.astype(np.int64))
    e = torch.arange(NE)
    own = torch.zeros(B, SEATS, NOWN + 1)
    for k in range(SEATS):
        vc = torch.where(vRel == 255, torch.full_like(vRel, NOWN), O_V + v * 4 + torch.where(vRel == k, 0, 2) + vLvl - 1)
        ec = torch.where(eRel == 255, torch.full_like(eRel, NOWN), O_E + e * 2 + torch.where(eRel == k, 0, 1))
        own[:, k].scatter_(1, vc, 1.0); own[:, k].scatter_(1, ec, 1.0)
    return sh, own[:, :, :NOWN]


class Net(nn.Module):
    def __init__(self, nf, ng, h1=128, h2=64, h3=64, drop=0.0):
        super().__init__()
        self.drop = nn.Dropout(drop)
        self.h1, self.h2, self.h3, self.nf = h1, h2, h3, nf
        s = 0.05
        if FLAT:
            self.ws = nn.Parameter(torch.randn(NSHARED, h1) * s)
            self.wo = nn.Parameter(torch.randn(NOWN, h1) * s)
        self.wf = nn.Parameter(torch.randn(nf, h1) * s)
        self.wg = nn.Parameter(torch.randn(ng, h1) * s)
        self.b1 = nn.Parameter(torch.zeros(h1))
        self.l2 = nn.Linear(h1, h2)
        self.l3 = nn.Linear(2 * h2, h3)
        self.l4 = nn.Linear(h3, 1)

    def forward(self, sh, own, F, G, mask):
        if FLAT:
            S = sh @ self.ws + G @ self.wg + self.b1                   # (B, h1)
            x = S.unsqueeze(1) + own @ self.wo + F @ self.wf
        else: x = (G @ self.wg + self.b1).unsqueeze(1) + F @ self.wf
        a = self.drop(torch.relu(x))                                   # (B, 4, h1); dropout only while training
        h = torch.relu(self.l2(a))                                     # (B, 4, h2)
        m = mask.unsqueeze(2).float()
        n = mask.sum(1).float().view(-1, 1, 1)
        c = ((h * m).sum(1, keepdim=True) - h) / (n - 1)
        z = torch.relu(self.l3(torch.cat([h, c], 2)))
        s = self.l4(z).squeeze(2)
        return s.masked_fill(~mask, -1e9)                              # logits; softmax over the table


def load_init(net, f):  # weights from a page file; a table input the file doesn't know yet starts at 0
    s = open(f, encoding='utf8').read(); i = s.index('const W = ') + 10
    t = json.JSONDecoder().raw_decode(s[i:])[0]['t']
    P = {'wf': net.wf, 'wg': net.wg, 'b1': net.b1, 'w2': net.l2.weight, 'b2': net.l2.bias,
         'w3': net.l3.weight, 'b3': net.l3.bias, 'w4': net.l4.weight, 'b4': net.l4.bias}
    if FLAT: P.update(ws=net.ws, wo=net.wo)
    with torch.no_grad():
        for k, p in P.items():
            x = torch.from_numpy(np.frombuffer(base64.b64decode(t[k][1]), dtype='<f2').astype(np.float32).reshape(t[k][0]))
            if k == 'wg' and x.shape[0] < p.shape[0]: x = torch.cat([x, torch.zeros(p.shape[0] - x.shape[0], x.shape[1])])
            if k == 'w4': x = x.view(1, -1)
            assert x.shape == p.shape, (k, x.shape, p.shape)
            p.copy_(x)


def evaluate(net, D, idx, nfu, bs=4096):
    net.eval(); out = []
    with torch.no_grad():
        for i in range(0, len(idx), bs):
            sh, own, F, G, mask, y = batch(D, idx[i:i + bs], nfu)
            out.append(torch.log_softmax(net(sh, own, F, G, mask), 1).numpy())
    return np.concatenate(out) if out else np.zeros((0, SEATS))


def ll(logp, y):  # mean log-loss
    return float(-logp[np.arange(len(y)), y].mean()) if len(y) else float('nan')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('data', nargs='+')
    ap.add_argument('--derived', type=int, default=1)
    ap.add_argument('--epochs', type=int, default=8)
    ap.add_argument('--bs', type=int, default=512)
    ap.add_argument('--lr', type=float, default=2e-3)
    ap.add_argument('--wd', type=float, default=1e-4)
    ap.add_argument('--threads', type=int, default=4)
    ap.add_argument('--limit', type=int, default=0)
    ap.add_argument('--seed', type=int, default=1)
    ap.add_argument('--out', default='out/net')
    ap.add_argument('--aug', type=int, default=1)
    ap.add_argument('--drop', type=float, default=0.1)
    ap.add_argument('--h1', type=int, default=128)
    ap.add_argument('--qmix', type=float, default=0.0)   # share of the search value q in the target (phase 3)
    ap.add_argument('--rep', type=int, default=1)        # league records (kind 2) appear this many times an epoch
    ap.add_argument('--maxold', type=int, default=0)     # keep at most this many non-league records (0 = all)
    ap.add_argument('--fresh', type=int, default=0)      # data seeds from here on are the new teacher's games
    ap.add_argument('--oldfrac', type=float, default=1.0) # share of the older data to keep
    ap.add_argument('--minfresh', type=float, default=0.0) # stop if the new games are a smaller share than this
    ap.add_argument('--init', default='')                # start from these weights (<name>-w.js, same sizes) instead of random ones
    ap.add_argument('--flat', type=int, default=1)       # 0: no one-hots of the board, only the numbers (the same weights for every tile and corner)
    a = ap.parse_args()
    global FLAT
    FLAT = bool(a.flat)
    torch.set_num_threads(a.threads); torch.manual_seed(a.seed); np.random.seed(a.seed)
    t0 = time.time()
    R, meta, metas = load(a.data, a.fresh, a.oldfrac)
    big = meta.get('seats', 4) != 4
    if big: sizes(meta['nt'], meta['nv'], meta['ne'], meta['seats'])
    seat = np.arange(SEATS)[None]
    by = {}
    for m in metas: by[m['seed']] = by.get(m['seed'], 0) + m['kept_rows']
    new = sum(v for k, v in by.items() if k >= a.fresh) / len(R)
    goals, cnt = np.unique(R[:, 11], return_counts=True)
    print('data by seed', by, '| new games %.1f%%' % (100 * new), '| points to win', {int(g) or 10: int(c) for g, c in zip(goals, cnt)}, flush=True)
    if new < a.minfresh: sys.exit('STOP: new games are %.1f%% of the data, wanted %.0f%%' % (100 * new, 100 * a.minfresh))
    isnew = np.concatenate([np.full(m['kept_rows'], bool(a.fresh) and m['seed'] >= a.fresh) for m in metas])
    if a.limit: R = R[:a.limit]; isnew = isnew[:a.limit]
    D = Data(R, meta)
    nfu = meta['nf'] if a.derived else meta['nr']
    hold = (D.gid % 10) == 0
    tr, te = np.where(~hold)[0], np.where(hold)[0]
    # a validation slice of the training games for early stopping (games with id % 10 == 5)
    va = tr[(D.gid[tr] % 10) == 5]; tr = tr[(D.gid[tr] % 10) != 5]
    lg = D.kind == 2
    if a.maxold and (~lg[tr]).sum() > a.maxold:
        old = tr[~lg[tr]]; keep = np.random.RandomState(a.seed).choice(old, a.maxold, replace=False)
        tr = np.sort(np.concatenate([tr[lg[tr]], keep]))
    if a.rep > 1:
        tr = np.concatenate([tr] + [tr[lg[tr]]] * (a.rep - 1))
    # with league data, early stopping looks at the league games only (the positions the new Expert will meet)
    if lg[va].sum() > 1000: va = va[lg[va]]
    if isnew[va].sum() > 1000: va = va[isnew[va]]  # and at the new teacher's games if there are any
    # and at normal 4-player, 10-point positions in the middle of the game, what the arena plays (third audit: the blended
    # loss moves mostly with setup positions the net is never asked about)
    # (5-6 player data: both table sizes)
    core = (D.stage == 1) & ((D.n == 4) | big) & (D.goal == 10)
    if core[va].sum() > 1000: va = va[core[va]]
    print(f'records {D.N} train {len(tr)} (league {lg[tr].sum()}) val {len(va)} test {len(te)} (league {lg[te].sum()}, with q {D.hasq[te].sum()}) nf {nfu} with q in training {D.hasq[tr].mean() * 100:.1f}% load {time.time() - t0:.1f}s', flush=True)
    net = Net(nfu, meta['ng'] + 1, h1=a.h1, drop=a.drop)
    if a.init: load_init(net, a.init); print('starts from', a.init, 'log-loss on val %.4f' % ll(evaluate(net, D, va, nfu), D.win[va]), flush=True)
    lp0 = evaluate(net, D, te, nfu) if a.init else None  # the starting net on the same held-out positions
    nparams = sum(p.numel() for p in net.parameters())
    opt = torch.optim.AdamW(net.parameters(), lr=a.lr, weight_decay=a.wd)
    steps = a.epochs * math.ceil(len(tr) / a.bs)
    sched = torch.optim.lr_scheduler.OneCycleLR(opt, max_lr=a.lr, total_steps=steps, pct_start=0.1)
    best, best_state, hist = 1e9, None, []
    t1 = time.time()
    for ep in range(a.epochs):
        net.train(); perm = np.random.permutation(tr); tot = 0.0; k = 0
        for i in range(0, len(perm), a.bs):
            sh, own, F, G, mask, y = batch(D, perm[i:i + a.bs], nfu, aug=bool(a.aug), qmix=a.qmix)
            loss = Fn.cross_entropy(net(sh, own, F, G, mask), y)
            opt.zero_grad(); loss.backward(); opt.step(); sched.step()
            tot += loss.item() * len(y); k += len(y)
        vl = ll(evaluate(net, D, va, nfu), D.win[va])
        hist.append({'epoch': ep + 1, 'train': tot / k, 'val': vl, 'sec': round(time.time() - t1, 1)})
        print(json.dumps(hist[-1]), flush=True)
        if vl < best:
            best = vl; best_state = {kk: vv.clone() for kk, vv in net.state_dict().items()}
    net.load_state_dict(best_state)
    # weights as the page gets them: float16, then measure THAT net
    with torch.no_grad():
        for p in net.parameters(): p.copy_(p.half().float())
    train_sec = time.time() - t1
    lp = evaluate(net, D, te, nfu)
    y = D.win[te]
    # baselines on the same held-out positions
    n_te = D.n[te]
    uni = float(np.log(n_te).mean())
    wo = np.clip(D.wo[te], 1e-6, 1); wo = wo / np.where(seat < n_te[:, None], wo, 0).sum(1, keepdims=True)
    wol = np.log(np.where(seat < n_te[:, None], wo, 1e-9))
    # softmax over Hard's evalX (derived column 31 = evalX/100), temperature fitted on the training games
    ex = D.F[:, :, meta['nr'] + 31].astype(np.float64) * 100
    def exll(T, idx):
        s = ex[idx] / T; s = np.where(seat < D.n[idx][:, None], s, -1e9)
        s = s - s.max(1, keepdims=True); l = s - np.log(np.exp(s).sum(1, keepdims=True))
        return l
    Ts = [5, 8, 10, 15, 20, 25, 30, 40, 50, 60, 80, 100, 130, 160, 200]
    sub = tr[:200000]
    Tbest = min(Ts, key=lambda T: ll(exll(T, sub), D.win[sub]))
    exl = exll(Tbest, te)
    def split(name, sel):
        return {'positions': int(sel.sum()), 'net': ll(lp[sel], y[sel]), 'winodds': ll(wol[sel], y[sel]), 'evalX': ll(exl[sel], y[sel]), 'uniform': float(np.log(n_te[sel]).mean()) if sel.sum() else None}
    st = D.stage[te]
    res = {
        'derived': bool(a.derived), 'nf': nfu, 'params': nparams, 'records': int(D.N), 'train': int(len(tr)), 'val': int(len(va)), 'test': int(len(te)),
        'games': int(len(np.unique(D.gid))), 'testGames': int(len(np.unique(D.gid[te]))), 'epochs': a.epochs, 'trainSeconds': round(train_sec, 1),
        'threads': a.threads, 'evalXTemp': Tbest, 'history': hist, 'aug': a.aug, 'drop': a.drop, 'h1': a.h1, 'lr': a.lr, 'wd': a.wd, 'seeds': sorted(set(m['seed'] for m in metas)),
        'all': split('all', np.ones(len(te), bool)), 'setupEnd': split('setup', st == 0), 'midGame': split('mid', st == 1),
        'p3': split('3p', n_te == 3), 'p4': split('4p', n_te == 4), 'expertTables': split('x', D.kind[te] == 1),
        'league': split('league', D.kind[te] == 2), 'leagueMid': split('league mid', (D.kind[te] == 2) & (st == 1)), 'qmix': a.qmix, 'rep': a.rep, 'maxold': a.maxold,
    }
    if big:
        res['p5'], res['p6'], res['flat'] = split('5p', n_te == 5), split('6p', n_te == 6), a.flat
        mid = st == 1; g = -lp[np.arange(len(y)), y][mid] + exl[np.arange(len(y)), y][mid]; u, inv = np.unique(D.gid[te][mid], return_inverse=True); s = np.bincount(inv, g - g.mean())
        res['midVsEvalX'] = {'mean': float(g.mean()), 'ci95': float(1.96 * np.sqrt((s ** 2).sum()) / len(g)), 'games': int(len(u))}  # below 0 = better than Hard's formula, error over whole games
        print('against evalX in mid-game', json.dumps(res['midVsEvalX']), flush=True)
    if isnew[te].any(): res['newGames'] = split('new', isnew[te]); res['oldGames'] = split('old', ~isnew[te])
    res['init'] = os.path.basename(a.init)
    cu = core[te] & (isnew[te] if isnew[te].any() else True)
    parts = {'core': cu, 'stage0': st == 0, 'stage1': st == 1, 'stage2': st == 2, 'stage3': st == 3}
    res['byStage'] = {k: {'positions': int(m.sum()), 'net': ll(lp[m], y[m]), 'start': ll(lp0[m], y[m]) if lp0 is not None else None} for k, m in parts.items() if m.any()}
    if lp0 is not None and cu.sum() > 1:  # gain on the core positions, with its error over whole games (positions of a game go together)
        g = -lp0[np.arange(len(y)), y][cu] + lp[np.arange(len(y)), y][cu]; ids = D.gid[te][cu]
        u, inv = np.unique(ids, return_inverse=True); s = np.bincount(inv, g - g.mean())
        res['coreGain'] = {'mean': float(g.mean()), 'ci95': float(1.96 * np.sqrt((s ** 2).sum()) / len(g)), 'games': int(len(u))}
    for name, w in (('townGain', 2), ('roadGain', 3)):  # the same for an opening net's own positions
        m = (st == w) & (n_te == 4)
        if lp0 is None or m.sum() < 2: continue
        g = lp[np.arange(len(y)), y][m] - lp0[np.arange(len(y)), y][m]; u, inv = np.unique(D.gid[te][m], return_inverse=True); s = np.bincount(inv, g - g.mean())
        res[name] = {'mean': float(g.mean()), 'ci95': float(1.96 * np.sqrt((s ** 2).sum()) / len(g)), 'games': int(len(u))}
        print(name, json.dumps(res[name]), flush=True)
    print('by stage', json.dumps(res['byStage']), 'gain over the start', json.dumps(res.get('coreGain')), flush=True)
    g_te = D.goal[te]
    if (g_te != 10).any():
        for g in sorted(set(g_te.tolist())): res['goal%d' % g] = split('goal', g_te == g)
    if (st >= 2).any():
        res['setupTown'], res['setupRoad'] = split('town', st == 2), split('road', st == 3)
    if D.hasq[te].any():  # how well the search value alone predicts the winner (same positions)
        sel = D.hasq[te]; q = np.clip(np.nan_to_num(D.q[te][sel].astype(np.float64)), 1e-6, 1); q = q / q.sum(1, keepdims=True)
        res['searchValue'] = {'positions': int(sel.sum()), 'q': ll(np.log(q), y[sel]), 'net': ll(lp[sel], y[sel])}
    os.makedirs(os.path.dirname(os.path.abspath(a.out)), exist_ok=True)
    json.dump(res, open(a.out + '.json', 'w'), indent=1)
    print(json.dumps({k: res[k] for k in ['all', 'setupEnd', 'midGame', 'p3', 'p4', 'trainSeconds', 'params']}, indent=1))
    # weights file for the page
    T = dict({'ws': net.ws, 'wo': net.wo} if FLAT else {}, **{'wf': net.wf, 'wg': net.wg, 'b1': net.b1, 'w2': net.l2.weight, 'b2': net.l2.bias,
         'w3': net.l3.weight, 'b3': net.l3.bias, 'w4': net.l4.weight.view(-1), 'b4': net.l4.bias})
    t = {k: [list(v.shape), base64.b64encode(v.detach().half().numpy().astype('<f2').tobytes()).decode()] for k, v in T.items()}
    W = {'meta': {'nf': nfu, 'h1': net.h1, 'h2': net.h2, 'h3': net.h3, 'derived': bool(a.derived), 'dtype': 'f16', 'vp': [int(D.goal.min()), int(D.goal.max())], 'heldOutLogLoss': res['all']['net'],
                  'records': int(D.N), 'dataSeed': meta['seed']}, 't': t}
    if big: W['meta'].update(board={'nt': NT, 'nv': NV, 'ne': NE, 'seats': SEATS, 'nf': meta['nf']}, n=[int(D.n.min()), int(D.n.max())])
    if not FLAT: W['meta']['flat'] = 0
    with open(a.out + '-w.js', 'w') as f:
        f.write('// GENERATED by tools/net-train.py: Expert value net weights (float16, base64). Never hand-edit.\n')
        f.write('(function (root) { const W = ' + json.dumps(W) + ';\n')
        f.write("  if (typeof module !== 'undefined' && module.exports) module.exports = W; else root." + ('CatanExpertNetBigW' if big else 'CatanExpertNetW') + " = W;\n")
        f.write("})(typeof self !== 'undefined' ? self : typeof window !== 'undefined' ? window : globalThis);\n")
    # check file: raw records + chances
    pick = te[:20]
    lp20 = evaluate(net, D, pick, nfu)
    chk = {'recBytes': meta['recBytes'], 'records': [base64.b64encode(R[i].tobytes()).decode() for i in pick], 'chances': np.exp(lp20).tolist()}
    json.dump(chk, open(a.out + '-check.json', 'w'))
    print('done', round(time.time() - t0, 1), 's')


if __name__ == '__main__':
    main()
