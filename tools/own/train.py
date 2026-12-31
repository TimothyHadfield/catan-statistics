# Our own network learns from Good Settler's scores (docs/own-net-plan.md, step 2). Records come from tools/own/data.js.
#   python tools/own/train.py --data DIR [DIR...] --size S --total 10000000 --minutes 300 --out out/net [--resume in/net.pt]
#        --total = decisions with a choice to learn from, over all jobs of a chain; a job stops at --minutes and the next one resumes
#   python tools/own/train.py --test W.bin --data DIR           only the table on the games held out
#   python tools/own/train.py --speed 20 --size S --x FILE.x --info info.json     decisions a second in different settings
#   python tools/own/train.py --data OLD --new LABELS [--judge LABELS] --init net.pt --shares 0.3,0.1,0.6 ...    look-ahead's comments (below: mixed)
# Loss = cross-entropy against Good Settler's shares over the moves it allows + 0.25 x log-loss of the real result.
# Held out: 1 of 25 blocks of 40 boards (whole games). Kept: running average of the weights (that one is exported and tested).
import argparse, glob, json, math, os, sys, threading, time
import numpy as np
import torch
import torch.nn.functional as Fn
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from model import SIZES, Net, export

META = np.dtype([('game', '<u4'), ('pick', '<u2'), ('turn', '<u2'), ('seat', 'u1'), ('won', 'u1'), ('phase', 'u1'), ('flags', 'u1'), ('value', 'u1'), ('n', 'u1'), ('points', 'u1'), ('_', 'u1')])
held = lambda game: (game // 40) % 25 == 0
# what kind of move the best one is, from our move numbers on the base board
CUT = [(0, 'town'), (54, 'city'), (108, 'road'), (180, 'robber tile'), (199, 'robber victim'), (203, 'partner'), (207, 'roll'), (208, 'end turn'), (209, 'discard'), (214, 'bank trade'), (239, 'buy card'), (240, 'play knight'), (241, 'play other card'), (272, 'build an offer'), (282, 'make the offer'), (283, 'accept'), (284, 'decline'), (285, 'drop the offer')]
KIND = np.zeros(286, np.int64)
for _i, (_a, _) in enumerate(CUT): KIND[_a:] = _i


def files(dirs):
    l = sorted(set(f for d in dirs for f in glob.glob(os.path.join(d, '**', '*.json'), recursive=True)))
    return [f[:-5] for f in l if os.path.exists(f[:-5] + '.x')]


# --values 1 (docs/own-deep-plan.md, B4): the files hold the old shares and, in .v, what each tried answer scored above the old pick. Loss on a look =
# distance from the old shares (KL, new to old) - expected score / T. Its best answer is old share x e^(score / T), as for the soft targets, but the noise
# in the scores averages out over the looks instead of being taught as a choice.
# --mirrors FILE (mirror.js): every row, old ones too, is shown as one of four tables that are the same to a player, drawn anew each time.
# --open 0.5: that share of the look rows is openings (otherwise as many as there are).
class Rows:  # questions with a choice, as arrays; labels of row i are i[at[i]:at[i] + n[i]]
    def __init__(self, parts):
        n = sum(len(p[0]) for p in parts); L = parts[0][0].shape[1] if parts else 1
        self.x = np.empty((n, L), np.uint8); self.m = np.empty(n, META); at = 0
        for p in parts: self.x[at:at + len(p[0])] = p[0]; self.m[at:at + len(p[0])] = p[1]; at += len(p[0])
        self.v = np.concatenate([p[4] for p in parts]) if parts and len(parts[0]) > 4 else None; self.i = np.concatenate([p[2] for p in parts]); self.q = np.concatenate([p[3] for p in parts]); self.at = np.concatenate([[0], np.cumsum(self.m['n'].astype(np.int64))])

    def __len__(self): return len(self.x)

    def batch(self, idx):
        n = self.m['n'][idx].astype(np.int64); row = np.repeat(np.arange(len(idx)), n); first = np.repeat(self.at[idx] - np.concatenate([[0], np.cumsum(n)[:-1]]), n); k = np.arange(len(row)) + first
        p = np.exp(self.q[k].astype(np.float32) / -16); p /= np.bincount(row, p, len(idx)).astype(np.float32)[row]
        out = torch.from_numpy(self.x[idx]), torch.from_numpy(row), torch.from_numpy(self.i[k].astype(np.int64)), torch.from_numpy(p), torch.from_numpy(self.m['won'][idx].astype(np.float32)); return out if self.v is None else (*out, torch.from_numpy(self.v[k].astype(np.float32) / 1e4))


def read(base, L, want):  # want: 'train' or 'held'
    x = np.fromfile(base + '.x', np.uint8).reshape(-1, L); m = np.fromfile(base + '.m', META); i, q = np.fromfile(base + '.i', '<u2'), np.fromfile(base + '.q', np.uint8)
    c = (m['flags'] & 1) == 1; x, m = x[c], m[c]; assert m['n'].astype(np.int64).sum() == len(i) == len(q), base
    k = held(m['game']) == (want == 'held'); lab = np.repeat(k, m['n']); v = (np.fromfile(base + '.v', '<i2')[lab],) if os.path.exists(base + '.v') else (); return (x[k], m[k], i[lab], q[lab], *v)


def stream(fs, L, rng, window, batch):  # endless batches: a few files at a time, mixed; the next lot is read meanwhile
    box = {}
    def lots():
        while True:
            order = [fs[k] for k in rng.permutation(len(fs))]; parts, n = [], 0
            for f in order:
                parts.append(read(f, L, 'train')); n += len(parts[-1][0])
                if n >= window: yield Rows(parts); parts, n = [], 0
            if parts: yield Rows(parts)
    it = lots()
    def fetch(): box['r'] = next(it)
    fetch()
    while True:
        r = box['r']; t = threading.Thread(target=fetch); t.start(); idx = rng.permutation(len(r))
        for a in range(0, len(r) - batch + 1, batch): yield r.batch(idx[a:a + batch])
        t.join()


def policy(logits, row, col):  # log-shares over the allowed moves only
    L = torch.full_like(logits, -1e9); v = logits[row, col].float(); L = L.float().index_put((row, col), v); return Fn.log_softmax(L, 1)[row, col]


def loss_of(net, b, kv=0.25):
    x, row, col, p, won = b; out, v = net(x); lp = policy(out, row, col)
    pl = -(p * lp).sum() / len(x); vl = Fn.binary_cross_entropy_with_logits(v.float(), won); return pl + kv * vl, pl, vl


# ---- learning from the look-ahead's comments (docs/copy-lookahead-plan.md, section 2)
# A step holds look rows (label.js: a look was made), stay rows (it would not look there) and old Good Settler rows. The old rows teach the
# move only where the look-ahead would not look: the starting net gives one move 90% or more, or only one move 2% or more. Elsewhere they
# teach the win output only, otherwise they'd teach the old move at the very questions the comments are about. Real results only for the win output.
SURE, MIN = 0.9, 0.02


def clear(p, row, n):  # p = shares over the allowed moves, row by row -> is it a question where the look-ahead would not look?
    top = torch.zeros(n).scatter_reduce(0, row, p, 'amax'); return (top >= SURE) | (torch.zeros(n).index_add(0, row, (p >= MIN).float()) < 2)


def endless(r, rng, batch, k=None):  # batches of rows k for ever, every row once before one comes twice
    k = np.arange(len(r)) if k is None else k; at, idx = 0, rng.permutation(k)
    while True:
        out = []; need = batch
        while need:
            take = idx[at:at + need]; out.append(take); need -= len(take); at += len(take)
            if at == len(idx): at, idx = 0, rng.permutation(k)
        yield r.batch(np.concatenate(out))


def glue(parts):  # batches one after another; the scores (6th) only the comments have: 0 for the others
    off = np.cumsum([0] + [len(q[0]) for q in parts]); out = (torch.cat([q[0] for q in parts]), torch.cat([q[1] + int(o) for q, o in zip(parts, off)]), *[torch.cat([q[k] for q in parts]) for k in (2, 3, 4)])
    return out if len(parts[0]) < 6 else (*out, torch.cat([q[5] if len(q) > 5 else torch.zeros(len(q[2])) for q in parts]))


class Mirrors:  # the tables of mirror.js: a row as version k of itself
    def __init__(self, path):
        d = json.load(open(path)); self.tab = np.array(d['tables'], np.uint8); self.frm = np.array([v['from'] for v in d['x']]); self.map = np.array([v['map'] for v in d['x']]); self.move = np.array(d['move'])

    def __call__(self, b, rng):
        x, row, col = b[0].numpy(), b[1].numpy(), b[2].numpy(); k = rng.integers(0, len(self.frm), len(x)); y = np.empty_like(x)
        for j in range(len(self.frm)): r = k == j; y[r] = self.tab[self.map[j], x[r][:, self.frm[j]]]
        return (torch.from_numpy(y), b[1], torch.from_numpy(self.move[k[row], col]), *b[3:])


def mixed(new, old, first, rng, batch, shares, mirrors=None, opening=0):  # -> batches with a weight a row for the move loss
    look = (new.m['flags'] & 16) > 0; n = [int(round(batch * s / sum(shares))) for s in shares]; n[2] = batch - n[0] - n[1]
    if opening:
        o = new.m['phase'] < 4; k = int(round(n[0] * opening)); A1, A2 = endless(new, rng, k, np.flatnonzero(look & o)), endless(new, rng, n[0] - k, np.flatnonzero(look & ~o)); A = (glue([a, b]) for a, b in zip(A1, A2))
    else: A = endless(new, rng, n[0], np.flatnonzero(look))
    B = endless(new, rng, n[1], np.flatnonzero(~look)); count = np.zeros(4)
    while True:
        a, b, c = next(A), next(B), next(old); a, b, c = (mirrors(q, rng) for q in (a, b, c)) if mirrors else (a, b, c); x, row, col, p, _ = c
        with torch.no_grad(): out, _ = first(x); w = clear(policy(out, row, col).exp(), row, len(x)).float()
        ok = clear(b[3], b[1], len(b[0])); count += [len(a[0]), int(ok.sum()), len(b[0]) - int(ok.sum()), float(w.sum())]
        W = torch.cat([torch.ones(len(a[0])), ok.float(), w]); yield glue([a, b, c]), W, count


def loss_mix(net, b, w, kv=0.25, looks=0, T=0.01):  # looks = that many first rows are looks taught by their scores (--values)
    x, row, col, p, won = b[:5]; out, v = net(x); lp = policy(out, row, col); by = -p * lp
    if looks: q = lp.exp(); by = torch.where(row < looks, q * (lp - torch.log(p.clamp_min(1e-9))) - q * b[5] / T, by)
    pl = (w[row] * by).sum() / w.sum(); vl = Fn.binary_cross_entropy_with_logits(v.float(), won); return pl + kv * vl, pl, vl


def judge(net, r):  # does it now pick the move the look-ahead chose? changed = another one than the old net's
    net.eval(); f = r.m['flags']; hit = np.zeros(len(r), bool)
    with torch.no_grad():
        for a in range(0, len(r), 1024):
            idx = np.arange(a, min(len(r), a + 1024)); x, row, col, p = r.batch(idx)[:4]; lp = policy(net(x)[0], row, col).numpy(); row, p = row.numpy(), p.numpy(); s = np.concatenate([[0], np.cumsum(np.bincount(row, minlength=len(idx)))])
            for j in range(len(idx)): hit[a + j] = lp[s[j]:s[j + 1]].argmax() == p[s[j]:s[j + 1]].argmax()
    look, ch = (f & 16) > 0, (f & 32) > 0; part = lambda k: dict(n=int(k.sum()), same=round(100 * float(hit[k].mean()), 1) if k.any() else None)
    return dict(changed=part(ch), unchanged=part(look & ~ch), stay=part(~look), openings=part(ch & (r.m['phase'] < 4)), later=part(ch & (r.m['phase'] >= 4)))


def auc(v, w):
    o = np.argsort(v, kind='stable'); r = np.empty(len(v)); r[o] = np.arange(1, len(v) + 1); a = w.sum(); b = len(w) - a
    return float((r[w > 0].sum() - a * (a + 1) / 2) / max(1, a * b))


def test(net, fs, L, common, limit=400000):  # agreement with Good Settler's best move, by kind; against always the commonest allowed move
    net.eval(); parts, n = [], 0
    for f in fs:
        parts.append(read(f, L, 'held')); n += len(parts[-1][0])
        if n > limit: break
    r = Rows(parts); top, mine, base, share, kl, val = [], [], [], [], 0.0, []
    with torch.no_grad():
        for a in range(0, len(r), 1024):
            idx = np.arange(a, min(len(r), a + 1024)); x, row, col, p, won = r.batch(idx); out, v = net(x); lp = policy(out, row, col).numpy(); row, col, p = row.numpy(), col.numpy(), p.numpy(); val.append(torch.sigmoid(v).numpy())
            kl += float((p * (np.log(np.maximum(p, 1e-9)) - lp)).sum()); s = np.concatenate([[0], np.cumsum(np.bincount(row, minlength=len(idx)))])
            for j in range(len(idx)):
                u, w = s[j], s[j + 1]; c = col[u:w]; k = lp[u:w].argmax(); top.append(c[p[u:w].argmax()]); mine.append(c[k]); share.append(p[u + k]); base.append(c[common[c].argmax()])
    top, mine, base, share, val = np.array(top), np.array(mine), np.array(base), np.array(share), np.concatenate(val); won = r.m['won'].astype(float); gs = r.m['value'] / 255.0; rows = {}
    def line(k): return dict(n=int(k.sum()), same=round(100 * float((mine == top)[k].mean()), 1), commonest=round(100 * float((base == top)[k].mean()), 1), share=round(100 * float(share[k].mean()), 1)) if k.any() else dict(n=0)
    rows['all'] = line(np.ones(len(top), bool)); rows['opening'] = line(r.m['phase'] < 4)
    for i, (_, name) in enumerate(CUT): rows[name] = line(KIND[top] == i)
    ll = lambda v: float(-(won * np.log(np.clip(v, 1e-6, 1)) + (1 - won) * np.log(np.clip(1 - v, 1e-6, 1))).mean())
    return dict(held_out=len(r), games=int(len(np.unique(r.m['game']))), kl=round(kl / len(r), 4), agree=rows, win=dict(logloss=round(ll(val), 4), auc=round(auc(val, won), 4), gs_logloss=round(ll(gs), 4), gs_auc=round(auc(gs, won), 4), constant=round(ll(np.full(len(won), won.mean())), 4)))


def count_common(fs, L):  # how often each move is Good Settler's best one
    c = np.zeros(286, np.int64)
    for f in fs[:12]:
        x, m, i, q = read(f, L, 'train'); at = np.concatenate([[0], np.cumsum(m['n'].astype(np.int64))]); w = np.repeat(np.minimum.reduceat(q, at[:-1]), m['n']); row = np.repeat(np.arange(len(m)), m['n']); hit = np.flatnonzero(q == w); _, first = np.unique(row[hit], return_index=True); np.add.at(c, i[hit[first]], 1)
    return c


def table(t):
    s = f"held out: {t['held_out']} decisions, {t['games']} games; distance from Good Settler's shares (KL) {t['kl']}; win log-loss {t['win']['logloss']} (Good Settler's estimate {t['win']['gs_logloss']}, a constant {t['win']['constant']}), AUC {t['win']['auc']} (Good Settler's {t['win']['gs_auc']})\n\n| best move | decisions | same as Good Settler % | commonest allowed move % | share Good Settler gives ours % |\n|---|---|---|---|---|\n"
    return s + ''.join(f"| {k} | {r['n']} | {r.get('same', '')} | {r.get('commonest', '')} | {r.get('share', '')} |\n" for k, r in t['agree'].items())


def say(s, summary=True):
    print(s, flush=True); f = os.environ.get('GITHUB_STEP_SUMMARY')
    if f and summary: open(f, 'a').write(s + '\n')


def speed(o):
    info = json.load(open(o.info)); L = info['length']; x = np.fromfile(o.x, np.uint8).reshape(-1, L); cpu = [l.split(':')[1].strip() for l in open('/proc/cpuinfo') if l.startswith('model name')] if os.path.exists('/proc/cpuinfo') else ['?']
    flags = open('/proc/cpuinfo').read() if os.path.exists('/proc/cpuinfo') else ''; has = [k for k in ('avx2', 'avx512f', 'avx512_bf16', 'amx_bf16') if k in flags]
    say(f"size {o.size}, {cpu[0]} x {len(cpu)}, {' '.join(has)}, torch {torch.__version__}\n\n| setting | decisions a second |\n|---|---|"); rng = np.random.default_rng(1); best, results = None, {}
    def lot(B):  # random labels of a real shape: 9 allowed moves
        i = rng.integers(0, len(x), B); row = np.repeat(np.arange(B), 9); col = (rng.integers(0, 30, B)[:, None] + np.arange(9) * 25).reshape(-1); p = rng.random(len(row)).astype(np.float32); p /= np.bincount(row, p)[row]
        return torch.from_numpy(x[i]), torch.from_numpy(row), torch.from_numpy(col), torch.from_numpy(p.astype(np.float32)), torch.from_numpy(rng.integers(0, 2, B).astype(np.float32))
    def go(kind, B, threads, sec):
        torch.set_num_threads(threads); torch.manual_seed(1); net = Net(info, SIZES[o.size]); opt = torch.optim.AdamW(net.parameters(), 1e-3, fused=True); f = torch.compile(net) if 'compile' in kind else net; lots = [lot(B) for _ in range(8)]; n, t0, i = 0, None, 0
        while True:
            if i == 5: t0 = time.time(); n = 0
            with torch.autocast('cpu', torch.bfloat16, enabled='bf16' in kind): l, _, _ = loss_of(f, lots[i % 8])
            opt.zero_grad(set_to_none=True); l.backward(); opt.step(); n += B; i += 1
            if t0 and time.time() - t0 > sec: break
        r = n / (time.time() - t0); say(f'| {kind}, {B} a step, {threads} threads | {r:.0f} |'); results[f'{kind}/{B}/{threads}'] = r; return r
    T = os.cpu_count(); t0 = time.time(); step = o.speed * 60 / 12
    for kind, B, th in [('plain', 512, T), ('plain', 256, T), ('plain', 1024, T), ('plain', 512, max(1, T // 2)), ('compile', 512, T), ('compile', 1024, T)] + ([('bf16', 512, T), ('bf16 compile', 512, T)] if 'avx512_bf16' in has or 'amx_bf16' in has else []):
        try: r = go(kind, B, th, step)
        except Exception as e: say(f'| {kind}, {B} | failed: {str(e)[:200]!r} |'); continue
        if best is None or r > best[0]: best = (r, kind, B, th)
    left = o.speed * 60 - (time.time() - t0)
    if left > 30: go(best[1] + ' (the best, again, longer)', best[2], best[3], left)
    os.makedirs(os.path.dirname(o.out) or '.', exist_ok=True); json.dump(dict(size=o.size, cpu=cpu[0], flags=has, results=results), open(o.out + '.json', 'w'))


def main():
    ap = argparse.ArgumentParser(); A = ap.add_argument
    A('--data', nargs='*', default=[]); A('--size', default='S'); A('--total', type=float, default=1e7); A('--minutes', type=float, default=300); A('--out', default='out/net'); A('--resume'); A('--init'); A('--test'); A('--speed', type=float, default=0); A('--x'); A('--info')
    A('--batch', type=int, default=512); A('--lr', type=float, default=2e-3); A('--wd', type=float, default=0.02); A('--window', type=int, default=3000000); A('--seed', type=int, default=1); A('--compile', type=int, default=0); A('--bf16', type=int, default=-1); A('--threads', type=int, default=0); A('--ema', type=float, default=0.999); A('--new', nargs='*', default=[]); A('--judge', nargs='*', default=[]); A('--shares', default='0.3,0.1,0.6'); A('--values', type=int, default=0); A('--mirrors'); A('--open', type=float, default=0)
    o = ap.parse_args(); torch.set_num_threads(o.threads or os.cpu_count())
    if o.speed: return speed(o)
    fs = files(o.data); info = json.load(open(fs[0] + '.json'))['info']; L = info['length']; heads = [json.load(open(f + '.json')) for f in fs]; assert all(h['info']['schema'] == info['schema'] for h in heads)
    common = count_common(fs, L)
    if o.test:
        ck = torch.load(o.test + '.pt', weights_only=False); net = Net(info, ck['cfg']); net.load_state_dict(ck['net']); say(table(test(net, fs, L, common))); return
    ck = torch.load(o.resume + '.pt' if not o.resume.endswith('.pt') else o.resume, weights_only=False) if o.resume else None; cfg = ck['cfg'] if ck else SIZES[o.size]
    torch.manual_seed(o.seed); net = Net(info, cfg); keep = Net(info, cfg)
    if o.init: net.load_state_dict(torch.load(o.init, weights_only=False)['net'])
    fast, slow = [p for k, p in net.named_parameters() if p.dim() > 1 and 'rel' not in k], [p for k, p in net.named_parameters() if not (p.dim() > 1 and 'rel' not in k)]
    opt = torch.optim.AdamW([{'params': fast, 'weight_decay': o.wd}, {'params': slow, 'weight_decay': 0.0}], o.lr, betas=(0.9, 0.98), fused=True); step, seen = 0, 0
    keep.load_state_dict(net.state_dict())
    if ck: net.load_state_dict(ck['raw']); keep.load_state_dict(ck['net']); opt.load_state_dict(ck['opt']); step, seen = ck['step'], ck['seen']
    flags = open('/proc/cpuinfo').read() if os.path.exists('/proc/cpuinfo') else ''; bf = o.bf16 == 1 or (o.bf16 < 0 and 'avx512_bf16' in flags); f = torch.compile(net) if o.compile else net
    steps = int(o.total // o.batch); warm = min(2000, steps // 20 + 1); P, K = list(net.parameters()), list(keep.parameters()); rng = np.random.default_rng(o.seed * 1000 + step); t0 = time.time(); n0 = seen; acc = torch.zeros(3); last = time.time()
    say(f"{len(fs)} files, {sum(h['choices'] for h in heads)} decisions with a choice; size {o.size}, {sum(p.numel() for p in P)} weights; steps {step} to {steps} of {o.batch}; bf16 {bf}")
    log = []; W = None; kinds = None
    if o.new:
        assert o.init and not o.resume, 'the comments are taught to a finished net'; shares = [float(s) for s in o.shares.split(',')]; first = Net(info, cfg); first.load_state_dict(net.state_dict()); first.eval(); heads2 = [json.load(open(q + '.json')) for q in files(o.new)]; assert heads2 and all(h['label'] and h['info']['schema'] == info['schema'] for h in heads2)
        new = Rows([read(q, L, 'train') for q in files(o.new)]); old_n = o.batch - sum(int(round(o.batch * s / sum(shares))) for s in shares[:2]); say(f"comments: {int(((new.m['flags'] & 16) > 0).sum())} looks and {int(((new.m['flags'] & 16) == 0).sum())} questions to stay, arm {heads2[0]['arm']}; a step has {o.batch - old_n} of them and {old_n} old ones")
        feed = mixed(new, stream(fs, L, rng, o.window, old_n), first, rng, o.batch, shares, Mirrors(o.mirrors) if o.mirrors else None, o.open); looks_n = int(round(o.batch * shares[0] / sum(shares))) if o.values else 0; assert not o.values or new.v is not None
    else: feed = ((b, None, None) for b in stream(fs, L, rng, o.window, o.batch))
    for b, W, kinds in feed:
        if step >= steps or time.time() - t0 > o.minutes * 60: break
        lr = o.lr * (step / warm if step < warm else 0.02 + 0.98 * 0.5 * (1 + math.cos(math.pi * (step - warm) / max(1, steps - warm))))
        for g in opt.param_groups: g['lr'] = lr
        with torch.autocast('cpu', torch.bfloat16, enabled=bf): l, pl, vl = loss_of(f, b) if W is None else loss_mix(f, b, W, looks=looks_n)
        opt.zero_grad(set_to_none=True); l.backward(); torch.nn.utils.clip_grad_norm_(P, 1.0); opt.step(); step += 1; seen += o.batch
        with torch.no_grad(): torch._foreach_lerp_(K, P, 1 - min(o.ema, (step + 1) / (step + 10)))
        acc += torch.stack([l, pl, vl]).detach().float()
        if step % 500 == 0:
            a = (acc / 500).tolist(); acc.zero_(); log.append([step, round(a[1], 4), round(a[2], 4)]); print(f'step {step} loss {a[0]:.4f} moves {a[1]:.4f} win {a[2]:.4f} lr {lr:.2e} {500 * o.batch / (time.time() - last):.0f}/s', flush=True); last = time.time()
    sec = time.time() - t0; os.makedirs(os.path.dirname(o.out) or '.', exist_ok=True)
    torch.save(dict(cfg=cfg, net=keep.state_dict(), raw=net.state_dict(), opt=opt.state_dict(), step=step, seen=seen), o.out + '.pt'); export(keep, o.out + '.bin')
    r = test(keep, fs, L, common); r.update(step=step, steps=steps, seen=seen, done=step >= steps, seconds=round(sec), per_second=round((seen - n0) / max(1, sec)), log=log, size=o.size, weights=sum(p.numel() for p in P))
    if o.new:  # taught by: rows that taught a move; stay_unclear = left out (shares are kept in one byte, so a few lie on the edge). Judged on the soft targets of --judge (the same for every net)
        k = kinds / max(1, kinds.sum()); r['taught'] = dict(look=int(kinds[0]), stay=int(kinds[1]), stay_unclear=int(kinds[2]), old=int(kinds[3])); r['judge'] = {}
        for name, n in (('before', first), ('after', keep)):
            for want in ('train', 'held'): r['judge'][f'{name}, {"boards learned from" if want == "train" else "boards held out"}'] = judge(n, Rows([read(q, L, want) for q in files(o.judge or o.new)]))
        say(f"moves taught by: looks {100 * k[0]:.0f}%, questions to stay {100 * k[1]:.0f}%, old ones {100 * k[3]:.0f}%\n\n| same move as the look-ahead's choice, % | changed picks | openings | later | where it kept the pick | questions to stay |\n|---|---|---|---|---|---|\n" + ''.join(f"| {n} | " + ' | '.join(f"{j[c]['same']} ({j[c]['n']})" for c in ('changed', 'openings', 'later', 'unchanged', 'stay')) + ' |\n' for n, j in r['judge'].items()))
    json.dump(r, open(o.out + '.json', 'w')); say(f"{seen} decisions learned from in all, {r['per_second']} a second in this job, {'done' if r['done'] else 'to be continued'}\n\n" + table(r))


if __name__ == '__main__': main()
