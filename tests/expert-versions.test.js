// Older Experts kept for the benchmark (js/bench.js KEPT, Tim 2026-12-20: a series is finished against the version
// it started with). The real worker (js/expert-worker.js, run here in a sandbox like the browser's) plays a kept
// version's benchmark game with today's code + that version's weights (js/nets/) + its knobs, and must make exactly
// the moves that version's own shipped code made (tests/expert-versions-fixture.json, recorded from git at each
// version's merge commit). Normal play (no version) stays the newest Expert. If js/expert.js's code changes on
// purpose, a kept version will fail here: then keep a frozen copy of the old code for it (like tests/expert-v2.js).
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), path = require('path'), vm = require('vm');
const E = require('../js/engine.js'), AD = require('../js/adapter.js'), BN = require('../js/bench.js'), XP = require('../js/expert.js');
const FX = require('./expert-versions-fixture.json');
const JS = path.join(__dirname, '..', 'js');

// the worker as the page starts it (same ?query as js/app.js), in a sandbox with importScripts / postMessage
function startWorker() {
  const url = /XP_WORKER = '([^']+)'/.exec(fs.readFileSync(path.join(JS, 'app.js'), 'utf8'))[1];
  const out = [], loaded = [];
  const ctx = { URLSearchParams, performance, console, Math, atob, location: { search: url.slice(url.indexOf('?')) } };
  ctx.self = ctx;
  ctx.postMessage = m => out.push(m);
  ctx.importScripts = (...files) => files.forEach(f => { const p = f.split('?')[0]; loaded.push(p); vm.runInContext(fs.readFileSync(path.join(JS, p), 'utf8'), ctx, { filename: p }); });
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(JS, 'expert-worker.js'), 'utf8'), ctx, { filename: 'expert-worker.js' });
  return { ask(msg) { out.length = 0; ctx.onmessage({ data: msg }); return out[0] && JSON.parse(JSON.stringify(out[0])); }, loaded }; // plain objects (the sandbox has its own Object)
}
function position(q) {
  const g = FX.games[q.g];
  let st = BN.newGame(E, g.deal, 'expert-v3.2');
  for (let i = 0; i < q.at; i++) st = E.apply(st, g.actions[i][0], g.actions[i][1]);
  return st;
}
const POS = FX.positions.map(q => ({ q, view: AD.seatView(position(q), q.seat) }));
const ask = (W, p, knobs) => W.ask({ id: 1, view: p.view, seat: p.q.seat, knobs, key: 'g', tracker: null, capMs: 1e9, seed: p.q.seed });

test('every kept Expert version is playable in the benchmark, with its weights file', () => {
  const vers = Object.keys(BN.KEPT);
  assert.ok(['v3.2', 'v3.6', 'v3.7', 'v3.8', 'v3.9', 'v3.10'].every(v => vers.includes(v)), 'kept: ' + vers.join(' '));
  for (const v of vers) {
    for (const now of [XP.VERSION, 'v3.11', 'v9.9']) assert.strictEqual(BN.playable('expert-' + v, now), true, v + ' playable while the site runs ' + now);
    const f = path.join(JS, 'nets', 'expert-net-w-' + v + '.js');
    assert.ok(fs.existsSync(f), 'weights file for ' + v);
    assert.ok(fs.readFileSync(f, 'utf8').includes(`['${v}'] = W`), v + "'s file registers itself under its own version");
  }
  assert.strictEqual(BN.playable('expert-v3.1', 'v3.10'), false, 'a version that is not kept stays incomplete');
  assert.deepStrictEqual(BN.expertKnobs('expert-v3.2'), { ver: 'v3.2', exp: ['v3', 'notrade'] });
  assert.deepStrictEqual(BN.expertKnobs('expert-v3.7'), { ver: 'v3.7', exp: ['v3'] });
  assert.strictEqual(BN.expertKnobs('hard'), null);
  // the newest Expert is kept too, so it stays playable once the next one ships
  assert.ok(vers.includes(XP.VERSION), 'the Expert on the site (' + XP.VERSION + ') is in KEPT: add it when shipping a new one');
});

test('an Expert v3.7 benchmark game plays v3.7 (its weights, loaded only then); normal play plays the newest', () => {
  const W = startWorker();
  assert.ok(!W.loaded.some(f => f.startsWith('nets/')), 'no old weights loaded before an old version plays');
  const k = BN.expertKnobs('expert-v3.7');
  let differs = 0;
  POS.forEach((p, i) => {
    const r = ask(W, p, k), now = ask(W, p, null);
    assert.ok(!r.error && !now.error, (r.error || now.error));
    assert.deepStrictEqual(r.a, FX.moves['v3.7'][i], `position ${i} (${p.q.phase}): v3.7's move`);
    assert.deepStrictEqual(now.a, XP.decide(p.view, p.q.seat, mulberry(p.q.seed), { memory: new Map(), key: 'g' }), `position ${i}: normal play = the newest Expert`);
    if (JSON.stringify(r.a) !== JSON.stringify(now.a)) differs++;
  });
  assert.ok(differs > 0, 'v3.7 and the newest Expert differ on some position (else this test proves nothing)');
  assert.deepStrictEqual(W.loaded.filter(f => f.startsWith('nets/')), ['nets/expert-net-w-v3.7.js'], 'v3.7 weights loaded once');
});

test('every kept version = its own shipped code, move for move (v3.2: no trading brain)', () => {
  const W = startWorker();
  for (const v of Object.keys(BN.KEPT)) {
    assert.ok(FX.moves[v], 'recorded moves for ' + v);
    const k = BN.expertKnobs('expert-' + v);
    POS.forEach((p, i) => assert.deepStrictEqual(ask(W, p, k).a, FX.moves[v][i], `${v} position ${i} (${p.q.phase})`));
  }
});

function mulberry(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
