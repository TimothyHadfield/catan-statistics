// Our own network's input and moves at tables of 5 and 6 (js/own/big-encode.js, docs/big-seats-plan.md). FAULT=seat (owners counted modulo 4, as in
// own-encode.js), FAULT=phase (the building phase not told), FAULT=base (one more field changed at every table), FAULT=peek (a hidden hand in
// the input), FAULT=moves (cards offered in the building phase) must each fail. The weights themselves: tools/own/big-net.js --same and --agree.
'use strict';
const test = require('node:test'), assert = require('node:assert'), E = require('../js/engine.js'), AD = require('../js/adapter.js'), Hard = require('./hard-2026-12.js'), { mulberry } = require('./arena.js');
const Old = require('../js/own/own-encode.js'), B = require('../tools/own/big-load.js'), { seats, info } = require('../tools/own/big-net.js'), FAULT = process.env.FAULT || '', N = Object.assign({}, B.N);
const I = Object.fromEntries(N.SCHEMA.table.map((f, i) => [f[0], i])), T = N.SCHEMA.table.length;
if (FAULT === 'seat' || FAULT === 'phase' || FAULT === 'base' || FAULT === 'peek') N.encode = (vw, me, sit, m) => {
  const x = B.N.encode(vw, me, sit, m); if (FAULT === 'base') x[I.turns]++; if (FAULT === 'phase' && vw.phase === 'build') x[I.phase] = 5; if (FAULT === 'peek' && hidden) x[I.dice] = hidden.players[(me + 1) % vw.n].res[0];
  if (FAULT === 'seat' && vw.rules.big) { const y = Old.encode(vw, me, sit, m), at = T + vw.n * N.SCHEMA.seat.length + 31; x.set(y.subarray(at), at); } return x;
};
if (FAULT === 'moves') N.moves = (vw, me, sit) => B.N.moves(vw.phase === 'build' ? { ...vw, phase: 'main' } : vw, me, sit);
let hidden = null;

// every position of a few games: each(st, seat, notes of that seat)
function games(n, count, each) {
  for (let g = 0; g < count; g++) { let st = E.newGame(seats(n), {}, 40 + g); const rng = mulberry(g + 1), notes = seats(n).map(() => N.freshNotes(n)); for (let i = 0; st.phase !== 'over'; i++) { for (let p = 0; p < n; p++) { N.follow(st, p, notes[p]); each(st, p, notes[p], i); } const p = E.actors(st)[0]; st = E.apply(st, p, Hard.choose(st, p, rng)); } }
}
const sitOf = (st, m) => (st.phase === 'trade' ? { draft: m.draft, offer: st.offer } : { draft: m.draft });

test('3 and 4 players: byte for byte the old input, the same moves, and every old value keeps its number', () => {
  let n4 = 0; for (const n of [3, 4]) games(n, 2, (st, p, m, i) => { if (i % 3) return; const vw = AD.seatView(st, p), s = sitOf(st, m); assert.deepStrictEqual(Buffer.from(N.encode(vw, p, s, m)), Buffer.from(Old.encode(vw, p, s, m))); if (E.actors(st).includes(p)) assert.deepStrictEqual(N.moves(vw, p, s), Old.moves(vw, p, s)); n4++; });
  assert.ok(n4 > 500, n4); Old.SCHEMA.table.forEach((f, i) => { const g = N.SCHEMA.table[i]; assert.ok(g[0] === f[0] && g[1] >= f[1]); assert.deepStrictEqual(g[2], f[2]); }); assert.deepStrictEqual(N.SCHEMA.phases.slice(0, 12), Old.SCHEMA.phases);
});

test('5 and 6 players: owner of every town and road, bank, deck and phase can be read back from the input', () => {
  for (const n of [5, 6]) { const L = info(n).length, seen = {}; let far = 0;
    games(n, 2, (st, p, m, i) => {
      if (i % 4 && st.phase !== 'build') return; const vw = AD.seatView(st, p), x = N.encode(vw, p, sitOf(st, m), m), g = E.geo(st), atV = T + n * N.SCHEMA.seat.length + 1 + g.HEXES.length, atE = atV + g.V.length; assert.strictEqual(x.length, L);
      st.vOwner.forEach((o, v) => { const c = Math.floor(x[atV + v] / 25), near = x[atV + v] % 5; if (o < 0) { assert.ok(c === 0 || c === 9); return; }
        const late = c >= 3 && near === 1, k = late ? c - 3 : c - 1; assert.strictEqual((late ? 4 : 0) + Math.floor(k / 2), (o - p + n) % n); assert.strictEqual(k % 2 + 1, st.vLevel[v]); if (late) far++; });
      st.eOwner.forEach((o, e) => assert.strictEqual(Math.floor(x[atE + e] / 7), o < 0 ? 0 : 1 + (o - p + n) % n));
      for (let r = 0; r < 5; r++) assert.strictEqual(x[I['bank' + r]], st.bank[r]); assert.strictEqual(x[I.deck], st.deck.length); if (st.phase === 'build') { assert.strictEqual(N.SCHEMA.phases[x[I.phase]], 'build'); seen.build = 1; } else assert.notStrictEqual(x[I.phase], 12);
      N.SCHEMA.table.forEach((f, k) => assert.ok(x[k] < f[1], f[0])); for (let v = atV; v < atE; v++) assert.ok(x[v] < N.SCHEMA.corner); for (let e = atE; e < L; e++) assert.ok(x[e] < N.SCHEMA.road);
    }); assert.ok(seen.build && far > 100, n + ': ' + far); }
});

