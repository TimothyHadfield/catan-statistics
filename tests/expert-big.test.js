// Expert at 5-6 player tables (docs/big-net-plan.md): the net's sizes come from the board, its fast forward pass equals the plain
// formula, the inputs stay inside the seat view, and the look-ahead plays the big game's real rules (after every turn each
// other seat may build once more: phase 'build').
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), path = require('path');
const E = require('../js/engine.js'), AI = require('../js/ai.js'), AD = require('../js/adapter.js'), NET = require('../js/expert-net.js'), XP = require('../js/expert.js');
const D = require('../tools/net-data.js');
const { mulberry } = require('./arena.js');

const table = (n, lv) => Array.from({ length: n }, (_, i) => ({ name: 'P' + i, kind: 'cpu', level: lv || 'hard' }));
function positions(n, seed, want, rules) { // tables of a Hard game where `want` holds
  let st = E.newGame(table(n), rules || {}, seed); const r = mulberry(seed), out = [];
  while (st.phase !== 'over') { if (want(st)) out.push(AI._x.cloneLite(st)); const p = E.actors(st)[0]; st = E.apply(st, p, AI.choose(st, p, r)); }
  return out;
}
const Y = NET.tableLayout(E.newGame(table(6), {}, 1));
function toy(flat, seed) { // a net with random weights for the big board
  const r = mulberry(seed || 3), h1 = 24, h2 = 16, h3 = 8, nf = Y.nf, w = k => Float32Array.from({ length: k }, () => (r() - 0.5) * 0.4);
  const t = { wf: w(nf * h1), wg: w(NET.NG * h1), b1: w(h1), w2: w(h2 * h1), b2: w(h2), w3: w(h3 * 2 * h2), b3: w(h3), w4: w(h3), b4: w(1) };
  if (flat) { t.ws = w(Y.NSHARED * h1); t.wo = w(Y.NOWN * h1); }
  return Object.assign({ nf, h1, h2, h3, vp: [8, 13], n: [5, 6], board: { nt: Y.nt, nv: Y.nv, ne: Y.ne, seats: Y.seats, nf }, t }, flat ? {} : { flat: 0 });
}
function plain(rec, M) { // the net written out as sums over its inputs
  const { h1, h2, h3, nf, t } = M, n = rec.n, hs = [], sc = [];
  for (let k = 0; k < n; k++) {
    const a = Array.from(t.b1), add = (w, col, x) => { for (let j = 0; j < h1; j++) a[j] += x * w[col * h1 + j]; };
    rec.G.forEach((x, i) => add(t.wg, i, x)); for (let i = 0; i < nf; i++) add(t.wf, i, rec.F[k * nf + i]);
    if (M.flat !== 0) {
      rec.tRes.forEach((x, h) => add(t.ws, h * 6 + x, 1)); rec.tNum.forEach((x, h) => add(t.ws, 30 * 6 + h * 13 + x, 1)); add(t.ws, 30 * 19 + rec.robber, 1);
      rec.port.forEach((x, v) => { if (x) add(t.ws, 30 * 20 + v * 6 + x - 1, 1); });
      rec.vRel.forEach((x, v) => { if (x !== 255) add(t.wo, v * 4 + (x === k ? 0 : 2) + rec.vLvl[v] - 1, 1); });
      rec.eRel.forEach((x, e) => { if (x !== 255) add(t.wo, 80 * 4 + e * 2 + (x === k ? 0 : 1), 1); });
    }
    hs.push(Array.from({ length: h2 }, (_, i) => Math.max(0, a.reduce((s, x, j) => s + Math.max(0, x) * t.w2[i * h1 + j], t.b2[i]))));
  }
  for (let k = 0; k < n; k++) {
    const c = hs[0].map((_, i) => hs.reduce((s, h, q) => s + (q === k ? 0 : h[i]), 0) / (n - 1)), x = hs[k].concat(c);
    sc.push(Array.from({ length: h3 }, (_, i) => Math.max(0, x.reduce((s, y, j) => s + y * t.w3[i * 2 * h2 + j], t.b3[i]))).reduce((s, z, i) => s + z * t.w4[i], t.b4[0]));
  }
  const mx = Math.max(...sc), e = sc.map(s => Math.exp(s - mx)), tot = e.reduce((a, b) => a + b, 0); return e.map(x => x / tot);
}
const known = st => st.players.map(P => ({ k: P.res, u: 0 }));

