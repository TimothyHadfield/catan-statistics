// In-person play with Cities and Knights (js/tracker-ck.js): what a roll of the real dice brings, the raider ship,
// the metropolises, points out of 13, taking a roll back, and saving. Rules: js/x/ck.js.
const test = require('node:test');
const assert = require('node:assert');
const E = require('../js/engine.js');
const TB = require('../js/tracker-board.js');
const TH = require('../js/history.js');
const FX = require('./tracker-fixture.cjs');
let TC = null; try { TC = require('../js/tracker-ck.js'); } catch (e) { TC = null; }

const copy = o => JSON.parse(JSON.stringify(o));
const [SCI, TRADE, POL] = [0, 1, 2];
// a real board with nothing on it, Cities and Knights on
function table(n = 4) {
  assert.ok(TC, 'js/tracker-ck.js exists and loads');
  const f = FX.fullGame(n, { ports: false });
  return { hexes: f.hexes, ports: [], settlements: [], roads: [], history: [], colors: f.colors, ck: TC.fresh() };
}
const G = s => FX.geometry(s.hexes);
const hexOf = (s, res, num) => s.hexes.find(h => h.resource === res && (num == null || h.number === String(num)));
const corners = h => [0, 1, 2, 3, 4, 5].map(i => TB.cornerKey(h, i));
// a corner of this tile where no other tile has the same number (so only this tile pays)
function lone(s, h) { return corners(h).find(k => s.hexes.filter(q => q !== h && corners(q).includes(k)).every(q => q.number !== h.number)); }
const put = (s, vertex, player, city) => { s.settlements.push(city ? { vertex, player, city: true } : { vertex, player }); return vertex; };
const roll = (s, y, r, f) => Object.assign({}, s, TC.roll(s, { y, r, f }));
const last = s => s.ck.rolls[s.ck.rolls.length - 1];
// n far-apart free corners
function spots(s, n) { const g = G(s), no = new Set(s.settlements.map(x => x.vertex)), out = []; for (const k of g.keys) { if (out.length === n) break; if (no.has(k) || g.nbrs[k].some(u => no.has(u))) continue; no.add(k); out.push(k); } return out; }
const knight = (c, v, s = 1, on = 1) => ({ c, v, s, on });

test('blue: city on an ore 8, politics 2. An 8 with red 3 = 1 ore + 1 coin and a card; red 4 = no card', () => {
  const s = table(), h = hexOf(s, 'ore'); h.number = '8'; s.hexes.filter(q => q !== h && q.number === '8').forEach(q => { q.number = '3'; });
  put(s, lone(s, h), 'blue', true); s.ck.lvl.blue = [0, 0, 2];
  const a = roll(s, 5, 3, POL), b = roll(s, 4, 4, POL), c = roll(s, 5, 3, TRADE);
  assert.deepStrictEqual(a.history, [8]);
  assert.deepStrictEqual(last(a).got, { blue: { ore: 1, coin: 1 } });
  assert.deepStrictEqual(last(a).draw, ['blue']);
  assert.deepStrictEqual(last(b).got, { blue: { ore: 1, coin: 1 } });
  assert.deepStrictEqual(last(b).draw, [], 'politics 2 draws on red 1 to 3 only');
  assert.deepStrictEqual(last(c).draw, [], 'the other gates are nothing to politics');
});

test('towns get 1, a city on brick or wheat 2 of it, on wood paper, on sheep cloth; two players at once', () => {
  const s = table();
  const want = { wood: { wood: 1, paper: 1 }, sheep: { sheep: 1, cloth: 1 }, ore: { ore: 1, coin: 1 }, wheat: { wheat: 2 }, brick: { brick: 2 } };
  for (const res of Object.keys(want)) {
    const q = table(), h = q.hexes.find(x => x.resource === res && lone(q, x)); put(q, lone(q, h), 'red', true);
    const n = Number(h.number), y = Math.max(1, n - 6);
    assert.deepStrictEqual(last(roll(q, y, n - y, 'ship')).got, { red: want[res] }, res);
  }
  const h = s.hexes.find(x => x.resource === 'wheat'), [k0, , , k3] = corners(h); s.hexes.forEach(q => { if (q !== h && q.number === h.number) q.number = h.number === '3' ? '4' : '3'; });
  put(s, k0, 'red', true); put(s, k3, 'white');
  const n = Number(h.number), y = Math.max(1, n - 6);
  assert.deepStrictEqual(last(roll(s, y, n - y, 'ship')).got, { red: { wheat: 2 }, white: { wheat: 1 } });
});

