// Expert value net (js/expert-net.js, plan phase 2): the JS forward pass gives the same chances as PyTorch on the same
// records (tests/expert-net-check.json, written by tools/net-train.py with the shipped weights), the inputs come only
// from what the seat may see, and the net only answers for the tables it was trained on.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const E = require('../js/engine.js');
const AD = require('../js/adapter.js');
const NET = require('../js/expert-net.js');
const XP = require('../js/expert.js');
const H = require('./hard-2026-12.js');
const D = require('../tools/net-data.js');
const { mulberry } = require('./arena.js');

const W = NET.loadW(require('../js/expert-net-w.js'));
const CHECK = JSON.parse(fs.readFileSync(path.join(__dirname, 'expert-net-check.json'), 'utf8'));

function playTo(st, stop, rng) { while (st.phase !== 'over' && !stop(st)) { const p = E.actors(st)[0]; st = E.apply(st, p, H.choose(st, p, rng)); } return st; }
const seats = n => Array.from({ length: n }, (_, i) => ({ name: 'P' + i, kind: 'cpu', level: 'hard' }));

test('JS forward = PyTorch on the same records (shipped weights)', () => {
  assert.ok([D.REC, D.REC1].includes(CHECK.recBytes), 'record layout (version 2, or version 1 before phase 3)');
  assert.ok(CHECK.records.length >= 10);
  let worst = 0;
  CHECK.records.forEach((b64, i) => {
    const rec = D.read(Buffer.from(b64, 'base64'), 0, CHECK.recBytes), ch = NET.forward(rec, W);
    let s = 0;
    for (let k = 0; k < rec.n; k++) { worst = Math.max(worst, Math.abs(ch[k] - CHECK.chances[i][k])); s += ch[k]; }
    assert.ok(Math.abs(s - 1) < 1e-9);
  });
  assert.ok(worst < 1e-4, 'largest difference ' + worst);
});

test('weights file is small and matches the net layout', () => {
  const bytes = fs.statSync(path.join(__dirname, '..', 'js', 'expert-net-w.js')).size;
  assert.ok(bytes < 1024 * 1024, 'weights file ' + bytes + ' bytes');
  assert.strictEqual(W.t.ws.length, NET.NSHARED * W.h1);
  assert.strictEqual(W.t.wo.length, NET.NOWN * W.h1);
  assert.strictEqual(W.t.wf.length, W.nf * W.h1);
});

test('net inputs use only the seat view: hidden cards, deck and seed do not change them', () => {
  for (const [n, seed] of [[4, 41], [3, 42]]) {
    const st = playTo(E.newGame(seats(n), {}, seed), s => s.turns >= 30 && s.phase === 'roll', mulberry(seed));
    const me = 1, vw = AD.seatView(st, me);
    const est = vw.players.map(() => ({ k: [0, 0, 0, 0, 0], u: 0 }));
    const a = NET.forward(NET.encode(vw, me, est), W);
    // scramble everything this seat can't see
    const s2 = JSON.parse(JSON.stringify(st)), r = mulberry(seed + 1);
    s2.players.forEach((P, q) => { if (q === me) return; const k = E.sum(P.res); P.res = [0, 0, 0, 0, 0]; for (let i = 0; i < k; i++) P.res[Math.floor(r() * 5)]++; P.dev = P.dev.map(() => 'KVRPM'[Math.floor(r() * 5)]); });
    s2.deck.reverse(); s2.seed = 12345;
    const b = NET.forward(NET.encode(AD.seatView(s2, me), me, est), W);
    for (let k = 0; k < n; k++) assert.ok(Math.abs(a[k] - b[k]) < 1e-12, 'chance changed with hidden information');
    assert.ok(Math.abs(Array.from(a).reduce((x, y) => x + y, 0) - 1) < 1e-9);
  }
});

