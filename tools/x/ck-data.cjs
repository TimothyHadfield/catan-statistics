// Cities and Knights: games to learn from. Every position before a roll is written down from every seat, with who won.
//   node tools/x/ck-data.cjs --out data/part-0.bin --range 0 100 [--seed 1] [--keep 0.25] [--n 0] [--mix 0.3] [--ap net=nets/x.json,W=2] [--eps 0.03]
// --n 0 = tables of 3 and 4 (and a few of 5 and 6). --mix = share of seats played by the frozen first version.
// File: 32-bit floats, per row: the game number + seat / 8, the result (1 = this seat won), rounds still to go, then feats().
'use strict';
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '../..');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1]; };
const E = require(path.join(ROOT, 'js/engine.js')), CG = require(path.join(ROOT, 'js/adapter.js')); require(path.join(ROOT, 'js/x/ck.js'));
const { mulberry } = require(path.join(ROOT, 'tests/x-base-kit.cjs')), NEW = require(path.join(ROOT, 'js/x/ck-ai.js')), OLD = require(path.join(ROOT, 'tests/ck-ai-old.js'));
if (arg('ap')) NEW.tune(Object.fromEntries(arg('ap').split(',').map(x => { const [k, v] = x.split('='); return [k, isNaN(+v) ? v : +v]; })));
const ri = process.argv.indexOf('--range'), from = +process.argv[ri + 1], to = +process.argv[ri + 2], seed = +arg('seed', 1), keep = +arg('keep', 0.25), mix = +arg('mix', 0), eps = +arg('eps', 0.03), NF = NEW.NF, W = NF + 3;
let who = []; E.X.ai('ck', { choose: (next, st, p, rng) => (who[p] ? OLD : NEW).choose(next, st, p, rng) });
const F = new Float64Array(NF), t0 = Date.now(), out = fs.openSync(arg('out'), 'w'); let rows = 0, wins = [0, 0], seats = [0, 0], turns = 0;
// --gift 0.05: now and then somebody gets or loses something by pure luck (cards, a road, a knight, a level, a wall, a point), so
// the net learns what a thing is worth by itself, not only that good players have it
const gift = +arg('gift', 0), T = require(path.join(ROOT, 'js/x/ck.js'));
function luck(st, rng) {
  const p = Math.floor(rng() * st.n), D = st.x.ck, res = st.players[p].res, any = L => L[Math.floor(rng() * L.length)], mine = D.kn.filter(k => k.p === p);
  switch (Math.floor(rng() * 8)) {
    case 0: case 1: { const lose = rng() < 0.5; for (let c = 1 + Math.floor(rng() * 3); c > 0; c--) { const L = res.map((_, r) => r).filter(r => (lose ? res[r] : st.bank[r]) > 0); if (!L.length) break; const r = any(L); res[r] += lose ? -1 : 1; st.bank[r] -= lose ? -1 : 1; } break; }
    case 2: case 3: { const k = any(mine); if (k) k.on = k.on ? 0 : 1; break; }
    case 4: if (mine.length && rng() < 0.5) { const k = any(mine); D.kn = D.kn.filter(j => j !== k); } else if (mine.filter(k => k.s === 1).length < 2) { const L = []; st.eOwner.forEach((o, e) => { if (o === p) for (const v of E.geo(st).E[e].v) if (st.vOwner[v] < 0 && !D.kn.some(k => k.v === v)) L.push(v); }); if (L.length) D.kn.push({ p, v: any(L), s: 1, on: rng() < 0.5 ? 1 : 0, rest: 0, up: 0 }); } break;
    case 5: if (E.roadsLeft(st, p) > 0) { const L = E.legalRoads(st, p); if (L.length) st.eOwner[any(L)] = p; } break;
    case 6: { const k = Math.floor(rng() * 3); if (D.lvl[p][k] < 3) D.lvl[p][k]++; break; }
    case 7: if (rng() < 0.5) { if (E.vp(st, p) < 11) D.def[p]++; } else { const L = T.corners(st, p, 2).filter(v => !D.walls.includes(v)); if (L.length && T.wallsOf(st, p) < 3) D.walls.push(any(L)); } break;
  }
  E.updateLongest(st);
}
for (let i = from; i < to; i++) {
  const rng = mulberry((seed * 100003 + i) * 7919), n = +arg('n', 0) || [4, 4, 4, 3, 3, 4, 3, 5, 4, 3, 4, 6][i % 12];
  who = Array.from({ length: n }, () => rng() < mix); if (who.every(Boolean) && mix < 1) who[Math.floor(rng() * n)] = false;
  let st = E.newGame(who.map((_, k) => ({ name: 'P' + k, kind: 'cpu', level: 'hard' })), { vp: 13, first: Math.floor(rng() * n), x: { ck: {} } }, (seed * 1000003 + i * 97) >>> 0); st.stats = null;
  const R = []; let last = -1, k = 0;
  while (st.phase !== 'over') {
    if (st.phase === 'roll' && st.turns !== last) { last = st.turns; st.hist = undefined; if (rng() < gift) { luck(st, rng); if (st.players.some((_, p) => E.vp(st, p) >= st.rules.vp)) break; } for (let p = 0; p < n; p++) if (rng() < keep) { NEW.feats(st, p, ((p - st.turn + n) % n) + 1, F); const r = new Float32Array(W); r[0] = i + p / 8; r[1] = p; r[2] = st.turns; r.set(F, 3); R.push(r); } }
    const L = E.actors(st), p = L[k++ % L.length]; let m = null;
    if (st.phase === 'main' && rng() < eps) { const O = E.legal(st, p).filter(a => a.t !== 'bank' && a.t !== 'end'); if (O.length) m = O[Math.floor(rng() * O.length)]; } // now and then something else
    st = E.apply(st, p, m || CG.game.bot({ state: st }, p, rng));
  }
  if (st.phase !== 'over') continue; // won by luck alone: nothing to learn
  for (const r of R) { r[1] = r[1] === st.winner ? 1 : 0; r[2] = (st.turns - r[2]) / n; } rows += R.length; turns += st.turns;
  who.forEach((o, p) => { seats[o ? 1 : 0]++; if (p === st.winner) wins[o ? 1 : 0]++; });
  if (R.length) fs.writeSync(out, Buffer.concat(R.map(r => Buffer.from(r.buffer))));
}
fs.closeSync(out);
console.log(JSON.stringify({ games: to - from, rows, turns: turns / (to - from), newWins: wins[0] / (seats[0] || 1), oldWins: wins[1] / (seats[1] || 1), s: (Date.now() - t0) / 1000, refused: CG.refused.n, last: CG.refused.last }));
