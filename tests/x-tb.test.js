// Variants and scenarios (js/x/tb.js), by the numbered cases of docs/expansions/tb-spec.md. What must hold after every move, and
// the runner for many games: tests/x-tb-kit.cjs.
'use strict';
const { test } = require('node:test'), assert = require('node:assert');
const K = require('./x-tb-kit.cjs'), { E, CG, tb, F, D, S, sum, copy } = K;
const eq = assert.strictEqual, same = assert.deepStrictEqual;
const [WOOD, BRICK, SHEEP, WHEAT, ORE] = [0, 1, 2, 3, 4];

// ---- a game past its setup with an empty board, player 0 to act
function blank(o, n, more) {
  let st = K.start({ rules: Object.assign({ x: { tb: o }, vp: 30, first: 0 }, more), n: n || (o.two ? 2 : 3), seed: 5 });
  while (st.phase === 'setup') st = E.apply(st, E.actors(st)[0], E.legal(st, E.actors(st)[0])[0]);
  st.vOwner.fill(-1); st.vLevel.fill(0); st.eOwner.fill(-1); st.phase = 'main';
  st.players.forEach(P => P.res.forEach((c, r) => { st.bank[r] += c; P.res[r] = 0; }));
  if (st.x.tb.gold) st.x.tb.gold = st.x.tb.gold.map(() => 0);
  E.updateLongest(st); return st;
}
const town = (st, p, v, l) => { st.vOwner[v] = p; st.vLevel[v] = l || 1; return st; };
const road = (st, p, ...es) => { es.forEach(e => { st.eOwner[e] = p; }); return st; };
const give = (st, p, res) => { res.forEach((c, r) => { st.players[p].res[r] += c; st.bank[r] -= c; }); return st; };
const act = (st, p, t, a) => E.apply(copy(st), p, Object.assign({ t }, a));
const no = (st, p, t, a, why) => assert.throws(() => act(st, p, t, a), why || /./);
const list = (st, p, t) => E.legal(st, p).filter(m => m.t === t);
const res = (st, p) => st.players[p].res, hand = (st, p) => sum(res(st, p)), pts = (st, p) => E.publicVP(st, p);
const logs = (st, k) => st.log.filter(e => e.k === k);
const edge = (st, a, b) => E.geo(st).E.findIndex(e => e.v.includes(a) && e.v.includes(b));
function roll(st, t) { // the roll that gives t
  for (let i = 1; i < 4000; i++) { const s = copy(st); s.phase = 'roll'; s.dseed = i * 7919; const r = E.apply(s, s.turn, { t: 'roll' }), l = logs(r, 'roll').pop(); if (l.d[0] + l.d[1] === t) return r; }
  throw new Error('never rolled ' + t);
}
function event(st, k, n) { // the next card is this one
  const s = copy(st), V = S(s).ev, i = V.deck.findIndex(c => c.k === k && (!n || c.n === n)); V.deck.push(...V.deck.splice(i, 1)); s.phase = 'roll'; return E.apply(s, s.turn, { t: 'roll' });
}
const longRoad = (st, p, n) => { // n roads in a row for p, nobody else on them
  const g = E.geo(st), walk = (v, es) => { if (es.length === n) return es; for (const e of g.V[v].edges) if (!es.includes(e) && st.eOwner[e] < 0) { const w = g.E[e].v.find(x => x !== v); if (!es.some(f => g.E[f].v.includes(w)) && st.vOwner[w] < 0 && !(S(st).rivers && F.sites(st).includes(e))) { const r = walk(w, es.concat(e)); if (r) return r; } } return null; };
  for (let v = 0; v < g.V.length; v++) { const es = walk(v, []); if (es) { road(st, p, ...es); E.updateLongest(st); return es; } }
  throw new Error('no place');
};

test('options: goals, player counts, and mixes that are refused', () => {
  same([{}, { scenario: 'fish' }, { scenario: 'rivers' }, { scenario: 'caravans' }, { scenario: 'attack' }, { scenario: 'traders' }].map(o => tb.goal(o)), [10, 10, 10, 12, 12, 13]);
  same([{}, { scenario: 'caravans' }, { scenario: 'traders' }].map(o => tb.goal(Object.assign({ harbour: true }, o))), [11, 13, 14]);
  const go = (tbo, n, x) => K.start({ rules: { x: Object.assign({ tb: tbo }, x) }, n });
  assert.throws(() => go({ scenario: ['fish', 'rivers'] }, 4), /Only one scenario/); assert.throws(() => go({ scenario: 'sharks' }, 4), /No scenario/);
  assert.throws(() => go({ two: true }, 3), /exactly 2/); assert.throws(() => go({}, 2));
  same(tb.players({ two: true }), [2]); same(tb.players({}), [3, 4, 5, 6]);
});

// ============================================================ 1. friendly robber
test('friendly robber: players on 2 points are safe', () => {
  const st = blank({ friendly: true }), g = E.geo(st); st.robber = -1;
  town(st, 1, g.hexVerts[9][0]); town(st, 1, g.hexVerts[9][3]);
  const at1 = [...new Set([0, 3].flatMap(i => g.V[g.hexVerts[9][i]].hexes))];
  assert.ok(at1.every(h => !E.robberHexes(st, 0).includes(h))); assert.ok(at1.every(h => E.robberHexes(st, 1).includes(h)), 'beside yourself is fine');
  st.players[1].dev.push('V'); st.players[1].vpCards = 1; assert.ok(!E.robberHexes(st, 0).includes(9), 'a hidden point does not count');
  town(st, 2, g.hexVerts[9][1 + 4], 2); st.vLevel[g.hexVerts[0][0]] = 1; st.vOwner[g.hexVerts[0][0]] = 2; assert.ok(!E.robberHexes(st, 0).includes(9), 'one of the two is protected');
  st.vLevel[g.hexVerts[9][0]] = 2; assert.ok(E.robberHexes(st, 0).includes(9), '3 points');
  const s = copy(st); s.phase = 'robber'; s.vLevel[g.hexVerts[9][0]] = 1; no(s, 0, 'robber', { h: 9 });
});
test('friendly robber: when every tile is protected it goes home, and never blocks the game', () => {
  const st = blank({ friendly: true }), g = E.geo(st), desert = st.hexRes.indexOf(E.TILE.DESERT), hs = [desert].concat(g.hexAdj[desert]);
  st.hexRes = st.hexRes.map((r, h) => (hs.includes(h) ? r : E.TILE.SEA)); g.hexVerts[desert].forEach((v, i) => { if (i % 2 === 0) town(st, 1 + (i === 4 ? 1 : 0), v); }); // seat 1 has 2 points, seat 2 has 1
  g.hexAdj[desert].filter(h => !F.real(st).some(p => p && g.hexVerts[h].some(v => st.vOwner[v] === p))).forEach(h => { st.hexRes[h] = E.TILE.SEA; });
  st.robber = g.hexAdj[desert].find(h => st.hexRes[h] >= 0); same(E.robberHexes(st, 0), [desert]);
  give(st, 1, [2, 0, 0, 0, 0]); give(st, 2, [2, 0, 0, 0, 0]);
  const s = copy(st); s.vLevel[g.hexVerts[desert][4]] = 2; s.vOwner[s.vOwner.findIndex((o, v) => o < 0 && g.V[v].hexes.every(h => s.hexRes[h] === E.TILE.SEA))] = 2; s.vLevel = s.vLevel.map((l, v) => (s.vOwner[v] >= 0 ? l || 2 : 0));
  assert.ok(pts(s, 2) >= 3); same(E.victims(s, 0, desert), [2], 'only the one with more than 2 points is robbed');
  st.robber = desert; same(E.robberHexes(st, 0), []); const r = roll(st, 7); eq(r.phase, 'main', 'nothing to move, the turn goes on'); eq(r.robber, desert);
  st.players[0].dev.push('K'); const k = act(st, 0, 'play', { card: 'K' }); eq(k.phase, 'main'); eq(k.players[0].knights, 1);
  st.phase = 'roll'; const b = act(st, 0, 'play', { card: 'K' }); eq(b.phase, 'roll', 'a Knight before the roll: the roll follows');
});
test('friendly robber: the harbour master\'s 2 points count as shown', () => {
  const st = blank({ friendly: true, harbour: true }), g = E.geo(st), v = g.E[st.ports[0].e].v[0]; town(st, 1, v, 2); S(st).harbour = { p: 1, n: 3 };
  eq(pts(st, 1), 4); st.robber = -1; assert.ok(E.robberHexes(st, 0).includes(g.V[v].hexes[0]));
});

// ============================================================ 2. harbour master
test('harbour master: 3 harbour points first, then strictly more', () => {
  const st = blank({ harbour: true }), g = E.geo(st), at = i => g.E[st.ports[i].e].v[0], city = (s, p, v) => { s.turn = p; give(s, p, [0, 0, 0, 2, 3]); return act(s, p, 'city', { v }); };
  [0, 1].forEach(i => town(st, 0, at(i))); [2, 3].forEach(i => town(st, 1, at(i))); F.countHarbours(st); eq(S(st).harbour.p, -1); eq(F.harbourPoints(st, 0), 2);
  let s = city(st, 0, at(0)); same(S(s).harbour, { p: 0, n: 3 }); eq(pts(s, 0), 5); same(E.pointRows(s, 0).slice(-1), [['Harbour master', 2]]);
  s = city(s, 1, at(2)); eq(S(s).harbour.p, 0, 'equal is not enough'); s = city(s, 1, at(3)); eq(S(s).harbour.p, 1); eq(pts(s, 1), 6); eq(pts(s, 0), 3); eq(logs(s, 'tb.harbour').length, 2);
  const w = copy(st); w.rules.vp = 5; const over = city(w, 0, at(0)); eq(over.phase, 'over'); eq(over.winner, 0);
});
test('harbour master: got in the extra build step, it counts on the own turn', () => {
  const st = blank({ harbour: true }, 5), g = E.geo(st), at = i => g.E[st.ports[i].e].v[0]; town(st, 1, at(0)); town(st, 1, at(1)); st.rules.vp = 5; give(st, 1, [0, 0, 0, 2, 3]);
  let s = act(st, 0, 'end'); eq(s.phase, 'build'); eq(E.actors(s)[0], 1); s = act(s, 1, 'city', { v: at(0) }); eq(S(s).harbour.p, 1);
  eq(s.phase, 'over', 'nobody else can build: the own turn starts'); eq(s.winner, 1); eq(s.turns, st.turns + 1);
});

