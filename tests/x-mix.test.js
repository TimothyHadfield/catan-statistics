// Islands and Cities and Knights in one game: the combination rules of docs/expansions/sea-spec.md 7.2 and ck-spec.md 7.
//   node --test tests/x-mix.test.js                                 the rules, random games, a few computer games
//   node tests/x-mix.test.js games 4 0 40 [scenario] [levels]       40 computer games with 4 players from seed 0, with the numbers
//   node tests/x-mix.test.js random 4 0 40 [scenario]               the same by random legal moves
'use strict';
const assert = require('node:assert');
const K = require('./x-base-kit.cjs'), { E, CG, copy } = K, S = require('../js/x/sea.js').tools; require('../js/x/sea-ai.js');
const T = require('../js/x/ck.js'); require('../js/x/ck-ai.js');
const WOOD = 0, BRICK = 1, SHEEP = 2, WHEAT = 3, ORE = 4, CLOTH = 5, PAPER = 7, MAPS = ['shores', 'desert', 'four', 'world', 'fog'];
const RULES = (scenario = 'shores', more) => Object.assign({ x: { sea: { scenario }, ck: {} } }, more);

// ------------------------------------------------------------ what must hold after every move
const ALL = [].concat(...T.COUNT.map(D => [].concat(...Object.keys(D).map(id => Array(D[id]).fill(id))))).sort();
// the corners p's pieces reach from p's buildings; a road and a ship join only at an own building (nobody is in the way here)
function network(st, p) {
  const g = E.geo(st), seen = new Set(), q = []; st.vOwner.forEach((o, v) => { if (o === p) q.push([v, 0], [v, 1]); }); q.forEach(x => seen.add(x.join()));
  for (const [v, k] of q) for (const e of g.V[v].edges) { if ((k ? st.x.sea.ship : st.eOwner)[e] !== p) continue; const u = g.E[e].v.find(x => x !== v); for (const j of st.vOwner[u] === p ? [0, 1] : [k]) if (!seen.has(u + ',' + j)) { seen.add(u + ',' + j); q.push([u, j]); } }
  return v => seen.has(v + ',0') || seen.has(v + ',1');
}
function check(st) {
  const D = st.x.ck, X = st.x.sea, g = E.geo(st), gold = E.TILE.GOLD;
  assert.deepStrictEqual([].concat(...D.decks, ...D.hand, ...D.pts).sort(), ALL, 'the 54 cards'); assert.strictEqual(st.deck.length, 0); assert.strictEqual(st.army.p, -1);
  const at = D.kn.map(k => k.v); assert.strictEqual(new Set(at).size, at.length, 'one knight a corner'); assert.ok(at.every(v => st.vOwner[v] < 0), 'no knight on a building');
  X.ship.forEach((p, e) => { if (p >= 0) { assert.ok(st.eOwner[e] < 0, 'a road and a ship on one edge'); assert.ok(E.seaEdge(st, e), 'a ship on land'); } });
  assert.ok(D.merch.p < 0 || st.hexRes[D.merch.h] !== gold, 'no merchant on gold');
  for (let p = 0; p < st.n; p++) {
    const side = D.side.filter(v => st.vOwner[v] === p).length, l1 = T.corners(st, p, 1).length, l2 = T.corners(st, p, 2).length;
    assert.ok(l1 - side <= 5 && l2 + side <= 4 && st.eOwner.filter(o => o === p).length <= 15 && S.shipsOf(st, p).length <= 15, 'pieces of ' + p);
    const pts = l1 + 2 * l2 + 2 * D.metro.filter(m => m && m.p === p).length + (st.longest.p === p ? 2 : 0) + D.def[p] + (D.merch.p === p ? 1 : 0) + D.pts[p].length + X.each * X.got[p].length;
    assert.strictEqual(E.vp(st, p), pts, 'points of ' + p); assert.strictEqual(E.publicVP(st, p), pts);
    const near = network(st, p); if (!st.phase.startsWith('ck.')) T.knightsOf(st, p).forEach(k => assert.ok(near(k.v),`knight of ${p} on ${k.v} is cut off`));
  }
  if (!D.attacks) assert.ok(!st.log.some(e => e.k === 'robber'), 'nobody is robbed before the first attack');
  if (!st.phase.startsWith('ck.')) { const L = st.longest, now = st.players.map((_, p) => E.longestRoad(st, p)); if (L.p >= 0) assert.ok(now[L.p] === L.len && L.len === Math.max(...now), 'longest route'); }
  if (st.turns % 5 === 0) secret(st);
}
function secret(st) { // no hidden hand, card, deck or tile in what the others get
  if (st.phase === 'over') return;
  const v = E.view(st), D = st.x.ck; assert.ok(!('notes' in v.x.ck) && !('esc' in v.x.ck)); assert.ok(v.x.ck.hand.every(Number.isInteger) && v.x.ck.decks.every(Number.isInteger));
  assert.ok(v.players.every(P => Number.isInteger(P.res) && Number.isInteger(P.dev))); if (v.x.sea.hid) assert.ok(Array.isArray(v.x.sea.hid) && v.x.sea.hid.every(Number.isInteger));
  v.log.forEach(e => { if (e.k === 'robber') assert.ok(e.r < 0, 'the stolen card shows'); });
  const text = x => { const c = copy(x); c.log = c.log.filter(e => e.k !== 'ck.play' && e.k !== 'ck.point'); delete c.x.ck.pts; delete c.x.ck.me; const out = []; (function go(o, k) { if (typeof o === 'string') { if (k !== 'why') out.push(o); } else if (o && typeof o === 'object') Object.keys(o).forEach(q => go(o[q], q)); })(c); return out; };
  const pub = text(v); for (const id of new Set(ALL)) assert.ok(!pub.includes(id), id + ' shows in the public view');
  st.players.forEach((_, p) => { const me = CG.game.privateView(st, p).x.ck; assert.deepStrictEqual(me.hand, D.hand[p].slice().sort()); if (me.peek) assert.ok(p === st.turn && ['ck.guild', 'ck.spy'].includes(st.phase)); });
}