test('the net answers only for 3-4 players, base board, 10 points', () => {
  const c = (n, rules) => NET.covers(E.newGame(seats(n), rules || {}, 5));
  assert.ok(c(4)); assert.ok(c(3)); assert.ok(c(4, { friendly: true }));
  assert.ok(!c(5)); assert.ok(!c(6)); assert.ok(!c(4, { vp: 8 })); assert.ok(!c(4, { vp: 13 }));
  const wide = { vp: [8, 12] }, d = (n, rules) => NET.covers(E.newGame(seats(n), rules || {}, 5), wide);
  assert.ok(d(4, { vp: 8 })); assert.ok(d(3, { vp: 12 })); assert.ok(d(4)); assert.ok(!d(4, { vp: 13 })); assert.ok(!d(5, { vp: 8 }));
});

test('points to win reach the net and the training records, and a net without that input ignores them', () => {
  const st = playTo(E.newGame(seats(4), { vp: 12 }, 43), s => s.turns >= 20 && s.phase === 'roll', mulberry(43)), vw = AD.seatView(st, 0);
  const est = vw.players.map(() => ({ k: [0, 0, 0, 0, 0], u: 0 })), rec = NET.encode(vw, 0, est);
  assert.ok(Math.abs(rec.G[10] - 0.4) < 1e-6);
  const buf = Buffer.alloc(D.REC); D.write(buf, 0, 1, { rec, winRel: 0, stage: 1, me: 0, turns: st.turns, wo: [0.25, 0.25, 0.25, 0.25], q: null }, 2, 12);
  assert.ok(Math.abs(D.read(buf, 0, D.REC).G[10] - 0.4) < 1e-6);
  const plain = { ...rec, G: Float32Array.from(rec.G) }; plain.G[10] = 0;
  const a = NET.forward(rec, W), b = NET.forward(plain, W);
  if (W.t.wg.length === 10 * W.h1) for (let k = 0; k < 4; k++) assert.strictEqual(a[k], b[k]);
  // give the input weights that differ per unit: the chances must move
  const wg = new Float32Array(NET.NG * W.h1); wg.set(W.t.wg); for (let j = 0; j < W.h1; j++) wg[10 * W.h1 + j] = j % 2 ? 0.8 : -0.8;
  const M = Object.assign({}, W, { t: Object.assign({}, W.t, { wg }) }), x = NET.forward(rec, M), y = NET.forward(plain, M);
  assert.ok(x.some((c, k) => Math.abs(c - y[k]) > 1e-4), 'the input must change the chances once it has weights');
});

test('Expert with the net plays legal moves through a whole game', () => {
  let st = E.newGame(Array.from({ length: 4 }, (_, i) => ({ name: 'P' + i, kind: 'cpu', level: i === 0 ? 'expert' : 'hard' })), {}, 77);
  const memory = new Map(), rng = mulberry(3);
  let decisions = 0;
  while (st.phase !== 'over' && st.turns < 400) {
    const p = E.actors(st)[0];
    const a = p === 0 ? XP.choose(st, p, rng, { memory }) : H.choose(st, p, rng);
    if (p === 0) decisions++;
    st = E.apply(st, p, a);
    XP.observe(st, 0, { memory });
  }
  assert.ok(decisions > 30);
  assert.strictEqual(st.phase, 'over');
});

test('training: the look-ahead reports the chance of every seat for the move it chose (the search value target)', () => {
  let st = playTo(E.newGame(seats(4), {}, 44), s => s.turns >= 24 && s.phase === 'roll', mulberry(44));
  const got = [], rng = mulberry(1), ctx = { memory: new Map(), knobs: 'b24', force: true, qOut: q => got.push(q) };
  for (let i = 0; i < 60 && st.phase !== 'over'; i++) { const p = E.actors(st)[0]; st = E.apply(st, p, st.phase === 'main' && p === st.turn ? XP.choose(st, p, rng, ctx) : H.choose(st, p, rng)); }
  assert.ok(got.length >= 5, got.length + ' reported');
  for (const q of got) { assert.strictEqual(q.length, 4); assert.ok(Math.abs(q.reduce((a, b) => a + b, 0) - 1) < 1e-6); assert.ok(q.every(x => x >= 0 && x <= 1)); }
});