test('science 3: a roll that brings nothing lets that colour take a resource (not on a 7)', () => {
  const s = table(), h = hexOf(s, 'ore'); put(s, lone(s, h), 'blue', true); s.ck.lvl.blue = [3, 0, 0];
  const miss = [4, 5, 6, 9, 10].find(n => !s.hexes.some(q => q.number === String(n) && corners(q).includes(s.settlements[0].vertex)));
  assert.deepStrictEqual(last(roll(s, miss - 3 > 6 ? 6 : Math.max(1, miss - 3), miss - (miss - 3 > 6 ? 6 : Math.max(1, miss - 3)), 'ship')).pick, ['blue']);
  assert.deepStrictEqual(last(roll(s, 3, 4, 'ship')).pick, []);
});

test('a 7: nobody collects, and walls raise the hand limit by 2 each', () => {
  const s = table(), [a, b] = spots(s, 2); put(s, a, 'red', true); put(s, b, 'blue', true); s.ck.walls = [a];
  const r = last(roll(s, 3, 4, 'ship'));
  assert.deepStrictEqual(r.got, {}); assert.strictEqual(r.limit.red, 9); assert.strictEqual(r.limit.blue, 7);
});

// red has 2 cities, blue 1 city, white 1 town: strength 3 to beat
function coast(kn) {
  const s = table(), [a, b, c, d, ...free] = spots(s, 9);
  put(s, a, 'red', true); put(s, b, 'red', true); put(s, c, 'blue', true); put(s, d, 'white');
  s.ck.kn = kn(free); s.ck.ship = 6; return Object.assign(s, { at: { a, b, c, d, free } });
}
const isCity = (s, v) => s.settlements.find(x => x.vertex === v).city === true;

test('the ship: 7 steps, sailing back is not needed: it starts again after landing', () => {
  let s = table(); for (let i = 0; i < 6; i++) s = roll(s, 1, 1, 'ship');
  assert.strictEqual(s.ck.ship, 6); assert.strictEqual(s.ck.attacks, 0); assert.ok(!last(s).land);
  s = roll(s, 1, 1, POL); assert.strictEqual(s.ck.ship, 6);
  s = roll(s, 1, 1, 'ship'); assert.strictEqual(s.ck.ship, 0); assert.strictEqual(s.ck.attacks, 1); assert.ok(last(s).land);
});

test('landing, held: the sole strongest gets the point, a tie gets a card each; every knight falls asleep; undo', () => {
  const s = coast(f => [knight('red', f[0], 1), knight('blue', f[1], 2), knight('white', f[2], 3, 0)]);
  const won = roll(s, 2, 2, 'ship');
  assert.strictEqual(last(won).land.win, true); assert.strictEqual(last(won).land.hero, 'blue'); assert.strictEqual(won.ck.def.blue, 1);
  assert.ok(won.ck.kn.every(k => !k.on), 'all asleep'); assert.ok(isCity(won, s.at.a) && isCity(won, s.at.c));
  const tie = coast(f => [knight('red', f[0], 2), knight('blue', f[1], 2)]), t = roll(tie, 2, 2, 'ship');
  assert.deepStrictEqual(last(t).land.tied, ['red', 'blue']); assert.strictEqual(last(t).land.hero, null); assert.deepStrictEqual(t.ck.def, {});
  for (const [was, now] of [[s, won], [tie, t]]) { const u = Object.assign({}, now, TC.undo(now)); assert.deepStrictEqual([u.ck, u.history, u.settlements], [was.ck, was.history, was.settlements]); }
});

