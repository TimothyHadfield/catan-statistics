// In-person play: playing colours + names, chance-of-winning from the starting positions, finished-game history.
// Tim 2026-11-29: "have the user select which colors are playing, and then once initial settlements and roads
// are placed the game estimates each user's chance of winning by the starting positions" + "save the finished
// games ... past history" + "let the user name each color by the specific user".
const test = require('node:test');
const assert = require('node:assert');
const TB = require('../js/tracker-board.js');
const W = require('../js/weights.js');
const WO = require('../js/winodds.js');
const TH = require('../js/history.js');

// same corner/edge maths as tracker.html calculateVerticesAndEdges (corner keys from TB.cornerKey)
function geometry(hexes) {
  const PIPS = { 2: 1, 3: 2, 4: 3, 5: 4, 6: 5, 8: 5, 9: 4, 10: 3, 11: 2, 12: 1 };
  const vertices = {}, eset = new Set();
  hexes.forEach(h => {
    const ks = [];
    for (let i = 0; i < 6; i++) {
      const k = TB.cornerKey(h, i); ks.push(k);
      if (!vertices[k]) vertices[k] = { adjacentHexes: [] };
      if (h.number && h.resource && h.resource !== 'desert') vertices[k].adjacentHexes.push({ resource: h.resource, pips: PIPS[+h.number], number: +h.number });
    }
    for (let i = 0; i < 6; i++) eset.add([ks[i], ks[(i + 1) % 6]].sort().join('|'));
  });
  const neighbours = {};
  [...eset].forEach(e => { const [a, b] = e.split('|'); (neighbours[a] = neighbours[a] || []).push(b); (neighbours[b] = neighbours[b] || []).push(a); });
  return { vertices, neighbours, edges: [...eset] };
}
const dots = v => v.adjacentHexes.reduce((a, h) => a + h.pips, 0);

// place 2 towns + 2 roads per colour: `strong` gets the best open corners, the others the worst
function setup(seed, colors, strong) {
  const { hexes, ports } = TB.randomBoard(seed), g = geometry(hexes);
  const settlements = [], roads = [], taken = new Set();
  const free = k => !taken.has(k) && !(g.neighbours[k] || []).some(u => taken.has(u));
  const order = colors.concat(colors.slice().reverse());
  order.forEach(c => {
    const open = Object.keys(g.vertices).filter(free).sort((a, b) => dots(g.vertices[b]) - dots(g.vertices[a]));
    const k = c === strong ? open[0] : open[open.length - 1];
    taken.add(k); settlements.push({ vertex: k, player: c });
    const e = g.edges.find(x => x.split('|').includes(k) && !roads.some(r => r.edge === x));
    roads.push({ edge: e, player: c });
  });
  return { hexes, ports, g, settlements, roads, board: W.totals(hexes) };
}
const oddsOf = (s, colors, upto) => {
  const inp = WO.fromTracker(s.g.vertices, s.g.neighbours, s.settlements.slice(0, upto), s.roads.slice(0, upto), s.ports, s.board, colors);
  return inp && WO.percents(WO.chances(inp, colors), colors);
};

test('odds appear only once every chosen colour has 2 towns and 2 roads', () => {
  const colors = ['red', 'blue', 'white'], s = setup(7, colors, 'blue');
  for (let k = 0; k < 6; k++) assert.strictEqual(oddsOf(s, colors, k), null, `${k} of 6 placements: no odds yet`);
  assert.ok(oddsOf(s, colors, 6), 'all placed: odds');
});

test('odds only for the chosen colours and they add to 100', () => {
  for (const colors of [['red', 'blue', 'white'], ['orange', 'red', 'green', 'blue'], ['red', 'blue', 'white', 'orange', 'green'], TH.ALL]) {
    const s = setup(11 + colors.length, colors, null), p = oddsOf(s, colors, 99);
    assert.deepStrictEqual(Object.keys(p).sort(), colors.slice().sort());
    assert.strictEqual(Object.values(p).reduce((a, b) => a + b, 0), 100, JSON.stringify(p));
    Object.values(p).forEach(x => assert.ok(Number.isInteger(x) && x >= 0 && x <= 100));
  }
});

test('a clearly dominant start gets the highest chance', () => {
  for (const [seed, colors, strong] of [[3, ['red', 'blue', 'white', 'orange'], 'white'], [21, ['red', 'blue', 'white'], 'red'], [40, ['green', 'brown', 'red', 'blue', 'white', 'orange'], 'orange']]) {
    const s = setup(seed, colors, strong), p = oddsOf(s, colors, 99);
    const best = Object.keys(p).sort((a, b) => p[b] - p[a])[0];
    assert.strictEqual(best, strong, JSON.stringify(p));
    assert.ok(p[strong] > 100 / colors.length * 1.5, `well above an equal share: ${JSON.stringify(p)}`);
  }
});

