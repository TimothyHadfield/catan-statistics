// The thinking code was made faster on 2026-12-23 without changing one bit of any result. This keeps it that way: today's
// js/ai.js, js/expert-net.js and js/engine.js against the plain older code (tests/expert-v2-net.js and
// tests/hard-2026-12.js, frozen before the change, and the engine's old rules written out below), Object.is, no tolerance.
// The full check over whole Expert games is tools/speed-check.js.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const E = require('../js/engine.js'), AI = require('../js/ai.js'), AD = require('../js/adapter.js'), NET = require('../js/expert-net.js'), TW = require('../js/weights.js');
const OLDNET = require('./expert-v2-net.js'), OLD = require('./hard-2026-12.js');
const W = NET.loadW(require('../js/expert-net-w.js')), W2 = NET.loadW(require('./expert-v3-w.js'));
const { mulberry } = require('./arena.js');
const { fullGame } = require('./tracker-fixture.cjs');
const TA = require('../js/tracker-advice.js');

function same(a, b, what) {
  assert.strictEqual(a.length, b.length, what + ' length');
  for (let i = 0; i < a.length; i++) if (!Object.is(a[i], b[i])) assert.fail(`${what}[${i}]: ${b[i]} (old) is now ${a[i]}`);
}
function positions(n, rules, seed, step) { // real tables from a Hard game, some with fractions of cards as the search makes them
  let st = E.newGame(Array.from({ length: n }, (_, i) => ({ name: 'P' + i, kind: 'cpu', level: 'hard' })), rules, seed), k = 0;
  const r = mulberry(seed), out = [];
  while (st.phase !== 'over') {
    if (k++ % step === 0) { const c = AI._x.cloneLite(st); if (k % 2) c.players.forEach(P => { P.res = P.res.map(x => x + r()); }); out.push(c); }
    const p = E.actors(st)[0]; st = E.apply(st, p, AI.choose(st, p, r));
  }
  return out;
}
const BASE = [...positions(4, {}, 71, 6), ...positions(3, {}, 72, 6), ...positions(4, { friendly: true, balanced: true }, 73, 9)];

function sameNet(st, me, w) {
  const est = st.players.map((P, q) => (q % 3 === 2 ? null : { k: P.res.map(x => x / 2), u: 1.5 }));
  for (const [s, es, ts] of [[st, est, undefined], [AD.seatView(st, me), null, (me + 1) % st.players.length]]) {
    const a = NET.encode(s, me, es, ts), b = OLDNET.encode(s, me, es, ts);
    assert.deepStrictEqual(Object.keys(a), Object.keys(b));
    for (const k of ['tRes', 'tNum', 'port', 'vRel', 'vLvl', 'eRel', 'F']) same(a[k], b[k], k);
    same(a.G.subarray(0, 10), b.G, 'G'); assert.strictEqual(a.G.length, 11); assert.strictEqual(a.G[10], 0, 'points to win (v4 phase 3): 0 in a 10-point game');
    assert.strictEqual(a.robber, b.robber); assert.strictEqual(a.n, b.n);
    const c = OLDNET.forward(b, w);
    same(NET.forward(a, w), c, 'chance'); same(NET.forward(a, w), c, 'chance, asked again');
    same(NET.forward(NET.encode(s, me, es, ts, AI._x.look(s), a), w), c, 'chance, with a look and a used record');
  }
}
function sameEval(st) {
  const w = AI.weights(st, 'hard'), w3 = [1, 1, 1, 1, 1], H = AI._x, O = OLD._x, L = H.look(st);
  same(w, OLD.weights(st, 'hard'), 'weights');
  for (let q = 0; q < st.players.length; q++) {
    const dO = O.distFrom(st, o => o !== q);
    same(H.distFrom(st, o => o !== q), dO, 'distFrom');
    for (const ww of [w, w3]) for (const o of [{}, { endTurn: true }, { endTurn: true, dOpp: dO }]) {
      const p1 = {}, p2 = {}, v = O.evalX(st, q, ww, { ...o, parts: p2 });
      same([H.evalX(st, q, ww, { ...o, parts: p1 }), H.evalX(st, q, ww, { ...o, look: L })], [v, v], 'evalX');
      for (const k of ['vp', 'prod', 'grow', 'hand']) assert.ok(Object.is(p1[k], p2[k]), `part ${k}: ${p2[k]} is now ${p1[k]}`);
    }
    same(H.prodX(st, q), O.prodX(st, q), 'prodX'); same(AI.prodOf(st, q), OLD.prodOf(st, q), 'prodOf');
  }
}