// ------------------------------------------------------------ whole games
function games(how, n, from, count, scenario, levels) {
  const R = { games: 0, turns: [], moves: 0, refused: 0, last: null, timeout: 0, lv: {}, seats: Array(n).fill(0), attacks: 0, lost: 0, isl: 0, islWin: 0, ships: 0, knights: 0, ups: 0, metros: 0, ms: 0, slow: 0, types: {}, phases: {} };
  for (let i = 0; i < count; i++) {
    const lv = levels || ['hard', 'medium', 'easy', 'hard', 'medium', 'easy'].map((_, j, L) => L[(j + i) % 6]), map = scenario && scenario !== 'all' ? scenario : MAPS[i % MAPS.length], bot = CG.game.bot; let seen = 0;
    CG.game.bot = (c, p, r) => { const t = process.hrtime.bigint(), a = bot(c, p, r), ms = Number(process.hrtime.bigint() - t) / 1e6; R.ms += ms; if (ms > R.slow) R.slow = ms; return a; };
    const o = { rules: RULES(map, { first: i % n }), n, seed: 1000 * n + from + i, levels: lv.slice(0, n), check(st) { check(st); const A = st.x.ck.last; if (A && st.x.ck.attacks > seen) { seen = st.x.ck.attacks; R.attacks++; if (!A.win) R.lost++; } } };
    if (i % 3 === 2) o.rules.x.sea.mixed = true;
    let g; try { g = how === 'random' ? K.playRandom(Object.assign(o, { maxMoves: 60000 })) : K.playComputers(o); } catch (e) { e.message = `${map}, ${n} players, seed ${o.seed}: ${e.message}`; throw e; } finally { CG.game.bot = bot; }
    const st = g.st, w = st.winner; R.games++; R.turns.push(st.turns); R.moves += g.moves; R.refused += g.refused || 0; if (g.refused) R.last = g.lastRefused; if (st.turns >= st.rules.maxTurns) R.timeout++;
    R.lv[o.levels[w]] = (R.lv[o.levels[w]] || 0) + 1; R.seats[(w - (i % n) + n) % n]++; st.players.forEach((_, p) => { const k = st.x.sea.got[p].length; R.isl += k; R.ships += S.shipsOf(st, p).length; R.ups += E.sum(st.x.ck.lvl[p]); }); if (st.x.sea.got[w].length) R.islWin++; R.metros += st.x.ck.metro.filter(Boolean).length;
    for (const [a, b] of [[R.types, g.types], [R.phases, g.phases]]) for (const k of Object.keys(b)) a[k] = (a[k] || 0) + b[k];
  }
  const t = R.turns.slice().sort((a, b) => a - b), q = f => t[Math.min(t.length - 1, Math.floor(f * t.length))], per = x => +(x / R.games / n).toFixed(2);
  return { how, n, map: scenario || 'all', games: R.games, turns: { min: t[0], median: q(0.5), p90: q(0.9), max: t[t.length - 1] }, refused: R.refused, last: R.last, timeout: R.timeout, winsByLevel: R.lv, winsFromFirstSeat: R.seats, attacks: +(R.attacks / R.games).toFixed(1), attacksLost: +(R.lost / Math.max(1, R.attacks)).toFixed(2), islandsPerSeat: per(R.isl), winnersWithIsland: R.islWin, shipsPerSeat: per(R.ships), levelsPerSeat: per(R.ups), metros: +(R.metros / R.games).toFixed(2), msPerMove: +(R.ms / Math.max(1, R.moves)).toFixed(1), slowest: +R.slow.toFixed(0), types: R.types, phases: R.phases };
}
if (['games', 'random'].includes(process.argv[2])) {
  const [n, from, count] = process.argv.slice(3).map(Number); console.log(JSON.stringify(games(process.argv[2] === 'random' ? 'random' : 'computers', n, from, count, process.argv[6], process.argv[7] ? process.argv[7].split(',') : null))); process.exit(0);
}
const { test } = require('node:test');

