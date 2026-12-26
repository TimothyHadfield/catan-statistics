// The opening net inside the weights file (W.open, js/expert.js openModel): it picks the setup towns and roads, and only
// those; the switches v3 and noopen, and a weights file without one (every version up to v4.0), play exactly as before.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const E = require('../js/engine.js'), AI = require('../js/ai.js'), AD = require('../js/adapter.js'), NET = require('../js/expert-net.js');
const XP = require('../js/expert.js'), W = require('../js/expert-net-w.js'), OLD = require('./expert-v3-w.js');
const mulberry = a => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const make = w => XP.make(E, AI, AD, 'vtest', NET, () => w);
const plain = Object.assign({}, W); delete plain.open;
const without = make(plain), withOpen = make(Object.assign({}, plain, { open: OLD })); // any other net will do as the opening net
const ask = (X, st, p, knobs) => X.decide(AD.seatView(st, p), p, mulberry(5), { memory: new Map(), key: 'g', knobs });

test('W.open decides setup towns and roads; v3, noopen and files without one play as before', () => {
  const differ = { settle: 0, road: 0 }; let n = 0;
  for (let g = 0; g < 4; g++) {
    let st = E.newGame([0, 1, 2, 3].map(i => ({ name: 'P' + i, kind: 'cpu', level: 'expert' })), {}, 7100 + g);
    while (st.phase === 'setup') {
      const p = E.actors(st)[0], base = ask(without, st, p), open = ask(withOpen, st, p);
      assert.deepStrictEqual(ask(withOpen, st, p, 'noopen'), base, 'noopen');
      assert.deepStrictEqual(ask(withOpen, st, p, 'v3'), ask(without, st, p, 'v3'), 'v3');
      if (JSON.stringify(open) !== JSON.stringify(base)) differ[base.t]++;
      n++; st = E.apply(st, p, base);
    }
    const p = E.actors(st)[0];
    assert.deepStrictEqual(ask(withOpen, st, p), ask(without, st, p), 'after the setup it has no say');
  }
  assert.strictEqual(n, 64);
  assert.ok(differ.settle > 0 && differ.road > 0, 'the opening net changes towns and roads: ' + JSON.stringify(differ));
});

test('a 5-player table, which the opening net does not cover, ignores it', () => {
  const st = E.newGame([0, 1, 2, 3, 4].map(i => ({ name: 'P' + i, kind: 'cpu', level: 'expert' })), {}, 7200), p = E.actors(st)[0];
  assert.deepStrictEqual(ask(withOpen, st, p), ask(without, st, p));
});

test('opening data against other players: one Expert seat per table, only its picks are kept', () => {
  const D = require('../tools/net-data.js'), me = 'js/expert.js:expert:b8/v3/nocount', hard = 'tests/hard-2026-12.js:hard';
  const o = D.parse(['--seed', '9501', '--setup', '1', '--league', me, '--rival', hard]);
  for (let g = 0; g < 3; g++) {
    const c = D.gameCfg(o, g), r = D.playGame(o, g);
    c.seats.forEach((s, i) => assert.strictEqual(s, i === c.hero ? me : hard));
    assert.ok(r.recs.length === 4 && r.recs.every(x => x.me === c.hero));
  }
});