test('net inputs and chances = the older code, bit for bit', () => {
  assert.ok(BASE.length > 150, BASE.length + ' positions');
  BASE.forEach((st, i) => sameNet(st, i % st.players.length, i % 5 ? W : W2)); // two sets of weights taking turns
});

test('one table with thousands of different hands: a remembered chance is never given to another hand', () => {
  const st = AI._x.cloneLite(BASE[40]), r = mulberry(8);
  for (let i = 0; i < 4000; i++) { // far more rows than the net remembers (512), so different hands share a place
    st.players[i % 4].res = [0, 0, 0, 0, 0].map(() => Math.floor(r() * 4));
    const a = NET.encode(st, 0, null, 1);
    same(NET.forward(a, W), OLDNET.forward(a, W), 'chance for hand ' + i);
  }
});

test('evalX, its parts and Hard\'s helpers = frozen Hard, bit for bit (5-6 players and an In-person board too)', () => {
  BASE.forEach(sameEval);
  positions(6, {}, 74, 25).forEach(sameEval); positions(4, { vp: 8 }, 75, 25).forEach(sameEval);
});

test('a board changed in place never gets the old board\'s numbers', () => {
  const st = BASE[60], check = () => { sameNet(st, 0, W); sameEval(st); };
  check();
  const h = st.hexNum.findIndex(x => x === 6), k = st.hexNum.findIndex(x => x === 3 || x === 11);
  [st.hexNum[h], st.hexNum[k]] = [st.hexNum[k], st.hexNum[h]]; check();
  const a = st.hexRes.indexOf(0), b = st.hexRes.indexOf(4); [st.hexRes[a], st.hexRes[b]] = [st.hexRes[b], st.hexRes[a]]; check();
  const p = st.ports.findIndex(x => x.type === 'any'), q = st.ports.findIndex(x => x.type === 'ore'); [st.ports[p].type, st.ports[q].type] = ['ore', 'any']; check();
  st.robber = (st.robber + 5) % 19; check();
  const v = st.vOwner.findIndex((o, i) => o >= 0 && st.vLevel[i] === 1); st.vLevel[v] = 2; check();
  st.vOwner[v] = -1; st.vLevel[v] = 0; check();
  st.eOwner[st.eOwner.findIndex(o => o >= 0)] = -1; check();
  st.longest = { p: 1, len: 6 }; st.army = { p: 2, size: 3 }; check();
});

test('an In-person board (its own geometry, st.geom) works as before', () => {
  const vw = TA.view(fullGame(4), fullGame(4).colors[0].c);
  assert.ok(vw && vw.g.geom, 'a board with its own geometry');
  const g = vw.g; g.players.forEach(P => { P.res = 3; P.dev = 1; P.knights = 1; }); g.rules.vp = 10; g.army = { p: -1, size: 0 }; g.robber = 0;
  sameEval(g);
});