test('the building phase: the moves are the engine\'s own list', () => {
  let c = 0; games(6, 3, (st, p, m) => { if (st.phase !== 'build' || E.actors(st)[0] !== p) return; const A = N.idsOf(st), num = a => (a.t === 'end' ? A.end : a.t === 'buy' ? A.buy : a.t === 'settle' ? A.settle + a.v : a.t === 'city' ? A.city + a.v : A.road + a.e); c++; assert.deepStrictEqual(N.moves(AD.seatView(st, p), p, { draft: m.draft }), E.legal(st, p).map(num).sort((a, b) => a - b)); }); assert.ok(c > 50, c);
});

test('seat-fair at 6: the input stays the same when the hidden cards are swapped', () => {
  let changed = 0; const rng = mulberry(4); games(6, 1, (st, p, m, i) => {
    if (i % 5) return; const k = JSON.parse(JSON.stringify(st)), o = [0, 1, 2, 3, 4, 5].filter(q => q !== p), pool = o.flatMap(q => k.players[q].res.flatMap((c, r) => Array(c).fill(r))), dev = o.flatMap(q => k.players[q].dev).concat(k.deck), mix = l => { for (let j = l.length - 1; j > 0; j--) { const z = Math.floor(rng() * (j + 1)); [l[j], l[z]] = [l[z], l[j]]; } }; mix(pool); mix(dev);
    for (const q of o) { const Q = k.players[q], s = E.sum(Q.res), d = Q.dev.length, f = Q.fresh.length; Q.res = [0, 0, 0, 0, 0]; pool.splice(0, s).forEach(r => { Q.res[r]++; }); Q.dev = dev.splice(0, d); Q.vpCards = Q.dev.filter(c => c === 'V').length; Q.fresh = Q.dev.slice(0, f); } k.deck = dev;
    if (JSON.stringify(k.players) !== JSON.stringify(st.players)) changed++; const see = s => { hidden = s; const x = N.encode(AD.seatView(s, p), p, sitOf(st, m), m); hidden = null; return Buffer.from(x).toString('hex'); }; assert.strictEqual(see(k), see(st));
  }); assert.ok(changed > 100, changed);
});

// big-data.js itself throws when the questions lead to another move than v4.2's. FAULT=lead: the target is another allowed answer
test('games of v4.2 written down as questions (tools/own/big-data.js): every row fits the schema, the target is among the allowed answers', () => {
  const D = require('../tools/own/big-data.js'), A = require('../tools/own/ask.js'), D0 = require('../tools/own/data.js'); let builds = 0, moves = 0, out = 0;
  for (const n of [5, 6]) { const g = D.play(40990000 + n, n, 'b2'), L = info(n).length; moves += g.led; for (const k in g.skipped) out += g.skipped[k];
    for (const l of g.rows) for (const [x, pick, , phase, flag, , ok, p] of l) { assert.strictEqual(x.length, L); N.SCHEMA.table.forEach((f, k) => assert.ok(x[k] < f[1], f[0])); assert.strictEqual(x[I.phase] === 12, phase === 12); const to = FAULT === 'lead' ? ok[(ok.indexOf(pick) + 1) % ok.length] : pick; if (flag) assert.ok(p[ok.indexOf(to)] > 0.01, 'the target is not the move v4.2 made'); assert.ok(Math.abs(p.reduce((a, b) => a + b, 0) - 1) < 1e-3); if (phase === 12) builds++; }
    const b = D0.pack(40990000 + n, g.rows, g.st); assert.strictEqual(b.x.length, b.n * L); assert.strictEqual(b.m.length, b.n * 16); }
  assert.ok(A.fits && builds > 20 && moves > 300, `${builds} ${moves}`); assert.ok(out < 0.15 * moves, `${out} of ${moves} moves left out`);
});

test('whole games of 5 and 6 with the player and the look-ahead, a stand-in for the net in every seat', () => {
  const rng = mulberry(9), net = { run: (x, g, n) => ({ logits: Float32Array.from({ length: 2 * g.V.length + g.E.length + g.HEXES.length + 2 * n + 79 }, () => rng() * 2), value: rng() }) };
  for (const n of [5, 6]) { let st = E.newGame(seats(n), { vp: 8 }, 12), built = 0, looked = 0; const plain = B.Player.make(B.Player.brain(net), { quick: true }), deep = B.Deep.make(net, { plans: { all: { top: 2, worlds: 1, rounds: 1, min: 0, sure: 1 } }, looks: 1 }), ctx = seats(n).map(() => ({ memory: new Map() }));
    for (let i = 0; st.phase !== 'over' && i < 2500; i++) { const p = B.Deep.actor(st), a = (i % 40 === 0 || (st.phase === 'build' && i % 5 === 0) ? deep : plain).choose(st, p, rng, ctx[p]); if (st.phase === 'build') built++; st = E.apply(st, p, a); for (let q = 0; q < n; q++) B.Deep.follow(st, q, ctx[q]); } looked = deep.stats.looked; assert.ok(built > 20 && looked > 5, `${n}: ${built} ${looked}`); }
});
