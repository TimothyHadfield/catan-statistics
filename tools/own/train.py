# Our own network learns from Good Settler's scores (docs/own-net-plan.md, step 2). Records come from tools/own/data.js.
#   python tools/own/train.py --data DIR [DIR...] --size S --total 10000000 --minutes 300 --out out/net [--resume in/net.pt]
#        --total = decisions with a choice to learn from, over all jobs of a chain; a job stops at --minutes and the next one resumes
#   python tools/own/train.py --test W.bin --data DIR           only the table on the games held out
#   python tools/own/train.py --speed 20 --size S --x FILE.x --info info.json     decisions a second in different settings
#        --init OLD.pt starts from weights that may be from before the input grew; --shares 40,40,20 = how much is learned from standard tables, other
#        tables of the site and wild ones (data.js --tables), by reading some files more often (docs/own-wide-plan.md). Files made with
#        data.js --exam are never learned from: all of their games are held out. --leave data-site-2 leaves out files with that in their path
#        --aids next,win,dev switches on groups of js/own/own-aids.js (files with .z, from data.js or replay.js); their weights start at zero. A net
#        trained with some goes on with them; --aids none = without
# Loss = cross-entropy against Good Settler's shares over the moves it allows + 0.25 x log-loss of the real result.
# Held out: 1 of 25 blocks of 40 boards (whole games). Kept: running average of the weights (that one is exported and tested).
import argparse, glob, json, math, os, sys, threading, time
import numpy as np
import torch
import torch.nn.functional as Fn
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from model import SIZES, Net, export, adapt

