// Card efficiency (Tim 2026-12-28): "how many cards you recieve vs how many cards go into pure production (roads,
// setelments, cities, cards, etc.) this means things like 4-1 trades, discarding or getting stolen from on 7, etc. will
// lower your effeciency and trading 1-2, 2-3, or stealing will increase your efficiency."
// = cards paid for roads, towns, cities, dev cards / cards from production (dice + starting cards). E.efficiency().
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const E = require('../js/engine.js'), AI = require('../js/ai.js'), CG = require('../js/adapter.js');
const { mulberry } = require('../tools/sim.js');

const G = E.G, WOOD = 0, BRICK = 1, SHEEP = 2, WHEAT = 3, ORE = 4;
const clone = x => JSON.parse(JSON.stringify(x));
/** After setup: seat 0 to move, nobody holds a card, seat 0's production set to `made` cards. No harbours (4:1 only). */
function table() {
  let st = E.newGame([0, 1, 2, 3].map(i => ({ name: 'P' + i, kind: 'cpu', level: 'hard' })), { board: 'beginner' }, 5);
  while (st.phase === 'setup') { const p = E.actors(st)[0]; st = E.apply(st, p, AI.choose(st, p, Math.random)); }
  st = clone(st); st.phase = 'main'; st.turn = 0; st.ports = []; st.players.forEach(P => { P.res = [0, 0, 0, 0, 0]; });
  return st;
}
// production by hand: the cards and the count, as a roll gives them
function produce(st, p, cards) { st = clone(st); cards.forEach((c, r) => { st.players[p].res[r] += c; st.bank[r] -= c; st.stats[p].got[r] += c; }); return st; }
const road = st => ({ t: 'road', e: E.legalRoads(st, 0)[0] });
/** Seat 0 spends all it can on roads, then dev cards. */
function spendAll(st) {
  for (;;) {
    const R = st.players[0].res;
    if (R[WOOD] && R[BRICK]) st = E.apply(st, 0, road(st)); else if (R[SHEEP] && R[WHEAT] && R[ORE]) st = E.apply(st, 0, { t: 'buy' }); else return st;
  }
}
const fresh = () => { const st = table(); st.stats[0].got = [0, 0, 0, 0, 0]; return st; };
const eff = st => E.efficiency(st, 0);

test('what counts as spent: road 2, dev card 3, city 5, town 4; setup and Road Building roads nothing', () => {
  let st = fresh();
  assert.strictEqual(st.stats[0].spent, 0, 'the two starting towns and roads are free');
  assert.strictEqual(eff(st), null, 'nothing produced yet: no number');
  st = produce(st, 0, [1, 1, 1, 3, 4]); // 10 cards
  assert.strictEqual(eff(st), 0);
  st = E.apply(st, 0, road(st)); assert.strictEqual(eff(st), 0.2);
  st = E.apply(st, 0, { t: 'buy' }); assert.strictEqual(eff(st), 0.5);
  st = E.apply(st, 0, { t: 'city', v: st.vOwner.indexOf(0) }); assert.strictEqual(eff(st), 1);
  st = clone(st); st.players[0].dev = ['R']; st.players[0].fresh = []; st.devUsed = false;
  st = E.apply(st, 0, { t: 'play', card: 'R' }); st = E.apply(st, 0, road(st)); st = E.apply(st, 0, road(st));
  assert.strictEqual(st.stats[0].spent, 10, 'free roads cost nothing');
  // a town, once its road is there
  for (let i = 0; i < 6 && !E.legalSettles(st, 0).length; i++) { st = clone(st); st.players[0].res = [1, 1, 0, 0, 0]; st = E.apply(st, 0, road(st)); }
  const was = st.stats[0].spent; st = clone(st); st.players[0].res = [1, 1, 1, 1, 0];
  st = E.apply(st, 0, { t: 'settle', v: E.legalSettles(st, 0)[0] }); assert.strictEqual(st.stats[0].spent - was, 4);
  assert.deepStrictEqual([1, 2, 3].map(p => st.stats[p].spent), [0, 0, 0], 'only the payer');
});