test('sizes come from the board; the shipped base net never answers a big table and the other way round', () => {
  assert.deepStrictEqual([Y.nt, Y.nv, Y.ne, Y.seats], [30, 80, 109, 6]); assert.strictEqual(Y.nf, NET.NF + NET.MORE.length);
  const M = toy(true), base = NET.loadW(require('../js/expert-net-w.js')), st = n => E.newGame(table(n), {}, 5);
  for (const n of [5, 6]) { assert.ok(NET.covers(st(n), M)); assert.ok(!NET.covers(st(n), base)); }
  for (const n of [3, 4]) { assert.ok(!NET.covers(st(n), M)); assert.ok(NET.covers(st(n), base)); }
  assert.throws(() => NET.forward(NET.encode(st(6), 0, null), base), /another board/); assert.throws(() => NET.forward(NET.encode(st(4), 0, null), M), /another board/);
});

test('fast forward pass = the plain formula, 5 and 6 seats, also when positions come back', () => {
  const T = [...positions(6, 61, s => s.phase === 'roll' && s.turns % 9 === 0), ...positions(5, 62, s => s.phase === 'roll' && s.turns % 9 === 0)];
  assert.ok(T.length > 15);
  for (const M of [toy(true), toy(false)]) for (let round = 0; round < 2; round++) T.forEach((st, i) => {
    const me = i % st.players.length, rec = NET.encode(st, me, known(st)), a = NET.forward(rec, M), b = plain(rec, M);
    assert.strictEqual(a.length, st.players.length); b.forEach((x, k) => assert.ok(Math.abs(x - a[k]) < 1e-9, `seat ${k}: ${a[k]} is not ${x}`));
  });
});

test('many hands of seats 5 and 6 at one table: a remembered chance is never given to another hand', () => {
  const st = positions(6, 63, s => s.turns === 40 && s.phase === 'roll')[0], M = toy(true), r = mulberry(8);
  for (let i = 0; i < 1500; i++) {
    st.players[4 + i % 2].res = [0, 0, 0, 0, 0].map(() => Math.floor(r() * 4));
    const rec = NET.encode(st, 0, known(st), 1), a = NET.forward(rec, M); if (i % 10 === 0) plain(rec, M).forEach((x, k) => assert.ok(Math.abs(x - a[k]) < 1e-9, 'hand ' + i));
  }
});

test('the extra inputs: production by kind and number, blocked tiles, seats 5 and 6', () => {
  const at = k => NET.NF + NET.MORE.indexOf(k);
  for (const st of positions(6, 64, s => s.phase === 'roll' && s.turns % 12 === 5)) {
    const g = E.geo(st), rec = NET.encode(st, 2, known(st));
    for (let q = 0; q < 6; q++) {
      const o = ((q - 2 + 6) % 6) * Y.nf, want = {}, turn = (q - st.turn + 6) % 6; let blocked = 0;
      st.vOwner.forEach((w, v) => { if (w === q) g.V[v].hexes.forEach(h => { if (st.hexRes[h] < 0) return; const k = 'y' + st.hexRes[h] + 'n' + st.hexNum[h]; want[k] = (want[k] || 0) + st.vLevel[v] / 2; if (h === st.robber) blocked += st.vLevel[v] * E.pips(st.hexNum[h]); }); });
      NET.MORE.filter(k => k[0] === 'y').forEach(k => assert.strictEqual(rec.F[o + at(k)], want[k] || 0, k));
      assert.ok(Math.abs([0, 1, 2, 3, 4].reduce((a, r) => a + rec.F[o + at('blk' + r)], 0) * 5 - blocked) < 1e-4, 'blocked');
      for (let i = 0; i < 6; i++) assert.strictEqual(rec.F[o + (i < 4 ? 1 + i : at('t' + i))], turn === i ? 1 : 0, 'turn order');
    }
  }
});

