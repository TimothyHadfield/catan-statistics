// The widened network at tables of 5 and 6 (docs/big-seats-plan.md): is it the old one at 4, and do PyTorch and JavaScript agree at 5 and 6?
//   node tools/own/big-net.js --info 6                            input fields and board's shape for tools/own/model.py
//   node tools/own/big-net.js --same OLD.bin WIDE.bin [2000]      4 players: same picks and numbers as the old net (exit 1 if not)
//   node tools/own/big-net.js --make 6 400 FILE.x                 positions of every kind, for  python tools/own/model.py --answers
//   node tools/own/big-net.js --agree 6 WIDE.bin FILE.x FILE.y    PyTorch's numbers against JavaScript's (bar 0.0001)
//   node tools/own/big-net.js --try 6 WIDE.bin GAMES [SEED]       whole games, one against Hards. A REHEARSAL, never a result: seed 5129 only
'use strict';
const fs = require('fs'), B = require('./big-load.js'), E = require('../../js/engine.js'), Old = require('../../js/own/own-net.js'), OldN = require('../../js/own/own-encode.js'), { mulberry, wilson } = require('../../tests/arena.js');
const seats = n => Array.from({ length: n }, (_, i) => ({ name: 'P' + i, kind: 'cpu', level: 'hard' })), BAR = 1e-4;

function info(n) {
  const g = n > 4 ? E.BIG : E.G, nV = g.V.length, nE = g.E.length, nH = g.HEXES.length;
  return { schema: B.N.SCHEMA, seats: n, corners: nV, ends: g.E.map(e => e.v), hexVerts: g.hexVerts, length: B.N.size(nV, nE, nH, n), moves: 2 * nV + nE + nH + 2 * n + B.N.SCHEMA.misc };
}
// positions from games played by random answers and by Hard, so that every kind of question comes up (as agree.js make)
function make(count, n, seed) {
  const X = [], kinds = {}, rng = mulberry(seed || 7), Hard = require('../../js/ai.js'), wild = B.Player.make({ everyOffer: true, ask: vw => ({ logits: Float32Array.from({ length: B.N.idsOf(vw).count }, () => rng()), value: 0 }) });
  for (let g = 0; X.length < count; g++) {
    let st = E.newGame(seats(n), {}, 900 + g); const ctx = seats(n).map(() => ({ memory: new Map(), trace: t => { if (rng() < 0.2) { X.push(B.N.encode(t.vw, t.me, t.sit, t.notes)); const k = t.sit.answering ? 'answer' : t.sit.offer ? 'partner' : t.sit.steal ? 'steal' : t.vw.phase; kinds[k] = (kinds[k] || 0) + 1; } } }));
    for (let i = 0; st.phase !== 'over' && i < 900; i++) { const p = E.actors(st)[0], a = rng() < 0.4 || st.phase === 'setup' ? wild.choose(st, p, rng, ctx[p]) : Hard.choose(st, p, rng); st = E.apply(st, p, a); for (let q = 0; q < n; q++) wild.observe(st, q, ctx[q]); }
  }
  return { X: X.slice(0, count), kinds };
}
function same(oldBuf, newBuf, count) {
  const a = Old.load(oldBuf), b = B.Net.load(newBuf), { X, kinds } = require('./agree.js').make(count, 11, 4); let worst = 0, top = 0, exact = 0;
  for (const x of X) {
    const u = a.run(x, E.G, 4), v = b.run(x, E.G, 4); let m = Math.abs(u.value - v.value), i = 0, j = 0; u.logits.forEach((y, k) => { m = Math.max(m, Math.abs(y - v.logits[k])); if (y > u.logits[i]) i = k; if (v.logits[k] > v.logits[j]) j = k; });
    if (!(m <= worst)) worst = m; if (i === j) top++; if (m === 0) exact++;
  }
  return { positions: X.length, kinds, largest: worst, sameTop: top, toTheLastBit: exact, same: worst <= 1e-5 && top === X.length };
}
function agree(n, buf, x, y) {
  const I = info(n), g = n > 4 ? E.BIG : E.G, net = B.Net.load(buf), rows = x.length / I.length, W = I.moves + 1; let worst = 0; if (y.length !== rows * W) throw new Error('rows do not match');
  for (let i = 0; i < rows; i++) { const r = net.run(x.subarray(i * I.length, (i + 1) * I.length), g, n); let m = Math.abs(r.value - y[i * W + W - 1]); r.logits.forEach((v, k) => { m = Math.max(m, Math.abs(v - y[i * W + k])); }); if (!(m <= worst)) worst = m; }
  return { players: n, positions: rows, largest: worst, agree: worst <= BAR };
}
function tryOut(n, buf, games, seed) {
  const own = B.Player.make(B.Player.brain(B.Net.load(buf)), { quick: true, limits: [2, 99] }), Hard = require('../../tests/hard-2026-12.js'), c = { games: 0, won: 0, turns: 0, built: 0, asked: 0, passedWithMore: 0, vp: 0, offers: 0 };
  for (let g = 0; g < games; g++) {
    let st = E.newGame(seats(n), {}, (seed * 100003 + Math.floor(g / n)) >>> 0); const me = g % n, rng = seats(n).map((_, i) => mulberry(seed + g * 31 + i)), ctx = { memory: new Map() };
    while (st.phase !== 'over') { const p = E.actors(st)[0], a = p === me ? own.choose(st, p, null, ctx) : Hard.choose(st, p, rng[p]); if (p === me && st.phase === 'build') { c.asked++; if (a.t !== 'end') c.built++; } st = E.apply(st, p, a); own.observe(st, me, ctx); }
    c.games++; c.turns += st.turns; c.vp += E.vp(st, me); c.offers += st.stats[me].offer; if (st.winner === me) c.won++;
  }
  return { players: n, seed, games: c.games, 'won %': +(100 * c.won / games).toFixed(1), interval: wilson(c.won, games).map(v => +(100 * v).toFixed(1)), 'even share %': +(100 / n).toFixed(1), points: +(c.vp / games).toFixed(2), turns: +(c.turns / games).toFixed(1), 'building phases a game': +(c.asked / games).toFixed(1), 'of them built something': +(c.built / games).toFixed(1), offers: +(c.offers / games).toFixed(1) };
}
module.exports = { info, make, same, agree, tryOut, seats };
if (require.main === module) {
  const [what, a, b, c, d] = process.argv.slice(2), bad = ok => { if (!ok) process.exitCode = 1; };
  if (what === '--info') process.stdout.write(JSON.stringify(info(+a)));
  else if (what === '--same') { const r = same(B.buffer(a), B.buffer(b), +c || 2000); console.log(JSON.stringify(r)); bad(r.same); }
  else if (what === '--make') { const r = make(+b, +a); fs.writeFileSync(c, Buffer.concat(r.X)); console.log(JSON.stringify(r.kinds)); }
  else if (what === '--agree') { const f = B.buffer(d), r = agree(+a, B.buffer(b), new Uint8Array(B.buffer(c)), new Float32Array(f)); console.log(JSON.stringify(r)); bad(r.agree); }
  else if (what === '--try') console.log(JSON.stringify(tryOut(+a, B.buffer(b), +c, +d || 5129)));
  else throw new Error('see the top of this file');
}
