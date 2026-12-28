// The counting behind "By skill level" (tools/skill-data.js), on a game made by hand with the real engine: every
// trade, town, city, road and card below is played with E.apply, so the numbers wanted here can be counted by eye.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const E = require('../js/engine.js'), S = require('../tools/skill-data.js'), B = require('../js/bench.js');

const ME = 1, WOOD = 0, BRICK = 1, SHEEP = 2, WHEAT = 3, ORE = 4;
const give = (st, p, cards) => { const s = JSON.parse(JSON.stringify(st)); s.players[p].res = cards.slice(); return s; };
const G = E.G;
/** Setup by hand: seat 1's towns on a harbour corner and an inland corner, the others anywhere free. */
function setup() {
  let st = E.newGame([0, 1, 2, 3].map(i => ({ name: 'P' + i, kind: 'cpu', level: 'hard' })), { board: 'beginner', vp: 10 }, 7);
  const spots = [], port = st.ports.find(p => p.type === 'any');
  const mine = [G.E[port.e].v[0]];
  const free = v => st.vOwner[v] < 0 && G.V[v].adj.every(u => st.vOwner[u] < 0);
  const touch = v => G.hexVerts.map((vs, h) => (vs.includes(v) ? h : -1)).filter(h => h >= 0);
  while (st.phase === 'setup') {
    const p = E.actors(st)[0];
    if (st.sub === 'settle') {
      let v = p === ME && mine.length ? mine.pop() : -1;
      if (v < 0) v = G.V.findIndex((_, u) => free(u) && !G.V[mine[0] ?? u].adj.includes(u) && u !== mine[0] && touch(u).length === 3 && touch(u).every(h => st.hexRes[h] >= 0) && (mine[0] == null || !G.V[mine[0]].adj.some(w => G.V[w].adj.includes(u))));
      if (p === ME) spots.push(v);
      st = E.apply(st, p, { t: 'settle', v });
    } else st = E.apply(st, p, { t: 'road', e: G.E.findIndex((e, i) => st.eOwner[i] < 0 && e.v.includes(st.lastV)) });
  }
  return { st, spots, touch };
}

test('starting towns: dots of every tile they touch, and different resources', () => {
  const { st, spots, touch } = setup(), DOTS = { 2: 1, 3: 2, 4: 3, 5: 4, 6: 5, 8: 5, 9: 4, 10: 3, 11: 2, 12: 1 };
  const tiles = spots.flatMap(touch).filter(h => st.hexRes[h] >= 0);
  assert.strictEqual(spots.length, 2); assert.ok(tiles.length >= 4);
  assert.deepStrictEqual(S.opening(st, ME), { dots: tiles.reduce((a, h) => a + DOTS[st.hexNum[h]], 0), kinds: new Set(tiles.map(h => st.hexRes[h])).size });
});