test('the big board has 4 equal forms and each keeps tiles, corners and edges together', () => {
  const S = NET.symmetries(30), g = E.BIG; assert.strictEqual(S.hex.length, 4); assert.strictEqual(NET.symmetries().hex.length, 12);
  S.hex.forEach((hex, f) => {
    if (!f) assert.ok(hex.every((x, i) => x === i));
    g.V.forEach((v, i) => assert.deepStrictEqual(g.V[S.v[f][i]].hexes.slice().sort((a, b) => a - b), v.hexes.map(h => hex[h]).sort((a, b) => a - b)));
    g.E.forEach((e, i) => assert.deepStrictEqual(g.E[S.e[f][i]].v.slice().sort((a, b) => a - b), e.v.map(v => S.v[f][v]).sort((a, b) => a - b)));
  });
});

test('hidden cards, deck and seed do not change the inputs', () => {
  const st = positions(6, 65, s => s.turns === 45 && s.phase === 'roll')[0], me = 1, r = mulberry(2), s2 = JSON.parse(JSON.stringify(st));
  s2.players.forEach((P, q) => { if (q === me) return; const k = E.sum(P.res); P.res = [0, 0, 0, 0, 0]; for (let i = 0; i < k; i++) P.res[Math.floor(r() * 5)]++; P.dev = P.dev.map(() => 'KVRPM'[Math.floor(r() * 5)]); });
  s2.deck.reverse(); s2.seed = 12345;
  assert.deepStrictEqual(NET.encode(AD.seatView(s2, me), me, null), NET.encode(AD.seatView(st, me), me, null));
});

test('a training record comes back as it was written', () => {
  const o = D.parse(['--big', '1', '--p5', '0.5', '--seed', '9001']), seen = new Set();
  for (let g = 0; g < 6; g++) {
    const G = D.playGame(o, g); seen.add(G.n);
    for (const s of G.recs) {
      const b = Buffer.alloc(D.BIG.REC); D.write(b, 0, g, s, 0, 10, D.BIG); const x = D.read(b, 0);
      for (const k of ['tRes', 'tNum', 'port', 'vRel', 'vLvl', 'eRel', 'n', 'robber']) assert.deepStrictEqual(x[k], s.rec[k], k);
      assert.strictEqual(x.win, s.winRel); s.rec.F.forEach((v, i) => assert.ok(Math.abs(v - x.F[i]) < 2e-3 * Math.max(1, Math.abs(v))));
    }
  }
  assert.deepStrictEqual([...seen].sort(), [5, 6]);
});