// ============================================================ 3. event cards
test('event cards: 36 numbers like two dice, New Year on top of the last five', () => {
  const st = blank({ events: true }), V = S(st).ev, per = Array(13).fill(0); eq(D.EVENTS.length, 36); D.EVENTS.forEach(c => per[c.n]++); same(per.slice(2), [1, 2, 3, 4, 5, 6, 5, 4, 3, 2, 1]);
  const kinds = {}; D.EVENTS.forEach(c => { kinds[c.k] = (kinds[c.k] || 0) + 1; }); same(kinds, { '': 16, seven: 6, sick: 2, quake: 1, give: 1, joust: 1, trade: 1, calm: 2, flee: 2, help: 2, war: 1, plenty: 1 });
  // 31 draws, then the year turns and the same player draws again
  let s = copy(st), ev = Object.assign(copy(V), {}); const total = V.deck.length; let n = 0;
  if (sum(V.out)) throw new Error('nothing was drawn yet'); eq(total, 37); eq(V.deck.findIndex(c => c.k === 'year'), 5);
  for (; n < 31; n++) { s = copy(st); S(s).ev = ev; s.phase = 'roll'; s = E.apply(s, 0, { t: 'roll' }); eq(logs(s, 'tb.year').length, 0, 'draw ' + n); ev = S(s).ev; delete ev.give; }
  s = copy(st); S(s).ev = ev; s.phase = 'roll'; s = E.apply(s, 0, { t: 'roll' }); eq(logs(s, 'tb.year').length, 1); eq(s.turn, 0); eq(S(s).ev.deck.length, 36); eq(sum(S(s).ev.out), 1);
});
test('event cards: epidemic, robber attacks, robber flees', () => {
  const st = blank({ events: true }), g = E.geo(st), h = st.hexNum.indexOf(8), r = st.hexRes[h]; st.robber = -1; town(st, 0, g.hexVerts[h][0], 2); town(st, 1, g.hexVerts[h][3]);
  let s = event(st, 'sick', 8); const c = [0, 1].map(p => sum(g.V[g.hexVerts[h][p * 3]].hexes.map(x => (st.hexNum[x] === 8 ? 1 : 0)))); same([hand(s, 0), hand(s, 1)], c, 'a city pays 1'); eq(sum(st.bank) - sum(s.bank), sum(c)); assert.ok(res(s, 0)[r] === 1);
  eq(hand(event(st, '', 8), 0), 2 * c[0], 'the next 8 pays 2 again');
  give(st, 1, [5, 0, 0, 4, 0]); s = event(st, 'seven'); eq(s.phase, 'discard'); s = act(s, 1, 'discard', { cards: [4, 0, 0, 0, 0] }); eq(s.phase, 'robber'); no(event(st, 'seven'), 1, 'discard', { cards: [5, 0, 0, 0, 0] });
  const f = blank({ events: true }), four = f.hexNum.indexOf(4), home = f.hexRes.indexOf(-1); f.robber = four; town(f, 1, g.hexVerts[four][0]); s = event(f, 'flee'); eq(s.robber, home); assert.ok(hand(s, 1) >= 1, 'the tile it left pays for this number'); eq(s.phase, 'main');
  f.robber = home; s = event(f, 'flee'); eq(s.robber, home); assert.ok(hand(s, 1) >= 1);
});
test('event cards: earthquake, a damaged road and its repair', () => {
  const st = blank({ events: true }), g = E.geo(st), es = longRoad(st, 0, 5); eq(st.longest.p, 0); const ends = g.E[es[4]].v.filter(v => !g.E[es[3]].v.includes(v)), v0 = g.E[es[0]].v.find(v => !g.E[es[1]].v.includes(v)); town(st, 0, v0); give(st, 0, [4, 4, 3, 4, 3]); road(st, 1, st.eOwner.findIndex((o, e) => o < 0 && !es.some(f => g.E[f].v.some(v => g.E[e].v.includes(v)))));
  const sixes = st.hexNum.map((n, h) => (n === 6 ? h : -1)).filter(h => h >= 0); assert.ok(sixes.length);
  let s = event(st, 'quake'); eq(s.phase, 'tb.quake'); same(E.actors(s), [0, 1], 'who has no road is not asked'); s = K.copy(s); // saved and loaded
  s = act(s, 0, 'tb.quake', { e: es[4] }); same(E.actors(s), [1]); no(s, 0, 'tb.quake', { e: es[0] }); s = act(s, 1, 'tb.quake', { e: s.eOwner.indexOf(1) }); eq(s.phase, 'main'); eq(s.longest.p, 0, 'still counts');
  eq(E.legalRoads(s, 0).length, 0); no(s, 0, 'road', { e: E.legalRoads(st, 0)[0] }); assert.ok(!E.legalSettles(s, 0).includes(ends[0]), 'no town at the damaged end'); assert.ok(E.legalSettles(st, 0).includes(ends[0]) || !E.farEnough(st, ends[0]));
  s = act(s, 0, 'city', { v: v0 }); no(s, 0, 'tb.repair', { e: es[1] }, /isn't damaged/); s = act(s, 0, 'tb.repair', { e: es[4] }); assert.ok(E.legalRoads(s, 0).length > 0);
});
test('own development cards are named the way the page plays them (tb.<name>)', () => {
  for (const k of Object.keys(tb.cards)) assert.ok(/^tb\.\w+$/.test(k), k + ' would open the Monopoly sheet when tapped');
  for (const o of [{ events: true }, { scenario: 'traders' }]) assert.ok(blank(o).deck.every(c => 'KRPMV'.includes(c) || tb.cards[c]), 'deck');
});
test('event cards: road building also repairs, in two steps', () => {
  const st = blank({ events: true }), es = longRoad(st, 0, 3); S(st).ev.broken = [es[2]]; st.players[0].dev.push('tb.road'); assert.ok(st.deck.includes('tb.road') && !st.deck.includes('R'));
  let s = act(st, 0, 'play', { card: 'tb.road' }); eq(s.phase, 'tb.roads'); same(E.legal(s, 0).filter(m => m.e !== undefined), [], 'first the repair'); s = act(s, 0, 'tb.roads', { fix: es[2] }); const e = E.legal(s, 0).find(m => m.e !== undefined).e; s = act(s, 0, 'tb.roads', { e }); eq(s.phase, 'main'); eq(s.eOwner[e], 0);
});
test('event cards: gifts to the left all at once, and bank cards', () => {
  const st = blank({ events: true }); st.hexNum = st.hexNum.map(() => 0); give(st, 0, [1, 0, 0, 0, 0]); give(st, 1, [0, 1, 0, 0, 0]);
  let s = event(st, 'give'); same(E.actors(s), [0, 1]); s = act(s, 0, 'tb.give', { r: WOOD }); no(s, 1, 'tb.give', { r: WOOD }); assert.ok(!('give' in E.view(s).x.tb.ev), 'the choice is secret'); eq(CG.seatView(s, 0).x.tb.me.give, WOOD); eq(CG.seatView(s, 1).x.tb.me.give, undefined);
  s = act(s, 1, 'tb.give', { r: BRICK }); same([0, 1, 2].map(p => hand(s, p)), [0, 1, 1]); eq(res(s, 1)[WOOD], 1); eq(res(s, 2)[BRICK], 1); eq(s.phase, 'main');
  st.players[0].knights = 2; st.players[2].knights = 2; s = event(st, 'joust'); same(E.actors(s), [0]); s = act(s, 0, 'tb.pick', { r: ORE }); same(E.actors(s), [2]); s = act(s, 2, 'tb.pick', { r: ORE }); eq(s.phase, 'main');
  st.players.forEach(P => { P.knights = 0; }); eq(event(st, 'joust').phase, 'main', 'nobody has a Knight');
  const p = copy(st); p.bank[ORE] = 0; s = event(p, 'plenty'); same(E.legal(s, 0).map(m => m.r), [0, 1, 2, 3]); no(s, 0, 'tb.pick', { r: ORE }, /bank is out/); [0, 1, 2].forEach(q => { s = act(s, q, 'tb.pick', { r: 0 }); }); eq(s.phase, 'main'); p.bank.fill(0); eq(event(p, 'plenty').phase, 'main');
  const c = copy(st), g = E.geo(st), at = i => g.E[st.ports[i].e].v[0]; town(c, 1, at(0)); town(c, 1, at(1)); town(c, 2, at(2)); same(E.actors(event(c, 'calm')), [1]);
});
test('event cards: conflict, trade advantage, helping hand', () => {
  const st = blank({ events: true }); st.hexNum = st.hexNum.map(() => 0); give(st, 1, [2, 0, 0, 0, 0]); give(st, 2, [0, 2, 0, 0, 0]);
  st.players[0].knights = 2; st.players[1].knights = 2; eq(event(st, 'war').phase, 'main', 'a tie'); st.players[1].knights = 1; let s = event(st, 'war'); same(E.actors(s), [0]); same(E.legal(s, 0).map(m => m.from), [1, 2]);
  s = act(s, 0, 'tb.steal', { from: 1 }); eq(hand(s, 0), 1); same(CG.seatView(s, 1).x.tb.me.last.cards, [WOOD]); eq(CG.seatView(s, 2).x.tb.me.last, undefined); assert.ok(!('last' in E.view(s).x.tb)); assert.ok(!JSON.stringify(logs(s, 'tb.steal')).includes('"r"'));
  st.army = { p: 2, size: 3 }; same(E.actors(event(st, 'war')), [2], 'the largest army goes first');
  eq(event(st, 'trade').phase, 'main'); road(st, 1, 0, 1); same(E.actors(event(st, 'trade')), [1], 'most roads'); road(st, 0, 5, 6); eq(event(st, 'trade').phase, 'main'); st.longest = { p: 2, len: 5 }; same(E.actors(event(st, 'trade')), [2]);
  const h = blank({ events: true }), g = E.geo(h); h.hexNum = h.hexNum.map(() => 0); give(h, 1, [1, 0, 0, 0, 0]); eq(event(h, 'help').phase, 'main', 'all equal'); town(h, 1, g.hexVerts[0][0]); s = event(h, 'help'); same(E.actors(s), [1]); s = act(s, 1, 'tb.help', { r: 0, to: 2 }); eq(hand(s, 2), 1); eq(s.phase, 'main');
  h.players[1].res[0] = 0; h.bank[0]++; eq(event(h, 'help').phase, 'main', 'the leader has no cards');
});

// ============================================================ 4. two players
const duo = o => { const st = blank(Object.assign({ two: true }, o)); town(st, 2, 13); town(st, 3, 40); return st; };
test('two players: two different rolls, a 7 is finished in between', () => {
  const st = duo(); const start = K.start({ rules: { x: { tb: { two: true } } }, n: 2, seed: 9 }); same([start.vOwner[13], start.vOwner[40]], [2, 3]); eq(start.players.length, 4); same(start.players.slice(2).map(P => P.kind), ['none', 'none']);
  for (let i = 1; i < 60; i++) { let s = copy(st); s.phase = 'roll'; S(s).two.rolls = []; s.dseed = i * 31; s = E.apply(s, 0, { t: 'roll' }); if (s.phase !== 'roll') continue; s = E.apply(s, 0, { t: 'roll' }); const d = logs(s, 'roll').slice(-2).map(l => l.d[0] + l.d[1]); assert.notStrictEqual(d[0], d[1]); }
  S(st).two.rolls = []; let s = roll(st, 7); eq(s.phase, 'robber'); s = act(s, 0, 'robber', E.legal(s, 0)[0]); eq(s.phase, 'roll', 'the second roll'); s = roll(s, 4); eq(s.phase, 'main');
});
test('two players: every road and town brings a neutral one', () => {
  const st = duo(), g = E.geo(st), at = g.hexVerts[9][0]; town(st, 0, at); give(st, 0, [8, 8, 4, 4, 0]); let s = act(st, 0, 'road', { e: g.V[at].edges[0] }); eq(s.phase, 'tb.neutral');
  const L = E.legal(s, 0); assert.ok(L.every(m => (m.p === 2 || m.p === 3) && g.E[m.e].v.some(v => s.vOwner[v] === m.p))); s = act(s, 0, 'tb.neutral', L[0]); eq(s.phase, 'main'); eq(s.eOwner.filter(o => o >= 2).length, 1);
  s = copy(st); const es = longRoad(s, 0, 2), end = E.legalSettles(s, 0)[0]; assert.ok(es && end !== undefined); s = act(s, 0, 'settle', { v: end }); eq(s.phase, 'tb.neutral'); assert.ok(E.legal(s, 0).every(m => m.v === undefined && m.e !== undefined), 'no neutral corner is free: a road');
  const w = copy(st); road(w, 2, g.V[13].edges[0]); const e2 = g.V[g.E[g.V[13].edges[0]].v.find(v => v !== 13)].edges.find(e => e !== g.V[13].edges[0]); road(w, 2, e2); const f = g.E[e2].v.find(v => !g.E[g.V[13].edges[0]].v.includes(v)); assert.ok(F.neutralSpots(w, 'settle').some(x => x.p === 2 && x.v === f));
  const none = copy(st); none.eOwner = none.eOwner.map((_, e) => (e % 2 ? 1 : 2)); none.eOwner[g.V[at].edges[0]] = -1; none.players.forEach(P => P); none.vOwner[13] = none.vOwner[40] = 1; eq(F.neutralSpots(none, 'road').length, 0); s = act(none, 0, 'road', { e: g.V[at].edges[0] }); eq(s.phase, 'main', 'nothing fits: play goes on');
  const n8 = copy(st), h = g.V[13].hexes[0]; n8.hexNum = n8.hexNum.map((_, i) => (i === h ? 8 : 0)); n8.robber = -1; s = roll(n8, 8); same(s.bank, n8.bank, 'a neutral town gets nothing');
});
test('two players: a neutral road can take the longest road', () => {
  const st = duo(), es = longRoad(st, 0, 5); eq(st.longest.p, 0); const before = pts(st, 1); give(st, 0, [1, 1, 0, 0, 0]); const n = longRoad(st, 2, 6); eq(st.longest.p, 2); eq(pts(st, 0), 0); eq(pts(st, 1), before); assert.ok(es && n);
});
test('two players: trade tokens', () => {
  const st = duo(), g = E.geo(st), desert = st.hexRes.indexOf(E.TILE.DESERT); S(st).two = { tokens: [5, 5], stock: 10, spent: false, knight: false, rolls: [] };
  const both = copy(st); both.hexRes[desert] = 0; both.hexRes[0] = E.TILE.DESERT; const v = g.hexVerts[0].find(x => g.V[x].hexes.length < 3 && E.farEnough(both, x)); road(both, 0, g.V[v].edges[0]); give(both, 0, [1, 1, 1, 1, 0]); let s = act(both, 0, 'settle', { v }); eq(S(s).two.tokens[0], 8, 'coast and desert: 3'); eq(S(s).two.stock, 7);
  s = act(s, 0, 'tb.neutral', E.legal(s, 0)[0]); const t = S(s).two.tokens[0]; give(s, 0, [0, 0, 0, 2, 3]); s = act(s, 0, 'city', { v }); eq(S(s).two.tokens[0], t, 'a city brings none');
  const army = (a, b, p) => { const x = copy(st); x.players[0].knights = a; x.players[1].knights = b; x.army = { p, size: Math.max(a, b) }; const y = act(x, 0, 'tb.sellKnight'); eq(S(y).two.tokens[0], 7); no(y, 0, 'tb.sellKnight', {}, /Once a turn/); return y.army.p; };
  same([army(3, 2, 0), army(4, 3, 0), army(3, 3, 0), army(5, 3, 0), army(3, 1, 0)], [-1, -1, 1, 0, -1]); no(st, 0, 'tb.sellKnight', {}, /No played knight/);
  no(st, 0, 'tb.force', {}, /no cards/); give(st, 1, [1, 0, 0, 0, 0]); give(st, 0, [0, 0, 0, 0, 3]); s = act(st, 0, 'tb.force'); eq(s.phase, 'tb.back'); eq(hand(s, 0), 4); no(s, 0, 'tb.back', { cards: [1, 0, 0, 0, 0] }, /exactly 2/); s = act(s, 0, 'tb.back', { cards: [1, 0, 0, 0, 1] }); same(res(s, 1), [1, 0, 0, 0, 1]); eq(S(s).two.tokens[0], 4); no(s, 0, 'tb.chase', {}, /already used/);
  town(st, 0, g.hexVerts[9][0]); st.robber = st.hexRes.findIndex(r => r >= 0); s = act(st, 0, 'tb.chase'); eq(S(s).two.tokens[0], 3, 'one ahead: 2 tokens'); eq(s.robber, desert); s.players[0].vpCards = 1;
  st.phase = 'roll'; s = act(st, 0, 'tb.chase'); eq(s.phase, 'roll'); s = roll(s, 4); if (s.phase === 'roll') s = roll(s, 5); no(s, 0, 'tb.force', {}, /already used/);
  st.robber = desert; no(st, 0, 'tb.chase', {}, /already there/); S(st).two.tokens[0] = 1; no(st, 0, 'tb.force', {}, /Need 2 tokens/);
});

// ============================================================ 5. fishermen
const fishing = (more, n) => { const st = blank(Object.assign({ scenario: 'fish' }, more), n), f = S(st).fish; st.robber = -1; f.pile = f.pile.concat(...f.have.map(h => h.flatMap((c, i) => Array(c).fill(i + 1)))).filter(x => x !== 'boot'); f.pile.unshift('boot'); f.have = f.have.map(() => [0, 0, 0]); f.boot = -1; return st; };
const hold = (st, p, h) => { const f = S(st).fish; h.forEach((c, i) => { f.have[p][i] += c; for (let k = 0; k < c; k++) f.pile.splice(f.pile.indexOf(i + 1), 1); }); return st; };
test('fishermen: the board, and what towns and cities catch', () => {
  for (const [n, all, lakes] of [[3, 30, 1], [5, 44, 2]]) { const st = K.start({ rules: { x: { tb: { scenario: 'fish' } } }, n }); eq(S(st).fish.pile.length, all); eq(S(st).fish.lakes.length, lakes); eq(st.robber, -1); assert.ok(S(st).fish.lakes.every(l => E.geo(st).hexAdj[l.h].length === 6), 'never on the coast'); assert.ok(!st.hexRes.includes(E.TILE.DESERT)); }
  const st = fishing(), i = S(st).fish.spots.findIndex(s => s.n === 6), c = F.grounds(st)[i].c; st.hexNum.fill(0); town(st, 1, c[0]); town(st, 2, c[2], 2);
  let s = roll(st, 6); same(S(s).fish.have.map(F.tokens), [0, 1, 2]); same(hand(s, 1), 0);
  const l = S(st).fish.lakes[0].h, v = E.geo(st).hexVerts[l][0]; town(st, 0, v); for (const t of [2, 3, 11, 12]) eq(F.catchOf(st, 0, t), 1); for (const t of [4, 5, 6, 8, 9, 10]) eq(F.catchOf(st, 0, t), 0);
  st.robber = l; for (const t of [2, 3, 11, 12]) eq(F.catchOf(st, 0, t), 0); hold(st, 0, [0, 1, 0]); s = act(st, 0, 'tb.fishRobber'); eq(s.robber, -1); eq(F.catchOf(s, 0, 2), 1); no(s, 0, 'tb.fishRobber', {}, /2 fish/); same(S(s).fish.used, [0, 1, 0]);
  const pt = st.ports.map(t => t.e), both = E.geo(st).V.findIndex((x, w) => F.grounds(st).some(q => q.c.includes(w)) && pt.some(e => E.geo(st).E[e].v.includes(w))); if (both >= 0) { const b = fishing(); town(b, 0, both); assert.ok(E.rate(b, 0, 0) <= 3 || [1, 2, 3, 4].some(r => E.rate(b, 0, r) < 4)); const n = S(b).fish.spots[F.grounds(b).findIndex(q => q.c.includes(both))].n; assert.ok(F.catchOf(b, 0, n) >= 1); }
});
test('fishermen: at most 7 tokens, one swap a turn, the boot, an empty pile', () => {
  const st = fishing(), i = S(st).fish.spots.findIndex(s => s.n === 6), v = F.grounds(st)[i].c[0]; st.hexNum.fill(0); town(st, 0, v, 2); hold(st, 0, [6, 0, 0]);
  let s = roll(st, 6); eq(s.phase, 'tb.swapFish'); eq(F.tokens(S(s).fish.have[0]), 7); const b = copy(s); s = act(s, 0, 'tb.swapFish', { n: 1 }); eq(F.tokens(S(s).fish.have[0]), 7); eq(s.phase, 'main'); eq(sum(S(s).fish.used), 1); eq(roll(s, 6).phase, 'main', 'only once a turn');
  S(b).fish.pile = S(b).fish.pile.filter(x => x !== 'boot').concat('boot'); s = act(b, 0, 'tb.swapFish', { n: 1 }); eq(S(s).fish.boot, 0); eq(F.tokens(S(s).fish.have[0]), 6); eq(E.view(s).x.tb.fish.boot, 0, 'everybody sees the boot');
  const e = fishing(); S(e).fish.boot = 1; S(e).fish.pile = S(e).fish.pile.filter(x => x !== 'boot'); S(e).fish.used = [11, 10, 7]; S(e).fish.pile = [3]; e.hexNum.fill(0); town(e, 0, v, 2); s = roll(e, 6); eq(F.tokens(S(s).fish.have[0]), 2, 'spent tokens are shuffled in'); same(S(s).fish.used, [0, 0, 0]);
  give(st, 0, [8, 0, 0, 0, 0]); S(st).fish.have[0] = [7, 0, 0]; s = roll(st, 7); s = act(s, 0, 'discard', { cards: [4, 0, 0, 0, 0] }); eq(hand(s, 0), 4); same(S(s).fish.have[0], [7, 0, 0]);
});
test('fishermen: paying with fish, and secrets', () => {
  same([F.fishPay([0, 0, 2], 4), F.fishPay([1, 0, 2], 4), F.fishPay([4, 1, 1], 5), F.fishPay([1, 0, 0], 2)], [[0, 0, 2], [1, 0, 1], [3, 1, 0], null]);
  const st = fishing(); town(st, 0, E.geo(st).hexVerts[9][0]); hold(st, 0, [0, 0, 2]); let s = act(st, 0, 'tb.fishCard', { r: ORE }); eq(res(s, 0)[ORE], 1); same(S(s).fish.have[0], [0, 0, 0]);
  no(st, 0, 'tb.fishSteal', { from: 1 }, /no cards/); eq(list(st, 0, 'tb.fishSteal').length, 0); give(st, 1, [1, 0, 0, 0, 0]); s = act(st, 0, 'tb.fishSteal', { from: 1 }); eq(hand(s, 0), 1); same(S(s).fish.used, [0, 0, 1]);
  s = act(st, 0, 'tb.fishRoad', list(st, 0, 'tb.fishRoad')[0]); eq(s.eOwner.filter(o => o === 0).length, 1); const full = copy(st); let k = 0; full.eOwner = full.eOwner.map((o, e) => (E.geo(st).E[e].v.every(v => E.geo(st).hexVerts[9].indexOf(v) < 0) && k++ < 15 ? 0 : o)); eq(E.roadsLeft(full, 0), 0); no(full, 0, 'tb.fishRoad', { e: E.geo(st).V[E.geo(st).hexVerts[9][0]].edges[0] }, /No road fits/); eq(list(full, 0, 'tb.fishRoad').length, 0);
  no(st, 0, 'tb.fishDev', {}, /7 fish/); hold(st, 0, [1, 0, 0]); s = act(st, 0, 'tb.fishDev'); eq(s.players[0].dev.length, 1); same(s.players[0].dev, s.players[0].fresh); eq(s.deck.length, st.deck.length - 1);
  const v = E.view(st).x.tb.fish; same(v.have, [3, 0, 0]); eq(typeof v.pile, 'number'); same(CG.seatView(st, 0).x.tb.me.fish, [1, 0, 2]); same(CG.seatView(st, 1).x.tb.me.fish, [0, 0, 0]);
});
test('fishermen: the old boot costs a point, and may be given away', () => {
  const st = fishing(), g = E.geo(st), f = S(st).fish; f.boot = 0; f.pile = f.pile.filter(x => x !== 'boot'); st.rules.vp = 4; [0, 3].forEach(i => town(st, 0, g.hexVerts[9][i], 2)); town(st, 1, g.hexVerts[0][0], 2); town(st, 1, g.hexVerts[18][0], 2); town(st, 2, g.hexVerts[2][0]);
  st.phase = 'main'; hold(st, 0, [0, 1, 0]); st.robber = 0; let s = act(st, 0, 'tb.fishRobber'); assert.notStrictEqual(s.phase, 'over'); no(st, 0, 'tb.boot', { to: 2 }, /as many points/); st.players[2].vpCards = 5; same(list(st, 0, 'tb.boot').map(m => m.to), [1], 'hidden points do not count');
  s = act(st, 0, 'tb.boot', { to: 1 }); eq(s.phase, 'over'); eq(s.winner, 0);
});
test('fishermen for two: fish in place of trade tokens', () => {
  const st = K.start({ rules: { x: { tb: { two: true, scenario: 'fish' } } }, n: 2 }); same(S(st).fish.have.slice(0, 2), [[2, 2, 1], [2, 2, 1]]); eq(S(st).fish.pile.length, 20);
  const s = duo({ scenario: 'fish' }); no(s, 0, 'tb.force', {}, /Not in this game/); town(s, 1, E.geo(s).hexVerts[9][0]); eq(F.fishCost(s, 0, 'fishCard'), 3); eq(F.fishCost(s, 1, 'fishCard'), 4);
});

// ============================================================ 6. rivers
test('rivers: gold, richest and poorest', () => {
  const st = blank({ scenario: 'rivers' }), w = a => { S(st).gold = a; return [0, 1, 2].map(p => pts(st, p)); }; same(w([0, 0, 0]), [-2, -2, -2]); same(w([1, 0, 0]), [1, -2, -2]); same(w([3, 3, 1]), [0, 0, -2]); same(w([3, 1, 1]), [1, -2, -2]); same(w([5, 5, 5]), [-2, -2, -2]);
  const start = K.start({ rules: { x: { tb: { scenario: 'rivers' } } }, n: 3 }), g = E.geo(start), T = F.riverTiles(start), p = start.turn; eq(start.robber, 17); same(S(start).gold, [0, 0, 0]);
  assert.ok(!start.hexNum.includes(2)); const two = g.V.findIndex((x, v) => x.hexes.filter(h => T.includes(h)).length === 2 && E.setupSpots(start).includes(v)); let s = act(start, p, 'settle', { v: two }); eq(S(s).gold[p], 1, 'one, also at two river tiles');
  const site = g.V[two].edges.find(e => F.sites(start).includes(e)); if (site !== undefined) no(s, p, 'road', { e: site }); const e = E.legal(s, p).find(m => g.E[m.e].hexes.some(h => T.includes(h))).e; s = act(s, p, 'road', { e }); eq(S(s).gold[p], 2);
  town(st, 0, two); give(st, 0, [0, 0, 0, 2, 3]); S(st).gold = [0, 0, 0]; eq(S(act(st, 0, 'city', { v: two })).gold[0], 0, 'no gold for a city');
});
test('rivers: only bridges cross, and they count as road', () => {
  const st = blank({ scenario: 'rivers' }), g = E.geo(st), [a, b] = F.sites(st), [v, w] = g.E[a].v; town(st, 0, v); give(st, 0, [6, 9, 0, 0, 0]);
  no(st, 0, 'road', { e: a }); assert.ok(!E.legalRoads(st, 0).includes(a)); no(st, 0, 'tb.bridge', { e: b }, /Must join/); no(st, 0, 'tb.bridge', { e: g.V[v].edges.find(e => e !== a) }, /isn't a bridge site/); let s = act(st, 0, 'tb.bridge', { e: a }); eq(S(s).gold[0], 3); same(res(s, 0), [5, 7, 0, 0, 0]); assert.ok(E.legalRoads(s, 0).some(e => g.E[e].v.includes(w)), 'roads go on from it'); eq(E.roadsLeft(s, 0), 15);
  const t = blank({ scenario: 'rivers' }); town(t, 1, v); road(t, 0, g.V[v].edges.find(e => !F.sites(t).includes(e))); give(t, 0, [2, 4, 0, 0, 0]); no(t, 0, 'tb.bridge', { e: a }, /Must join/); t.vOwner[v] = -1; t.vLevel[v] = 0; act(t, 0, 'tb.bridge', { e: a });
  const L = copy(t); L.eOwner.fill(-1); const go = (x, es) => { if (es.length === 4) return es; for (const e of g.V[x].edges) if (e !== a && !es.includes(e) && !F.sites(L).includes(e)) { const y = g.E[e].v.find(z => z !== x); if (y === v || y === w || es.some(f => g.E[f].v.includes(y))) continue; const r = go(y, es.concat(e)); if (r) return r; } return null; };
  road(L, 0, ...(go(v, []) || go(w, []))); E.updateLongest(L); eq(L.longest.p, -1); s = act(L, 0, 'tb.bridge', { e: a }); eq(s.longest.p, 0, 'fifth piece in a row');
  const f = copy(st); f.eOwner.forEach((o, e) => { if (E.roadsLeft(f, 0) > 0 && !F.sites(f).includes(e)) f.eOwner[e] = 0; }); eq(E.roadsLeft(f, 0), 0); s = act(f, 0, 'tb.bridge', { e: a }); eq(s.eOwner[a], 0, '15 roads out: a bridge is still fine'); eq(E.roadsLeft(s, 0), 0); s.eOwner[b] = 0; s.eOwner[F.sites(s)[2]] = 0; S(s).rivers.bridges = [a, b, F.sites(s)[2]]; no(s, 0, 'tb.bridge', { e: F.sites(s)[3] }, /No bridges left/);
  st.players[0].dev.push('R'); s = act(st, 0, 'play', { card: 'R' }); no(s, 0, 'road', { e: a });
});
test('rivers: the 12 also pays on 2; buying and selling for gold', () => {
  const st = blank({ scenario: 'rivers' }), g = E.geo(st), h = st.hexNum.indexOf(12); town(st, 0, g.hexVerts[h][0]); let s = roll(st, 2); eq(res(s, 0)[st.hexRes[h]], 1); s = copy(st); s.robber = h; eq(hand(roll(s, 2), 0), 0);
  const B = blank({ scenario: 'rivers' }, 5); eq(S(B).rivers.twelve, -1); assert.ok(B.hexNum.includes(2));
  const m = blank({ scenario: 'rivers' }), at = g.E[m.ports.find(t => t.type === 'wood').e].v[0]; S(m).gold = [6, 5, 1]; s = act(m, 0, 'tb.goldBuy', { r: ORE }); s = act(s, 0, 'tb.goldBuy', { r: ORE }); eq(S(s).gold[0], 2); no(s, 0, 'tb.goldBuy', { r: ORE }, /Only two/); eq(pts(s, 0), 0);
  for (let i = 0; i < 3; i++) { s = act(s, s.turn, 'end'); if (i < 2) s.phase = 'main'; } s.phase = 'main'; s = act(s, 0, 'tb.goldBuy', { r: 0 }); eq(S(s).gold[0], 0); eq(pts(s, 0), -2, 'poorest at once'); no(s, 0, 'tb.goldBuy', { r: 0 }, /Need 2 gold/);
  town(m, 0, at); give(m, 0, [4, 3, 0, 0, 0]); s = act(m, 0, 'tb.goldSell', { r: WOOD }); eq(res(s, 0)[WOOD], 2, 'the 2:1 harbour helps'); eq(S(s).gold[0], 7); no(m, 0, 'tb.goldSell', { r: BRICK }, /Need 4 brick/); m.bank[SHEEP] = 0; no(m, 0, 'tb.goldBuy', { r: SHEEP }, /bank is out/);
  const fr = blank({ scenario: 'rivers', friendly: true }); [0, 2, 4].forEach(i => town(fr, 1, g.hexVerts[9][i])); S(fr).gold = [3, 0, 2]; eq(pts(fr, 1), 1); assert.ok(!E.robberHexes(fr, 0).includes(9), 'shown points decide');
});

// ============================================================ 7. caravans
const wagon = (st, ...L) => { L.forEach(([e, from, to]) => { S(st).caravans.wagons.push({ e, from, to }); S(st).caravans.left--; }); return st; };
test('caravans: one vote after a turn with a town or city', () => {
  const st = blank({ scenario: 'caravans' }), g = E.geo(st); [0, 3].forEach(i => town(st, 0, g.hexVerts[9][i])); give(st, 0, [0, 0, 0, 5, 6]); eq(st.robber, -1); eq(S(st).caravans.left, 22);
  let s = act(st, 0, 'end'); eq(s.turn, 1, 'nothing built: no vote'); s = act(st, 0, 'city', { v: g.hexVerts[9][0] }); s = act(s, 0, 'city', { v: g.hexVerts[9][3] }); s = act(s, 0, 'end'); eq(s.phase, 'tb.bid'); same(E.actors(s), [0]); no(s, 0, 'tb.bid', { s: 1, w: 0 }, /don't have/);
  const bank = copy(s.bank); [0, 1, 2].forEach(p => { s = act(s, p, 'tb.bid', { s: 0, w: 0 }); }); eq(s.phase, 'tb.wagon'); same(E.actors(s), [0], 'no bids: the active player'); same(s.bank, bank); no(s, 0, 'tb.wagon', { e: g.V[g.hexVerts[9][1]].edges.find(e => !D.STARTS[0].some(x => x.e === e)), from: g.hexVerts[9][1] }, /must continue/);
  s = act(s, 0, 'tb.wagon', { e: 26, from: 23 }); eq(s.turn, 1); eq(S(s).caravans.wagons.length, 1); const setup = K.start({ rules: { x: { tb: { scenario: 'caravans' } } }, n: 3 }); assert.ok(!S(act(setup, setup.turn, 'settle', { v: E.setupSpots(setup)[0] })).caravans.built);
});
test('caravans: how the votes are counted', () => {
  const vote = (bids, votes) => { const st = blank({ scenario: 'caravans' }); bids.forEach((n, p) => give(st, p, [0, 0, n, 1, 0])); S(st).caravans.built = true; const total = sum(st.bank); let s = act(st, 0, 'end'); bids.forEach((n, p) => { s = act(s, p, 'tb.bid', { s: n, w: 0 }); }); eq(sum(s.bank), total + sum(bids)); if (votes) { eq(s.phase, 'tb.vote'); votes.forEach(([p, i]) => { const x = D.STARTS[0][i]; s = act(s, p, 'tb.vote', { e: x.e, from: x.from }); }); } return s; };
  let s = vote([3, 1, 1]); eq(s.phase, 'tb.wagon'); same(E.actors(s), [0]); s = vote([1, 3, 1]); same(E.actors(s), [1]);
  s = vote([2, 1, 1], [[0, 0], [1, 1], [2, 1]]); eq(s.phase, 'tb.wagon'); same(E.actors(s), [0], 'a tie of places: most votes'); s = vote([1, 2, 2], [[0, 1], [1, 0], [2, 1]]); eq(S(s).caravans.wagons[0].e, D.STARTS[0][1].e); eq(s.turn, 1);
  s = vote([0, 2, 2], [[1, 0], [2, 1]]); same(E.actors(s), [0], 'still a tie: the active player');
});
test('caravans: where wagons go, and what they are worth', () => {
  const st = blank({ scenario: 'caravans' }), g = E.geo(st), X = D.STARTS[0], other = (e, v) => g.E[e].v.find(x => x !== v), ends = v => F.places(st).filter(p => p.from === v).map(p => p.e);
  same(F.places(st).length, 3); wagon(st, [X[0].e, X[0].from, X[0].to]); const front = X[0].to, on = g.V[front].edges.filter(e => e !== X[0].e); same(ends(front).sort(), on.slice().sort()); wagon(st, [on[0], front, other(on[0], front)]); same(ends(front), [], 'no branches');
  town(st, 0, front); eq(pts(st, 0), 2, 'between two wagons'); st.vLevel[front] = 2; eq(pts(st, 0), 3); const far = other(on[1], front); S(st).caravans.wagons.push({ e: on[1], from: far, to: front }); eq(pts(st, 0), 3, 'a third adds nothing'); same(ends(front), [], 'both caravans end here'); S(st).caravans.wagons.pop();
  const r = blank({ scenario: 'caravans' }); longRoad(r, 0, 3); const es = r.eOwner.map((o, e) => (o === 0 ? e : -1)).filter(e => e >= 0); eq(r.longest.p, -1); S(r).caravans.wagons = es.slice(0, 2).map(e => ({ e, from: g.E[e].v[0], to: g.E[e].v[1] })); E.updateLongest(r); eq(r.longest.p, 0, 'two of three count double: 5');
  const two = blank({ scenario: 'caravans' }), c = front, [p, q] = on; wagon(two, [p, other(p, c), c], [q, other(q, c), c]); same(F.places(two).filter(w => w.from === c).map(w => w.e), [X[0].e], 'two fronts: one way on'); wagon(two, [X[0].e, c, X[0].from]); eq(F.places(two).filter(w => w.from === c).length, 0);
  const out = blank({ scenario: 'caravans' }); S(out).caravans.left = 0; S(out).caravans.built = true; eq(act(out, 0, 'end').turn, 1, 'no wagons left: no vote');
});
test('caravans: points at the end of a turn', () => {
  const mk = own => { const st = blank({ scenario: 'caravans' }), X = D.STARTS[0][0]; wagon(st, [X.e, X.from, X.to]); town(st, own, X.to); st.rules.vp = 2; S(st).caravans.built = true; const e = E.geo(st).V[X.to].edges.find(x => x !== X.e); let s = act(st, 0, 'end'); [0, 1, 2].forEach(p => { s = act(s, p, 'tb.bid', { s: 0, w: 0 }); }); return act(s, 0, 'tb.wagon', { e, from: X.to }); };
  let s = mk(0); eq(s.phase, 'over'); eq(s.winner, 0); s = mk(2); assert.notStrictEqual(s.phase, 'over'); eq(s.turn, 1); s.phase = 'main'; s = act(s, 1, 'end'); eq(s.phase, 'over', 'at the start of the own turn'); eq(s.winner, 2);
  const t = blank({ scenario: 'caravans', two: true }); S(t).caravans.built = true; give(t, 1, [0, 0, 1, 0, 0]); s = act(t, 0, 'end'); s = act(s, 0, 'tb.bid', { s: 0, w: 0 }); s = act(s, 1, 'tb.bid', { s: 1, w: 0 }); s = act(s, 1, 'tb.wagon', E.legal(s, 1)[0]); eq(s.phase, 'tb.wagon', 'two wagons'); same(E.actors(s), [1]); const l = S(s).caravans.wagons[0]; assert.ok(E.legal(s, 1).every(m => m.from !== l.to), 'on another caravan'); s = act(s, 1, 'tb.wagon', E.legal(s, 1)[0]); eq(s.turn, 1);
});

// ============================================================ 8. barbarian attack
const war = (more, n) => { const st = blank(Object.assign({ scenario: 'attack' }, more), n), a = S(st).attack; a.barb.fill(0); a.stock = D.ATTACK[st.rules.big ? 1 : 0].barb; a.pris.fill(0); a.knights = []; return st; };
const barb = (st, h, n) => { const a = S(st).attack; a.stock -= n - a.barb[h]; a.barb[h] = n; return st; };
const side = (st, h, i) => E.edgeOf(E.geo(st), h, i), knights = (st, p, ...es) => { es.forEach(e => S(st).attack.knights.push({ p, e })); return st; };
test('barbarian attack: setup and the attack after building', () => {
  const st = K.start({ rules: { x: { tb: { scenario: 'attack' } } }, n: 3, seed: 3 }); same([st.deck.length, st.robber, S(st).attack.stock], [0, -1, 34]); same(S(st).attack.barb.map((b, h) => (b ? st.hexNum[h] : 0)).filter(Boolean).sort((a, b) => a - b), [2, 12]);
  let s = st; while (s.phase === 'setup') { s = E.apply(s, E.actors(s)[0], E.legal(s, E.actors(s)[0])[0]); check1(s); } eq(logs(s, 'tb.attack').length, 0); for (const p of [0, 1, 2]) { same(s.vLevel.filter((l, v) => s.vOwner[v] === p).sort(), [1, 2]); const c = s.vOwner.findIndex((o, v) => o === p && s.vLevel[v] === 2); eq(hand(s, p), E.geo(s).V[c].hexes.filter(h => s.hexRes[h] >= 0).length); }
  function check1(x) { eq(sum(S(x).attack.barb) + S(x).attack.stock, 36); }
  const w = war(), g = E.geo(w), v = g.hexVerts[9][0]; town(w, 0, v); for (let i = 0; i < 30; i++) { const x = give(copy(w), 0, [0, 0, 0, 2, 3]); x.seed = i * 977 + 1; const y = act(x, 0, 'city', { v }), l = logs(y, 'tb.attack')[0]; eq(new Set(l.rolls).size, 3); assert.ok(!l.rolls.includes(7)); eq(sum(S(y).attack.barb), l.hit.length); }
  const full = copy(w); D.ATTACK[0].coast.forEach(h => barb(full, h, 3)); F.attack(full, 0); eq(sum(S(full).attack.barb), 30, 'everything conquered: nobody lands'); const few = copy(w); S(few).attack.stock = 1; F.attack(few, 0); assert.ok(S(few).attack.stock >= 0 && sum(S(few).attack.barb) <= 1); S(few).attack.stock = 0; few.log = []; F.attack(few, 0); eq(logs(few, 'tb.attack').length, 0);
  const B = war({}, 5); let seen = 0; for (let i = 0; i < 40; i++) { const x = copy(B); x.seed = i * 31 + 7; F.attack(x, 0); const l = logs(x, 'tb.attack')[0]; if (l.rolls.includes(5)) { seen++; assert.ok(S(x).attack.barb[7] === 1 && S(x).attack.barb[28] === 1); } } assert.ok(seen);
});
test('barbarian attack: conquered tiles and buildings', () => {
  const st = war({ harbour: true }), g = E.geo(st), coast = D.ATTACK[0].coast, h = coast.find(x => g.hexVerts[x].some(v => g.V[v].hexes.length === 1)), lone = g.hexVerts[h].find(v => g.V[v].hexes.length === 1), edgeV = g.hexVerts[h].find(v => g.V[v].hexes.length === 2); town(st, 0, lone); barb(st, h, 2); st.hexNum.fill(0); st.hexNum[h] = 8; eq(hand(roll(st, 8), 0), 1); barb(st, h, 3); eq(hand(roll(st, 8), 0), 0); eq(pts(st, 0), 0); assert.ok(F.lost(st, lone));
  give(st, 0, [2, 2, 1, 3, 3]); no(st, 0, 'city', { v: lone }); assert.ok(E.legalRoads(st, 0).every(e => !g.E[e].hexes.includes(h))); road(st, 0, g.V[edgeV].edges.find(e => !g.E[e].hexes.includes(h)) ?? g.V[edgeV].edges[0]); assert.ok(!E.legalSettles(st, 0).includes(edgeV)); town(st, 1, edgeV); assert.ok(!F.lost(st, edgeV), 'one free tile is enough'); eq(pts(st, 1), 1);
  const castle = D.ATTACK[0].castle[0], c = g.V.findIndex(x => x.hexes.includes(castle) && x.hexes.length === 2 && x.hexes.some(y => coast.includes(y))), n = g.V[c].hexes.find(x => x !== castle); town(st, 2, c); barb(st, n, 3); assert.ok(!F.lost(st, c), 'beside the castle');
  const p = war({ harbour: true }), port = p.ports.find(t => t.type === 'any' && g.E[t.e].v.some(v => g.V[v].hexes.every(x => coast.includes(x)))), pv = g.E[port.e].v.find(v => g.V[v].hexes.every(x => coast.includes(x))); town(p, 0, pv, 2); eq(E.rate(p, 0, 0), 3); eq(F.harbourPoints(p, 0), 2); g.V[pv].hexes.forEach(x => barb(p, x, 3)); eq(E.rate(p, 0, 0), 4); eq(F.harbourPoints(p, 0), 0); barb(p, g.V[pv].hexes[0], 2); eq(F.harbourPoints(p, 0), 2);
});
test('barbarian attack: a building that wins the game comes before the attack', () => {
  const st = war(), v = E.geo(st).hexVerts[9][0]; town(st, 0, v); st.rules.vp = 2; give(st, 0, [0, 0, 0, 2, 3]); const s = act(st, 0, 'city', { v }); eq(s.phase, 'over'); eq(logs(s, 'tb.attack').length, 0);
});
test('barbarian attack: fights, prisoners and losses', () => {
  const H = 0, fight = (b, ks, seed, more) => { const st = war(more); barb(st, H, b); ks.forEach((p, i) => knights(st, p, side(st, H, i))); st.dseed = seed || 1; F.fights(st); return st; }, base = ks => ks.reduce((a, p) => { a[p]++; return a; }, [0, 0, 0]);
  let s = fight(2, [0, 0]); eq(S(s).attack.barb[H], 2); s = fight(2, [0, 0, 0]); eq(S(s).attack.barb[H], 0); eq(S(s).attack.pris[0], 2); eq(pts(s, 0), 1); s = fight(2, [0, 0, 1]); same(S(s).attack.pris, [1, 1, 0]); s = fight(3, [0, 0, 0, 1]); same(S(s).attack.pris, [2, 1, 0]);
  const won = [0, 0]; for (let i = 1; i < 40; i++) { s = fight(1, [0, 1], i * 7919); const p = S(s).attack.pris.indexOf(1), l = logs(s, 'tb.victory')[0]; won[p]++; eq(sum(S(s).attack.pris), 1); eq(S(s).gold[1 - p], 3 + 3 * l.gone.filter(k => k.p === 1 - p).length); } assert.ok(won[0] && won[1], 'the die decides');
  for (let i = 1; i < 30; i++) { const ks = [0, 1, 0, 1, 0, 2]; s = fight(3, ks, i * 101); const l = logs(s, 'tb.victory')[0], out = [D.SIDES[l.die], D.SIDES[7 - l.die]]; eq((out[0] + 3) % 6, out[1] % 6, 'opposite sides'); same(l.gone.map(k => k.e).sort(), out.map(x => side(s, H, x)).sort()); eq(S(s).attack.knights.length, 4); same(base(S(s).attack.knights.map(k => k.p)).map((n, p) => n + l.gone.filter(k => k.p === p).length), [3, 2, 1]); }
  s = war(); S(s).attack.pris[0] = 3; eq(pts(s, 0), 1); S(s).attack.pris[0] = 4; eq(pts(s, 0), 2);
  const g = E.geo(s), C = D.ATTACK[0].coast; let both = 0; for (let i = 1; i < 30; i++) { const st = war(), a = C[0], b = C[1], e = g.E.findIndex(x => x.hexes.includes(a) && x.hexes.includes(b)); barb(st, a, 1); barb(st, b, 1); const near = [0, 1, 2, 3, 4, 5].map(x => side(st, b, x)).filter(x => x !== e && !g.E[x].hexes.includes(a)), far = [0, 1, 2, 3, 4, 5].map(x => side(st, a, x)).filter(x => x !== e && !g.E[x].hexes.includes(b)); knights(st, 0, e, near[0], far[0]); st.dseed = i * 57; F.fights(st); const V = logs(st, 'tb.victory'); eq(V[0].h, a, 'fixed order'); const gone = V[0].gone.some(k => k.e === e); eq(V.length, gone ? 1 : 2, 'a knight lost at the first tile is missing at the second'); both |= gone ? 1 : 2; } eq(both, 3);
});
test('barbarian attack: moving knights', () => {
  const st = war(), g = E.geo(st), castle = F.castleEdges(st), k = castle[0]; knights(st, 0, k); let s = act(st, 0, 'end'); eq(s.phase, 'tb.march'); no(s, 0, 'tb.march', { done: 1 }, /away from the castle/); const L = E.legal(s, 0); assert.ok(L.length && L.every(m => m.w === 0 && !castle.includes(m.e))); no(s, 0, 'tb.march', { k, e: castle[1], w: 0 }, /can't stop/); no(s, 0, 'tb.march', { k: 0, e: 1, w: 0 }, /No knight/);
  const five = [...F.reach(st, k, 5)].find(([, n]) => n === 5)[0]; no(s, 0, 'tb.march', { k, e: five, w: 1 }, /Need 1 wheat/); const c = act(s, 0, 'tb.march', L[0]); eq(c.turn, 1, 'the only knight has moved');
  give(st, 0, [0, 0, 0, 2, 0]); const free = [...F.reach(st, k, 3).keys()].find(e => !castle.includes(e)); knights(st, 0, free); s = act(st, 0, 'end'); no(s, 0, 'tb.march', { k, e: free, w: 0 }, /already stands/); s = act(s, 0, 'tb.march', { k, e: five, w: 1 }); eq(res(s, 0)[WHEAT], 1); eq(s.phase, 'tb.march'); s = act(s, 0, 'tb.march', { done: 1 }); eq(s.turn, 1); const near = [...F.reach(st, k, 5)]; assert.ok(near.every(([e, n]) => n >= 1 && n <= 5 && e !== k)); assert.ok(near.filter(([e, n]) => n === 1).every(([e]) => g.E[e].v.some(v => g.E[k].v.includes(v))));
});
test('barbarian attack: the four cards and a 7', () => {
  const st = war(), top = c => { const s = give(copy(st), 0, [0, 0, 1, 1, 1]), a = S(s).attack; a.deck.splice(a.deck.indexOf(c), 1); a.deck.push(c); return s; }, C = D.ATTACK[0].coast;
  let s = act(top('K'), 0, 'tb.card'); eq(s.phase, 'tb.knight'); same(E.legal(s, 0).map(m => m.e).sort(), F.castleEdges(st).sort()); s = act(top('S'), 0, 'tb.card'); eq(E.legal(s, 0).length, 72); s = act(s, 0, 'tb.knight', { e: 5 }); same(S(s).attack.knights, [{ p: 0, e: 5 }]);
  s = act(top('C'), 0, 'tb.card'); assert.ok(S(s).attack.used.length >= 2, 'nobody to capture: the next card'); assert.notStrictEqual(s.phase, 'tb.capture'); const c = top('C'); barb(c, C[0], 3); s = act(c, 0, 'tb.card'); no(s, 0, 'tb.capture', { h: C[1] }, /No barbarian/); s = act(s, 0, 'tb.capture', { h: C[0] }); eq(S(s).attack.barb[C[0]], 2); eq(S(s).attack.pris[0], 1); eq(logs(s, 'tb.freed').length, 1);
  const t = top('T'); barb(t, C[0], 2); barb(t, C[5], 3); s = act(t, 0, 'tb.card'); eq(S(s).gold[0], 2); s = act(s, 0, 'tb.treason', { h: C[0] }); same(E.legal(s, 0).map(m => m.h), [C[5]]); s = act(s, 0, 'tb.treason', { h: C[5] }); assert.ok(E.legal(s, 0).every(m => C.includes(m.h) && m.h !== C[0] && m.h !== C[5])); no(s, 0, 'tb.treason', { h: C[0] }); s = act(s, 0, 'tb.treason', { h: C[1] }); s = act(s, 0, 'tb.treason', { h: C[2] }); eq(s.phase, 'main'); same([C[0], C[1], C[2], C[5]].map(h => S(s).attack.barb[h]), [1, 1, 1, 2]); eq(sum(S(s).attack.barb) + S(s).attack.stock, 36);
  const one = top('T'); barb(one, C[0], 1); s = act(one, 0, 'tb.card'); s = act(s, 0, 'tb.treason', { h: C[0] }); same(E.legal(s, 0).map(m => m.h), [-1], 'the second from the stock');
  eq(roll(st, 7).phase, 'main', 'nobody has cards: no question'); give(st, 1, [1, 0, 0, 0, 0]); s = roll(st, 7); eq(s.phase, 'tb.steal'); s = act(s, 0, 'tb.steal', { from: 1 }); eq(hand(s, 0), 1); eq(s.robber, -1); no(st, 0, 'tb.card', {}, /Need sheep/); knights(st, 0, 0, 1, 2, 3, 4, 5); s = act(Object.assign(give(top('S'), 0, [0, 0, 0, 0, 0])), 0, 'tb.card'); assert.ok(s);
});
test('barbarian attack for two', () => {
  const st = war({ two: true }); town(st, 2, 13); town(st, 3, 40); const a = S(st).attack; a.first = false; const i = a.deck.indexOf('K'); a.deck.push(...a.deck.splice(i, 1)); give(st, 0, [0, 0, 1, 1, 1]); let s = act(st, 0, 'tb.card'); s = act(s, 0, 'tb.knight', E.legal(s, 0)[0]); eq(s.phase, 'tb.knight', 'the first knight brings a neutral one'); s = act(s, 0, 'tb.knight', E.legal(s, 0)[0]); assert.ok(S(s).attack.knights[1].p >= 2);
  const C = D.ATTACK[0].coast; barb(st, C[0], 1); s = act(st, 0, 'tb.chase', { from: C[0], to: C[1] }); same([S(s).attack.barb[C[0]], S(s).attack.barb[C[1]]], [0, 1]);
});

// ============================================================ 9. traders
const trade = (more, n) => { const st = blank(Object.assign({ scenario: 'traders' }, more), n); S(st).traders.barb = [0, 1, 2].map(i => E.geo(st).E.length - 1 - i); return st; };
const drive = (st, at, col, gold) => { const T = S(st).traders; T.wagon[0] = at; T.col[0] = col || 1; S(st).gold[0] = gold === undefined ? 5 : gold; return act(st, 0, 'end'); }, mp = s => E.phaseData(s).mp;
test('traders: setup, dice and the big board', () => {
  let s = K.start({ rules: { x: { tb: { scenario: 'traders' } } }, n: 3, seed: 4 }); while (s.phase === 'setup') s = E.apply(s, E.actors(s)[0], E.legal(s, E.actors(s)[0])[0]); same(S(s).gold, [5, 5, 5]); S(s).traders.wagon.forEach((v, p) => { eq(s.vOwner[v], p); eq(s.vLevel[v], 2); eq(hand(s, p), E.geo(s).V[v].hexes.filter(h => s.hexRes[h] >= 0).length); });
  same(s.deck.length, 25); for (const t of [2, 12]) assert.throws(() => roll(s, t), /never rolled/); const B = K.start({ rules: { x: { tb: { scenario: 'traders' } } }, n: 5 }); eq(B.hexRes.length, 37); eq(B.hexNum.filter(Boolean).length, 28); eq(B.deck.length, 37); eq(E.geo(B).V.length + 0, new Set(B.ports.flatMap(t => E.geo(B).E[t.e].v)).size - 22 + E.geo(B).V.length, 'no shared harbour corners'); roll(trade({}, 5), 2);
  B.ports.forEach(t => assert.ok(E.geo(B).E[t.e].v.some(v => E.geo(B).V[v].edges.some(e => E.landEdge(B, e) && !D.TRADE[1].closed.includes(e)))));
  for (const k of Object.keys(D.WANTS)) assert.ok(!D.WANTS[k].some(g => D.GIVES[k].includes(g)), 'no tile wants what it gives');
});
test('traders: the wagon', () => {
  const st = trade(), g = E.geo(st), N = F.net(st), path = longRoad(st, 0, 5), v0 = g.E[path[0]].v.find(v => !g.E[path[1]].v.includes(v)), nodes = [v0]; path.forEach(e => nodes.push(g.E[e].v.find(v => v !== nodes[nodes.length - 1]))); eq(st.longest.p, -1, 'no longest road here');
  let s = drive(st, v0); eq(mp(s), 4); for (let i = 1; i <= 4; i++) s = act(s, 0, 'tb.wagon2', { to: nodes[i] }); eq(S(s).gold[0], 5); eq(S(s).traders.wagon[0], nodes[4]); eq(s.turn, 1, 'no points left: the next player');
  give(st, 0, [0, 0, 0, 2, 0]); s = drive(st, v0); for (let i = 1; i <= 4; i++) s = act(s, 0, 'tb.wagon2', { to: nodes[i] }); s = act(s, 0, 'tb.wagon2', { wheat: 1 }); eq(mp(s), 2); no(s, 0, 'tb.wagon2', { wheat: 1 }, /Once a turn/); st.players[0].res[3] = 0; st.bank[3] += 2;
  const o = copy(st); road(o, 1, path[0], path[1]); o.eOwner[path[2]] = -1; s = drive(o, v0); s = act(s, 0, 'tb.wagon2', { to: nodes[1] }); s = act(s, 0, 'tb.wagon2', { to: nodes[2] }); eq(S(s).gold[0], 3); eq(S(s).gold[1], 2); eq(mp(s), 2); s = act(s, 0, 'tb.wagon2', { to: nodes[3] }); eq(s.turn, 1); s = drive(o, v0, 1, 0); assert.ok(!E.legal(s, 0).some(m => m.to === nodes[1])); no(s, 0, 'tb.wagon2', { to: nodes[1] }, /Need 1 gold/);
  const b = copy(st); S(b).traders.barb[0] = path[0]; same(F.stepCost(b, 0, path[0]), { mp: 3, gold: 0, to: -1 }); b.eOwner[path[0]] = -1; eq(F.stepCost(b, 0, path[0]).mp, 4); S(b).ev = { broken: [] }; s = drive(b, nodes[1]); s = act(s, 0, 'tb.wagon2', { to: nodes[2] }); s = act(s, 0, 'tb.wagon2', { to: nodes[1] }); eq(mp(s), 2); assert.ok(!E.legal(s, 0).some(m => m.to === v0), 'never half way');
  assert.ok(N.ids.length > g.E.length);
});
test('traders: goods', () => {
  const st = trade(), N = F.net(st), c = N.T.tiles.findIndex(t => t.k === 'quarry'), mid = N.nV + c, corner = N.ends[N.at[mid][0]][0], T = S(st).traders, n0 = T.piles.quarry.length, id = N.at[mid][0] - N.nE; T.inner[id] = 0;
  let s = drive(st, corner); s = act(s, 0, 'tb.wagon2', { to: mid }); let t = S(s).traders; assert.ok(D.GIVES.quarry.includes(t.load[0])); eq(t.piles.quarry.length, n0 - 1); eq(S(s).gold[0], 5); eq(s.turn, 1, 'entering ends the move');
  T.load[0] = 'glass'; s = drive(st, corner); s = act(s, 0, 'tb.wagon2', { to: mid }); t = S(s).traders; eq(t.load[0], 'glass'); eq(t.piles.quarry.length, n0); eq(t.done[0], 0);
  T.load[0] = 'tools'; s = drive(st, corner, 3); s = act(s, 0, 'tb.wagon2', { to: mid }); t = S(s).traders; eq(t.done[0], 1); eq(S(s).gold[0], 8); assert.ok(D.GIVES.quarry.includes(t.load[0])); eq(pts(s, 0), 1); s = copy(st); T.wagon[0] = mid; eq(F.stepCost(st, 0, N.at[mid][0]).mp, 1); eq(F.stepCost(st, 0, N.at[mid][1]).mp, 2);
  st.rules.vp = 1; s = drive(st, corner); s = act(s, 0, 'tb.wagon2', { to: mid }); eq(s.phase, 'over'); eq(s.winner, 0, 'before the next turn'); assert.ok(Object.values(E.view(st).x.tb.traders.piles).every(Number.isInteger));
});
test('traders: driving barbarians off, and a 7', () => {
  const st = trade(), g = E.geo(st), v = g.hexVerts[9][0], [e1, e2] = g.V[v].edges; S(st).traders.barb = [e1, e2, 0]; let s = drive(st, v, 1); no(s, 0, 'tb.wagon2', { off: 0 }, /Upgrade/); let ok = 0, bad = 0;
  for (let i = 1; i < 40; i++) { s = drive(st, v, 2); s.dseed = i * 7919; s = act(s, 0, 'tb.wagon2', { off: 0 }); const l = logs(s, 'tb.drive')[0]; eq(l.ok, l.die === 6 ? 1 : 0); if (l.ok) { ok++; eq(s.phase, 'tb.push'); no(s, 0, 'tb.push', { e: e2 }, /already there/); s = act(s, 0, 'tb.push', { e: 40 }); eq(S(s).traders.barb[0], 40); eq(s.phase, 'tb.wagon2'); } else { bad++; no(s, 0, 'tb.wagon2', { off: 0 }, /already tried/); assert.ok(E.legal(s, 0).some(m => m.off === 1)); assert.ok(E.legal(s, 0).some(m => m.to !== undefined)); } } assert.ok(ok && bad);
  const [r1, r0, r2] = g.E.map((_, e) => e).filter(e => ![e1, e2, 0].includes(e)); road(st, 1, r1); give(st, 1, [1, 0, 0, 0, 0]); road(st, 0, r0); road(st, 2, r2); s = roll(st, 7); eq(s.phase, 'tb.barb'); eq(hand(act(s, 0, 'tb.barb', { b: 0, e: r1 }), 0), 1); eq(hand(act(s, 0, 'tb.barb', { b: 0, e: r0 }), 1), 1); eq(act(s, 0, 'tb.barb', { b: 0, e: r2 }).phase, 'main'); no(s, 0, 'tb.barb', { b: 0, e: e2 }, /already there/); no(s, 0, 'tb.barb', { b: 0, e: e1 }, /already there/);
  st.players[0].dev.push('tb.knight', 'tb.knight', 'tb.knight'); st.players[0].knights = 2; give(st, 0, [8, 0, 0, 0, 0]); s = act(st, 0, 'play', { card: 'tb.knight' }); eq(s.phase, 'tb.barb', 'nobody gives back cards'); eq(s.army.p, 0); eq(pts(s, 0), 2);
});
test('traders: roads, inner paths, towns and the wagon track', () => {
  const st = trade(), g = E.geo(st), N = F.net(st), closed = D.TRADE[0].closed, c = 1, mid = N.at[N.nV + c], corners = mid.map(id => N.ends[id][0]); assert.ok(N.sea.size === 6); const sp = K.start({ rules: { x: { tb: { scenario: 'traders' } } }, n: 3 }); assert.ok(E.setupSpots(sp).every(v => !N.sea.has(v))); assert.ok(corners.some(v => E.setupSpots(sp).includes(v)));
  town(st, 0, corners[0]); give(st, 0, [9, 5, 6, 1, 6]); closed.forEach(e => { if (g.E[e].v.includes(corners[0])) no(st, 0, 'road', { e }); }); assert.ok(E.legalRoads(st, 0).every(e => !closed.includes(e)));
  const at = id => ({ c, i: id - N.nE - 6 * c }); let s = act(st, 0, 'tb.path', at(mid[0])); eq(E.roadsLeft(s, 0), 14); no(st, 0, 'tb.path', at(mid[1]), /must join/); s = act(s, 0, 'tb.path', at(mid[1])); s = act(s, 0, 'tb.path', at(mid[2])); assert.ok(E.legalRoads(s, 0).some(e => g.E[e].v.includes(corners[2])), 'roads go on from an inner path'); const far = corners.slice(1, 3).find(v => E.farEnough(s, v)); if (far !== undefined) assert.ok(E.legalSettles(s, 0).includes(far));
  let u = st; for (let i = 0; i < 4; i++) u = act(u, 0, 'tb.upgrade'); eq(S(u).traders.col[0], 5); same(res(u, 0), [3, 5, 2, 1, 2]); eq(pts(u, 0), pts(st, 0) + 1); no(u, 0, 'tb.upgrade', {}, /can't get better/);
});
test('traders: the Swift journey card is a second journey', () => {
  const st = trade(), g = E.geo(st), v = g.hexVerts[9][0], w = x => E.legal(x, 0).find(m => m.to !== undefined && m.to < g.V.length); st.players[0].dev.push('tb.swift'); give(st, 0, [0, 0, 0, 2, 0]); no(st, 0, 'play', { card: 'tb.swift' }); let s = drive(st, v); assert.ok(!E.legal(s, 0).some(m => m.swift), 'only after moving'); s = act(s, 0, 'tb.wagon2', { wheat: 1 }); while (mp(s) >= 2) s = act(s, 0, 'tb.wagon2', w(s)); eq(s.phase, 'tb.wagon2'); s = act(s, 0, 'tb.wagon2', { swift: 1 }); eq(mp(s), 4); eq(s.players[0].dev.length, 0); s = act(s, 0, 'tb.wagon2', { wheat: 1 }); eq(mp(s), 6);
  st.players[0].fresh.push('tb.swift'); s = drive(st, v); s = act(s, 0, 'tb.wagon2', w(s)); assert.ok(!E.legal(s, 0).some(m => m.swift), 'not in the turn it was bought');
});

// ============================================================ whole games (more with node tests/x-tb-kit.cjs)
const seen = { t: {}, p: {} }, note = r => { for (const [a, b] of [[seen.t, r.types], [seen.p, r.phases]]) for (const k of Object.keys(b)) a[k] = (a[k] || 0) + b[k]; return r; };
for (const s of D.SCENARIOS) test('whole games: ' + s, () => {
  for (const o of [{ scenario: s, events: true, harbour: true, friendly: true }, { scenario: s, two: true, events: true }]) note(K.many('random', o, o.two ? 2 : 0, 21, o.two ? 3 : 4));
  for (const [o, n, i] of [[{ scenario: s }, 4, 31], [{ scenario: s, events: true, harbour: true, friendly: true }, 5, 32], [{ scenario: s, two: true }, 2, 33]]) { const r = note(K.many('computers', o, n, i, 1)); eq(r.refused, 0, JSON.stringify(r.last)); eq(r.timeouts, 0); }
});
test('every move and every phase came up in those games', () => {
  for (const k of Object.keys(tb.moves).concat(Object.keys(tb.phases))) assert.ok(seen.t['tb.' + k] > 0, 'move tb.' + k); for (const k of Object.keys(tb.phases)) assert.ok(seen.p['tb.' + k] > 0, 'phase tb.' + k);
});
