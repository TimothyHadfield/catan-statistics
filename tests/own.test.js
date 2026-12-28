// Our own network (docs/own-net-plan.md): input, moves, notes, the player and the way Good Settler is asked. Its real weights only
// exist on the runners, so nets here answer at random; PyTorch against JavaScript is tools/own/agree.js.
'use strict';
const test = require('node:test'), assert = require('node:assert');
const E = require('../js/engine.js'), AD = require('../js/adapter.js'), Hard = require('./hard-2026-12.js'), M = require('../tools/match/map.js');
const N = require('../js/own/own-encode.js'), Player = require('../js/own/own-player.js'), GsPlayer = require('../js/gs/gs-player.js'), GN = require('../js/gs/gs-encode.js');
const T = require('../tools/own/teacher.js'), Data = require('../tools/own/data.js'), { mulberry } = require('./arena.js');

const newGame = (seed, theirs) => { const st = E.newGame([0, 1, 2, 3].map(i => ({ name: 'P' + i, kind: 'cpu', level: 'hard' })), {}, seed); if (theirs) st.ports = st.ports.map((p, i) => ({ e: M.ports[i], type: p.type })); return st; };
// a stand-in for Good Settler's net: quick, depends on every input and on its memory
const quick = () => { const w = Float32Array.from({ length: 1147 }, mulberry(77)); return { MEMORY: 256, bits: 0, run: (x, h) => { let s = h[0]; for (let i = 0; i < x.length; i++) if (x[i]) s = (s * 1.37 + x[i] * w[i]) % 97; const r = mulberry(Math.round(s * 1e6)); return { logits: Float32Array.from({ length: 286 }, () => r() * 3), value: 0, h: Float32Array.from(h, (v, i) => (i ? v : s)) }; } }; };

test('asked through our player, Good Settler plays the same games as its own port', () => {
  const net = quick(), a = GsPlayer.make(net), b = Player.make(T.teacher(net)); let moves = 0, asked = 0;
  for (let g = 0; g < 5; g++) {
    let st = newGame(70 + g, g % 2); const ca = [0, 1, 2, 3].map(() => ({ memory: new Map(), trace: () => { asked++; } })), cb = [0, 1, 2, 3].map(() => ({ memory: new Map(), trace: () => { asked--; } })), rng = mulberry(g);
    for (let i = 0; st.phase !== 'over' && i < 1500; i++) {
      const p = T.actor(st), x = a.choose(st, p, rng, ca[p]), y = b.choose(st, p, rng, cb[p]); assert.deepStrictEqual(y, x, 'game ' + g + ' move ' + i); moves++;
      st = E.apply(st, p, x); for (let q = 0; q < 4; q++) { a.observe(st, q, ca[q]); b.observe(st, q, cb[q]); }
    }
    assert.strictEqual(asked, 0, 'as many questions');
  }
  assert.ok(moves > 1500);
});

test('the moves offered are the same list as in Good Settler\'s numbering, for every kind of question', () => {
  const rng = mulberry(5), wild = Player.make({ everyOffer: true, ask: vw => ({ logits: Float32Array.from({ length: 286 }, () => rng()), value: 0 }) }), seen = {};
  for (let g = 0; g < 4; g++) {
    let st = newGame(20 + g); const ctx = [0, 1, 2, 3].map(() => ({ memory: new Map(), trace: t => {
      const map = T.moveMap(N.idsOf(t.vw), t.me); assert.deepStrictEqual(t.legal.map(a => map[a]).sort((a, b) => a - b), GN.moves(t.vw, t.me, T.theirSit(t.sit))); seen[Data.phaseOf(t)] = 1;
    } }));
    for (let i = 0; st.phase !== 'over' && i < 900; i++) { const p = T.actor(st), a = rng() < 0.6 || st.phase === 'setup' ? wild.choose(st, p, rng, ctx[p]) : Hard.choose(st, p, rng); st = E.apply(st, p, a); for (let q = 0; q < 4; q++) wild.observe(st, q, ctx[q]); }
  }
  for (const k of N.SCHEMA.phases) assert.ok(seen[k], k);
});

// swap what the seat can't see: the other hands among themselves (same sizes), their dev cards with the deck
function swapHidden(st, p, rng) {
  const k = JSON.parse(JSON.stringify(st)), o = [0, 1, 2, 3].filter(q => q !== p), pool = o.flatMap(q => k.players[q].res.flatMap((c, r) => Array(c).fill(r))), dev = o.flatMap(q => k.players[q].dev).concat(k.deck);
  const mix = l => { for (let j = l.length - 1; j > 0; j--) { const z = Math.floor(rng() * (j + 1)); [l[j], l[z]] = [l[z], l[j]]; } }; mix(pool); mix(dev);
  for (const q of o) { const Q = k.players[q], s = E.sum(Q.res), d = Q.dev.length, f = Q.fresh.length; Q.res = [0, 0, 0, 0, 0]; pool.splice(0, s).forEach(r => { Q.res[r]++; }); Q.dev = dev.splice(0, d); Q.vpCards = Q.dev.filter(c => c === 'V').length; Q.fresh = Q.dev.slice(0, f); }
  k.deck = dev; for (const e of k.log) if (e.k === 'robber' && e.p !== p && e.from !== p && e.from >= 0) e.r = (e.r + 1 + Math.floor(rng() * 4)) % 5; // the card of a steal between others
  k.seed = Math.floor(rng() * 1e9); return k;
}
test('seat-fair: input, moves and notes stay the same when the hidden cards are swapped', () => {
  let changed = 0, steals = 0; const rng = mulberry(4), kinds = {};
  for (let g = 0; g < 3; g++) {
    let st = newGame(9 + g); const notes = [0, 1, 2, 3].map(() => N.freshNotes(4)), other = [0, 1, 2, 3].map(() => N.freshNotes(4));
    for (let i = 0; st.phase !== 'over' && i < 900; i++) {
      for (let p = 0; p < 4; p++) { // every seat, on or off turn, the notes kept from the swapped tables only
        const k = swapHidden(st, p, rng); if (JSON.stringify(k.players) !== JSON.stringify(st.players)) changed++; const l = st.log[st.log.length - 1]; if (l && l.k === 'robber' && l.from >= 0 && l.p !== p && l.from !== p) steals++;
        N.follow(st, p, notes[p]); N.follow(k, p, other[p]); assert.deepStrictEqual(other[p], notes[p]);
        const sit = st.phase === 'trade' ? { draft: notes[p].draft, offer: st.offer } : { draft: notes[p].draft }, see = (s, m) => { const vw = AD.seatView(s, p); return Buffer.from(N.encode(vw, p, sit, m)).toString('hex'); };
        assert.strictEqual(see(k, other[p]), see(st, notes[p])); if (E.actors(st).includes(p)) { kinds[st.phase] = 1; assert.deepStrictEqual(N.moves(AD.seatView(k, p), p, sit), N.moves(AD.seatView(st, p), p, sit)); }
      }
      const p = E.actors(st)[0]; st = E.apply(st, p, Hard.choose(st, p, rng));
    }
  }
  assert.ok(changed > 1000 && steals > 20, changed + ' ' + steals); for (const k of ['setup', 'roll', 'main', 'robber', 'trade', 'discard']) assert.ok(kinds[k], k);
});

