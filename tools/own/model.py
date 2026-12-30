# Our own Catan network in PyTorch (docs/own-net-plan.md): the same net as js/own/own-net.js, here it learns.
#   python tools/own/model.py --random OUT.bin --size S --info info.json [--seed 1]    a file with random weights (tests)
#   python tools/own/model.py --answers W.bin --info info.json --x X.bin --out Y.bin [--fault 1]    its numbers for the records in X.bin
# info.json comes from `node tools/own/data.js --info`: the input fields (js/own/own-encode.js SCHEMA) and the board's shape.
import argparse, json, math, struct
import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as Fn

SIZES = {'S': dict(d=64, heads=4, layers=3, e=64, ge=256, w=256, ff=192), 'M': dict(d=96, heads=6, layers=3, e=96, ge=384, w=384, ff=288),
         'T': dict(d=16, heads=2, layers=1, e=16, ge=16, w=16, ff=16)}  # T: tests only
KINDS = 24


def lookup(fields):  # a fixed table: value of a byte -> the numbers it stands for; and where each field starts
    rows, start, width = [], [], 0
    for name, r, k in fields:
        n = r if k == 'hot' else int(r - 1).bit_length() if k == 'bits' else len(k)
        rows.append((r, k, width, n)); width += n
    tab = np.zeros((sum(r for r, *_ in rows), width), np.float32); at = 0
    for r, k, col, n in rows:
        start.append(at)
        for v in range(r):
            if k == 'hot': tab[at + v, col + v] = 1
            elif k == 'bits': tab[at + v, col:col + n] = [(v >> b) & 1 for b in range(n)]
            else: tab[at + v, col:col + n] = [v / k[0]] + [1.0 if v >= s else 0.0 for s in k[1:]]
        at += r
    return torch.from_numpy(tab), torch.tensor(start)


def columns(fields):  # field name -> its first number
    out, at = {}, 0
    for name, r, k in fields: out[name] = at; at += r if k == 'hot' else int(r - 1).bit_length() if k == 'bits' else len(k)
    return out, at


def adapt(net, state):  # weights from before fields were added at the end of the input (docs/own-wide-plan.md): zeros for the new ones;
    # 3, 5 and 6 players start as 4, and every number of points to win as 10 (the same as grow() in js/own/own-net.js)
    S = net.info['schema']; out = dict(state)
    for k in ('aid_seat.w', 'aid_corner.w'):  # aids (js/own/own-aids.js) an older net doesn't have: no effect yet
        if k in net.state_dict() and k not in out: out[k] = torch.zeros_like(net.state_dict()[k])
    for part, key in (('table', 'table.w'), ('seat', 'seat.w')):
        col, n = columns(S[part]); w = state[key]
        if len(w) == n: continue
        assert len(w) < n and len(w) in [columns(S[part][:k])[1] for k in range(len(S[part]))], key
        new = torch.zeros(n, w.shape[1], dtype=w.dtype); new[:len(w)] = w
        if part == 'table':
            for k in (2, 3, 5, 6): new[col['seats'] + k] = w[col['seats'] + 4]
            for g in range(17): new[col['goal'] + g] = (1 - min(g, 14) / 10) * w[col['target']] if g != 10 else 0
        out[key] = new
    for key, first in (('corner.w', 24), ('corner_tile.w', 24), ('road.w', 12), ('road_corner.w', 12)):  # pieces of a fifth and sixth seat start as those of the next one
        w = state[key]; m = net.state_dict()[key].shape[0]
        if first == 24 and len(w) != m: out[key] = torch.cat([w, torch.zeros(m - len(w), w.shape[1], dtype=w.dtype)])
        elif first == 12 and len(state['corner.w']) == 24: out[key] = w.clone(); out[key][12:14] = 0
    return out


def place_tables():
    pips = lambda n: 6 - abs(7 - n) if n else 0
    tile = np.zeros((78, 6 + 13 + 1 + 5), np.float32)
    for c in range(78):
        r, n = divmod(c, 13); tile[c, r] = 1; tile[c, 6 + n] = 1; tile[c, 19] = pips(n) / 5
        if r < 5: tile[c, 20 + r] = pips(n) / 5
    corner = np.zeros((254, 10 + 5 + 5 + 4 + 4), np.float32)
    for c in range(250, 254): corner[c, [3 + c % 2, 14, 15, 24 + c - 250]] = 1  # the fifth and sixth seat: like the next one, and something of its own
    for c in range(250):
        w, m, o = c // 25, c // 5 % 5, c % 5; corner[c, w] = 1; corner[c, 10 + m] = 1; corner[c, 15 + o] = 1
        if w == 0: corner[c, 20 + min(m, 3)] = 1  # an open corner so many roads away
    road = np.zeros((49, 12 + 5), np.float32)
    for c in range(49):
        w, p = divmod(c, 7); road[c, w if w < 5 else 2] = 1; road[c, 5 + p] = 1
        if w > 4: road[c, 7 + w] = 1
    return [torch.from_numpy(x) for x in (tile, corner, road)]


