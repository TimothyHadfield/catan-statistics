// C1 (tools/own/c1.js, playerGame in tools/own/leak.js): the map plays the player's own game, and the reader finds a planted leak and no other.
//   node --test tests/c1.test.js     (FAULT=limits|order|half|hole|list: each must fail)
'use strict';
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), os = require('os'), path = require('path');
const T = require('../tools/own/teacher.js'), L = require('../tools/own/leak.js'), C1 = require('../tools/own/c1.js'), DP = require('../tools/own/deep-part.js'), E = require('../js/engine.js'), D = require('../js/own/own-deep.js'), P = require('../js/own/own-player.js'), N = require('../js/own/own-encode.js'), { mulberry } = require('./arena.js'), FAULT = process.env.FAULT;
// stand-in network of tests/own-deep.test.js: answers from a hash of the input, so any difference in what a seat sees shows
const quick = () => ({ run: (x, g, n) => { let h = 7; for (let i = 0; i < x.length; i++) h = Math.imul(h ^ x[i], 16777619) + i | 0; const r = mulberry(h), A = N.idsOf({ n }), l = Float32Array.from({ length: A.count }, () => r() * 2); for (let a = 0; a < A.road; a++) l[a] += 3; l[A.buy] += 1; for (let a = A.give; a < A.open; a++) l[a] -= 1; return { logits: l, value: r() }; } });
const LOOK = { limits: [2, 99], everyone: [2, 99], looks: 3, plans: { all: { top: 3, min: 0, sure: 1.1, worlds: 2, rounds: 1, c: 0 }, town1: { top: 5, min: 0, sure: 1.1, worlds: 4, rounds: 1, c: 0 } } };

test('the map plays the same game as the table of the strength tests, looking ahead or not; the answer given comes first', () => {
  const own = T.own; T.own = () => quick();
  try {
    for (const [name, o] of [['look', LOOK], ['plain', { limits: [2, 99] }]]) for (const g of [1, 2]) {
      const net = quick(), ai = { ...(o.plans ? D.make(net, o) : P.make(P.brain(net), { quick: true, limits: o.limits })), level: 'expert' }, st = T.table([ai, ai, ai, ai], (5 * 100003 + g) >>> 0, 'ours');
      const r = L.mapGame({ net: 'x', seed: 5, g, worlds: 0.02, scale: 0.3, who: name, player: FAULT === 'limits' ? { ...o, limits: [0, 99], everyone: [0, 99] } : o });
      assert.deepStrictEqual([r.winner, r.turns, r.points], [st.winner, st.turns, [0, 1, 2, 3].map(q => E.vp(st, q))], name + ' ' + g);
      assert.ok(r.decs.length > 2); let looked = 0; for (const d of r.decs) { assert.strictEqual(d.won, d.seat === st.winner ? 1 : 0); assert.ok(r.count[d.s] > 0); if (d.looked) { looked++; assert.ok(d.looked.includes(d.a[0]) && d.looked[0] === d.own); } } assert.ok(o.plans ? looked : !looked);
      for (const s in r.won) assert.ok(r.won[s] <= r.count[s]);
    }
  } finally { T.own = own; }
});

// made-up maps: every kind drawn, all answers equal but where `better` says how much better (win points) the second one is
function maps(seeds, games, better, seed) {
  const rng = mulberry(seed), kinds = Object.values(C1.GROUPS).flat().filter(k => k !== 'cancel');
  return seeds.map((s, h) => Array.from({ length: games }, (_, g) => { const winner = Math.floor(rng() * 4), count = {}, won = {}, decs = []; for (const k of kinds) { count[k] = 8; won[k] = 2; for (let j = 0; j < 2; j++) { const seat = Math.floor(rng() * 4), n = 32, x = (better[k] || [0, 0])[h] / 100, out = [0, x].map(up => { const w = [], v = L.MARKS.map(() => []); for (let i = 0; i < n; i++) { w.push(rng() < 0.4 + up ? 1 : 0); L.MARKS.forEach((_m, q) => v[q].push(Math.round(200 * Math.min(1, Math.max(0, 0.4 + up + (rng() - 0.5) * 0.4))))); } return { w: w.join(''), v: v.map(y => Buffer.from(y).toString('base64')) }; });
    decs.push({ s: k, kind: k, seat, won: seat === winner ? 1 : 0, a: [7, 9], p: [0.6, 0.4], cls: ['end', 'town'], looked: null, n, rows: FAULT === 'order' ? out.reverse() : out }); } } return { who: 'own@look16', seed: s, g, winner, count, won, decs }; }));
}
test('the reader: a planted leak that is in both halves is found, one in a single half is not, none where nothing is lost', () => {
  const r = C1.judge(maps([1, 2], 60, { build: [8, 8], tile: FAULT === 'half' ? [16, 16] : [16, -8] }, 3)), names = r.leaks.map(l => l.name); assert.deepStrictEqual(names, ['build']);
  const b = r.kinds.find(k => k.name === 'build'); assert.ok(Math.abs(b.loss - 16) < 3, 'two such decisions a seat and game, 8 points each: ' + b.loss); assert.ok(Math.abs(b.won - 16) < 6 && Math.abs(b.lost - 16) < 5, b.won + ' ' + b.lost);
  for (const seed of [4, 5, 6]) assert.deepStrictEqual(C1.judge(maps([1, 2], 60, {}, seed)).leaks, []);
});
test('a list fixed before: new games confirm the leak that is there, not the other, and nothing outside the list; older maps without winners can be read', () => {
  const m = maps([1], 120, { build: [8], end: [8] }, 8), r = C1.judge(m, FAULT === 'list' ? ['end'] : ['build', 'offer']); assert.deepStrictEqual(r.leaks.map(l => l.name), ['build']); assert.throws(() => C1.judge(m, ['bild']), /known/);
  const old = maps([1, 2], 60, { build: [8, 8] }, 9).map(h => h.map(({ won: _w, who: _p, ...g }) => ({ ...g, decs: g.decs.map(({ won: _x, looked: _l, ...d }) => d) }))); assert.deepStrictEqual(C1.judge(old).leaks.map(l => l.name), ['build']); assert.match(C1.text(C1.judge(old), old.flat()), /repeat: build/);
});
test('it refuses a set with a hole; a player gets the network its settings name', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'c1-')), m = maps([1, 2], 3, {}, 7), g = m.flat(); assert.strictEqual(C1.whole(g, 'own@look16', { 1: 3, 2: 3 }).length, 2);
  const cut = g.filter(x => FAULT === 'hole' || !(x.seed === 2 && x.g === 1)); assert.throws(() => C1.whole(cut, 'own@look16', { 1: 3, 2: 3 }), /Nothing is read/);
  const file = path.join(dir, 'a.jsonl'); fs.writeFileSync(file, g.filter(x => !(x.seed === 2 && x.g === 1)).map(x => JSON.stringify(x)).join('\n')); assert.match(C1.count([file]), /seed 2: 2 games, 0 to 2, missing: 1/); fs.rmSync(dir, { recursive: true });
  assert.match(DP.playerName('own@lookA', { players: { lookA: { net: 'A' } }, nets: { A: {} } }).replace(/\\/g, '/'), /nets\/A\/net\.bin$/);
});
