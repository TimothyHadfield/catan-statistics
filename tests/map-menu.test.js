// js/map-menu.js: the shuffle button's words against what other deals of that map really change, for every map and every
// number of players it allows. node --test tests/map-menu.test.js   (on the page: tests/ui.maps.mjs)
const { test } = require('node:test'), assert = require('node:assert/strict');
const E = require('../js/engine.js'), M = require('../js/map-menu.js'); for (const k of ['sea', 'ck', 'tb', 'ep']) require(`../js/x/${k}.js`);
const K = E.X.mods.sea.tools, copy = x => JSON.parse(JSON.stringify(x)), tribe = g => (g.x && g.x.sea && g.x.sea.tribe ? g.x.sea.tribe.ports : null);
const deal = (n, x) => seed => E.newGame(Array.from({ length: n }, () => ({})), { board: 'random', x: copy(x), layout: { seed } }, seed);
// the truth, looked up on 12 other deals tile by tile and harbour by harbour, not with the module's own comparison
function truth(n, x) {
  const L = Array.from({ length: 12 }, (_, i) => deal(n, x)(5000 + i * 31)), A = L[0], out = new Set();
  for (const g of L) {
    g.hexRes.forEach((r, h) => { if (r !== A.hexRes[h]) { out.add('tiles'); if ((r === E.TILE.SEA) !== (A.hexRes[h] === E.TILE.SEA)) out.add('islands'); } });
    g.hexNum.forEach((k, h) => { if (k !== A.hexNum[h]) out.add('numbers'); });
    const at = q => Object.assign(Object.fromEntries(q.ports.map(p => [p.e, p.type])), tribe(q)), P = at(g), Q = at(A); for (const e of new Set(Object.keys(P).concat(Object.keys(Q)))) if (P[e] !== Q[e]) out.add('ports');
  }
  return ['islands', 'tiles', 'numbers', 'ports'].filter(k => out.has(k));
}
const said = (n, x) => M.say(M.changes(deal(n, x), tribe));

for (const on of [{}, { ck: {} }]) for (const id of K.scenariosWith(on)) for (const n of K.seatsFor(id)) test(`${id}${on.ck ? ' with Cities & Knights' : ''}, ${n} players: the button names what a shuffle changes`, () => {
  for (const mixed of [false, true]) {
    const x = Object.assign({ sea: { scenario: id, mixed } }, on), T = truth(n, x);
    assert.equal(said(n, x), T.length ? 'Shuffle ' + T.join(', ') : 'This map can\'t be shuffled', mixed ? 'mixed' : 'as printed');
  }
});
test('Explorers & Pirates and the scenarios too', () => {
  for (const s of Object.keys(E.X.mods.ep.tools ? E.X.mods.ep.tools.SCEN || {} : {})) for (const n of [2, 3, 4]) { const T = truth(n, { ep: { scenario: s } }); assert.equal(said(n, { ep: { scenario: s } }), T.length ? 'Shuffle ' + T.join(', ') : 'This map can\'t be shuffled', s + n); }
  for (const s of ['fish', 'rivers', 'caravans', 'attack', 'traders']) for (const n of [3, 4, 5, 6]) assert.equal(said(n, { tb: { scenario: s } }), 'Shuffle ' + truth(n, { tb: { scenario: s } }).join(', '), s + n);
});
test('the maps Tim asked about', () => {
  assert.equal(said(4, { sea: { scenario: 'shores' } }), 'This map can\'t be shuffled'); // "some maps the randomizing doesn't even do anything"
  assert.equal(said(4, { sea: { scenario: 'wonders' } }), 'Shuffle ports'); // "... don't change when you shuffle it, only the ports"
  assert.equal(said(6, { sea: { scenario: 'four' } }), 'Shuffle ports');
  assert.equal(said(4, { sea: { scenario: 'shores', mixed: true } }), 'Shuffle tiles, numbers, ports');
  assert.equal(said(3, { sea: { scenario: 'world' } }), 'Shuffle islands, tiles, numbers, ports');
});