test('landing, lost: the weakest with a city lose one; one city falls by itself (with its wall), of several the owner picks; undo', () => {
  const s = coast(f => [knight('white', f[0], 1)]); s.ck.walls = [s.at.c]; // red 0, blue 0: both lose; white has no city
  let t = roll(s, 2, 2, 'ship'); const L = last(t).land;
  assert.strictEqual(L.win, false); assert.deepStrictEqual(L.left, ['red']); assert.deepStrictEqual(L.lost.map(q => q.c), ['blue']);
  assert.ok(!isCity(t, s.at.c)); assert.deepStrictEqual(t.ck.walls, []); assert.ok(isCity(t, s.at.a) && isCity(t, s.at.b));
  assert.strictEqual(TC.pillage(t, s.at.d), null, 'only a city of the colour that must choose');
  t = Object.assign({}, t, TC.pillage(t, s.at.b));
  assert.ok(!isCity(t, s.at.b) && isCity(t, s.at.a)); assert.deepStrictEqual(last(t).land.left, []); assert.deepStrictEqual(last(t).land.lost.map(q => q.c), ['blue', 'red']);
  // the table goes on before somebody notices: what happened since stays, the landing is taken back
  const later = Object.assign({}, t, { ck: TC.setKnight(t, s.at.free[0], { s: 2 }).ck }), u = Object.assign({}, later, TC.undo(later));
  assert.ok(isCity(u, s.at.a) && isCity(u, s.at.b) && isCity(u, s.at.c)); assert.deepStrictEqual(u.ck.walls, [s.at.c]);
  assert.strictEqual(u.ck.ship, 6); assert.strictEqual(u.ck.attacks, 0); assert.deepStrictEqual(u.ck.kn, [knight('white', s.at.free[0], 2, 1)]);
});

test('the raiders come before the cards: a city that falls on this very roll pays as a town, also when the owner had to choose', () => {
  const s = table(), h = hexOf(s, 'ore'), v = lone(s, h), n = Number(h.number), y = Math.max(1, n - 6); put(s, v, 'blue', true); s.ck.ship = 6;
  assert.deepStrictEqual(last(roll(s, y, n - y, 'ship')).got, { blue: { ore: 1 } });
  put(s, spots(s, 1)[0], 'blue', true); const t = roll(s, y, n - y, 'ship'); assert.deepStrictEqual(last(t).land.left, ['blue']);
  const u = TC.pillage(t, v); assert.strictEqual(u.ck.rolls[0].got.blue.ore, 1); assert.ok(!u.ck.rolls[0].got.blue.coin);
});

test('a stronger knight pushes a weaker one away, which moves along its own roads and stays awake', () => {
  const s = table(), g = G(s), a = g.keys.find(k => g.nbrs[k].length === 3), [b, c] = g.nbrs[a]; s.roads = [{ edge: [a, b].sort().join('|'), player: 'blue' }];
  s.ck.kn = [knight('blue', a, 1, 1), knight('red', c, 2, 1)];
  const r = TC.moveKnight(s, c, a); assert.strictEqual(r.pushed, b); assert.deepStrictEqual(r.ck.kn, [knight('red', a, 2, 0), knight('blue', b, 1, 1)]);
  assert.ok(TC.moveKnight(Object.assign({}, s, { ck: r.ck }), b, a).why); s.roads = []; assert.strictEqual(TC.moveKnight(s, c, a).pushed, null);
});

test('a metropolis counts for the raiders but is safe from them', () => {
  const s = coast(f => [knight('red', f[0], 1)]); s.ck.metro[POL] = { c: 'blue', v: s.at.c, at: 4, from: null }; s.ck.lvl.blue = [0, 0, 4]; s.ck.lvl.red = [0, 0, 0];
  const o = TC.outlook(s); assert.strictEqual(o.barb, 3); assert.deepStrictEqual(o.hit, ['red']);
  const t = roll(s, 2, 2, 'ship'); assert.ok(isCity(t, s.at.c)); assert.deepStrictEqual(last(t).land.left, ['red']);
});