META = np.dtype([('game', '<u4'), ('pick', '<u2'), ('turn', '<u2'), ('seat', 'u1'), ('won', 'u1'), ('phase', 'u1'), ('flags', 'u1'), ('value', 'u1'), ('n', 'u1'), ('points', 'u1'), ('_', 'u1')])
held = lambda game: (game // 40) % 25 == 0
# what kind of move the best one is, from our move numbers on the base board
CUT = [(0, 'town'), (54, 'city'), (108, 'road'), (180, 'robber tile'), (199, 'robber victim'), (203, 'partner'), (207, 'roll'), (208, 'end turn'), (209, 'discard'), (214, 'bank trade'), (239, 'buy card'), (240, 'play knight'), (241, 'play other card'), (272, 'build an offer'), (282, 'make the offer'), (283, 'accept'), (284, 'decline'), (285, 'drop the offer')]
KINDS_OF = {}  # by number of players: seats have fewer numbers at a table of three
MOVES = lambda n: (278 if n < 5 else 378) + 2 * n  # 5-6 players: 80 corners, 109 roads, 30 tiles
for _n in range(2, 7):
    KINDS_OF[_n] = np.zeros(MOVES(_n), np.int64); _big = {'city': 80, 'road': 160, 'robber tile': 269, 'robber victim': 299} if _n > 4 else {}; _s = 199 if _n < 5 else 299
    for _i, (_a, _k) in enumerate(CUT): KINDS_OF[_n][_big.get(_k, _a if _a < 203 else _s + _n if _k == 'partner' else _s + 2 * _n + _a - 207):] = _i
PAIRS = None
TRADE = ['none', 'standard', 'ask', 'open']


def files(dirs):
    l = sorted(set(f for d in dirs for f in glob.glob(os.path.join(d, '**', '*.json'), recursive=True)))
    return [f[:-5] for f in l if os.path.exists(f[:-5] + '.x')]


def aids_of(full, on):  # the groups switched on: fields, and which bytes of a .z row they are
    seat, cols, at = [], [], 0; F = full['fields']; assert all(k in F or k == 'race' for k in on), on
    for g in full['on']:
        for f in F.get(g, []):
            if g in on: seat.append(f); cols.append(at)
            at += 1
    return dict(v=full['v'], on=[g for g in full['on'] if g in on], seat=seat, corner=full['corner'] if 'race' in on else 0), cols, at


def grow(x, old, S, n):  # rows written before fields were added at the end of the input: all of them from tables of 4 to 10 points, standard trades
    if old['table'] == S['table'] and old['seat'] == S['seat']: return x
    a, b = len(old['table']), len(old['seat']); assert old['table'] == S['table'][:a] and old['seat'] == S['seat'][:b]
    names = [f[0] for f in S['table'][a:]]; m = len(x); assert (x[:, [f[0] for f in old['table']].index('target')] == 10).all()
    vp, pub = [f[0] for f in old['table']].index('vp'), [f[0] for f in old['seat']].index('pub'); left = lambda v: np.clip(10 - v.astype(np.int16), 0, 16).astype(np.uint8)
    T = {'goal': np.full(m, 10, np.uint8), 'need': left(x[:, vp]), 'trade': np.ones(m, np.uint8), 'made': np.zeros(m, np.uint8), 'asking': np.zeros(m, np.uint8),
         'limit': np.full(m, 3, np.uint8), 'banked': np.full(m, 19, np.uint8), 'knights': x[:, [f[0] for f in old['table']].index('unseen0')], **{f'mix{i}': np.full(m, c, np.uint8) for i, c in enumerate((14, 5, 2, 2, 2))}}; no = np.zeros(m, np.uint8)
    out = [x[:, :a]] + [T.get(k, no)[:, None] for k in names]
    for p in range(n):
        s = x[:, a + p * b:a + (p + 1) * b]; out.append(s)
        for f in S['seat'][b:]: out.append((left(s[:, pub]) if f[0] == 'need' else np.zeros(m, np.uint8))[:, None])
    out.append(x[:, a + n * b:]); return np.concatenate(out, 1)


class Rows:  # questions with a choice, as arrays, all from tables with as many players; labels of row i are i[at[i]:at[i] + n[i]]
    def __init__(self, parts):
        self.players, self.wild = parts[0][4], False; n = sum(len(p[0]) for p in parts); L = parts[0][0].shape[1] if parts else 1
        self.x = np.empty((n, L), np.uint8); self.m = np.empty(n, META); at = 0
        for p in parts: self.x[at:at + len(p[0])] = p[0]; self.m[at:at + len(p[0])] = p[1]; at += len(p[0])
        self.i = np.concatenate([p[2] for p in parts]); self.q = np.concatenate([p[3] for p in parts]); self.at = np.concatenate([[0], np.cumsum(self.m['n'].astype(np.int64))])

    def __len__(self): return len(self.x)

    def batch(self, idx):
        n = self.m['n'][idx].astype(np.int64); row = np.repeat(np.arange(len(idx)), n); first = np.repeat(self.at[idx] - np.concatenate([[0], np.cumsum(n)[:-1]]), n); k = np.arange(len(row)) + first
        p = np.exp(self.q[k].astype(np.float32) / -16); p /= np.bincount(row, p, len(idx)).astype(np.float32)[row]
        return torch.from_numpy(self.x[idx]), torch.from_numpy(row), torch.from_numpy(self.i[k].astype(np.int64)), torch.from_numpy(p), torch.from_numpy(self.m['won'][idx].astype(np.float32))


def read(base, S, want):  # want: 'train' or 'held'; S = the input fields the net has now
    f = json.load(open(base + '.json'))['info']; x = np.fromfile(base + '.x', np.uint8).reshape(-1, f['length']); m = np.fromfile(base + '.m', META); i, q = np.fromfile(base + '.i', '<u2'), np.fromfile(base + '.q', np.uint8)
    exam = json.load(open(base + '.json')).get('exam'); c = (m['flags'] & 1) == 1; x, m = x[c], m[c]; assert m['n'].astype(np.int64).sum() == len(i) == len(q), base
    k = (held(m['game']) | bool(exam)) == (want == 'held'); lab = np.repeat(k, m['n']); x = grow(x[k], f['schema'], S, f['seats'])
    if 'aids' in S:  # numbers of own-aids.js behind each row
        full = json.load(open(base + '.json'))['aids']; have, cols, w = aids_of(full, S['aids']['on']); assert have == S['aids'], base + ' has other aids'  # each file says which groups its .z holds: replay.js writes all, data.js three
        n, nV = f['seats'], (f['big'] if f['seats'] > 4 else f)['corners']; z = np.fromfile(base + '.z', np.uint8).reshape(len(c), n * w + (nV if full['corner'] else 0))[c][k]
        x = np.concatenate([x] + [z[:, [p * w + j for j in cols]] for p in range(n)] + ([z[:, n * w:]] if S['aids']['corner'] else []), 1)
    return x, m[k], i[lab], q[lab], f['seats']


def by_players(parts): return [Rows([p for p in parts if p[4] == n]) for n in range(2, 7) if any(p[4] == n and len(p[0]) for p in parts)]


def mixed(fs, rng, wide):  # the files in chance order; with shares, standard, other and wild ones evenly spread, so that a short training gets its shares too
    order = [fs[k] for k in rng.permutation(len(fs))]
    if not wide: return order
    by = {}; [by.setdefault(wide.get(f, 0), []).append(f) for f in order]
    return [f for _, f in sorted(((i + rng.random()) / len(l), f) for l in by.values() for i, f in enumerate(l))]


def stream(fs, L, rng, window, batch, wide=None):  # endless batches: a few files at a time, mixed; the next lot is read meanwhile
    box = {}
    def lots():
        while True:
            order = mixed(fs, rng, wide); parts, n = [], 0
            for f in order:
                parts.append(read(f, L, 'train')); n += len(parts[-1][0])
                if n >= window: yield by_players(parts); parts, n = [], 0
            if parts: yield by_players(parts)
    it = lots()
    def fetch(): box['r'] = next(it)
    fetch()
    while True:
        r = box['r']; t = threading.Thread(target=fetch); t.start(); idx = [rng.permutation(len(k)) for k in r]
        todo = [(k, a) for k in range(len(r)) for a in range(0, len(r[k]) - batch + 1, batch)]  # a step has only tables of 3 or only tables of 4
        for j in rng.permutation(len(todo)): k, a = todo[j]; yield r[k].batch(idx[k][a:a + batch])
        t.join()


def policy(logits, row, col):  # log-shares over the allowed moves only
    L = torch.full_like(logits, -1e9); v = logits[row, col].float(); L = L.float().index_put((row, col), v); return Fn.log_softmax(L, 1)[row, col]


def loss_of(net, b, kv=0.25):
    x, row, col, p, won = b; out, v = net(x); lp = policy(out, row, col)
    pl = -(p * lp).sum() / len(x); vl = Fn.binary_cross_entropy_with_logits(v.float(), won); return pl + kv * vl, pl, vl


def auc(v, w):
    o = np.argsort(v, kind='stable'); r = np.empty(len(v)); r[o] = np.arange(1, len(v) + 1); a = w.sum(); b = len(w) - a
    return float((r[w > 0].sum() - a * (a + 1) / 2) / max(1, a * b))


def tables_of(r, S):  # the kind of table of every row: players-points-trade, or all wild ones with as many players together
    if r.wild: return np.array([f'{r.players}-wild'] * len(r))
    at = [f[0] for f in S['table']]; g, t = r.x[:, at.index('goal')], r.x[:, at.index('trade')]; return np.array([f'{r.players}-{a}-{TRADE[b]}' for a, b in zip(g, t)])


def test_all(net, fs, wide, S, common):  # the standard table, and every other kind of table there are games of
    out = {}
    wild = lambda l: bool(l) and wide.get(l[0]) in (2, 4)
    for name, l in (('standard', [f for f in fs if f not in wide]), ('wide', [f for f in fs if wide.get(f) == 1]), ('wild', [f for f in fs if wide.get(f) == 2]), ('exam', [f for f in fs if wide.get(f) == 3]), ('exam', [f for f in fs if wide.get(f) == 4])):
        parts, n = [], 0
        for f in l:
            parts.append(read(f, S, 'held')); n += len(parts[-1][0])
            if n > (4e6 if PAIRS else 400000): break
        for r in by_players(parts):
            r.wild = wild(l)
            if name == 'standard': out['standard'] = test(net, r, common)
            else:
                k = tables_of(r, S)
                for t in np.unique(k): out[('never seen: ' if name == 'exam' else '') + t] = test(net, r, common, np.flatnonzero(k == t))
    return out


def test(net, r, common, rows_=None):  # agreement with Good Settler's best move, by kind; against always the commonest allowed move
    net.eval(); common, KIND = common[r.players], KINDS_OF[r.players]; pick = np.arange(len(r)) if rows_ is None else rows_; top, mine, base, share, kl, val = [], [], [], [], 0.0, []
    with torch.no_grad():
        for a in range(0, len(pick), 1024):
            idx = pick[a:a + 1024]; x, row, col, p, won = r.batch(idx); out, v = net(x); lp = policy(out, row, col).numpy(); row, col, p = row.numpy(), col.numpy(), p.numpy(); val.append(torch.sigmoid(v).numpy())
            kl += float((p * (np.log(np.maximum(p, 1e-9)) - lp)).sum()); s = np.concatenate([[0], np.cumsum(np.bincount(row, minlength=len(idx)))])
            for j in range(len(idx)):
                u, w = s[j], s[j + 1]; c = col[u:w]; k = lp[u:w].argmax(); top.append(c[p[u:w].argmax()]); mine.append(c[k]); share.append(p[u + k]); base.append(c[common[c].argmax()])
    top, mine, base, share, val = np.array(top), np.array(mine), np.array(base), np.array(share), np.concatenate(val); M = r.m[pick]; won = M['won'].astype(float); gs = M['value'] / 255.0; rows = {}
    def line(k): return dict(n=int(k.sum()), same=round(100 * float((mine == top)[k].mean()), 1), commonest=round(100 * float((base == top)[k].mean()), 1), share=round(100 * float(share[k].mean()), 1)) if k.any() else dict(n=0)
    rows['all'] = line(np.ones(len(top), bool)); rows['opening'] = line(M['phase'] < 4)
    for i, (_, name) in enumerate(CUT): rows[name] = line(KIND[top] == i)
    ll = lambda v: float(-(won * np.log(np.clip(v, 1e-6, 1)) + (1 - won) * np.log(np.clip(1 - v, 1e-6, 1))).mean())
    np.savez_compressed(PAIRS, game=M['game'], seat=M['seat'], won=M['won'], p=val.astype(np.float32), same=(mine == top)) if PAIRS else None  # for the paired comparison of twins (tools/own/twins.py)
    return dict(held_out=len(pick), games=int(len(np.unique(M['game']))), kl=round(kl / len(pick), 4), agree=rows, win=dict(logloss=round(ll(val), 4), auc=round(auc(val, won), 4), gs_logloss=round(ll(gs), 4), gs_auc=round(auc(gs, won), 4), constant=round(ll(np.full(len(won), won.mean())), 4)))


def count_common(fs, L):  # how often each move is Good Settler's best one
    C = {n: np.zeros(MOVES(n), np.int64) for n in range(2, 7)}
    for f in fs[::max(1, len(fs) // 12)]:
        x, m, i, q, n = read(f, L, 'train'); c = C[n]
        if not len(m): continue
        at = np.concatenate([[0], np.cumsum(m['n'].astype(np.int64))]); w = np.repeat(np.minimum.reduceat(q, at[:-1]), m['n']); row = np.repeat(np.arange(len(m)), m['n']); hit = np.flatnonzero(q == w); _, first = np.unique(row[hit], return_index=True); np.add.at(c, i[hit[first]], 1)
    return C


def table(t):
    s = f"held out: {t['held_out']} decisions, {t['games']} games; distance from Good Settler's shares (KL) {t['kl']}; win log-loss {t['win']['logloss']} (Good Settler's estimate {t['win']['gs_logloss']}, a constant {t['win']['constant']}), AUC {t['win']['auc']} (Good Settler's {t['win']['gs_auc']})\n\n| best move | decisions | same as Good Settler % | commonest allowed move % | share Good Settler gives ours % |\n|---|---|---|---|---|\n"
    return s + ''.join(f"| {k} | {r['n']} | {r.get('same', '')} | {r.get('commonest', '')} | {r.get('share', '')} |\n" for k, r in t['agree'].items())


def short(all):  # one line a kind of table
    return '| table | decisions held out | same as Good Settler % | commonest allowed move % | KL | win AUC (Good Settler) |\n|---|---|---|---|---|---|\n' + ''.join(f"| {k} | {t['held_out']} | {t['agree']['all']['same']} | {t['agree']['all']['commonest']} | {t['kl']} | {t['win']['auc']} ({t['win']['gs_auc']}) |\n" for k, t in all.items())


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
    A('--batch', type=int, default=512); A('--lr', type=float, default=2e-3); A('--wd', type=float, default=0.02); A('--window', type=int, default=3000000); A('--seed', type=int, default=1); A('--compile', type=int, default=0); A('--bf16', type=int, default=-1); A('--threads', type=int, default=0); A('--ema', type=float, default=0.999); A('--shares', default=''); A('--leave', default=''); A('--aids', default=''); A('--pairs', type=int, default=0)
    o = ap.parse_args(); torch.set_num_threads(o.threads or os.cpu_count())
    if o.speed: return speed(o)
    fs = [f for f in files(o.data) if not any(k in f for k in o.leave.split(',') if k)]; heads = [json.load(open(f + '.json')) for f in fs]
    full = [f for f, h in zip(fs, heads) if h['choices']]; heads = [h for h in heads if h['choices']]; fs = full
    info = max((h['info'] for h in heads), key=lambda i: (len(i['schema']['table']), i['seats'] == 4)); L = info['schema']; wide = {f: (2 if 'wild' in h['tables'] else 1) + (2 if h.get('exam') else 0) for f, h in zip(fs, heads) if h.get('tables')}
    old = torch.load(o.test + '.pt' if o.test else (o.resume if o.resume.endswith('.pt') else o.resume + '.pt'), weights_only=False).get('aids') if o.test or o.resume else None
    on = [g for g in o.aids.split(',') if g and g != 'none'] or (old or [] if o.aids != 'none' else [])
    if on: L['aids'] = aids_of(heads[0]['aids'], on)[0]; assert L['aids']['on'], on
    learn = [f for f in fs if wide.get(f, 0) < 3]; common = count_common(learn, L)
    if o.test:
        ck = torch.load(o.test + '.pt', weights_only=False); net = Net(info, ck['cfg']); net.load_state_dict(adapt(net, ck['net'])); r = test_all(net, fs, wide, L, common); say(short(r)); return
    ck = torch.load(o.resume + '.pt' if not o.resume.endswith('.pt') else o.resume, weights_only=False) if o.resume else None; cfg = ck['cfg'] if ck else SIZES[o.size]
    torch.manual_seed(o.seed); net = Net(info, cfg); keep = Net(info, cfg)
    if o.init: net.load_state_dict(adapt(net, torch.load(o.init, weights_only=False)['net']))
    fast, slow = [p for k, p in net.named_parameters() if p.dim() > 1 and 'rel' not in k], [p for k, p in net.named_parameters() if not (p.dim() > 1 and 'rel' not in k)]
    opt = torch.optim.AdamW([{'params': fast, 'weight_decay': o.wd}, {'params': slow, 'weight_decay': 0.0}], o.lr, betas=(0.9, 0.98), fused=True); step, seen = 0, 0
    keep.load_state_dict(net.state_dict())
    if ck: net.load_state_dict(ck['raw']); keep.load_state_dict(ck['net']); opt.load_state_dict(ck['opt']); step, seen = ck['step'], ck['seen']
    flags = open('/proc/cpuinfo').read() if os.path.exists('/proc/cpuinfo') else ''; bf = o.bf16 == 1 or (o.bf16 < 0 and 'avx512_bf16' in flags); f = torch.compile(net) if o.compile else net
    steps = int(o.total // o.batch); warm = min(2000, steps // 20 + 1); P, K = list(net.parameters()), list(keep.parameters()); rng = np.random.default_rng(o.seed * 1000 + step); t0 = time.time(); n0 = seen; acc = torch.zeros(3); last = time.time()
    say(f"{len(fs)} files, {sum(h['choices'] for h in heads)} decisions with a choice; size {o.size}, {sum(p.numel() for p in P)} weights; steps {step} to {steps} of {o.batch}; bf16 {bf}")
    log = []; order = list(learn)
    if o.shares:  # whole files read more often: the smallest numbers of times that come close to the shares asked for
        want = np.array([float(v) for v in o.shares.split(',')]); size = np.array([sum(h['choices'] for f, h in zip(fs, heads) if wide.get(f, 0) == c) for c in range(3)], float); assert ((want > 0) <= (size > 0)).all(), 'no games for a share'
        w = np.where(want > 0, want / want.sum() / np.maximum(size, 1), 0); w /= w[w > 0].min(); off = lambda t: np.abs(t * size / (t * size).sum() - want / want.sum()).max(); best = None
        for k in range(1, 9):
            t = np.round(w * k)
            if best is None or off(t) < off(best) - 0.01: best = t
        order = [f for f in learn for _ in range(int(best[wide.get(f, 0)]))]; say('learned from: ' + ', '.join(f'{n} tables {100 * s:.0f}% ({int(z)} decisions, read {int(t)} times)' for n, s, z, t in zip(('standard', 'other', 'wild'), best * size / (best * size).sum(), size, best)))
    for b in stream(order, L, rng, o.window, o.batch, wide if o.shares else None):
        if step >= steps or time.time() - t0 > o.minutes * 60: break
        lr = o.lr * (step / warm if step < warm else 0.02 + 0.98 * 0.5 * (1 + math.cos(math.pi * (step - warm) / max(1, steps - warm))))
        for g in opt.param_groups: g['lr'] = lr
        with torch.autocast('cpu', torch.bfloat16, enabled=bf): l, pl, vl = loss_of(f, b)
        opt.zero_grad(set_to_none=True); l.backward(); torch.nn.utils.clip_grad_norm_(P, 1.0); opt.step(); step += 1; seen += o.batch
        with torch.no_grad(): torch._foreach_lerp_(K, P, 1 - min(o.ema, (step + 1) / (step + 10)))
        acc += torch.stack([l, pl, vl]).detach().float()
        if step % 500 == 0:
            a = (acc / 500).tolist(); acc.zero_(); log.append([step, round(a[1], 4), round(a[2], 4)]); print(f'step {step} loss {a[0]:.4f} moves {a[1]:.4f} win {a[2]:.4f} lr {lr:.2e} {500 * o.batch / (time.time() - last):.0f}/s', flush=True); last = time.time()
    sec = time.time() - t0; os.makedirs(os.path.dirname(o.out) or '.', exist_ok=True)
    torch.save(dict(aids=on, cfg=cfg, net=keep.state_dict(), raw=net.state_dict(), opt=opt.state_dict(), step=step, seen=seen), o.out + '.pt'); export(keep, o.out + '.bin')
    if o.pairs: global PAIRS; PAIRS = o.out + '-pairs.npz'
    every = test_all(keep, fs, wide, L, common); r = dict(every.get('standard') or next(iter(every.values()))); r.update(tables=every, step=step, steps=steps, seen=seen, done=step >= steps, seconds=round(sec), per_second=round((seen - n0) / max(1, sec)), log=log, size=o.size, weights=sum(p.numel() for p in P))
    json.dump(r, open(o.out + '.json', 'w')); say(f"{seen} decisions learned from in all, {r['per_second']} a second in this job, {'done' if r['done'] else 'to be continued'}\n\n" + short(every) + '\n' + table(r))


if __name__ == '__main__': main()