test('engine helpers = the old rules written out', () => {
  const far = (st, v) => st.vOwner[v] < 0 && E.geo(st).V[v].adj.every(u => st.vOwner[u] < 0);
  const road = (st, p, e) => st.eOwner[e] < 0 && E.geo(st).E[e].v.some(v => st.vOwner[v] === p || (st.vOwner[v] < 0 && E.geo(st).V[v].edges.some(f => f !== e && st.eOwner[f] === p)));
  const count = (st, p, l) => st.vLevel.reduce((a, x, v) => a + (st.vOwner[v] === p && x === l ? 1 : 0), 0);
  function longest(st, p) {
    let best = 0; const used = new Set(), g = E.geo(st);
    const dfs = (v, len) => { best = Math.max(best, len); if (st.vOwner[v] >= 0 && st.vOwner[v] !== p && len > 0) return; for (const e of g.V[v].edges) { if (st.eOwner[e] !== p || used.has(e)) continue; used.add(e); const [a, b] = g.E[e].v; dfs(a === v ? b : a, len + 1); used.delete(e); } };
    st.eOwner.forEach((o, e) => { if (o === p) g.E[e].v.forEach(v => dfs(v, 0)); });
    return best;
  }
  for (const st of [...BASE, ...positions(6, {}, 76, 30)]) {
    const g = E.geo(st), V = g.V.map((_, v) => v), D = g.E.map((_, e) => e);
    assert.deepStrictEqual(E.setupSpots(st), V.filter(v => far(st, v)));
    for (let p = 0; p < st.players.length; p++) {
      assert.deepStrictEqual(E.legalRoads(st, p), D.filter(e => road(st, p, e)));
      assert.deepStrictEqual(E.legalSettles(st, p), V.filter(v => far(st, v) && g.V[v].edges.some(e => st.eOwner[e] === p)));
      const ports = new Set(st.ports.filter(pt => g.E[pt.e].v.some(v => st.vOwner[v] === p)).map(pt => pt.type));
      assert.deepStrictEqual(E.portsOf(st, p), ports);
      E.RES.forEach((r, i) => assert.strictEqual(E.rate(st, p, i), ports.has(r) ? 2 : ports.has('any') ? 3 : 4));
      assert.strictEqual(E.longestRoad(st, p), longest(st, p));
      assert.strictEqual(E.settlesLeft(st, p), 5 - count(st, p, 1)); assert.strictEqual(E.citiesLeft(st, p), 4 - count(st, p, 2));
      assert.strictEqual(E.publicVP(st, p), count(st, p, 1) + 2 * count(st, p, 2) + (st.longest.p === p ? 2 : 0) + (st.army.p === p ? 2 : 0));
    }
  }
});

test('the view is a full copy: the same as through JSON, sharing nothing with the game', () => {
  let st = E.newGame(Array.from({ length: 4 }, () => ({ kind: 'cpu', level: 'hard' })), { diceSeed: 5 }, 78); const r = mulberry(1);
  for (let i = 0; st.phase !== 'over'; i++) {
    const p = E.actors(st)[0]; st = E.apply(st, p, AI.choose(st, p, r));
    if (i % 40 && st.phase !== 'over') continue;
    const before = JSON.stringify(st), v = E.view(st), old = JSON.parse(before);
    for (const k of ['seed', 'dseed'].concat(st.phase === 'over' ? [] : ['histVp'])) { delete old[k]; assert.ok(!(k in v), k + ' is hidden'); }
    for (const k in old) if (!['players', 'deck', 'log', 'winner'].includes(k)) assert.deepStrictEqual(v[k], old[k], k);
    assert.deepStrictEqual(Object.keys(v).filter(k => k !== 'hands'), Object.keys(old), 'same fields, same order');
    v.vOwner[0] = 9; v.players[0].name = 'x'; v.log[0].k = 'x'; v.rules.vp = 99; v.hexRes[0] = 9; v.ports[0].type = 'x';
    assert.strictEqual(JSON.stringify(st), before, 'changing a view changes nothing in the game');
  }
});

test('"Mine" weights: plain-array form = the formula written out', () => {
  const r = mulberry(4), R = TW.RES;
  for (let i = 0; i < 500; i++) {
    const t = m => Object.fromEntries(R.map(k => [k, r() < 0.2 ? 0 : Math.floor(r() * m)])), own = t(20), open = i % 7 ? t(25) : { wood: 0, brick: 0, sheep: 0, wheat: 0, ore: 0 }, board = t(16);
    const avail = R.some(k => open[k] > 0) ? open : board, T = R.reduce((a, k) => a + own[k], 0), there = R.filter(k => avail[k] > 0), meanA = there.reduce((a, k) => a + avail[k], 0) / (there.length || 1);
    const raw = R.map(k => TW.NEED[k] / 16 / ((own[k] + 2) / (T + 10)) * (avail[k] > 0 ? Math.min(1.4, Math.max(0.7, Math.sqrt(meanA / avail[k]))) : 1)), mean = raw.reduce((a, x) => a + x, 0) / 5;
    const want = raw.map(x => Math.min(2, Math.max(0.5, x / mean))), got = TW.personal(own, open, board);
    same(R.map(k => got[k]), want, 'personal'); same(TW.personal5(R.map(k => own[k]), R.map(k => open[k]), R.map(k => board[k])), want, 'personal5');
  }
});
