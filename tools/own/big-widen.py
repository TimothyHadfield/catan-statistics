# Our 4-player network's weights carried over to tables of 5 and 6 (docs/big-seats-plan.md). Nothing is learned here.
#   node tools/own/big-net.js --info 6 > big6.json;  node tools/own/data.js --info > base.json
#   python tools/own/big-widen.py --net net.pt --base base.json --big big6.json --out wide [--fault 1]      -> wide.pt (to train on), wide.bin (for JS)
# A switch that exists in both inputs keeps its weights. A new one starts as a copy of the nearest thing the net knows (LIKE below); so do
# the switches that were there but never lit at a table of 4. None of them can light up at 4 players: there the answers don't change.
import argparse, json, os, sys
import torch
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from model import Net, export

# seat 4 after me starts as seat 2 (somewhere in the middle), seat 5 as seat 3 (the one before me)
LIKE = {'rel': {4: 2, 5: 3}, 'first': {4: 2, 5: 3}, 'from': {5: 3, 6: 4}, 'seats': {5: 4, 6: 4}, 'phase': {'build': 'main'}}


def columns(S, part):  # every switch or number of the table or seat fields: (field, which value or step) -> its column
    at, out = 0, {}
    for name, r, k in S[part]:
        for i in range(r if k == 'hot' else int(r - 1).bit_length() if k == 'bits' else len(k)): out[name, i] = at; at += 1
    return out, at


def widen(net, old, new, fault=0):
    S0, S1 = old['schema'], new['schema']; out = {k: v.clone() for k, v in net.items()}; PH = S1['phases']
    for part, key in (('table', 'table.w'), ('seat', 'seat.w')):
        a, na = columns(S0, part); b, nb = columns(S1, part); w = net[key]; assert w.shape[0] == na, key; u = torch.zeros(nb, w.shape[1])
        for (name, i), c in b.items():
            like = LIKE.get(name, {}); j = PH.index(like[PH[i]]) if name == 'phase' and PH[i] in like else like.get(i, i); u[c] = w[a[name, j]]
        if fault and part == 'table': u[b['hand0', 0]] = w[a['hand1', 0]]  # planted: wood counted as brick
        out[key] = u
    for key in ('corner_tile.w', 'corner.w'): w = net[key]; out[key] = torch.cat([w, w[[5, 6, 7, 8]]])  # columns 1-8 = town, city of me and seats 1, 2, 3: seat 4 from seat 2, seat 5 from seat 3
    for key in ('road_corner.w', 'road.w'): w = net[key]; out[key] = torch.cat([w, w[[3, 4]]])
    return out


def main():
    ap = argparse.ArgumentParser(); A = ap.add_argument
    A('--net', required=True); A('--base', required=True); A('--big', required=True); A('--out', required=True); A('--fault', type=int, default=0)
    o = ap.parse_args(); ck = torch.load(o.net, weights_only=False); old, new = json.load(open(o.base)), json.load(open(o.big))
    Net(old, ck['cfg']).load_state_dict(ck['net']); w = widen(ck['net'], old, new, o.fault); net = Net(new, ck['cfg']); net.load_state_dict(w); net.eval()
    torch.save({'cfg': ck['cfg'], 'net': net.state_dict()}, o.out + '.pt'); export(net, o.out + '.bin')
    print(json.dumps({'weights before': sum(v.numel() for v in ck['net'].values()), 'after': sum(v.numel() for v in w.values()), 'fault': o.fault}))


if __name__ == '__main__': main()