test('the look-ahead plays on through every build phase to my next roll; passing really passes', () => {
  const ends = [], N = Object.assign({}, NET, { encode(...a) { ends.push(JSON.parse(JSON.stringify(a[0]))); return NET.encode(...a); } }), M = toy(true);
  const X = XP.make(E, AI, AD, 'vt', N, () => null, () => Object.assign({ meta: {}, t: {} }, { fake: true }));
  N.loadW = () => M;
  let extra = 0, built = 0;
  const T = positions(6, 66, s => (s.phase === 'build' || s.phase === 'main') && s.turns > 6);
  T.forEach((st, i) => {
    if (i % 3) return;
    const me = E.actors(st)[0], w = AI.weights(st, 'hard'), dice = [1, 2, 3, 4, 5, 6, 7].map(k => k * 977 + i), count = s => s.vOwner.filter(o => o === me).length + s.eOwner.filter(o => o === me).length + s.vLevel.reduce((a, l, v) => a + (s.vOwner[v] === me ? l : 0), 0);
    st.seed = 5; ends.length = 0;
    const cand = [{ a: { t: 'end' }, tr: [] }].concat(st.phase === 'build' ? AI._x.hardCandidates(st, me, true).slice(0, 2) : []);
    for (const pl of cand) {
      const x = X._t.playRound(st, me, w, pl, dice); assert.ok(x, 'no stuck line: ' + JSON.stringify(pl.a)); const s = ends.pop(); if (!s) continue; // someone won
      assert.strictEqual(s.phase, 'roll'); assert.strictEqual(s.turn, me); assert.strictEqual(s.build, null);
      assert.strictEqual(s.turns, st.turns + ((me - st.turn + 6) % 6 || 6), 'stops at my NEXT roll');
      if (st.phase === 'build') { extra++; if (pl.a.t !== 'end') { assert.ok(count(s) > count(st) || pl.a.t === 'buy'); built++; } }
    }
  });
  assert.ok(extra > 10 && built > 5, extra + ' build phases, ' + built + ' builds');
  // I pass while I could build a town, and nobody has another turn between: nothing of mine may change before my roll
  let last = 0;
  T.forEach(st => {
    const me = E.actors(st)[0]; if (st.phase !== 'build' || (st.turn + 1) % 6 !== me) return;
    ends.length = 0; X._t.playRound(st, me, AI.weights(st, 'hard'), { a: { t: 'end' }, tr: [] }, [1, 2, 3, 4, 5, 6, 7]); const s = ends.pop(); if (!s) return;
    last++; assert.deepStrictEqual(s.vOwner.map(o => o === me), st.vOwner.map(o => o === me)); assert.deepStrictEqual(s.players[me].res, st.players[me].res);
  });
  assert.ok(last > 0, 'such tables came up');
});

test('without the big net (kept older versions, switch nobig) 5-6 player tables play exactly the old search', () => {
  const W = require('../js/expert-net-w.js'), old = XP.make(E, AI, AD, 'vt', NET, () => W), M = toy(true), N = Object.assign({}, NET, { loadW: f => (f === M ? M : NET.loadW(f)) }), now = XP.make(E, AI, AD, 'vt', N, () => W, () => M);
  let differ = 0, k = 0;
  positions(5, 67, s => ['main', 'build', 'robber'].includes(s.phase) || s.phase === 'setup').forEach((st, i) => {
    if (i % 6) return; k++;
    const p = E.actors(st)[0], ask = (X, knobs) => X.decide(AD.seatView(st, p), p, mulberry(5), { memory: new Map(), knobs });
    const a = ask(old, ''); for (const x of ['nobig', 'v3', 'nonet']) assert.deepStrictEqual(ask(now, x), a, x);
    if (JSON.stringify(ask(now, 'b24')) !== JSON.stringify(a)) differ++;
  });
  assert.ok(k > 20 && differ > 3, 'the big net is really asked: ' + differ + ' of ' + k);
});

test('a net name without a file is an error, never the old net in silence', () => {
  const st = E.newGame(table(6, 'expert'), {}, 5), p = E.actors(st)[0];
  assert.throws(() => XP.choose(st, p, mulberry(1), { memory: new Map(), knobs: 'b8/wno-such-net' }), /no-such-net/);
  assert.throws(() => XP.choose(st, p, mulberry(1), { memory: new Map(), knobs: 'b8/ono-such-net' }), /no-such-net/);
});

