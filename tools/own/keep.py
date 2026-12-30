# Are these training files whole, and do they fit the network's input of today? (docs/copy-lookahead-plan.md: the old Good Settler choices are
# deleted by GitHub after 30 days; the workflow copy.yml looks at them with this and keeps them for 90 more.)
#   python tools/own/keep.py DIR --info info.json [--least 25000000] [--out keep.json]       exit code 1 when anything is wrong
import argparse, hashlib, json, os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from train import META, files, held


def look(base, info):
    h = json.load(open(base + '.json')); L = info['length']; assert h['info']['schema'] == info['schema'] and h['info']['length'] == L, 'other input fields'
    size = {k: os.path.getsize(f'{base}.{k}') for k in 'xmiq'}; m = np.fromfile(base + '.m', META); c = (m['flags'] & 1) == 1
    assert len(m) == h['questions'] and size['x'] == len(m) * L and size['m'] == len(m) * 16, 'questions do not add up'; labels = int(m['n'][c].astype(np.int64).sum())
    assert int(c.sum()) == h['choices'] and size['q'] == labels and size['i'] == 2 * labels, 'choices do not add up'
    i, q = np.fromfile(base + '.i', '<u2'), np.fromfile(base + '.q', np.uint8); at = np.concatenate([[0], np.cumsum(m['n'][c].astype(np.int64))])[:-1]
    assert i.max() < info['moves'], 'no such move'; s = np.add.reduceat(np.exp(q / -16.0), at); assert (np.abs(s - 1) < 0.15).all(), 'shares do not add up to 1'
    assert ((m['pick'] < info['moves']).all() and (m['won'] < 2).all() and (m['seat'] < 4).all()), 'broken rows'; f = hashlib.sha256()
    for k in 'xmiq':
        with open(f'{base}.{k}', 'rb') as g:
            for b in iter(lambda: g.read(1 << 24), b''): f.update(b)
    return dict(questions=len(m), choices=int(c.sum()), held=int(held(m['game'][c]).sum()), games=len(np.unique(m['game'])), won=round(float(m['won'].mean()), 4), sha256=f.hexdigest())


def main():
    ap = argparse.ArgumentParser(); A = ap.add_argument; A('dir'); A('--info', required=True); A('--least', type=float, default=0); A('--out'); o = ap.parse_args(); info = json.load(open(o.info)); R, bad = {}, 0
    for f in files([o.dir]):
        try: R[os.path.relpath(f, o.dir)] = look(f, info)
        except (AssertionError, ValueError, KeyError) as e: bad += 1; print(f'BROKEN {f}: {e}')
    n = sum(r['choices'] for r in R.values()); s = f"**{len(R)} files whole, {bad} broken: {n} choices, {sum(r['questions'] for r in R.values())} questions, {sum(r['games'] for r in R.values())} games, {sum(r['held'] for r in R.values())} choices on boards held out**"; print(s)
    if os.environ.get('GITHUB_STEP_SUMMARY'): open(os.environ['GITHUB_STEP_SUMMARY'], 'a').write(s + '\n')
    if o.out: json.dump(R, open(o.out, 'w'), indent=1)
    sys.exit(1 if bad or not R or n < o.least else 0)


if __name__ == '__main__': main()