test('improvements: no city, no level; level 4 first brings the metropolis, level 5 takes it, one down gives it back', () => {
  let s = table(); const [a, b, c] = spots(s, 3);
  assert.ok(TC.up(s, 'red', TRADE).why, 'needs a city first');
  put(s, a, 'red', true); put(s, b, 'blue', true); put(s, c, 'blue', true);
  const up = (st, col) => { const r = TC.up(st, col, TRADE); assert.ok(!r.why, r.why); return Object.assign({}, st, { ck: r.ck, pick: r.pick }); };
  for (let i = 0; i < 4; i++) s = up(s, 'red');
  assert.strictEqual(s.ck.metro[TRADE].c, 'red'); assert.strictEqual(s.ck.metro[TRADE].v, a); assert.ok(!s.pick, 'one city: nothing to ask');
  assert.strictEqual(TC.points(s).red.all, 4);
  for (let i = 0; i < 4; i++) s = up(s, 'blue');
  assert.strictEqual(s.ck.metro[TRADE].c, 'red', 'blue is only level');
  s = up(s, 'blue'); assert.strictEqual(s.ck.metro[TRADE].c, 'blue'); assert.ok(s.pick, 'two cities: blue may say which'); assert.strictEqual(TC.points(s).red.all, 2);
  const other = [b, c].find(v => v !== s.ck.metro[TRADE].v), m = TC.moveMetro(s, TRADE, other); assert.strictEqual(m.ck.metro[TRADE].v, other); assert.strictEqual(TC.moveMetro(s, TRADE, a), null);
  const d = TC.down(s, 'blue', TRADE).ck; assert.strictEqual(d.metro[TRADE].c, 'red'); assert.strictEqual(d.lvl.blue[TRADE], 4);
});

test('points out of 13: towns, cities, metropolis, defender, table points, stall, longest road (a knight cuts it; a tie keeps it)', () => {
  const s = table(), g = G(s); const [a] = spots(s, 1); put(s, a, 'red', true); s.ck.lvl.red = [4, 0, 0]; s.ck.metro[SCI] = { c: 'red', v: a, at: 4, from: null };
  s.ck.def.red = 1; s.ck.cards.red = 1; s.ck.stall = 'red';
  assert.strictEqual(TC.points(s).red.all, 2 + 2 + 1 + 1 + 1);
  // a road of 5 along the coast
  const walk = (from, not) => { const P = [from]; while (P.length < 6) { const u = P[P.length - 1], w = g.nbrs[u].find(x => !P.includes(x) && !not.has(x) && x !== a); if (!w) return null; P.push(w); } return P; };
  const P = g.keys.map(k => walk(k, new Set([a]))).find(Boolean), Q = g.keys.map(k => walk(k, new Set([a, ...P]))).find(x => x && !P.includes(x[0]));
  const lay = (path, c) => path.slice(1).forEach((k, i) => s.roads.push({ edge: [path[i], k].sort().join('|'), player: c }));
  lay(P, 'blue'); let t = Object.assign({}, s, TC.tidy(s)); assert.strictEqual(t.ck.long, 'blue'); assert.strictEqual(TC.points(t).blue.all, 2);
  lay(Q, 'white'); t = Object.assign({}, t, TC.tidy(t)); assert.strictEqual(t.ck.long, 'blue', 'level: the holder keeps it');
  t = Object.assign({}, t, { ck: TC.addKnight(t, P[2], 'white').ck }); assert.strictEqual(t.ck.long, 'white', 'a knight of another colour cuts the road');
});

test('odds: a city on ore counts its dots once as ore and once as coin', () => {
  const s = table(), h = hexOf(s, 'ore'), v = lone(s, h); put(s, v, 'blue', true);
  const o = TC.odds(s).blue, p = E.pips(Number(h.number)); assert.ok(o.ore >= p && o.coin === o.ore, JSON.stringify(o)); assert.strictEqual(o.all, 2 * G(s).dots(v));
});

test('robber: on the desert and asleep until the raiders have landed; then its tile pays nothing', () => {
  const s = table(), h = hexOf(s, 'wheat'), v = lone(s, h); put(s, v, 'red'); const n = Number(h.number), y = Math.max(1, n - 6);
  assert.strictEqual(s.hexes.find(q => q.id === TC.robberAt(s)).resource, 'desert');
  assert.strictEqual(TC.moveRobber(s, h.id), null); s.ck.attacks = 1;
  const t = Object.assign({}, s, TC.moveRobber(s, h.id)); assert.strictEqual(TC.robberAt(t), h.id); assert.deepStrictEqual(last(roll(t, y, n - y, POL)).got, {});
});