// ------------------------------------------------------------ fixed positions
function blank(map = 'shores', n = 4, more) { // an empty table, seat 0 on turn, in the middle of its turn
  const st = K.start({ rules: RULES(map, more), n, seed: 5 }); Object.assign(st, { phase: 'main', step: st.order.length, turn: 0, lastV: -1 }); return st;
}
const wet = (st, e) => E.geo(st).E[e].hexes.every(h => E.isSea(st, h)), dry = (st, v) => !E.landCorner(st, v);
const edge = (st, a, b) => E.geo(st).V[a].edges.find(e => E.geo(st).E[e].v.includes(b));
// corners a0 (on the coast of region r), a1, a2, ... a(k), the rest in open water
function sail(st, k, r = 1, ok = () => true) {
  const g = E.geo(st);
  const go = L => { if (L.length > k) return ok(L) ? L : null; const v = L[L.length - 1]; for (const e of g.V[v].edges) { const u = g.E[e].v.find(x => x !== v); if (!wet(st, e) || !dry(st, u) || L.includes(u)) continue; const o = go(L.concat(u)); if (o) return o; } return null; };
  for (let v = 0; v < g.V.length; v++) if ((!r || S.regionAt(st, v) === r) && E.landCorner(st, v)) { const o = go([v]); if (o) return o; }
  throw new Error('no way over water');
}
// a corner of the main island and k more corners inland from it, by road
function walk(st, from, k, not = []) {
  const g = E.geo(st), go = L => { if (L.length > k) return L; const v = L[L.length - 1]; for (const e of g.V[v].edges) { const u = g.E[e].v.find(x => x !== v); if (!E.landEdge(st, e) || L.includes(u) || not.includes(u) || !g.V[u].hexes.every(h => (L.length < 2 && E.isSea(st, h)) || E.isLand(st, h)) || g.V[u].hexes.length < 3) continue; const o = go(L.concat(u)); if (o) return o; } return null; };
  const o = go([from]); if (!o) throw new Error('no way inland'); return o;
}
const town = (st, p, ...vs) => vs.forEach(v => { st.vOwner[v] = p; st.vLevel[v] = 1; }), city = (st, p, ...vs) => vs.forEach(v => { st.vOwner[v] = p; st.vLevel[v] = 2; });
const kn = (st, p, v, s = 1, on = 0, rest = 0) => { st.x.ck.kn.push({ p, v, s, on, rest, up: 0 }); };
const ships = (st, p, L) => { for (let i = 1; i < L.length; i++) st.x.sea.ship[edge(st, L[i - 1], L[i])] = p; E.updateLongest(st); return L; };
const roads = (st, p, L) => { for (let i = 1; i < L.length; i++) st.eOwner[edge(st, L[i - 1], L[i])] = p; E.updateLongest(st); return L; };
const has = (st, p, res) => Object.keys(res).forEach(r => { st.players[p].res[r] += res[r]; st.bank[r] -= res[r]; });
function card(st, p, ...cs) { const D = st.x.ck; cs.forEach(id => { const d = D.decks[T.DECK[id]], i = d.indexOf(id); assert.ok(i >= 0); d.splice(i, 1); D.hand[p].push(id); }); }
const act = (st, p, a) => { const s = E.apply(copy(st), p, a); check(s); return s; };
const no = (st, p, a, re) => assert.throws(() => E.apply(copy(st), p, a), e => (re.test(e.message) ? true : assert.fail(`${JSON.stringify(a)}: "${e.message}" is not ${re}`)));
const play = (st, p, id, a) => act(st, p, Object.assign({ t: 'ck.play', card: id }, a));
const list = (st, p, t) => E.legal(st, p).filter(m => m.t === t);
const SHIP = 1;
function roll(st, y, r, face, p = st.turn) { const s = copy(st); s.phase = 'roll'; s.turn = p; s.x.ck.force = [y, r]; for (let k = 1; ; k++) { s.dseed = k; if (E.die(copy(s)) === face) break; } const o = E.apply(s, p, { t: 'roll' }); check(o); return o; }
const tileAt = (st, res, region) => st.hexRes.findIndex((r, h) => r === res && (region === undefined || st.x.sea.region[h] === region));