test('a 4:1, a discard, a robbery and cards left in hand lower it', () => {
  assert.strictEqual(eff(spendAll(produce(fresh(), 0, [2, 2, 0, 0, 0]))), 1, 'all 4 cards built');
  // 4 wood for 1 brick: 1 road of 6 cards
  let st = produce(fresh(), 0, [5, 0, 0, 0, 0]); st = E.apply(st, 0, { t: 'bank', give: WOOD, get: BRICK });
  assert.strictEqual(eff(spendAll(st)), 2 / 5);
  // 8 cards for 4 roads, a 7 takes 4 of them
  st = produce(fresh(), 0, [4, 4, 0, 0, 0]); st = clone(st); st.phase = 'discard'; st.discard = { 0: 4 }; st.robberBack = 'main';
  st = E.apply(st, 0, { t: 'discard', cards: [2, 2, 0, 0, 0] }); st = Object.assign(clone(st), { phase: 'main' });
  assert.strictEqual(eff(spendAll(st)), 4 / 8);
  // seat 1 robs the only wood
  st = produce(fresh(), 0, [2, 0, 0, 0, 0]); st = Object.assign(clone(st), { phase: 'robber', turn: 1, robberBack: 'main' });
  st = E.apply(st, 1, { t: 'robber', h: G.hexVerts.findIndex((vs, h) => h !== st.robber && vs.some(v => st.vOwner[v] === 0)), from: 0 });
  assert.strictEqual(st.players[0].res[WOOD], 1);
  st = produce(Object.assign(clone(st), { turn: 0, phase: 'main' }), 0, [0, 2, 0, 0, 0]);
  assert.strictEqual(eff(spendAll(st)), 2 / 4, 'one road of the 4 cards (2 roads without the robbery)');
  assert.strictEqual(eff(spendAll(produce(fresh(), 0, [1, 1, 2, 0, 0]))), 2 / 4, '2 sheep left in hand');
});

test('a steal and a 1-for-2 trade raise it, over 100%', () => {
  // produced 1 brick, stole 1 wood: a road
  let st = produce(fresh(), 0, [0, 1, 0, 0, 0]); st.players[1].res = [1, 0, 0, 0, 0]; st = Object.assign(clone(st), { phase: 'robber', robberBack: 'main' });
  st = E.apply(st, 0, { t: 'robber', h: G.hexVerts.findIndex((vs, h) => h !== st.robber && vs.some(v => st.vOwner[v] === 1)), from: 1 });
  assert.deepStrictEqual(st.stats[0].got, [0, 1, 0, 0, 0], 'a stolen card is not production');
  assert.strictEqual(eff(spendAll(st)), 2);
  // 1 ore for wood + brick
  st = produce(fresh(), 0, [0, 0, 0, 0, 1]); st.players[1].res = [1, 1, 0, 0, 0];
  st = E.apply(st, 0, { t: 'offer', give: [0, 0, 0, 0, 1], get: [1, 1, 0, 0, 0] }); st = E.apply(st, 1, { t: 'answer', yes: true }); st = E.apply(st, 0, { t: 'deal', with: 1 });
  assert.strictEqual(eff(spendAll(st)), 2);
});

test('whole games: cards in = cards out, so nothing spent is missed', () => {
  for (const [n, seed] of [[4, 3], [3, 8], [6, 7]]) {
    let st = E.newGame(Array.from({ length: n }, () => ({ kind: 'cpu', level: 'hard' })), {}, seed); const r = mulberry(seed), harbour = st.players.map(() => 0), traded = st.players.map(() => 0); let last = 0;
    while (st.phase !== 'over') {
      const p = E.actors(st)[0]; st = E.apply(st, p, AI.choose(st, p, r));
      for (const e of st.log) if (e.n > last) { if (e.k === 'bank') harbour[e.p] += e.c - 1; if (e.k === 'deal') { const d = E.sum(e.get) - E.sum(e.give); traded[e.p] += d; traded[e.with] -= d; } }
      last = st.logN;
    }
    st.players.forEach((P, p) => {
      const s = st.stats[p], left = E.sum(s.got) + s.stole - s.robbed + s.monoGot - s.monoLost + s.yop - s.disc + traded[p] - harbour[p] - E.sum(P.res);
      assert.strictEqual(s.spent, left, `${n} players, seat ${p}`); assert.ok(s.spent > 0);
      assert.strictEqual(E.efficiency(CG.game.publicView(st), p), s.spent / E.sum(s.got), 'same from what everyone sees');
    });
  }
});

test('a game saved before the counter loads, plays on and shows no number', () => {
  let st = table(); delete st.rec; st.stats.forEach(s => { delete s.spent; });
  st = produce(st, 0, [1, 1, 0, 0, 0]); st = E.apply(clone(st), 0, road(st));
  assert.strictEqual(st.stats[0].spent, undefined); assert.strictEqual(eff(st), null);
  // no stats at all (older still): counted from the middle would be wrong
  st = table(); delete st.rec; delete st.stats;st.players[0].res = [1, 1, 0, 0, 0]; st = E.apply(clone(st), 0, road(st));
  assert.strictEqual(st.stats[0].spent, undefined); assert.strictEqual(eff(st), null);
  // the stats sheet: a row with the number, or no row
  global.window = { CatanEngine: E }; require('../js/stats.js'); const html = g => global.window.CatanStats.sheetHTML(g, 0, () => '#888', r => 'R' + r);
  assert.ok(!html(CG.game.publicView(st)).includes('Card efficiency'));
  st = spendAll(produce(fresh(), 0, [3, 3, 0, 2, 0]));
  assert.match(html(CG.game.publicView(st)), /<td>Card efficiency<\/td><td class="">75%<\/td><td class="">0%<\/td>/);
});