test('one game, move by move: every measure', () => {
  let { st, spots } = setup();
  const open = S.opening(st, ME), port = st.ports.find(p => G.E[p.e].v.some(v => spots.includes(v)));
  assert.strictEqual(port.type, 'any');
  // seat 1's main turn
  st = give(Object.assign({}, st, { turn: ME, phase: 'main', offers: 0, offered: [] }), ME, [0, 0, 0, 0, 0]);
  const go = (p, a) => { st = E.apply(st, p, a); }, cards = c => { st = give(st, ME, c); };
  // 2 harbour trades at 3:1 (6 cards handed in, but 2 trades)
  cards([6, 0, 0, 0, 0]); go(ME, { t: 'bank', give: WOOD, get: ORE }); go(ME, { t: 'bank', give: WOOD, get: ORE });
  // 1 bank trade at 4:1, counted before the harbour town stood there: take the harbour away for that trade
  { const keep = st.ports; st = Object.assign({}, st, { ports: [] }); cards([0, 4, 0, 0, 0]); go(ME, { t: 'bank', give: BRICK, get: ORE }); st = Object.assign({}, st, { ports: keep }); }
  // 2 offers: seat 0 takes the first, nobody can take the second
  for (const p of [0, 2, 3]) st = give(st, p, p === 0 ? [0, 0, 1, 0, 0] : [0, 0, 0, 0, 0]);
  cards([2, 0, 0, 0, 0]);
  go(ME, { t: 'offer', give: [1, 0, 0, 0, 0], get: [0, 0, 1, 0, 0] }); go(0, { t: 'answer', yes: true }); go(ME, { t: 'deal', with: 0 });
  go(ME, { t: 'offer', give: [1, 0, 0, 0, 0], get: [0, 0, 0, 0, 1] });
  assert.strictEqual(st.phase, 'main');
  // seat 0 offers on its own turn and seat 1 takes it: a trade, not an offer of seat 1
  st = give(give(Object.assign({}, st, { turn: 0, offers: 0 }), 0, [0, 1, 0, 0, 0]), ME, [0, 0, 0, 1, 0]);
  go(0, { t: 'offer', give: [0, 1, 0, 0, 0], get: [0, 0, 0, 1, 0] }); go(ME, { t: 'answer', yes: true }); go(0, { t: 'deal', with: ME });
  st = Object.assign({}, st, { turn: ME });
  // a city on the inland town, 3 dev cards
  cards([0, 0, 0, 2, 3]); go(ME, { t: 'city', v: spots.find(v => !G.E[port.e].v.includes(v)) });
  st = JSON.parse(JSON.stringify(st)); st.deck.push('K', 'K', 'K'); cards([0, 0, 3, 3, 3]);
  for (let i = 0; i < 3; i++) go(ME, { t: 'buy' });
  // 3 knights on 3 turns: largest army. Seat 2 robs seat 1 once
  for (let i = 0; i < 3; i++) {
    st = Object.assign({}, st, { devUsed: false, players: st.players.map(P => Object.assign({}, P, { fresh: [] })) });
    for (const p of [0, 2, 3]) st = give(st, p, [0, 0, 0, 0, 0]);
    go(ME, { t: 'play', card: 'K' });
    go(ME, { t: 'robber', h: G.hexVerts.findIndex((vs, h) => h !== st.robber && vs.every(v => st.vOwner[v] < 0)) });
  }
  st = give(Object.assign({}, st, { turn: 2, phase: 'robber', robberBack: 'main' }), ME, [1, 0, 0, 0, 0]);
  go(2, { t: 'robber', h: G.hexVerts.findIndex((vs, h) => h !== st.robber && vs.includes(spots[0])), from: ME });
  // a roll that pays seat 1's city 2 cards per tile: taken from the engine's own gain, checked against the board
  st = Object.assign({}, st, { turn: ME, phase: 'main' });
  const x = S.measure(st, ME, open);
  const roads = st.eOwner.filter(o => o === ME).length;
  assert.strictEqual(roads, 2);
  assert.deepStrictEqual(x, { win: 0, deal: 2, offer: 2, bank: 1, port: 2, ports: 1, dev: 3, kn: 3, lr: 0, la: 1, dots: open.dots, kinds: open.kinds,
    town: 1, city: 1, road: 1, got: st.stats[ME].got.reduce((a, b) => a + b, 0), robbed: 1, turns: st.turns });
  // the same game, another seat: nothing of seat 1's is counted there
  const y = S.measure(st, 0, S.opening(st, 0));
  assert.deepStrictEqual([y.deal, y.offer, y.bank, y.port, y.dev, y.kn, y.la, y.robbed, y.town, y.city], [2, 1, 0, 0, 0, 0, 0, 0, 2, 0]);
  // winner and longest road follow the state; dice cards come from rolls only
  const z = S.measure(Object.assign({}, st, { winner: ME, longest: { p: ME, len: 5 }, stats: st.stats.map((s, i) => (i === ME ? Object.assign({}, s, { got: [1, 2, 3, 0, 4] }) : s)) }), ME, open);
  assert.deepStrictEqual([z.win, z.lr, z.got], [1, 1, 10]);
});

test('average and 95% margin', () => {
  const r = S.blank(), base = Object.fromEntries(S.KEYS.map(k => [k, 0]));
  [1, 2, 3, 4].forEach((v, i) => S.count(r, Object.assign({}, base, { deal: v, win: i === 0 ? 1 : 0 })));
  const o = S.row(r);
  assert.strictEqual(o.n, 4);
  assert.deepStrictEqual(o.deal, [2.5, 1.2652]); // sd 1.29099 / 2 * 1.96
  assert.strictEqual(o.win[0], 0.25);
  assert.ok(o.lr[0] === 0 && o.lr[1] > 0.4, 'a share of 0 in 4 games still has a margin');
  // split over two jobs = the same as one
  const a = S.blank(), b = S.blank(); [1, 2].forEach(v => S.count(a, Object.assign({}, base, { deal: v }))); [3, 4].forEach(v => S.count(b, Object.assign({}, base, { deal: v })));
  assert.deepStrictEqual(S.row(S.add(a, b)).deal, o.deal);
});

test('every Expert version in the chart plays its own recorded moves, and they are not all the same player', () => {
  const vers = S.LEVELS.filter(B.version), FX = require('./expert-versions-fixture.json');
  assert.deepStrictEqual(vers, Object.keys(B.KEPT).map(B.expertId));
  assert.strictEqual(S.prove(vers).length, vers.length);
  assert.ok(new Set(vers.map(v => JSON.stringify(FX.moves[B.version(v)]))).size >= vers.length - 1, 'the recorded moves tell the versions apart');
});

test('a game of the run: same board and dice for every level, seat by game number', () => {
  const a = S.playGame('easy', 5), b = S.playGame('easy', 5);
  assert.deepStrictEqual(a, b, 'repeatable');
  S.KEYS.forEach(k => assert.ok(Number.isFinite(a[k]), k));
});