class Table(nn.Module):  # a learned layer over such numbers, kept as one row of weights a byte value
    def __init__(self, tab, out, zero=False):  # zero: no effect until it learns, and no random numbers used up
        super().__init__(); self.register_buffer('tab', tab, persistent=False)
        self.w = nn.Parameter(torch.zeros(tab.shape[1], out) if zero else torch.randn(tab.shape[1], out) * (1 / math.sqrt(8)) * 0.5)

    def rows(self): return self.tab @ self.w


class Layer(nn.Module):
    def __init__(self, d, heads, ff):
        super().__init__(); self.h = heads
        self.ln1, self.qkv, self.proj = nn.LayerNorm(d), nn.Linear(d, 3 * d), nn.Linear(d, d)
        self.ln2, self.ff1, self.ff2 = nn.LayerNorm(d), nn.Linear(d, ff), nn.Linear(ff, d)
        self.rel = nn.Parameter(torch.zeros(heads, KINDS))

    def forward(self, t, pair):
        B, T, D = t.shape
        q, k, v = self.qkv(self.ln1(t)).view(B, T, 3, self.h, D // self.h).permute(2, 0, 3, 1, 4)
        a = Fn.scaled_dot_product_attention(q, k, v, attn_mask=self.rel[:, pair].unsqueeze(0).to(q.dtype))
        t = t + self.proj(a.transpose(1, 2).reshape(B, T, D))
        return t + self.ff2(Fn.relu(self.ff1(self.ln2(t))))


class Net(nn.Module):
    def __init__(self, info, cfg):
        super().__init__(); self.cfg, self.info = cfg, info; S = info['schema']; d, e, ge, w = cfg['d'], cfg['e'], cfg['ge'], cfg['w']
        tab, off = lookup(S['table']); self.table = Table(tab, ge); self.register_buffer('off_t', off, persistent=False)
        tab, off = lookup(S['seat']); self.seat = Table(tab, e); self.register_buffer('off_s', off, persistent=False)
        A = S.get('aids'); self.nA = len(A['seat']) if A else 0; self.race = bool(A and A['corner'])
        if self.nA: tab, off = lookup(A['seat']); self.aid_seat = Table(tab, e, True); self.register_buffer('off_a', off, persistent=False)
        if self.race: self.aid_corner = Table(race_table(), e, True)
        tile, corner, road = place_tables()
        self.tile, self.corner_tile, self.corner, self.tile_corner, self.road_corner, self.road = Table(tile, e), Table(corner, e), Table(corner, e), Table(tile, e), Table(road, e), Table(road, d)
        self.rob, self.rob_corner = nn.Parameter(torch.zeros(1, e)), nn.Parameter(torch.zeros(1, e))
        for k, n in (('table', ge), ('seat', e), ('tile', e), ('corner', e), ('road', d)): setattr(self, 'b_' + k, nn.Parameter(torch.zeros(n)))
        self.in_table, self.in_seat, self.in_tile, self.in_corner = nn.Linear(ge, d), nn.Linear(e, d), nn.Linear(e, d), nn.Linear(e, d)
        self.road_a, self.road_b = nn.Linear(d, d), nn.Linear(d, d)
        self.layers = nn.ModuleList(Layer(d, cfg['heads'], cfg['ff']) for _ in range(cfg['layers'])); self.out_norm = nn.LayerNorm(d)
        self.trunk1, self.trunk2 = nn.Linear(5 * d + ge, w), nn.Linear(w, w)
        self.misc, self.query, self.value = nn.Linear(w, S['misc']), nn.Linear(w, 7 * d), nn.Linear(w, 1)
        for l in self.layers: nn.init.normal_(l.proj.weight, std=0.3 / math.sqrt(d)); nn.init.normal_(l.ff2.weight, std=0.3 / math.sqrt(d)); nn.init.zeros_(l.proj.bias); nn.init.zeros_(l.ff2.bias)
        nn.init.normal_(self.query.weight, std=0.3 / math.sqrt(w)); nn.init.normal_(self.misc.weight, std=0.1 / math.sqrt(w)); nn.init.zeros_(self.value.weight)
        # the board's shape
        self.shapes = []
        for tag, b, seats in (('', info, (2, 3, 4)), ('_big', info.get('big'), (5, 6))):
            if b: self.board(tag, b['corners'], b['ends'], b['hexVerts'], seats)

    def board(self, tag, nV, ends, hexv, seats):
        nH = len(hexv); self.shapes.append((tag, nV, nH, len(ends), seats))
        hv = torch.zeros(nH, nV); ev = torch.zeros(len(ends), nV)
        for h, l in enumerate(hexv): hv[h, l] = 1
        for k, l in enumerate(ends): ev[k, l] = 1
        for k, v in (('hv', hv), ('vh', hv.t().contiguous()), ('ev', ev), ('ve', ev.t().contiguous()), ('ends', torch.tensor(ends))): self.register_buffer(k + tag, v, persistent=False)
        for n in seats: self.register_buffer(f'pair{n}', torch.from_numpy(pair_kinds(nV, ends, hexv, n)), persistent=False)

    def forward(self, x):  # x: bytes [B, length] -> logits [B, moves], logit of winning [B]; the length tells how many players, the same in the whole batch
        x = x.long(); B = x.shape[0]; nT, nS = len(self.off_t), len(self.off_s); d = self.cfg['d']; nA = self.nA
        tag, nV, nH, nE, n = next((t, v, h, e, k) for t, v, h, e, seats in self.shapes for k in seats if x.shape[1] == nT + k * (nS + nA) + 1 + h + v + e + (v if self.race else 0))
        z = nT + n * nS + 1 + nH + nV + nE; x, aid = x[:, :z], x[:, z:]
        hv, vh, ev, ve, ends = (getattr(self, k + tag) for k in ('hv', 'vh', 'ev', 've', 'ends'))
        a = nT + n * nS; rob, tiles, corners, roads = x[:, a], x[:, a + 1:a + 1 + nH], x[:, a + 1 + nH:a + 1 + nH + nV], x[:, a + 1 + nH + nV:]
        g = Fn.relu(Fn.embedding_bag(x[:, :nT] + self.off_t, self.table.rows(), mode='sum') + self.b_table)
        seat = Fn.embedding_bag((x[:, nT:a].reshape(B * n, nS) + self.off_s), self.seat.rows(), mode='sum') + self.b_seat
        if nA: seat = seat + Fn.embedding_bag(aid[:, :n * nA].reshape(B * n, nA) + self.off_a, self.aid_seat.rows(), mode='sum')
        seat = Fn.relu(seat).view(B, n, -1)
        isrob = Fn.one_hot(rob, nH).to(g.dtype).unsqueeze(2)
        tile = Fn.relu(self.b_tile + Fn.embedding(tiles, self.tile.rows()) + isrob * self.rob + hv @ Fn.embedding(corners, self.corner_tile.rows()))
        more = Fn.embedding(aid[:, n * nA:], self.aid_corner.rows()) if self.race else 0
        corner = Fn.relu(self.b_corner + more + Fn.embedding(corners, self.corner.rows()) + vh @ (Fn.embedding(tiles, self.tile_corner.rows()) + isrob * self.rob_corner) + ve @ Fn.embedding(roads, self.road_corner.rows()))
        tc = self.in_corner(corner); road = Fn.relu(self.b_road + Fn.embedding(roads, self.road.rows()) + ev @ self.road_a(tc)); tc = tc + self.road_b(ve @ road)
        t = torch.cat([tc, self.in_tile(tile), self.in_seat(seat), self.in_table(g).unsqueeze(1)], 1)
        for l in self.layers: t = l(t, getattr(self, f'pair{n}'))
        t = self.out_norm(t); c, h, s, gg = t[:, :nV], t[:, nV:nV + nH], t[:, nV + nH:nV + nH + n], t[:, -1]
        z = Fn.relu(self.trunk1(torch.cat([gg, s[:, 0], c.mean(1), h.mean(1), s[:, 1:].mean(1), g], 1))); z = z + Fn.relu(self.trunk2(z))
        q = self.query(z).view(B, 7, d, 1) / math.sqrt(d); at = lambda t, k: (t @ q[:, k]).squeeze(2)
        cr = at(c, 2); out = torch.cat([at(c, 0), at(c, 1), cr[:, ends[:, 0]] + cr[:, ends[:, 1]] + at(road, 3), at(h, 4), at(s, 5), at(s, 6), self.misc(z)], 1)
        return out, self.value(z).squeeze(1)


def race_table():  # corner byte of own-aids.js 'race': 0, or 1 + my rolls * 7 + who is first
    t = np.zeros((43, 43 + 6 + 7), np.float32); t[np.arange(43), np.arange(43)] = 1
    for c in range(1, 43): t[c, 43 + (c - 1) // 7] = 1; t[c, 49 + (c - 1) % 7] = 1
    return torch.from_numpy(t)


def pair_kinds(nV, ends, hexv, n):  # js/own/own-net.js pairs()
    nH = len(hexv); T = nV + nH + n + 1; ty = np.array([0] * nV + [1] * nH + [2] * n + [3]); R = ty[:, None] * 4 + ty[None]
    adj = [[] for _ in range(nV)]
    for a, b in ends: adj[a].append(b); adj[b].append(a)
    for v in range(nV):
        d = {v: 0}; q = [v]
        for u in q:
            if d[u] < 3:
                for k in adj[u]:
                    if k not in d: d[k] = d[u] + 1; q.append(k)
        for u, k in d.items(): R[v, u] = 15 + k if k else 19
    E = set(tuple(sorted(e)) for e in ends); side = lambda l: {tuple(sorted((a, b))) for a in l for b in l if a < b} & E
    for h, l in enumerate(hexv):
        for v in l: R[v, nV + h] = 20; R[nV + h, v] = 21
        for k, m in enumerate(hexv):
            if k != h and side(l) & side(m): R[nV + h, nV + k] = 22
        R[nV + h, nV + h] = 23
    return R.astype(np.int64)


def export(net, path):  # the flat file of js/own/own-net.js
    T = {'t_table': net.table.rows(), 't_seat': net.seat.rows(), 't_tile': net.tile.rows(), 't_corner_tile': net.corner_tile.rows(), 't_corner': net.corner.rows(), 't_tile_corner': net.tile_corner.rows(),
         't_road_corner': net.road_corner.rows(), 't_road': net.road.rows(), 't_rob': net.rob, 't_rob_corner': net.rob_corner}
    if net.nA: T['t_aid_seat'] = net.aid_seat.rows()
    if net.race: T['t_aid_corner'] = net.aid_corner.rows()
    for k in ('table', 'seat', 'tile', 'corner', 'road'): T['b_' + k] = getattr(net, 'b_' + k)
    for k, p in net.state_dict().items():
        if k.split('.')[0] in ('in_table', 'in_seat', 'in_tile', 'in_corner', 'road_a', 'road_b', 'layers', 'out_norm', 'trunk1', 'trunk2', 'misc', 'query', 'value'): T[k] = p
    head, blob, at = {}, [], 0
    for k, p in T.items():
        a = p.detach().float().cpu().contiguous().numpy().astype('<f4'); head[k] = {'shape': list(a.shape), 'at': at}; blob.append(a.tobytes()); at += a.nbytes
    h = json.dumps({'cfg': net.cfg, 'schema': {k: v for k, v in net.info['schema'].items() if k != 'all_aids'}, 'tensors': head}, separators=(',', ':')).encode()
    with open(path, 'wb') as f: f.write(b'OWN1' + struct.pack('<I', len(h)) + h + b'\0' * (-(8 + len(h)) % 4) + b''.join(blob))


def main():
    ap = argparse.ArgumentParser(); A = ap.add_argument
    A('--random'); A('--answers'); A('--info'); A('--size', default='S'); A('--seed', type=int, default=1); A('--x'); A('--out'); A('--fault', type=int, default=0); A('--more', type=int, default=0)  # more = bytes of aids a row
    A('--aids')  # a JSON file: CatanOwnAids.schema(groups)
    o = ap.parse_args(); info = json.load(open(o.info)); torch.manual_seed(o.seed)
    if o.aids: info['schema']['aids'] = json.load(open(o.aids))
    if o.random:
        net = Net(info, SIZES[o.size])
        for p in net.parameters():  # every weight must matter
            if p.abs().max() == 0: nn.init.normal_(p, std=0.2)
        torch.save({'cfg': net.cfg, 'net': net.state_dict()}, o.random + '.pt'); export(net, o.random)
        print(json.dumps({'size': o.size, 'weights': sum(p.numel() for p in net.parameters())})); return
    ck = torch.load(o.answers + '.pt', weights_only=True); net = Net(info, ck['cfg']); net.load_state_dict(adapt(net, ck['net'])); net.eval()
    L = info['length']; x = torch.from_numpy(np.fromfile(o.x, np.uint8).reshape(-1, L + o.more)); out = []
    if o.fault:  # planted: two neighbouring fields swapped, which the comparison must notice
        x = x.clone(); x[:, [0, 1]] = x[:, [1, 0]]
    with torch.no_grad():
        for i in range(0, len(x), 256):
            l, v = net(x[i:i + 256]); out.append(torch.cat([l, torch.sigmoid(v)[:, None]], 1).numpy())
    np.concatenate(out).astype('<f4').tofile(o.out)


if __name__ == '__main__': main()
