// tools/own/yard.js: the yardstick made in pieces is the one tools/bench-baseline.js makes, and a hole or a game twice is refused.
// FAULT=deal | hole | twice plants a fault the test must catch.
'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), os = require('os'), path = require('path');
const Y = require('../tools/own/yard.js'), B = require('../tools/bench-baseline.js'), BN = require('../js/bench.js'), E = require('../js/engine.js'), En = require('../tools/own/entries.js'), D = require('../tools/own/deep-part.js'), FAULT = process.env.FAULT || '';
const DEALS = 3, N = 2, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'yard-'));
const put = (name, rows) => { const d = path.join(dir, name); fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(path.join(d, 'part-' + name + '.json'), JSON.stringify({ kind: 'yard', id: 'y', player: 'hard', level: 'hard', deals: DEALS, minutes: 1, rows })); };
const rows = Array.from({ length: DEALS * N }, (_, g) => Y.play({ g, player: 'hard', level: 'hard', deals: FAULT === 'deal' ? 2 : DEALS, keep: g < 1 }));

test('in pieces = in one go (Hard, 3 deals, 2 games each); the kept moves are the game', () => {
  put('0', rows.slice(4)); put('1', rows.slice(0, 4)); // any order
  const win = {}; new Function('window', Y.data([dir], 'hard', 'hard@1', DEALS, N, '2026-01-01'))(win); const t = Object.values(win)[0], x = t.hard || t;
  for (let d = 1; d <= DEALS; d++) assert.deepEqual(x.deals[d], B.playDeal(d, N, 'hard'), 'deal ' + d);
  let st = E.newGame(BN.setup(1, 'hard').seats.map(q => ({ name: q.name, kind: 'cpu', level: 'hard' })), BN.setup(1, 'hard').rules, BN.setup(1, 'hard').seed); for (const [p, a] of rows[0][6]) st = E.apply(st, p, a);
  assert.equal(st.phase, 'over'); assert.equal(E.vp(st, 0), rows[0][2]); assert.equal(rows[1][6], 0);
});
test('a hole, a game twice and another level are refused', () => {
  const d2 = path.join(dir, 'two'); put('two', FAULT === 'hole' ? rows : rows.slice(0, 5)); assert.throws(() => Y.data([d2], 'hard', 'x', DEALS, N, 'x'), /1 games are missing, the first is 5/);
  const d3 = path.join(dir, 'three'); put('three', FAULT === 'twice' ? rows : rows.concat([rows[2]])); assert.throws(() => Y.data([d3], 'hard', 'x', DEALS, N, 'x'), /twice: 2/);
  put('four', rows); assert.throws(() => Y.data([path.join(dir, 'four')], 'master-v5.1', 'x', DEALS, N, 'x'), /this is hard/);
});
test('the entry: every game once, 16 worlds on v5.0\'s network, within the limits', () => {
  const [e] = En.entries('abcdef0', 'yard'), l = D.split(e.config.parts), all = l.flatMap(p => Array.from({ length: p.range[1] - p.range[0] }, (_, i) => p.range[0] + i)); assert.equal(l.length, 4);
  assert.deepEqual(all.sort((a, b) => a - b), Array.from({ length: 1000 }, (_, i) => i)); assert.equal(e.config.players.look16.plans.all.worlds, BN.WORLDS); assert.ok(!e.config.nets && e.config.parts[0].minutes <= 325);
});