test('points to win: the map plus 2; only the maps without rules of their own that need the missing cards', () => {
  for (const [m, goal] of [['shores', 16], ['desert', 16], ['four', 15], ['world', 14], ['fog', 14]]) for (const n of [3, 4, 5, 6]) assert.strictEqual(blank(m, n).rules.vp, goal, m);
  for (const m of ['tribe', 'cloth', 'wonders', 'pirates']) assert.throws(() => blank(m), /Cities & Knights/);
  assert.strictEqual(K.start({ rules: { x: { sea: {} } }, n: 4 }).rules.vp, 14); assert.deepStrictEqual(S.scenariosWith({ ck: {} }), ['shores', 'four', 'fog', 'desert', 'world']); assert.strictEqual(S.scenariosWith({}).length, 9);
});

test('robber and pirate both wait for the first attack', () => {
  const st = blank(); has(st, 2, { 0: 8 }); let s = roll(st, 3, 4, 4); assert.strictEqual(s.phase, 'discard'); s = act(s, 2, { t: 'discard', cards: [4, 0, 0, 0, 0, 0, 0, 0] }); assert.strictEqual(s.phase, 'main'); assert.strictEqual(s.robber, st.robber); assert.strictEqual(s.x.sea.pirate, st.x.sea.pirate);
  st.x.ck.attacks = 1; const L = sail(st, 2); town(st, 1, L[0]); ships(st, 1, L); has(st, 1, { [CLOTH]: 1 }); s = roll(st, 3, 4, 4); s = act(s, 2, { t: 'discard', cards: [4, 0, 0, 0, 0, 0, 0, 0] }); assert.strictEqual(s.phase, 'robber');
  assert.ok(list(s, 0, 'robber').length); const m = list(s, 0, 'sea.pirate').find(x => x.from === 1); assert.ok(m); s = act(s, 0, m); assert.strictEqual(s.players[0].res[CLOTH], 1, 'the pirate takes a commodity too'); assert.strictEqual(E.view(s).log.at(-1).r, -2); assert.strictEqual(s.phase, 'main');
});

test('raiders count every city and every awake knight, on every island', () => {
  const st = blank(); st.x.ck.ship = 6; const A = sail(st, 2), B = sail(st, 2, 2); city(st, 0, A[0]); city(st, 1, B[0]); ships(st, 1, B); kn(st, 1, B[2], 2, 1); const s = roll(st, 1, 1, SHIP);
  assert.deepStrictEqual([s.x.ck.last.barb, s.x.ck.last.def, s.x.ck.last.win, s.x.ck.last.hero], [2, 2, true, 1]); assert.strictEqual(E.vp(s, 1), 3);
});