// the real worker in a sandbox (as in tests/expert-versions.test.js), with a toy net as the big weights file
function startWorker(net) {
  const vm = require('vm'), JS = path.join(__dirname, '..', 'js'), url = /XP_WORKER = '([^']+)'/.exec(fs.readFileSync(path.join(JS, 'app.js'), 'utf8'))[1], out = [], loaded = [];
  const search = url.slice(url.indexOf('?')) + (/[?&]big=/.test(url) ? '' : '&big=1'), M = toy(true), { t, ...meta } = M;
  const file = 'self.CatanExpertNetBigW = ' + JSON.stringify({ meta, t: Object.fromEntries(Object.entries(t).map(([k, a]) => [k, [[a.length], Buffer.from(a.buffer).toString('base64')]])) });
  const ctx = { URLSearchParams, performance, console: { warn() {} }, Math, atob, location: { search } }; ctx.self = ctx;
  ctx.postMessage = m => out.push(m);
  ctx.importScripts = (...files) => files.forEach(f => {
    const p = f.split('?')[0]; loaded.push(p); const big = p === 'expert-net-big-w.js'; if (big && !net()) throw new Error('offline');
    vm.runInContext(big ? file : fs.readFileSync(path.join(JS, p), 'utf8'), ctx, { filename: p });
  });
  vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(JS, 'expert-worker.js'), 'utf8'), ctx, { filename: 'expert-worker.js' });
  return { ask(view, seat, knobs) { out.length = 0; ctx.onmessage({ data: { id: 1, view, seat, knobs, key: 'g', tracker: null, capMs: 1e9, seed: 5 } }); return JSON.parse(JSON.stringify(out[0])); }, bigs: () => loaded.filter(f => f.includes('big')).length };
}
test('the worker fetches the big weights only when a 5-6 player table comes up, once; offline it plays the old search and asks again', () => {
  let on = false; const W = startWorker(() => on), M = toy(true), N = Object.assign({}, NET, { loadW: f => (f === M ? M : NET.loadW(f)) }), S = require('../js/expert-net-w.js');
  const want = XP.make(E, AI, AD, 'vt', N, () => S, () => M), none = XP.make(E, AI, AD, 'vt', NET, () => S), four = positions(4, 68, s => s.phase === 'main' && s.turns === 20)[0], six = positions(6, 69, s => ['main', 'build'].includes(s.phase)).filter((_, i) => i % 9 === 4).slice(0, 8);
  const here = (X, st, p) => X.decide(AD.seatView(st, p), p, mulberry(5), { memory: new Map(), key: 'g' }), p4 = E.actors(four)[0];
  assert.deepStrictEqual(W.ask(AD.seatView(four, p4), p4).a, here(XP, four, p4)); assert.strictEqual(W.bigs(), 0, 'not for 4 players');
  const p0 = E.actors(six[0])[0]; assert.deepStrictEqual(W.ask(AD.seatView(six[0], p0), p0).a, here(none, six[0], p0)); assert.strictEqual(W.bigs(), 1);
  on = true; let differ = 0;
  for (const st of six) { const p = E.actors(st)[0], a = W.ask(AD.seatView(st, p), p).a, b = here(want, st, p); assert.deepStrictEqual(a, b); if (JSON.stringify(b) !== JSON.stringify(here(none, st, p))) differ++; }
  assert.strictEqual(W.bigs(), 2, 'asked again once, then kept'); assert.ok(differ > 0, 'the big net changes moves');
});

test('JS forward = PyTorch on real big-board records (shipped big weights)', { skip: !fs.existsSync(path.join(__dirname, '..', 'js', 'expert-net-big-w.js')) }, () => {
  const file = path.join(__dirname, '..', 'js', 'expert-net-big-w.js'), W = NET.loadW(require(file)), C = JSON.parse(fs.readFileSync(path.join(__dirname, 'expert-net-big-check.json'), 'utf8'));
  assert.ok(fs.statSync(file).size < 1024 * 1024); assert.strictEqual(C.recBytes, D.BIG.REC); assert.ok(C.records.length >= 10);
  C.records.forEach((b, i) => { const rec = D.read(Buffer.from(b, 'base64'), 0), ch = NET.forward(rec, W); for (let k = 0; k < rec.n; k++) assert.ok(Math.abs(ch[k] - C.chances[i][k]) < 1e-4); });
});