test('the notes about others\' cards fit what everyone can count, and beat a guess by hand size', () => {
  let err = 0, base = 0, n = 0; const rng = mulberry(8);
  for (let g = 0; g < 4; g++) {
    let st = newGame(200 + g); const m = N.freshNotes(4);
    for (let i = 0; st.phase !== 'over' && i < 900; i++) {
      N.follow(st, 0, m); const vw = AD.seatView(st, 0), h = N.hands(vw, 0, m, vw.players[0].res, vw.bank);
      const left = [0, 1, 2, 3, 4].map(r => 19 - st.bank[r] - st.players[0].res[r]), all = left.reduce((a, b) => a + b, 0);
      for (let p = 1; p < 4; p++) { const s = E.sum(st.players[p].res); assert.ok(Math.abs(h[p].reduce((a, b) => a + b, 0) - s) < 1e-6); for (let r = 0; r < 5; r++) { err += Math.abs(h[p][r] - st.players[p].res[r]); base += Math.abs((all ? left[r] / all : 0) * s - st.players[p].res[r]); n++; } }
      const p = E.actors(st)[0]; st = E.apply(st, p, Hard.choose(st, p, rng));
    }
  }
  assert.ok(err < base * 0.4, `off by ${(err / n).toFixed(3)} a kind, by hand size alone ${(base / n).toFixed(3)}`);
});

test('no place numbers: a board turned by a sixth gives the same tiles, corners and roads in other places', () => {
  const g = E.G, S = Math.sqrt(3) / 2, turn = p => ({ x: p.x / 2 - S * p.y, y: S * p.x + p.y / 2 }), at = (l, p) => l.findIndex(q => Math.hypot(q.x - p.x, q.y - p.y) < 1e-3);
  const v = g.V.map(p => at(g.V, turn(p))), h = g.HEXES.map(p => at(g.HEXES, turn(p))), e = g.E.map(x => g.E.findIndex(y => y.v.includes(v[x.v[0]]) && y.v.includes(v[x.v[1]])));
  let st = newGame(31); const rng = mulberry(2); for (let i = 0; i < 260 && st.phase !== 'over'; i++) { const p = E.actors(st)[0]; st = E.apply(st, p, Hard.choose(st, p, rng)); }
  const move = (a, m) => { const o = a.slice(); a.forEach((x, i) => { o[m[i]] = x; }); return o; }, k = JSON.parse(JSON.stringify(st));
  Object.assign(k, { hexRes: move(st.hexRes, h), hexNum: move(st.hexNum, h), vOwner: move(st.vOwner, v), vLevel: move(st.vLevel, v), eOwner: move(st.eOwner, e), robber: h[st.robber], ports: st.ports.map(p => ({ e: e[p.e], type: p.type })) });
  const m = N.freshNotes(4), a = N.encode(AD.seatView(st, 1), 1, { draft: m.draft }, m), b = N.encode(AD.seatView(k, 1), 1, { draft: m.draft }, m), from = N.SCHEMA.table.length + 4 * N.SCHEMA.seat.length;
  assert.deepStrictEqual(a.slice(0, from), b.slice(0, from)); assert.strictEqual(b[from], h[a[from]]);
  const A = from + 1; for (let i = 0; i < 19; i++) assert.strictEqual(b[A + h[i]], a[A + i]); for (let i = 0; i < 54; i++) assert.strictEqual(b[A + 19 + v[i]], a[A + 19 + i]); for (let i = 0; i < 72; i++) assert.strictEqual(b[A + 73 + e[i]], a[A + 73 + i]);
});

test('other tables give a valid input too: 3 and 6 players', () => {
  for (const n of [3, 6]) { const st = E.newGame(Array.from({ length: n }, (_, i) => ({ name: 'P' + i, kind: 'cpu', level: 'hard' })), {}, 3), vw = AD.seatView(st, 0), g = E.geo(st), m = N.freshNotes(n); assert.strictEqual(N.encode(vw, 0, { draft: m.draft }, m).length, N.size(g.V.length, g.E.length, g.HEXES.length, n)); assert.strictEqual(N.moves(vw, 0, { draft: m.draft }).length, g.V.length); }
});