test('gold pays resources only: 1 for a town, 2 for a city; a gold pick is something, so science 3 gives nothing', () => {
  const st = blank(), h = tileAt(st, E.TILE.GOLD), n = st.hexNum[h], V = E.geo(st).hexVerts[h].filter(v => E.geo(st).V[v].hexes.filter(x => st.hexNum[x] === n).length === 1); city(st, 0, V[0]); town(st, 1, V[2]); [0, 1, 2].forEach(p => { st.x.ck.lvl[p] = [3, 0, 0]; });
  st.turn = 3; const y = Math.max(1, n - 6), s0 = roll(st, y, n - y, 4); assert.strictEqual(s0.phase, 'sea.gold'); assert.deepStrictEqual(E.phaseData(s0).left, { 0: 2, 1: 1 }); no(s0, 0, { t: 'sea.gold', r: PAPER }, /Pick a card/); assert.deepStrictEqual(list(s0, 0, 'sea.gold').map(m => m.r), [0, 1, 2, 3, 4]);
  let s = act(s0, 0, { t: 'sea.gold', r: 0 }); s = act(s, 0, { t: 'sea.gold', r: 0 }); s = act(s, 1, { t: 'sea.gold', r: 4 }); assert.strictEqual(s.phase, 'ck.aqua'); assert.deepStrictEqual(E.actors(s), [2], 'only the seat that got nothing at all');
});

test('no merchant on gold or water', () => {
  const st = blank(), h = tileAt(st, E.TILE.GOLD); town(st, 0, E.geo(st).hexVerts[h][0]); card(st, 0, 'merchant'); no(st, 0, { t: 'ck.play', card: 'merchant', h }, /Pick a tile/); assert.ok(list(st, 0, 'ck.play').every(m => E.isLand(st, m.h) && m.h !== h));
});

test('a new knight may stand at a ship on a coast corner, not on a corner with only water', () => {
  const st = blank(), L = sail(st, 3), inland = walk(st, L[0], 1); town(st, 0, L[0]); ships(st, 0, L); roads(st, 0, inland); has(st, 0, { [SHEEP]: 1, [ORE]: 1 });
  assert.deepStrictEqual(list(st, 0, 'ck.recruit').map(m => m.v), [inland[1]]); no(st, 0, { t: 'ck.recruit', v: L[2] }, /empty corner/);
  const far = blank(), F = sail(far, 1, 2), coast = E.geo(far).V[F[0]].adj.find(v => E.landCorner(far, v)); town(far, 0, coast); has(far, 0, { [SHEEP]: 1, [ORE]: 1 }); ships(far, 0, [coast, F[0], F[1]]); const s = act(far, 0, { t: 'ck.recruit', v: F[0] }); assert.strictEqual(T.knightAt(s, F[0]).p, 0); no(far, 0, { t: 'ck.recruit', v: F[1] }, /empty corner/);
});

test('knights walk over ships, also to a corner in open water; road and ship join only at your own building', () => {
  const st = blank(), L = sail(st, 3), R = walk(st, L[0], 2); town(st, 0, L[0]); ships(st, 0, L); roads(st, 0, R); kn(st, 0, R[2], 1, 1);
  assert.deepStrictEqual(list(st, 0, 'ck.move').map(m => m.to).sort(), [R[1], L[1], L[2], L[3]].sort()); const s = act(st, 0, { t: 'ck.move', v: R[2], to: L[3] }); assert.strictEqual(T.knightAt(s, L[3]).on, 0);
  st.vOwner[L[0]] = -1; st.vLevel[L[0]] = 0; town(st, 0, L[3], R[2]); st.x.ck.kn[0].v = R[1]; assert.deepStrictEqual(list(st, 0, 'ck.move').map(m => m.to), [L[0]], 'no building where they meet: the way ends there');
});

test('a stronger knight pushes another away over ships; the pushed one may leave over its ships to open water', () => {
  const st = blank(), g = E.geo(st), off = L => g.V[L[1]].adj.find(v => !L.includes(v) && wet(st, edge(st, L[1], v)) && dry(st, v)), L = sail(st, 2, 0, off), M = off(L), R = walk(st, L[0], 1); town(st, 0, L[0]); roads(st, 0, R); ships(st, 0, L.slice(0, 2)); town(st, 1, L[2]); ships(st, 1, [L[2], L[1], M]);
  kn(st, 0, R[1], 2, 1); kn(st, 1, L[1], 1, 1); assert.deepStrictEqual(list(st, 0, 'ck.displace'), [{ v: R[1], to: L[1], t: 'ck.displace' }], 'by road to my town, on by ship'); st.x.ck.kn[0].s = 1; no(st, 0, { t: 'ck.displace', v: R[1], to: L[1] }, /weaker/); st.x.ck.kn[0].s = 2;
  const s = act(st, 0, { t: 'ck.displace', v: R[1], to: L[1] }); assert.strictEqual(T.knightAt(s, L[1]).p, 0); assert.strictEqual(T.knightAt(s, M).p, 1);
});