test('knights and walls: 2 of each strength, 3 walls, walls only under cities, a moved knight sleeps, a lost city corner is tidied', () => {
  let s = table(); const [a, b, c, d, e, f, g1] = spots(s, 7); [a, b, c, d].forEach(v => put(s, v, 'red', true)); put(s, e, 'red');
  const ck = r => { assert.ok(!r.why, r.why); s = Object.assign({}, s, { ck: r.ck }); };
  [a, b, c].forEach(v => ck(TC.wall(s, v))); assert.ok(TC.wall(s, d).why); assert.ok(TC.wall(s, e).why); ck(TC.wall(s, a)); assert.deepStrictEqual(s.ck.walls, [b, c]);
  ck(TC.addKnight(s, f, 'red')); ck(TC.addKnight(s, g1, 'red')); assert.deepStrictEqual(s.ck.kn[0], { c: 'red', v: f, s: 1, on: 0 });
  const x = spots(Object.assign({}, s, { settlements: s.settlements.concat([{ vertex: f, player: 'red' }, { vertex: g1, player: 'red' }]) }), 2);
  assert.ok(TC.addKnight(s, x[0], 'red').why, 'two of strength 1 already'); ck(TC.setKnight(s, f, { s: 2, on: 1 })); ck(TC.addKnight(s, x[0], 'red'));
  ck(TC.moveKnight(s, f, x[1])); assert.deepStrictEqual(s.ck.kn.find(k => k.v === x[1]), { c: 'red', v: x[1], s: 2, on: 0 });
  s.settlements = s.settlements.filter(q => q.vertex !== b); s = Object.assign({}, s, TC.tidy(s)); assert.deepStrictEqual(s.ck.walls, [c]);
});

test('six colours on the 30-tile board; a table without a board still counts the ship', () => {
  const f = FX.fullGame(6, { more: 1, cities: 2 }), s = { hexes: f.hexes, ports: [], settlements: f.settlements, roads: f.roads, history: [], colors: f.colors, ck: TC.fresh() };
  assert.strictEqual(TC.outlook(s).barb, 12); assert.strictEqual(Object.keys(TC.points(s)).length, 6); let t = s; for (let i = 0; i < 7; i++) t = roll(t, 2, 4, 'ship');
  assert.strictEqual(last(t).land.left.length, 6);
  const bare = { hexes: f.hexes.map(h => Object.assign({}, h, { resource: '', number: '' })), ports: [], settlements: [], roads: [], history: [], colors: f.colors, ck: TC.fresh() };
  assert.strictEqual(roll(bare, 1, 2, 'ship').ck.ship, 1);
});

test('saved with the game; switched off or an old save = nothing extra; rubbish is thrown away', () => {
  const m = new Map(), store = { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, v) };
  const g = FX.fullGame(4); TB.save(g, store); assert.ok(!('ck' in JSON.parse(m.get(TB.SAVE_KEY))), 'the save of a base game has no new field'); assert.ok(!('ck' in TB.load(store)));
  let s = coast(f => [knight('red', f[0], 1)]); s.stage = 'locked'; s = roll(s, 2, 2, 'ship');
  TB.save(s, store); assert.deepStrictEqual(TB.load(store).ck, copy(s.ck));
  TB.save(Object.assign({}, s, { ck: { on: true, ship: 99, kn: [{ c: 'red' }, 7], lvl: { red: 'x' }, rolls: [{}], metro: 4 } }), store);
  assert.deepStrictEqual(TB.load(store).ck, TC.fresh());
});

test('Past games: the record of a finished game carries the points, of a base game nothing new', () => {
  const s = coast(() => []), base = { id: 'x1', at: 1, colors: s.colors, winner: 'red', hexes: s.hexes, ports: [], settlements: s.settlements, roads: [], odds: null, rolls: [], dots: {} };
  assert.ok(!('ck' in TH.makeRecord(base)));
  const r = TH.makeRecord(Object.assign({ ck: TC.summary(s) }, base)); assert.strictEqual(r.ck.points.red, 4); assert.strictEqual(r.ck.landed, 0);
});