test('later towns and roads do not change the starting estimate', () => {
  const colors = ['red', 'blue', 'white'], s = setup(9, colors, null), before = oddsOf(s, colors, 99);
  const extra = Object.keys(s.g.vertices).find(k => !s.settlements.some(x => x.vertex === k));
  s.settlements.push({ vertex: extra, player: 'red' });
  assert.deepStrictEqual(oddsOf(s, colors, 99), before);
});

test('colour picker: tap order is turn order, names cleaned, repeats dropped', () => {
  let l = [];
  ['white', 'red', 'blue'].forEach(c => { l = TH.toggleColor(l, c); });
  assert.deepStrictEqual(l.map(x => x.c), ['white', 'red', 'blue']);
  l = TH.toggleColor(l, 'red');
  assert.deepStrictEqual(l.map(x => x.c), ['white', 'blue']);
  assert.deepStrictEqual(TH.toggleColor(l, 'purple'), l);
  assert.deepStrictEqual(TH.cleanColors([{ c: 'red', name: '  Jake<b>  ' }, { c: 'red', name: 'x' }, { c: 'pink' }, 'blue']),
    [{ c: 'red', name: 'Jakeb' }, { c: 'blue', name: '' }]);
  assert.strictEqual(TH.cleanName('x'.repeat(40)).length, TH.NAME_LEN);
});

function fakeStore() { const m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), m }; }

test('finished game: record holds players, winner, start, odds; device list newest first, no duplicates', () => {
  const colors = ['red', 'blue', 'white'], s = setup(5, colors, 'red'), odds = oddsOf(s, colors, 99), store = fakeStore();
  const named = [{ c: 'red', name: 'Jake' }, { c: 'blue', name: '' }, { c: 'white', name: 'Ana' }];
  s.settlements.push({ vertex: Object.keys(s.g.vertices).find(k => !s.settlements.some(x => x.vertex === k)), player: 'red' });
  const rec = TH.makeRecord({ id: 'g1', at: 1000, colors: named, winner: 'red', hexes: s.hexes, ports: s.ports, settlements: s.settlements, roads: s.roads, odds, rolls: [6, 8, 7], dots: {} });
  assert.deepStrictEqual(rec.players, named);
  assert.strictEqual(rec.start.settlements.length, 6);
  assert.strictEqual(rec.towns.red, 3);
  assert.deepStrictEqual(rec.odds, odds);
  assert.ok(TH.okRecord(rec) && JSON.stringify(rec).length < 200000);
  TH.add(rec, store);
  TH.add(Object.assign({}, rec, { id: 'g2', at: 2000 }), store);
  TH.add(Object.assign({}, rec, { winner: 'blue' }), store); // same game saved again (after ◀): replaced
  const l = TH.list(store);
  assert.deepStrictEqual(l.map(g => g.id), ['g2', 'g1']);
  assert.strictEqual(l[1].winner, 'blue');
  // account copy + device copy of the same game = one row
  const m = TH.merge([Object.assign({}, rec, { id: 'g1' }), Object.assign({}, rec, { id: 'g3', at: 500 })], l);
  assert.deepStrictEqual(m.map(g => [g.id, !!g.synced]), [['g2', false], ['g1', true], ['g3', true]]);
  TH.markSynced(['g2'], store);
  assert.ok(TH.list(store)[0].synced);
});

test('recent names: most recent first, no repeats, capped', () => {
  const store = fakeStore();
  TH.rememberNames(['Jake', 'Ana'], store);
  TH.rememberNames(['ana', 'Sam', ''], store);
  assert.deepStrictEqual(TH.names(store), ['ana', 'Sam', 'Jake']);
  for (let i = 0; i < 20; i++) TH.rememberNames(['P' + i], store);
  assert.strictEqual(TH.names(store).length, 12);
});

test('save/load keeps the playing colours, names and game id', () => {
  const store = fakeStore();
  const game = { stage: 'start', hexes: [], ports: [], settlements: [], roads: [], history: [], player: 'red', weighted: false, mine: false,
    colors: [{ c: 'white', name: 'Ana' }, { c: 'red', name: '' }], gameId: 'abc123' };
  TB.save(game, store);
  const back = TB.load(store);
  assert.deepStrictEqual(back.colors, game.colors);
  assert.strictEqual(back.gameId, 'abc123');
});