test('a line of ships from your building to your knight is closed: none of it may leave; behind the knight the loose end may', () => {
  const st = blank(), L = sail(st, 3), g = E.geo(st), e = i => edge(st, L[i], L[i + 1]); town(st, 0, L[0]); ships(st, 0, L); assert.deepStrictEqual(S.movable(st, 0), [e(2)]);
  kn(st, 0, L[3]); assert.deepStrictEqual(S.movable(st, 0), []); const to = S.shipEdges(st, 0, e(2)).find(x => x !== e(2)); no(st, 0, { t: 'sea.move', from: e(2), to }, /closed line/);
  st.x.ck.kn[0].v = L[2]; assert.deepStrictEqual(S.movable(st, 0), [e(2)], 'the ship past the knight'); st.x.ck.kn[0] = { p: 1, v: L[3], s: 1, on: 0, rest: 0, up: 0 }; assert.ok(S.isOpen(st, 0, e(2)), 'somebody else\'s knight holds nothing'); assert.ok(g);
});

test('a ready knight at the pirate\'s tile chases it, after the first attack only', () => {
  const st = blank(), L = sail(st, 2), h = E.geo(st).V[L[1]].hexes.find(x => E.isSea(st, x) && E.geo(st).V[L[2]].hexes.includes(x)); town(st, 0, L[0]); ships(st, 0, L); st.x.sea.pirate = h; kn(st, 0, L[1], 1, 1);
  const B = sail(st, 2, 2); town(st, 1, B[0]); ships(st, 1, B); has(st, 1, { [ORE]: 1 }); const to = E.geo(st).V[B[1]].hexes.find(x => E.geo(st).V[B[2]].hexes.includes(x)), a = { t: 'ck.chase', v: L[1], h: to, from: 1, pirate: 1 };
  no(st, 0, a, /asleep/); assert.deepStrictEqual(list(st, 0, 'ck.chase'), []); st.x.ck.attacks = 1; let s = act(st, 0, a); assert.strictEqual(s.x.sea.pirate, to); assert.strictEqual(s.robber, st.robber); assert.strictEqual(s.players[0].res[ORE], 1); assert.strictEqual(T.knightAt(s, L[1]).on, 0); assert.strictEqual(s.phase, 'main'); assert.strictEqual(E.view(s).log.at(-1).r, -2);
  no(st, 0, Object.assign({}, a, { from: -1 }), /Pick who/); no(st, 0, Object.assign({}, a, { h }), /another/); st.x.ck.kn[0].rest = 1; no(st, 0, a, /earlier turn/); st.x.ck.kn[0].rest = 0; st.x.ck.kn[0].v = L[0]; st.vOwner[L[0]] = -1; st.x.sea.pirate = to; no(st, 0, Object.assign({}, a, { v: L[0], h }), /not next to/);
  assert.ok(list(st, 0, 'ck.chase').every(m => !m.pirate));
});

test('the card for 2 free roads also lays ships, one of each if you like', () => {
  const st = blank(), L = sail(st, 1), R = walk(st, L[0], 1); town(st, 0, L[0]); card(st, 0, 'roads'); let s = play(st, 0, 'roads'); assert.strictEqual(s.phase, 'ck.roads'); assert.strictEqual(E.phaseData(s).left, 2);
  const ways = list(s, 0, 'ck.roads'); assert.ok(ways.some(m => m.e === edge(st, R[0], R[1])) && ways.some(m => m.s === edge(st, L[0], L[1])) && ways.some(m => m.e === -1)); no(s, 0, { t: 'ck.roads', s: E.geo(st).E.findIndex((_, e) => !E.seaEdge(st, e)) }, /can't/);
  s = act(s, 0, { t: 'ck.roads', s: edge(st, L[0], L[1]) }); assert.strictEqual(s.x.sea.ship[edge(st, L[0], L[1])], 0); assert.ok(s.x.sea.built.includes(edge(st, L[0], L[1])), 'it may not move this turn'); assert.strictEqual(s.log.at(-1).k, 'sea.ship'); assert.strictEqual(s.log.at(-1).free, 1); s = act(s, 0, { t: 'ck.roads', e: edge(st, R[0], R[1]) }); assert.strictEqual(s.phase, 'main'); assert.strictEqual(E.sum(s.players[0].res), 0);
  const only = blank(); town(only, 0, L[0]); card(only, 0, 'roads'); only.eOwner.fill(1); E.geo(only).V[L[0]].edges.forEach(e => { only.eOwner[e] = wet(only, e) ? -1 : 1; }); s = E.apply(copy(only), 0, { t: 'ck.play', card: 'roads' }); assert.ok(s.phase === 'ck.roads' && list(s, 0, 'ck.roads').every(m => m.s !== undefined || m.e === -1), 'no place for a road: ships alone');
});

test('a free ship turns over hidden tiles; gold found that way is picked after both pieces', () => {
  const st = blank('fog'), g = E.geo(st), D = st.x.sea, under = v => g.V[v].hexes.filter(x => D.hid[x]); let L = null; for (let k = 1; k < 6 && !L; k++) try { L = sail(st, k, 0, a => under(a[k]).length > 0); } catch (x) { /* longer */ }
  const e = edge(st, L.at(-2), L.at(-1)), h = under(L.at(-1))[0]; Object.keys(D.hid).forEach(x => { D.hid[x] = [WOOD, 5]; }); D.hid[h] = [E.TILE.GOLD, 5]; town(st, 0, L[0]); ships(st, 0, L.slice(0, -1)); card(st, 0, 'roads'); let s = play(st, 0, 'roads'); s = act(s, 0, { t: 'ck.roads', s: e }); assert.strictEqual(s.hexRes[h], E.TILE.GOLD); assert.strictEqual(s.phase, 'ck.roads'); s = act(s, 0, { t: 'ck.roads', e: -1 }); assert.strictEqual(s.phase, 'sea.gold'); s = act(s, 0, list(s, 0, 'sea.gold')[0]); assert.strictEqual(s.phase, 'main');
});

test('Diplomacy: takes an open ship too, also beside the pirate; your own ship comes back as a ship, your own road as a road', () => {
  const st = blank(), L = sail(st, 3), e = i => edge(st, L[i], L[i + 1]); town(st, 1, L[0]); ships(st, 1, L); card(st, 0, 'diplomacy'); st.x.sea.pirate = E.geo(st).E[e(2)].hexes[0];
  assert.deepStrictEqual(list(st, 0, 'ck.play').map(m => m.s), [e(2)]); let s = play(st, 0, 'diplomacy', { s: e(2) }); assert.strictEqual(s.x.sea.ship[e(2)], -1); assert.strictEqual(s.phase, 'main'); assert.deepStrictEqual([s.log.at(-1).k, s.log.at(-1).ship, s.log.at(-1).q], ['ck.unroad', 1, 1]); no(st, 0, { t: 'ck.play', card: 'diplomacy', s: e(1) }, /open end/);
  kn(st, 1, L[3]); assert.deepStrictEqual(list(st, 0, 'ck.play'), [], 'a knight closes the line');
  const my = blank(), R = walk(my, L[0], 1); town(my, 0, L[0]); ships(my, 0, L); roads(my, 0, R); card(my, 0, 'diplomacy'); my.x.sea.built = [e(2)];
  s = play(my, 0, 'diplomacy', { s: e(2) }); assert.strictEqual(s.phase, 'ck.roads'); assert.ok(list(s, 0, 'ck.roads').every(m => m.s !== undefined || m.e === -1), 'a ship for a ship'); assert.deepStrictEqual(s.x.sea.built, []); s = act(s, 0, { t: 'ck.roads', s: e(2) }); assert.strictEqual(s.phase, 'main');
  s = play(my, 0, 'diplomacy', { e: edge(my, R[0], R[1]) }); assert.ok(list(s, 0, 'ck.roads').every(m => m.e !== undefined), 'a road for a road');
});

test('Intrigue reaches a knight at your ships; Treason puts no knight on open water; Taxation moves the robber, never the pirate', () => {
  const st = blank(), L = sail(st, 3); town(st, 0, L[0]); ships(st, 0, L.slice(0, 3)); town(st, 1, L[3]); ships(st, 1, [L[3], L[2]]); kn(st, 1, L[2], 1, 0); card(st, 0, 'intrigue', 'treason', 'tax'); st.x.ck.attacks = 1;
  let s = play(st, 0, 'intrigue', { v: L[2] }); assert.ok(!T.knightAt(s, L[2])); assert.strictEqual(s.log.at(-1).to, -1);
  s = play(st, 0, 'treason', { to: 1 }); assert.strictEqual(s.phase, 'main', 'only water corners: nowhere to put it'); assert.strictEqual(T.knightsOf(s, 0).length, 0);
  assert.ok(list(st, 0, 'ck.play').filter(m => m.card === 'tax').every(m => E.isLand(st, m.h))); s = play(st, 0, 'tax', { h: tileAt(st, WOOD) }); assert.strictEqual(s.x.sea.pirate, st.x.sea.pirate);
});

test('longest route: ships and roads count together, a knight of somebody else cuts it, your own doesn\'t', () => {
  const st = blank(), L = sail(st, 3), R = walk(st, L[0], 3); town(st, 0, L[0]); ships(st, 0, L); roads(st, 0, R); E.updateLongest(st); assert.deepStrictEqual([st.longest.p, st.longest.len], [0, 6]);
  kn(st, 0, L[2]); E.updateLongest(st); assert.strictEqual(st.longest.len, 6); st.x.ck.kn[0].p = 1; E.updateLongest(st); assert.deepStrictEqual([st.longest.p, st.longest.len], [0, 5]); has(st, 0, { [WOOD]: 1, [SHEEP]: 1 }); assert.ok(!list(st, 0, 'sea.ship').some(m => E.geo(st).E[m.e].v.includes(L[2])), 'and no ship goes on past it');
});

test('5 and 6 players: in the extra build step ships are built, not moved; knights are built, not used', () => {
  const st = blank('desert', 5), L = sail(st, 2), R = walk(st, L[0], 2); town(st, 1, L[0]); ships(st, 1, L); roads(st, 1, R); kn(st, 1, R[1], 1, 1); has(st, 1, { 0: 2, 1: 2, 2: 3, 3: 2, 4: 2 }); card(st, 1, 'roads'); const s = act(st, 0, { t: 'end' }); assert.strictEqual(s.phase, 'build'); assert.deepStrictEqual(E.actors(s), [1]);
  const t = new Set(E.legal(s, 1).map(m => m.t)); for (const k of ['road', 'sea.ship', 'settle', 'ck.recruit', 'ck.promote', 'end']) assert.ok(t.has(k), k); for (const k of ['sea.move', 'ck.move', 'ck.chase', 'ck.play', 'bank']) assert.ok(!t.has(k), k);
});

test('Invention never touches a hidden tile, and a town on a new island still brings its points', () => {
  const st = blank('fog'); card(st, 0, 'invention'); const hid = Object.keys(st.x.sea.hid).map(Number); assert.ok(list(st, 0, 'ck.play').every(m => !hid.includes(m.h) && !hid.includes(m.h2)));
  const w = blank(), B = sail(w, 1, 2); town(w, 0, sail(w, 1)[0]); ships(w, 0, B); has(w, 0, { 0: 1, 1: 1, 2: 1, 3: 1 }); const s = act(w, 0, { t: 'settle', v: B[0] }); assert.strictEqual(E.vp(s, 0), 4);
});

if (!process.env.RULES_ONLY) for (const [name, how, plan] of [['random games on every map', 'random', [[3, 5], [4, 5], [5, 5], [6, 5]]], ['computer games on every map: they end, nothing refused, ships and knights and levels', 'computers', [[3, 5], [4, 5], [5, 5], [6, 5]]]]) test(name, () => {
  let isl = 0, seats = 0; // new islands over all tables together: five games are too few to judge (six players 0.20 here, 0.35 over 80 games)
  for (const [n, count] of plan) {
    const R = games(how, n, 0, count); isl += R.islandsPerSeat * n * count; seats += n * count;assert.strictEqual(R.refused, 0, JSON.stringify(R.last)); // (random play may run into the last turn allowed)
    if (how === 'computers') { assert.strictEqual(R.timeout, 0); assert.ok(R.turns.max < 90 * n, JSON.stringify(R.turns)); assert.ok(R.shipsPerSeat > 1.5 && R.levelsPerSeat > 3 && R.attacksLost < 0.6, JSON.stringify(R)); }
  }
  if (how === 'computers') { console.log('new islands a seat', (isl / seats).toFixed(2)); assert.ok(isl / seats > 0.25, String(isl / seats)); }
});
