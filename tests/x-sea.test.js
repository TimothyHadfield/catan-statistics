// Islands (js/x/sea.js, js/x/sea-ai.js). The numbers in the names are the edge cases of docs/expansions/sea-spec.md, section 6.
// Longer runs: SEA_GAMES=20 node --test tests/x-sea.test.js (computer games per map and player count; default 1),
// SEA_ONLY=shores (one map only), SEA_RANDOM=5 (random games), SEA_DEALS=1000 (mixed boards per map).
'use strict';
const { test } = require('node:test'), assert = require('node:assert');
const K = require('./x-base-kit.cjs'), { E, CG, copy } = K;
require('../js/x/sea.js'); require('../js/x/sea-ai.js');
const T = E.X.mods.sea.tools, { SEA, HIDDEN, GOLD, DESERT } = E.TILE, IDS = Object.keys(T.SC).filter(id => !process.env.SEA_ONLY || process.env.SEA_ONLY === id);
const X = st => st.x.sea, rules = (scenario, mixed) => ({ x: { sea: { scenario, mixed: !!mixed } } });
const deal = (id, n, seed, mixed, more) => K.start({ rules: Object.assign(rules(id, mixed), more), n: n || 4, seed: seed || 3 });
const ALL = [9, 9, 9, 9, 9], NONE = [0, 0, 0, 0, 0];

// a game past its setup with an empty board: seat 0 to move, everybody holds `hand`
function table(id, n, hand, more) {
  const st = deal(id, n, 3, false, more); st.phase = 'main'; st.step = st.order.length; st.turn = 0; st.lastV = -1;
  st.players.forEach((_, p) => cards(st, p, hand || NONE)); return st;
}
function cards(st, p, res) { const P = st.players[p]; P.res.forEach((c, r) => { st.bank[r] += c - res[r]; }); P.res = res.slice(); }
const town = (st, p, v, l) => { st.vOwner[v] = p; st.vLevel[v] = l || 1; }, ship = (st, p, ...es) => es.forEach(e => { X(st).ship[e] = p; });
const go = (st, p, a) => E.apply(copy(st), p, a), no = (st, p, a, why) => assert.throws(() => go(st, p, a), why);
const can = (st, p, a) => E.legal(st, p).some(m => Object.keys(a).every(k => m[k] === a[k]));
const g = st => E.geo(st), far = (st, e, v) => g(st).E[e].v.find(u => u !== v);
const side = (st, h) => g(st).hexVerts[h].map((_, i) => E.edgeOf(g(st), h, i));
const kinds = (st, e) => g(st).E[e].hexes.map(h => (E.isSea(st, h) ? 'sea' : 'land')).sort().join();
const edges = (st, f) => g(st).E.map((_, e) => e).filter(f), corners = (st, f) => g(st).V.map((_, v) => v).filter(f);
const landC = st => v => E.landCorner(st, v), coastC = st => v => E.landCorner(st, v) && g(st).V[v].edges.some(e => E.seaEdge(st, e));
// k ship edges in a row from corner v; no corner twice, none of the corners `skip` names
function line(st, v, k, skip, ok) {
  const run = (u, es, seen) => {
    if (es.length === k) return !ok || ok(v, es) ? es : null;
    for (const e of g(st).V[u].edges) {
      const w = far(st, e, u); if (seen.includes(w) || !E.seaEdge(st, e) || X(st).ship[e] >= 0 || st.vOwner[w] >= 0 || (skip && skip(w))) continue;
      const r = run(w, es.concat(e), seen.concat(w)); if (r) return r;
    }
    return null;
  };
  return run(v, [], [v]);
}
const tip = (st, v, es) => es.reduce((u, e) => far(st, e, u), v);
function startLine(st, k, skip, ok) { for (const v of corners(st, coastC(st))) { const es = line(st, v, k, skip, ok); if (es) return { v, es }; } throw new Error('no such line'); }
function roll(st, t) { for (let k = 1; ; k++) { const s = copy(st); s.phase = 'roll'; s.dseed = k; const o = E.apply(s, s.turn, { t: 'roll' }); if (o.dice[0] + o.dice[1] === t) return o; } }

test('1-3 where ships and roads may lie; one piece per edge', () => {
  const st = table('shores', 4, ALL), coast = edges(st, e => kinds(st, e) === 'land,sea')[0], v = g(st).E[coast].v[0]; town(st, 0, v);
  assert.ok(can(st, 0, { t: 'sea.ship', e: coast }) && can(st, 0, { t: 'road', e: coast }));
  let s = go(st, 0, { t: 'sea.ship', e: coast }); no(s, 0, { t: 'road', e: coast }); assert.deepStrictEqual(s.players[0].res, [8, 9, 8, 9, 9], 'wood and sheep');
  s = go(st, 0, { t: 'road', e: coast }); no(s, 0, { t: 'sea.ship', e: coast });
  const at = (kind, f) => { const q = table('shores', 4, ALL), e = edges(q, x => kinds(q, x) === kind && g(q).E[x].v.some(landC(q)) && (!f || f(q, x)))[0]; town(q, 0, g(q).E[e].v.find(landC(q))); return { q, e }; };
  let a = at('land,land'); assert.ok(can(a.q, 0, { t: 'road', e: a.e })); no(a.q, 0, { t: 'sea.ship', e: a.e });
  a = at('sea,sea'); assert.ok(can(a.q, 0, { t: 'sea.ship', e: a.e })); no(a.q, 0, { t: 'road', e: a.e });
  a = at('land'); assert.ok(can(a.q, 0, { t: 'sea.ship', e: a.e }) && can(a.q, 0, { t: 'road', e: a.e }), 'land at the frame is a coast');
  const q = table('shores', 4, ALL), rim = edges(q, e => kinds(q, e) === 'sea')[0]; ship(q, 0, g(q).V[g(q).E[rim].v[0]].edges.find(e => e !== rim)); assert.ok(can(q, 0, { t: 'sea.ship', e: rim }), 'sea at the frame');
  cards(st, 0, [0, 9, 9, 9, 9]); no(st, 0, { t: 'sea.ship', e: coast }); assert.ok(!can(st, 0, { t: 'sea.ship' }));
});

test('4-7 roads and ships join only at an own building; others cut the line; no towns next door', () => {
  const st = table('shores', 4, ALL), a = startLine(st, 3, w => E.landCorner(st, w)), b = a.v, road = g(st).V[b].edges.find(e => E.landEdge(st, e));
  let s = copy(st); s.eOwner[road] = 0; no(s, 0, { t: 'sea.ship', e: a.es[0] }); town(s, 0, b); assert.ok(can(s, 0, { t: 'sea.ship', e: a.es[0] }));
  s = copy(st); ship(s, 0, a.es[0]); no(s, 0, { t: 'road', e: road }); assert.ok(can(s, 0, { t: 'settle', v: b })); assert.strictEqual(go(s, 0, { t: 'settle', v: b }).vOwner[b], 0);
  s = copy(st); ship(s, 0, a.es[0]); const on = g(s).V[b].edges.find(e => e !== a.es[0] && E.seaEdge(s, e));
  if (on !== undefined) { assert.ok(can(s, 0, { t: 'sea.ship', e: on })); town(s, 1, b); no(s, 0, { t: 'sea.ship', e: on }); assert.ok(can(s, 0, { t: 'sea.ship', e: a.es[1] }), 'the other end stays open'); }
  const f = table('four', 3, ALL), cross = edges(f, e => kinds(f, e) === 'sea,sea' && g(f).E[e].v.every(landC(f)))[0]; assert.ok(cross !== undefined, 'a narrow channel');
  const [x, y] = g(f).E[cross].v; ship(f, 0, g(f).V[y].edges.find(e => e !== cross && E.seaEdge(f, e))); assert.ok(can(f, 0, { t: 'settle', v: y })); town(f, 1, x); no(f, 0, { t: 'settle', v: y });
});

test('8 no ship left: no building, but moving goes on', () => {
  const st = table('shores', 4, ALL), a = startLine(st, 15); town(st, 0, a.v); ship(st, 0, ...a.es);
  assert.strictEqual(E.left(st, 0, 'sea.ship'), 0); assert.ok(!can(st, 0, { t: 'sea.ship' })); assert.ok(can(st, 0, { t: 'sea.move' }));
  const free = edges(st, e => E.seaEdge(st, e) && X(st).ship[e] < 0 && g(st).E[e].v.includes(a.v))[0]; if (free !== undefined) no(st, 0, { t: 'sea.ship', e: free });
});

test('9-10 the free roads card: roads or ships, whatever is left; nothing to place = nothing happens', () => {
  const st = table('shores', 4), v = corners(st, coastC(st))[0]; town(st, 0, v); st.players[0].dev = ['R'];
  const spend = (s, k) => edges(s, e => E.landEdge(s, e) && !g(s).E[e].v.includes(v)).reverse().slice(0, k).forEach(e => { s.eOwner[e] = 0; }), types = s => new Set(E.legal(s, 0).map(m => m.t)), first = (s, t) => E.legal(s, 0).find(m => m.t === t);
  let s = copy(st); spend(s, 15); s = go(s, 0, { t: 'play', card: 'R' }); assert.strictEqual(s.phase, 'roads'); assert.ok(types(s).has('sea.ship') && !types(s).has('road'));
  s = go(s, 0, first(s, 'sea.ship')); assert.strictEqual(s.freeRoads, 1); s = go(s, 0, first(s, 'sea.ship')); assert.strictEqual(s.phase, 'main'); assert.strictEqual(T.shipsOf(s, 0).length, 2);
  s = copy(st); spend(s, 14); s = go(s, 0, { t: 'play', card: 'R' }); s = go(s, 0, first(s, 'road')); assert.ok(types(s).has('sea.ship') && !types(s).has('road')); s = go(s, 0, first(s, 'sea.ship')); assert.strictEqual(s.phase, 'main');
  s = copy(st); s.vOwner[v] = -1; s = go(s, 0, { t: 'play', card: 'R' }); assert.strictEqual(s.phase, 'main');
});

test('11-12 a ship built this turn stays, one move a turn', () => {
  const st = table('shores', 4, ALL), a = startLine(st, 3); town(st, 0, a.v);
  let s = go(st, 0, { t: 'sea.ship', e: a.es[0] }); assert.ok(!can(s, 0, { t: 'sea.move' })); no(s, 0, { t: 'sea.move', from: a.es[0], to: a.es[1] });
  for (let i = 0; i < 4; i++) { s = E.apply(s, s.turn, { t: 'end' }); s.phase = 'main'; } assert.strictEqual(s.turn, 0);
  const m = E.legal(s, 0).find(x => x.t === 'sea.move'); assert.ok(m); s = go(s, 0, m); assert.strictEqual(X(s).ship[m.from], -1); assert.strictEqual(X(s).ship[m.to], 0); no(s, 0, { t: 'sea.move', from: m.to, to: m.from }); assert.ok(!can(s, 0, { t: 'sea.move' }));
  s.players[0].dev = ['K']; s = go(s, 0, { t: 'play', card: 'K' }); s = go(s, 0, E.legal(s, 0)[0]); assert.strictEqual(s.phase, 'main'); assert.ok(!can(s, 0, { t: 'sea.move' }), 'a knight gives no second move');
  let b = table('shores', 5, ALL); const c = startLine(b, 2); town(b, 1, c.v); b = E.apply(b, 0, { t: 'end' }); assert.strictEqual(b.phase, 'build'); b = go(b, 1, { t: 'sea.ship', e: c.es[0] }); assert.ok(!can(b, 1, { t: 'sea.move' }));
  while (b.phase === 'build') b = E.apply(b, E.actors(b)[0], { t: 'end' }); assert.strictEqual(b.turn, 1); b.phase = 'main'; assert.ok(can(b, 1, { t: 'sea.move', from: c.es[0] }), 'built in the build step, moved in the next own turn');
});

test('13-15 open and closed lines', () => {
  const st = table('shores', 4, ALL), a = startLine(st, 4), [s1, s2, s3, s4] = a.es, end = tip(st, a.v, [s1, s2, s3]), mid = tip(st, a.v, [s1, s2]);
  town(st, 0, a.v); ship(st, 0, s1, s2, s3); assert.deepStrictEqual(T.movable(st, 0), [s3]); no(st, 0, { t: 'sea.move', from: s1, to: s4 });
  const foe = copy(st); town(foe, 1, end); assert.deepStrictEqual(T.movable(foe, 0), [s3], "an opponent's town at the end doesn't close it");
  const done = copy(st); town(done, 0, end); assert.deepStrictEqual(T.movable(done, 0), []);
  const cut = copy(done); town(cut, 1, mid); assert.deepStrictEqual(T.movable(cut, 0), [], "an opponent in the middle doesn't open it");
  const b = g(st).V[mid].edges.find(e => e !== s2 && e !== s3 && E.seaEdge(st, e)); if (b !== undefined) { const branch = copy(done); ship(branch, 0, b); assert.deepStrictEqual(T.movable(branch, 0), [b]); }
});

test('16-17 rings', () => {
  const st = table('four', 3, ALL), G = g(st), sorted = a => a.slice().sort((x, y) => x - y), all = v => G.V[v].edges.filter(e => E.seaEdge(st, e));
  const h = st.hexRes.findIndex((r, i) => r === SEA && G.hexVerts[i].some(v => all(v).some(e => !side(st, i).includes(e)))), ring = side(st, h), v = G.hexVerts[h].find(u => all(u).some(e => !ring.includes(e))), stem = all(v).find(e => !ring.includes(e)), home = far(st, stem, v);
  ship(st, 0, ...ring, stem); town(st, 0, home); assert.deepStrictEqual(T.movable(st, 0), sorted(ring), 'the ring opens anywhere, the stem not');
  const s = copy(st), k = ring.findIndex(e => !G.E[e].v.includes(v)); X(s).ship[ring[k]] = -1; assert.deepStrictEqual(T.movable(s, 0), sorted([ring[(k + 1) % 6], ring[(k + 5) % 6]]), 'open: the two ends');
  const one = copy(st); X(one).ship[stem] = -1; one.vOwner[home] = -1; town(one, 0, v); const was = T.movable(one, 0); assert.ok(was.length > 0, 'a ring with one town opens'); assert.ok(was.every(e => ring.includes(e)));
  town(one, 0, G.hexVerts[h][(G.hexVerts[h].indexOf(v) + 3) % 6]); assert.deepStrictEqual(T.movable(one, 0), [], 'a ring between two towns is closed');
});

test('18-19 the moved ship is lifted first; the pirate holds and blocks', () => {
  const st = table('shores', 4, ALL), a = startLine(st, 3, w => E.landCorner(st, w)); town(st, 0, a.v); ship(st, 0, a.es[0]); X(st).pirate = -1;
  no(st, 0, { t: 'sea.move', from: a.es[0], to: a.es[1] }); no(st, 0, { t: 'sea.move', from: a.es[0], to: a.es[0] }); assert.ok(!can(st, 0, { t: 'sea.move', to: a.es[1] }));
  const s = copy(st), h = g(st).E[a.es[1]].hexes.find(x => E.isSea(st, x)); ship(s, 0, a.es[1]); assert.ok(can(s, 0, { t: 'sea.move', from: a.es[1] }));
  X(s).pirate = h; assert.ok(!can(s, 0, { t: 'sea.move', from: a.es[1] })); X(st).pirate = h; no(st, 0, { t: 'sea.ship', e: a.es[1] }); assert.ok(E.legal(st, 0).every(m => m.t !== 'sea.ship' || !g(st).E[m.e].hexes.includes(h)));
});

test('20 moving and the longest route: only the final position counts', () => {
  const st = table('shores', 4, ALL), a = startLine(st, 6, null, (v, es) => [1, 4, 5].every(k => g(st).V[tip(st, v, es.slice(0, k))].edges.some(e => E.seaEdge(st, e) && !es.includes(e)))); X(st).pirate = -1; town(st, 0, a.v); ship(st, 0, ...a.es); E.updateLongest(st); assert.deepStrictEqual(st.longest, { p: 0, len: 6 });
  const from = a.es[5], end = tip(st, a.v, a.es.slice(0, 5)), alt = g(st).V[end].edges.find(e => X(st).ship[e] < 0 && E.seaEdge(st, e)), n = st.log.length;
  let s = go(st, 0, { t: 'sea.move', from, to: alt }); assert.deepStrictEqual(s.longest, { p: 0, len: 6 }); assert.ok(!s.log.slice(n).some(e => e.k === 'longest'), 'the card never left');
  const near = tip(st, a.v, a.es.slice(0, 1)), aside = { t: 'sea.move', from, to: g(st).V[near].edges.find(e => X(st).ship[e] < 0 && E.seaEdge(st, e)) };
  s = go(st, 0, aside); assert.strictEqual(s.roadLen[0], 5); assert.strictEqual(s.longest.p, 0, 'five still holds it');
  // seat 1 has six as well: whoever falls to five loses the card
  const two = copy(st), busy = w => two.vOwner[w] >= 0 || g(two).V[w].edges.some(f => X(two).ship[f] === 0); let c = null, cv = -1;
  for (const v of corners(two, coastC(two))) { if (busy(v)) continue; c = line(two, v, 6, busy); if (c) { cv = v; break; } }
  town(two, 1, cv); ship(two, 1, ...c); E.updateLongest(two); assert.strictEqual(two.longest.p, 0); s = go(two, 0, aside); assert.deepStrictEqual(s.longest, { p: 1, len: 6 });
  const tie = copy(two); X(tie).ship[from] = -1; X(tie).ship[c[5]] = -1; E.updateLongest(tie); assert.deepStrictEqual(tie.longest, { p: 0, len: 5 });
  s = go(tie, 0, { t: 'sea.move', from: a.es[4], to: g(tie).V[tip(tie, a.v, a.es.slice(0, 4))].edges.find(e => X(tie).ship[e] < 0 && E.seaEdge(tie, e)) }); assert.deepStrictEqual(s.longest, { p: 0, len: 5 }, 'not lost while the ship is in the air');
  const five = copy(st); X(five).ship[from] = -1; E.updateLongest(five); assert.strictEqual(five.longest.p, 0); s = go(five, 0, Object.assign({}, aside, { from: a.es[4] })); assert.strictEqual(s.roadLen[0], 4); assert.strictEqual(s.longest.p, -1);
});

test('21-23 the longest route over roads and ships', () => {
  const st = table('shores', 4), a = startLine(st, 6, w => E.landCorner(st, w)), v = a.v;
  const roads = (u, k, bad) => { const run = (x, es, seen) => { if (es.length === k) return es; for (const e of g(st).V[x].edges) { const w = far(st, e, x); if (seen.includes(w) || !E.landEdge(st, e) || bad.includes(e)) continue; const r = run(w, es.concat(e), seen.concat(w)); if (r) return r; } return null; }; return run(u, [], [u]); };
  roads(v, 3, a.es).forEach(e => { st.eOwner[e] = 0; }); ship(st, 0, ...a.es.slice(0, 3)); assert.strictEqual(E.longestRoad(st, 0), 3); town(st, 0, v); assert.strictEqual(E.longestRoad(st, 0), 6, 'joined by the town');
  const s = table('shores', 4); ship(s, 0, ...a.es); town(s, 0, v); assert.strictEqual(E.longestRoad(s, 0), 6); town(s, 1, tip(s, v, a.es.slice(0, 3))); assert.strictEqual(E.longestRoad(s, 0), 3, 'cut by an opponent');
  // two roads, town, two ships, town, one road = 5, and the card
  const q = table('shores', 4); let ok = null;
  for (const u of corners(q, coastC(q))) for (const e of g(q).V[u].edges) for (const f of g(q).V[far(q, e, u)].edges) {
    const w = far(q, f, far(q, e, u)); if (ok || f === e || !E.landCorner(q, w) || ![e, f].every(x => E.seaEdge(q, x))) continue;
    const r1 = roads(u, 2, [e, f]), r2 = roads(w, 1, [e, f].concat(r1 || [])); if (r1 && r2 && !r1.some(x => g(q).E[x].v.includes(w))) ok = { u, w, S: [e, f], R: r1.concat(r2) };
  }
  assert.ok(ok); town(q, 0, ok.u); town(q, 0, ok.w); ship(q, 0, ...ok.S); ok.R.forEach(e => { q.eOwner[e] = 0; }); E.updateLongest(q); assert.deepStrictEqual(q.longest, { p: 0, len: 5 });
});

test('24-29 a 7 or a knight: the robber or the pirate', () => {
  const st = table('shores', 4), h = st.hexRes.findIndex((r, i) => r === SEA && i !== X(st).pirate && side(st, i).every(e => g(st).E[e].hexes.length > 1) && g(st).hexVerts[i].some(landC(st))), es = side(st, h);
  cards(st, 0, [5, 4, 0, 0, 0]); cards(st, 1, [1, 0, 0, 0, 0]); cards(st, 2, [2, 0, 0, 0, 0]); ship(st, 1, es[0]); ship(st, 2, es[2], es[3]); ship(st, 0, es[5]);
  let s = roll(st, 7); assert.strictEqual(s.phase, 'discard', '28: discards first'); s = E.apply(s, 0, { t: 'discard', cards: [2, 2, 0, 0, 0] }); assert.strictEqual(s.phase, 'robber'); const rob = s.robber;
  assert.ok(can(s, 0, { t: 'robber' }) && can(s, 0, { t: 'sea.pirate' }));
  for (const from of [undefined, -1, 0, 3]) no(s, 0, { t: 'sea.pirate', h, from }); // 24: a victim among 1 and 2 must be named
  for (const x of [X(s).pirate, s.hexRes.findIndex(r => r >= 0), 999, -2]) no(s, 0, { t: 'sea.pirate', h: x, from: -1 });
  const o = go(s, 0, { t: 'sea.pirate', h, from: 2 }); assert.strictEqual(o.phase, 'main'); assert.strictEqual(o.robber, rob); assert.strictEqual(X(o).pirate, h); assert.deepStrictEqual(o.players.map(P => E.sum(P.res)), [6, 1, 1, 0], '25: one card, whatever the number of ships');
  const off = go(s, 0, { t: 'sea.pirate', h: -1, from: -1 }); assert.strictEqual(X(off).pirate, -1); off.phase = 'robber'; no(off, 0, { t: 'sea.pirate', h: -1, from: -1 });
  const none = copy(s); cards(none, 1, NONE); cards(none, 2, NONE); assert.strictEqual(X(go(none, 0, { t: 'sea.pirate', h, from: -1 })).pirate, h, '27: nothing to take');
  const shore = table('shores', 4); town(shore, 1, g(shore).hexVerts[h].find(landC(shore))); cards(shore, 1, [3, 0, 0, 0, 0]); shore.phase = 'robber'; assert.deepStrictEqual(T.pirateVictims(shore, 0, h), [], '26: towns are safe'); assert.strictEqual(X(go(shore, 0, { t: 'sea.pirate', h, from: -1 })).pirate, h);
  const kn = copy(st); kn.phase = 'roll'; kn.players[0].dev = ['K']; s = go(kn, 0, { t: 'play', card: 'K' }); assert.strictEqual(s.phase, 'robber'); s = go(s, 0, { t: 'sea.pirate', h, from: 1 }); assert.strictEqual(s.phase, 'roll', '29');
  const fr = copy(st); fr.rules.friendly = true; fr.phase = 'robber'; assert.ok(!T.pirateHexes(fr, 0).includes(h), 'friendly robber: nobody with 2 points or fewer'); assert.ok(T.pirateHexes(fr, 0).includes(-1));
});

test('30 the pirate leaves harbours, towns, roads and tiles alone', () => {
  const st = table('shores', 4, ALL), pt = st.ports.find(p => p.type !== 'any'), [a, b] = g(st).E[pt.e].v, wet = g(st).E[pt.e].hexes.find(h => E.isSea(st, h)); X(st).pirate = wet; town(st, 0, a);
  assert.strictEqual(E.rate(st, 0, E.RES.indexOf(pt.type)), 2); assert.ok(can(st, 0, { t: 'road', e: pt.e })); no(st, 0, { t: 'sea.ship', e: pt.e });
  const s = copy(st); s.vOwner[a] = -1; s.eOwner[pt.e] = 0; assert.ok(can(s, 0, { t: 'settle', v: b }));
  const h = g(st).V[a].hexes.find(x => st.hexNum[x]), p = copy(st); p.robber = -1; p.players.forEach((_, i) => cards(p, i, NONE)); assert.ok(roll(p, st.hexNum[h]).players[0].res[st.hexRes[h]] > 0);
});

test('31-36 gold: picks after the cards, everybody at once, an empty bank, save and reload', () => {
  const st = table('shores', 4), h = st.hexRes.indexOf(GOLD), num = st.hexNum[h], V = g(st).hexVerts[h]; st.robber = -1; town(st, 0, V[0]); town(st, 0, V[2], 2); town(st, 1, V[4]);
  const other = st.hexRes.findIndex((r, i) => r >= 0 && st.hexNum[i] === num); if (other >= 0) town(st, 0, g(st).hexVerts[other].find(v => st.vOwner[v] < 0 && g(st).V[v].hexes.filter(x => st.hexNum[x] === num).length === 1));
  let s = roll(st, num); assert.strictEqual(s.phase, 'sea.gold'); assert.deepStrictEqual(E.phaseData(s).left, { 0: 3, 1: 1 }); assert.deepStrictEqual(E.actors(s), [0, 1]); if (other >= 0) assert.strictEqual(s.players[0].res[st.hexRes[other]], 1, '35: normal cards first');
  const before = E.sum(s.players[0].res); no(s, 2, { t: 'sea.gold', r: 0 }); s = go(s, 0, { t: 'sea.gold', r: 4 }); s = go(s, 1, { t: 'sea.gold', r: 3 }); assert.deepStrictEqual(E.actors(s), [0]); no(s, 0, { t: 'end' }); no(s, 0, { t: 'sea.gold', r: 7 }); no(s, 0, { t: 'sea.gold' });
  s = JSON.parse(JSON.stringify(s)); s = go(s, 0, { t: 'sea.gold', r: 4 }); s = go(s, 0, { t: 'sea.gold', r: 0 }); assert.strictEqual(s.phase, 'main'); assert.strictEqual(E.sum(s.players[0].res), before + 3); assert.deepStrictEqual(X(s).goldN, [3, 1, 0, 0]);
  const poor = copy(st); poor.vOwner[g(st).hexVerts[h][4]] = -1; if (other >= 0) g(st).hexVerts[other].forEach(v => { if (!V.includes(v)) poor.vOwner[v] = -1; });
  poor.bank = [0, 0, 0, 0, 1]; s = roll(poor, num); no(s, 0, { t: 'sea.gold', r: 0 }); assert.deepStrictEqual(E.legal(s, 0).map(m => m.r), [4]); s = go(s, 0, { t: 'sea.gold', r: 4 }); assert.strictEqual(s.phase, 'main', '34: the bank is empty, the rest is lost'); assert.strictEqual(E.sum(s.players[0].res), 1);
  const held = copy(st); held.robber = h; assert.strictEqual(roll(held, num).phase, 'main', '31: the robber holds gold');
});

test('32, 42 what the others see: no stolen card, no hidden tile', () => {
  const st = table('fog', 4), h = T.pirateHexes(Object.assign(copy(st), { phase: 'robber' }), 0).find(x => x >= 0), e = side(st, h)[0]; ship(st, 1, e); cards(st, 1, [0, 0, 0, 0, 1]); st.phase = 'robber';
  const s = go(st, 0, { t: 'sea.pirate', h, from: 1 }), seen = p => CG.merge(E.view(s), copy(CG.game.privateView(s, p)), p).log.filter(x => x.k === 'robber').pop().r;
  assert.strictEqual(seen(0), 4); assert.strictEqual(seen(1), 4); assert.ok(!(seen(2) >= 0), 'seat 2 must not know');
  const v = E.view(st); assert.strictEqual(X(v).hid.length, 12); X(v).hid.forEach(x => { assert.ok(Number.isInteger(x)); assert.strictEqual(v.hexRes[x], HIDDEN); assert.ok(!v.hexNum[x]); });
  const o = copy(st), H = Object.keys(X(o).hid); H.forEach((k, i) => { X(o).hid[k] = X(st).hid[H[(i + 1) % H.length]]; }); assert.deepStrictEqual(E.view(o), v, 'other hidden tiles, same view');
  assert.ok(Array.isArray(X(E.view(Object.assign(copy(st), { phase: 'over' }))).hid[H[0]]), 'shown when the game is over');
});

// an edge whose far corner v touches exactly k hidden tiles, and whose near corner u touches none
function toHidden(st, k, ok) {
  const hid = v => g(st).V[v].hexes.filter(h => st.hexRes[h] === HIDDEN);
  for (const e of edges(st, x => ok(st, x))) for (const v of g(st).E[e].v) { const u = far(st, e, v); if (hid(v).length === k && !hid(u).length) return { e, v, u, H: hid(v) }; }
  return null;
}
const isShip = (st, e) => E.seaEdge(st, e);
test('37-39, 41, 44 a ship turns tiles over', () => {
  const st = table('fog', 4, [4, 4, 4, 4, 4]), a = toHidden(st, 2, isShip) || toHidden(st, 1, isShip), put = (s, L) => a.H.forEach((h, i) => { X(s).hid[h] = L[i]; }); town(st, 0, a.u); X(st).pirate = -1;
  put(st, [[4, 9], [3, 6]]); let s = go(st, 0, { t: 'sea.ship', e: a.e }); assert.deepStrictEqual(a.H.map(h => [s.hexRes[h], s.hexNum[h]]), [[4, 9], [3, 6]].slice(0, a.H.length)); assert.strictEqual(s.players[0].res[4], 5); assert.strictEqual(s.players[0].res[3], a.H.length > 1 ? 5 : 4); assert.ok(!(a.H[0] in X(s).hid)); assert.strictEqual(s.phase, 'main');
  s.phase = 'robber'; assert.ok(can(s, 0, { t: 'robber', h: a.H[0] })); const r = copy(st); r.phase = 'robber'; for (const t of ['robber', 'sea.pirate']) { assert.ok(!can(r, 0, { t, h: a.H[0] })); no(r, 0, { t, h: a.H[0], from: -1 }); }
  put(st, [[SEA, 0], [SEA, 0]]); s = go(st, 0, { t: 'sea.ship', e: a.e }); assert.strictEqual(s.hexRes[a.H[0]], SEA); assert.strictEqual(E.sum(s.players[0].res), 18, 'nothing for sea'); assert.ok(E.legal(s, 0).some(m => m.t === 'sea.ship' && m.e !== a.e && g(s).E[m.e].v.includes(a.v)), 'and on from there'); s.phase = 'robber'; assert.ok(can(s, 0, { t: 'sea.pirate', h: a.H[0] }));
  put(st, [[GOLD, 5], [SEA, 0]]); s = go(st, 0, { t: 'sea.ship', e: a.e }); assert.strictEqual(s.phase, 'sea.gold'); assert.strictEqual(E.phaseData(s).why, 'found'); no(s, 0, { t: 'end' }); s = go(s, 0, { t: 'sea.gold', r: 1 }); assert.strictEqual(s.phase, 'main'); assert.strictEqual(s.players[0].res[1], 5);
  put(st, [[4, 9], [SEA, 0]]); st.players[3].res[4] += st.bank[4]; st.bank[4] = 0; s = go(st, 0, { t: 'sea.ship', e: a.e }); assert.strictEqual(s.players[0].res[4], 4, '39: the bank is out'); assert.strictEqual(s.hexRes[a.H[0]], 4);
});
test('38 two tiles at one corner: both turn over, one card each', () => {
  const st = table('fog', 4, [4, 4, 4, 4, 4]); X(st).pirate = -1; let a = null; // walk a line of ships on until such a corner comes
  for (const e of edges(st, x => g(st).E[x].hexes.some(h => E.isSea(st, h)))) for (const v of g(st).E[e].v) { const H = g(st).V[v].hexes.filter(h => st.hexRes[h] === HIDDEN); if (!a && H.length === 2 && E.seaEdge(st, e)) a = { e, v, H, u: far(st, e, v) }; }
  assert.ok(a, 'such a corner exists'); const back = g(st).V[a.u].edges.find(e => e !== a.e && E.seaEdge(st, e)); ship(st, 0, back); X(st).hid[a.H[0]] = [4, 9]; X(st).hid[a.H[1]] = [3, 6]; const s = go(st, 0, { t: 'sea.ship', e: a.e });
  assert.deepStrictEqual(a.H.map(h => s.hexRes[h]), [4, 3]); assert.ok(s.players[0].res[4] >= 5 && s.players[0].res[3] >= 5);
});
test('40-41 a road turns tiles over too, and the free piece of the setup pays at once', () => {
  let r = null; const base = table('fog', 4, [4, 4, 4, 4, 4]);
  for (const h of Object.keys(X(base).hid)) { const st = copy(base); delete X(st).hid[h]; E.setTile(st, +h, 1, 5); const a = toHidden(st, 1, (s, e) => E.landEdge(s, e)); if (a) { r = { st, a }; break; } }
  assert.ok(r, 'found land beside a hidden tile'); town(r.st, 0, r.a.u); X(r.st).hid[r.a.H[0]] = [2, 4]; let s = go(r.st, 0, { t: 'road', e: r.a.e }); assert.strictEqual(s.hexRes[r.a.H[0]], 2); assert.strictEqual(s.players[0].res[2], 5);
  const f = deal('fog', 4), ok = new Set(E.setupSpots(f)), b = toHidden(f, 1, (st, e) => isShip(st, e) && g(st).E[e].v.some(v => ok.has(v)));
  if (b && ok.has(b.u)) { X(f).hid[b.H[0]] = [4, 5]; s = go(f, 0, { t: 'settle', v: b.u }); s = go(s, 0, { t: 'sea.ship', e: b.e }); assert.strictEqual(s.players[0].res[4], 1); assert.strictEqual(s.phase, 'setup'); assert.deepStrictEqual(E.actors(s), [1]); }
});
test('a moved ship and a free ship find tiles too; gold is picked before the second free piece', () => {
  const st = table('fog', 4, [4, 4, 4, 4, 4]), a = toHidden(st, 1, isShip) || toHidden(st, 2, isShip), back = g(st).V[a.u].edges.find(e => e !== a.e && E.seaEdge(st, e)); X(st).pirate = -1; town(st, 0, a.u); ship(st, 0, back); a.H.forEach(h => { X(st).hid[h] = [SEA, 0]; }); X(st).hid[a.H[0]] = [0, 5];
  const s = go(st, 0, { t: 'sea.move', from: back, to: a.e }); assert.strictEqual(s.players[0].res[0], 5);
  X(st).hid[a.H[0]] = [GOLD, 5]; st.players[0].dev = ['R']; let q = go(st, 0, { t: 'play', card: 'R' }); q = go(q, 0, { t: 'sea.ship', e: a.e }); assert.strictEqual(q.phase, 'sea.gold'); q = go(q, 0, { t: 'sea.gold', r: 0 }); assert.strictEqual(q.phase, 'roads'); assert.strictEqual(q.freeRoads, 1);
});

// a corner of region r where a town may stand, with a ship of p beside it
function land(st, p, r) { const v = corners(st, x => T.regionAt(st, x) === r && E.farEnough(st, x) && g(st).V[x].edges.some(e => E.seaEdge(st, e) && X(st).ship[e] < 0 && st.eOwner[e] < 0))[0]; assert.ok(v !== undefined, 'a landing place in region ' + r); ship(st, p, g(st).V[v].edges.find(e => E.seaEdge(st, e) && X(st).ship[e] < 0 && st.eOwner[e] < 0)); return v; }
test('45-46, 50 the first town on a small island', () => {
  const st = table('shores', 4, [4, 4, 4, 4, 4]); X(st).home = [[1], [1], [1], [1]]; const v = land(st, 0, 2); let s = go(st, 0, { t: 'settle', v }); assert.strictEqual(E.publicVP(s, 0), 3); assert.deepStrictEqual(E.pointRows(s, 0), [['Islands', 2]]); assert.ok(s.log.some(e => e.k === 'sea.island'));
  const w = copy(s), again = corners(w, x => T.regionAt(w, x) === 2 && E.farEnough(w, x)); if (again.length) { const u = land(w, 0, 2), z = go(w, 0, { t: 'settle', v: u }); assert.strictEqual(E.publicVP(z, 0), 4, 'a second town there: only its own point'); }
  cards(s, 0, [2, 2, 2, 3, 4]); s = go(s, 0, { t: 'city', v }); assert.strictEqual(E.publicVP(s, 0), 4, 'the bonus stays');
  const o = table('shores', 4, [4, 4, 4, 4, 4]); X(o).got[1] = [2]; assert.strictEqual(E.publicVP(go(o, 0, { t: 'settle', v: land(o, 0, 2) }), 0), 3, 'who comes second gets it too');
  st.players[0].vpCards = 11; assert.strictEqual(go(st, 0, { t: 'settle', v }).winner, 0, '50: 14 at once'); st.players[0].vpCards = 10; assert.strictEqual(go(st, 0, { t: 'settle', v }).phase, 'main');
});
test('47-49 four islands, the strip over the desert, the paired islands of the big map', () => {
  let st = deal('four', 4); const plan = { 0: [1, 2], 1: [3, 3], 2: [1, 2], 3: [4, 4] }, seen = [0, 0, 0, 0];
  while (st.phase === 'setup') { const p = E.actors(st)[0]; st = E.apply(st, p, st.sub === 'settle' ? { t: 'settle', v: E.setupSpots(st).find(v => T.regionAt(st, v) === plan[p][seen[p]]) } : E.legal(st, p)[0]); if (st.sub === 'road') seen[p]++; }
  assert.deepStrictEqual(X(st).home.map(a => a.slice().sort()), [[1, 2], [3], [1, 2], [4]]);
  const pay = (p, r) => { const s = copy(st); s.phase = 'main'; s.turn = p; cards(s, p, [2, 2, 2, 2, 2]); const v = land(s, p, r), b = E.publicVP(s, p), z = go(s, p, { t: 'settle', v }); return E.publicVP(z, p) - b - (z.longest.p === p ? 2 : 0); };
  assert.deepStrictEqual([pay(0, 1), pay(0, 3), pay(0, 4), pay(1, 1)], [1, 3, 3, 3]);
  st = table('desert', 4, [4, 4, 4, 4, 4]); const rim = r => corners(st, v => T.regionAt(st, v) === r && g(st).V[v].hexes.some(h => st.hexRes[h] === DESERT)), by = (s, v) => { const c = copy(s); c.eOwner[g(c).V[v].edges.find(e => E.landEdge(c, e))] = 0; return go(c, 0, { t: 'settle', v }); };
  assert.ok(rim(2).length > 0); assert.strictEqual(E.publicVP(by(st, rim(2)[0]), 0), 3, '48: over the desert by road'); assert.strictEqual(E.publicVP(by(st, rim(1)[0]), 0), 1);
  for (const n of [3, 4, 5]) { // each piece of land between sea and desert is one region of its own
    const s = deal('desert', n), dry = h => E.isLand(s, h) && s.hexRes[h] !== DESERT, seen = new Set(), ids = [];
    s.hexRes.forEach((_, h) => { if (!dry(h) || seen.has(h)) return; const F = [h]; seen.add(h); for (const x of F) for (const y of g(s).hexAdj[x]) if (dry(y) && !seen.has(y)) { seen.add(y); F.push(y); } const R = new Set(F.map(x => X(s).region[x])); assert.strictEqual(R.size, 1); ids.push([...R][0]); });
    assert.strictEqual(new Set(ids).size, ids.length); assert.ok(ids.includes(1) && !ids.includes(0));
  }
  assert.deepStrictEqual([...new Set(X(deal('shores', 5)).region)].sort(), [0, 1, 2, 3, 4, 5]);
  for (const id of ['shores', 'four', 'desert', 'world']) for (const n of T.seatsFor(id)) { const s = deal(id, n); corners(s, v => { const R = new Set(g(s).V[v].hexes.map(h => X(s).region[h]).filter(r => r > 0)); if (R.size > 1) assert.ok(id === 'desert', `${id}${n}: corner ${v} on two islands`); return false; }); }
  st = table('shores', 5, [4, 4, 4, 4, 4]); X(st).pirate = -1; const G = g(st), count = {}; X(st).region.forEach((r, h) => { if (r > 1) (count[r] = count[r] || []).push(h); }); // 49: two tiles that don't touch count as one island
  const pair = Object.keys(count).find(r => count[r].some(h => count[r].every(j => j === h || !G.hexAdj[h].includes(j)) && count[r].length > 1)); assert.ok(pair, 'a pair of tiles'); let s = st;
  for (const h of [count[pair][0], count[pair][count[pair].length - 1]]) { const v = G.hexVerts[h].find(u => E.farEnough(s, u) && G.V[u].edges.some(e => E.seaEdge(s, e))); s = copy(s); ship(s, 0, G.V[v].edges.find(e => E.seaEdge(s, e))); s = go(s, 0, { t: 'settle', v }); } assert.strictEqual(E.publicVP(s, 0), 4);
});
test('51-53 the start: allowed corners, start cards, a ship instead of the road', () => {
  for (const [id, more] of [['shores', false], ['desert', false], ['four', true]]) { const st = deal(id, 4), S = new Set(E.setupSpots(st).map(v => T.regionAt(st, v))); assert.strictEqual([...S].some(r => r > 1), more, id); if (!more) no(st, 0, { t: 'settle', v: corners(st, v => T.regionAt(st, v) === 2)[0] }); }
  let st = deal('shores', 4), s = go(st, 0, { t: 'settle', v: E.setupSpots(st).find(v => !coastC(st)(v)) }); assert.ok(E.legal(s, 0).every(m => m.t === 'road'));
  const v = E.setupSpots(st).find(x => coastC(st)(x) && !g(st).V[x].hexes.includes(X(st).pirate)); s = go(st, 0, { t: 'settle', v }); assert.ok(can(s, 0, { t: 'sea.ship' }) && can(s, 0, { t: 'road' }) && !can(s, 0, { t: 'sea.move' }));
  no(s, 0, { t: 'sea.ship', e: edges(s, e => E.seaEdge(s, e) && !g(s).E[e].v.includes(v))[0] }); const m = E.legal(s, 0).find(x => x.t === 'sea.ship'); s = go(s, 0, m); assert.strictEqual(X(s).ship[m.e], 0); assert.deepStrictEqual(E.actors(s), [1]); no(st, 0, { t: 'sea.ship', e: 0 });
  const two = go(st, 0, { t: 'settle', v }), away = corners(two, x => coastC(two)(x) && E.farEnough(two, x) && !g(two).V[x].edges.some(e => g(two).E[e].v.some(u => g(two).V[u].adj.includes(v))))[0]; two.vOwner[away] = 0; two.vLevel[away] = 1; no(two, 0, { t: 'sea.ship', e: g(two).V[away].edges.find(e => E.seaEdge(two, e) && !T.shipWhy(two, 0, e)) }, /new town/);
  const wet = g(st).V[v].hexes.find(h => E.isSea(st, h)), by = copy(st); X(by).pirate = wet; s = go(by, 0, { t: 'settle', v }); assert.ok(E.legal(s, 0).every(x => x.t !== 'sea.ship' || !g(s).E[x.e].hexes.includes(wet)), '52: the pirate bars ships in the setup too');
  st = deal('four', 4); while (st.step < 7) st = E.apply(st, E.actors(st)[0], E.legal(st, E.actors(st)[0])[0]); const p = E.actors(st)[0], u = E.setupSpots(st).find(x => g(st).V[x].hexes.filter(h => st.hexRes[h] >= 0).length === 1), had = E.sum(st.players[p].res); s = go(st, p, { t: 'settle', v: u }); assert.strictEqual(E.sum(s.players[p].res), had + 1, '51: one card per land tile');
  const gh = g(st).V[u].hexes.find(h => st.hexRes[h] >= 0); st.hexRes[gh] = GOLD; s = go(st, p, { t: 'settle', v: u }); assert.strictEqual(s.phase, 'sea.gold', 'a last start town on gold picks'); assert.deepStrictEqual(E.phaseData(s), { left: { [p]: 1 }, why: 'start' }); s = go(s, p, { t: 'sea.gold', r: 0 }); assert.strictEqual(s.phase, 'setup'); assert.strictEqual(s.sub, 'road');
});

const isRed = n => n === 6 || n === 8, tally = a => a.slice().sort((x, y) => x - y).join();
const reds = (st, what) => st.hexNum.forEach((n, h) => { if (isRed(n)) assert.ok(!g(st).hexAdj[h].some(j => isRed(st.hexNum[j])), what + ': two red numbers touch'); });
test('the maps: sizes, harbours, goals', () => {
  const size = { 37: [96, 132], 44: [112, 155], 51: [128, 178], 58: [144, 201], 65: [160, 224] };
  for (const id of IDS) for (const n of T.seatsFor(id)) {
    const st = deal(id, n), G = g(st); assert.deepStrictEqual([G.V.length, G.E.length], size[G.HEXES.length], id + n); assert.strictEqual(st.rules.vp, { shores: 14, four: 13, fog: 12, desert: 14, world: 12, tribe: 13, cloth: 14, wonders: 10, pirates: 10 }[id]);
    const used = new Set(); for (const p of st.ports) { assert.ok(E.landEdge(st, p.e) && E.seaEdge(st, p.e), id + n + ': harbour off the coast'); G.E[p.e].v.forEach(v => { assert.ok(!used.has(v), 'two harbours on one corner'); used.add(v); }); }
    if (id !== 'fog') reds(st, id + n);
  }
  assert.throws(() => deal('nope', 4)); assert.throws(() => K.start({ rules: { x: { sea: { scenario: 'shores' }, ep: {} } }, n: 4 }));
});
test('54 mixed boards keep the printed counts and the wishes of each map', () => {
  const runs = +process.env.SEA_DEALS || 40;
  for (const id of IDS) for (const n of T.seatsFor(id).filter(k => k !== 6)) { if (T.SC[id].noMix) { assert.ok(!deal(id, n, 3, true).rules.x.sea.mixed); continue; } const plain = deal(id, n);
    for (let i = 1; i <= runs; i++) {
      const st = deal(id, n, i, true), what = `${id}${n} seed ${i}`; st.hexNum.forEach((x, h) => { if (x) assert.ok(st.hexRes[h] >= 0 || st.hexRes[h] === GOLD, what + ': a number on no land'); });
      if (id !== 'fog') reds(st, what); if (st.robber >= 0) assert.ok(E.isLand(st, st.robber), what);
      if (id === 'world') { assert.strictEqual(st.hexRes.filter(r => r !== SEA).length, plain.hexRes.filter(r => r !== SEA).length, what); assert.strictEqual(st.ports.length, plain.ports.length, what); continue; }
      assert.strictEqual(tally(st.hexNum), tally(plain.hexNum), what); assert.strictEqual(tally(st.hexRes), tally(plain.hexRes), what); assert.deepStrictEqual(st.hexRes.map(r => r === SEA || r === HIDDEN), plain.hexRes.map(r => r === SEA || r === HIDDEN), what); assert.strictEqual(tally(st.ports.map(p => (p.type === 'any' ? 9 : E.RES.indexOf(p.type)))), tally(plain.ports.map(p => (p.type === 'any' ? 9 : E.RES.indexOf(p.type)))), what);
      if (id === 'fog') assert.deepStrictEqual([0, 1].map(k => tally(Object.values(X(st).hid).map(t => t[k]))), [0, 1].map(k => tally(Object.values(X(plain).hid).map(t => t[k]))), what);
      if (id === 'desert') st.hexRes.forEach((r, h) => assert.ok(!(r === GOLD && isRed(st.hexNum[h])), what));
    } }
});
test('55 the board shown before Start is the board of the game; the same seed gives the same game', () => {
  for (const id of IDS) for (const mixed of [false, true]) { const pic = st => [st.hexRes, st.hexNum, st.ports, X(st).region, X(st).hid || 0], [a, b] = [1, 2].map(seed => deal(id, 4, seed, mixed, { layout: { seed: 77 } })); assert.deepStrictEqual(pic(a), pic(b), id); assert.deepStrictEqual(deal(id, 4, 5, mixed), deal(id, 4, 5, mixed)); }
});

// what must hold after every move of every game
function check(st) {
  const id = st.rules.x.sea.scenario, S = X(st).ship;
  st.players.forEach((_, p) => {
    for (const k of ['road', 'settle', 'city', 'sea.ship']) assert.ok(E.left(st, p, k) >= 0, 'more pieces than there are: ' + k); assert.strictEqual(E.left(st, p, 'sea.ship') + S.filter(o => o === p).length, 15);
    const l = v => st.vOwner.reduce((a, o, i) => a + (o === p && st.vLevel[i] === v ? 1 : 0), 0); const Z = X(st), more = (Z.tribe ? Z.tribe.vp[p] : 0) + (Z.cloth ? Math.floor(Z.cloth.have[p] / 2) : 0);
    assert.strictEqual(E.publicVP(st, p), l(1) + 2 * l(2) + (st.longest.p === p ? 2 : 0) + (st.army.p === p ? 2 : 0) + Z.each * Z.got[p].length + more);
    assert.strictEqual(new Set(X(st).got[p]).size, X(st).got[p].length); assert.ok(!X(st).got[p].some(r => X(st).home[p].includes(r)));
  });
  S.forEach((o, e) => { if (o >= 0) assert.ok(st.eOwner[e] < 0 && E.seaEdge(st, e), 'a ship on a road or on land'); }); st.eOwner.forEach((o, e) => { if (o >= 0) assert.ok(E.landEdge(st, e), 'a road at sea'); });
  st.vOwner.forEach((o, v) => { if (o >= 0) { assert.ok(E.landCorner(st, v)); assert.ok(g(st).V[v].adj.every(u => st.vOwner[u] < 0), 'two buildings next door'); } });
  if (X(st).pirate >= 0) assert.ok(E.isSea(st, X(st).pirate)); if (st.robber >= 0) assert.ok(E.isLand(st, st.robber));
  if (X(st).hid) { const H = Object.keys(X(st).hid).map(Number).sort((a, b) => a - b); assert.deepStrictEqual(st.hexRes.map((r, h) => (r === HIDDEN ? h : -1)).filter(h => h >= 0), H); if (st.phase !== 'over') { const v = E.view(st); assert.ok(X(v).hid.every(Number.isInteger)); H.forEach(h => { assert.strictEqual(v.hexRes[h], HIDDEN); assert.ok(!v.hexNum[h]); }); } }
  const Z = X(st), n = st.players.length, sum = E.sum;
  if (Z.tribe) { // nothing that lay on the board disappears, no card is shown
    const Q = Z.tribe; assert.strictEqual(Object.keys(Q.pts).length + sum(Q.vp), 8); assert.strictEqual(Object.keys(Q.ports).length + sum(Q.held.map(h => h.length)) + st.ports.length, 6); const used = new Set(); st.ports.forEach(q => g(st).E[q.e].v.forEach(v => { assert.ok(!used.has(v)); used.add(v); }));
    if (st.phase !== 'over') assert.ok(X(E.view(st)).tribe.cards.every(Number.isInteger)); st.vOwner.forEach((o, v) => { if (o >= 0) assert.strictEqual(T.regionAt(st, v), 1); }); assert.ok(st.hexNum[st.robber] > 0 || st.turns < 2 || st.hexRes[st.robber] === DESERT);
  }
  if (Z.cloth) { const C = Z.cloth; assert.strictEqual(sum(C.have) + sum(C.v.map(V => V.left)) + C.pool, 50); C.v.forEach(V => assert.ok(V.left >= 0)); assert.ok(C.pool >= 0); assert.strictEqual(st.longest.p, -1); st.vOwner.forEach((o, v) => { if (o >= 0) assert.ok(g(st).V[v].hexes.some(h => Z.region[h] === 1)); }); }
  if (Z.wonder) { const W = Z.wonder, own = W.of.filter(Boolean); assert.strictEqual(new Set(own).size, own.length); W.lvl.forEach((l, p) => assert.ok(l >= 0 && l <= 4 && (l === 0 || W.of[p]))); assert.strictEqual(Z.pirate, -1); }
  if (Z.fleet) { const F = Z.fleet; assert.strictEqual(st.robber, -1); assert.strictEqual(st.army.p, -1); assert.strictEqual(st.longest.p, -1); for (let p = 0; p < n; p++) { assert.ok(F.war[p] <= F.line[p].length && F.lairs[p] >= 0); F.line[p].forEach(e => assert.strictEqual(Z.ship[e], p)); assert.strictEqual(st.vOwner[F.fort[p]], F.lairs[p] ? -1 : p); T.lineOf(st, p).forEach((v, i, L) => assert.ok(v !== undefined && L.indexOf(v) === i)); } }
}
test('random whole games on every map, saved and reloaded in the middle', () => {
  const seen = {}, runs = +process.env.SEA_RANDOM || 1, BUILD = ['settle', 'city', 'sea.ship', 'road'];
  for (const id of IDS) for (const n of T.seatsFor(id)) for (let i = 0; i < runs; i++) {
    const r = K.playRandom({ rules: Object.assign(rules(id, i % 2), { maxTurns: id === 'wonders' ? 300 : 90, friendly: n === 4 }), n, seed: 100 * i + n, check, pick: (L, st, p, rng) => { const W = L.find(m => m.t === 'sea.wonder' || m.t === 'sea.claim'); if (W) return W; if (id === 'wonders' && st.phase === 'main' && st.x.sea.wonder.of[p] && rng() < 0.9) return L.find(m => m.t === 'end') || null; /* saves for the next level */ if (id === 'tribe' && st.phase === 'main') { const S = L.filter(m => m.t === 'sea.ship'), hit = S.find(m => st.x.sea.tribe.ports[m.e]); if (hit) return hit; if (S.length && rng() < 0.8) return S[Math.floor(rng() * S.length)]; } const B = L.filter(m => BUILD.includes(m.t)); return st.phase === 'main' && B.length && rng() < 0.6 ? B[Math.floor(rng() * B.length)] : null; } });
    for (const k in r.types) seen[k] = (seen[k] || 0) + r.types[k];
  }
  if (IDS.length > 1) for (const k of Object.keys(E.X.mods.sea.moves).concat(Object.keys(E.X.mods.sea.phases))) assert.ok(seen['sea.' + k] > 0 || seen[k] > 0, k + ' never played: ' + JSON.stringify(seen));
});
test('computers finish games on every map with legal moves of their own, by sail', () => {
  const runs = +process.env.SEA_GAMES || 1, from = +process.env.SEA_FROM || 0;
  for (const id of IDS) { let isle = 0, all = 0; const turns = [], wins = {}, lvl = {}, types = {};
    for (const n of T.seatsFor(id)) for (let i = from; i < from + runs; i++) {
      const levels = Array.from({ length: n }, (_, k) => (i % 3 === 2 ? 'hard' : ['hard', 'medium', 'easy'][(k + i) % 3])), r = K.playComputers({ rules: Object.assign(rules(id, i % 2 && !T.SC[id].noMix), { first: i % n }), n, seed: 1000 + 50 * n + i, levels, check });
      assert.strictEqual(r.refused, 0, `${id} ${n} seed ${i}: ${JSON.stringify(r.lastRefused)}`); assert.ok(r.st.turns < r.st.rules.maxTurns, `${id} ${n} seed ${i}: no winner`); all++; if (X(r.st).got[r.st.winner].length) isle++;
      turns.push(r.st.turns / n); const k = n + ':' + r.st.winner; wins[k] = (wins[k] || 0) + 1; if (i % 3 !== 2) { const w = levels[r.st.winner]; lvl[w] = (lvl[w] || 0) + 1; } for (const t in r.types) types[t] = (types[t] || 0) + r.types[t];
    }
    assert.ok(types['sea.ship'] > 0, id + ': nobody sailed'); if (id === 'shores') assert.ok(isle >= 0.6 * all, `only ${isle} of ${all} winners reached an island`);
    turns.sort((a, b) => a - b); if (runs > 1) console.log(`${id}: ${all} games, rounds ${turns[0].toFixed(1)} / ${turns[turns.length >> 1].toFixed(1)} / ${turns[turns.length - 1].toFixed(1)}, island winners ${isle}, mixed tables won by ${JSON.stringify(lvl)}, seats ${JSON.stringify(wins)}`);
  }
});
test('the computer counts the island bonus and the value of finding land', () => {
  const st = table('shores', 4, [2, 2, 2, 2, 2]), v = land(st, 0, 2), P = () => E.X.ais.sea.plansOf(E.X.ais.sea.look(st, 0)).find(x => x.kind === 'settle' && x.v === v), a = P(); X(st).got[0] = [2]; const b = P();
  assert.strictEqual(a.pts, 3); assert.strictEqual(b.pts, 1); assert.ok(a.gain > b.gain + 1.5);
  // Hard settles the island at once, on a table where everybody has its first towns (it judges the whole table, so a board without towns means nothing to it)
  let q = K.start({ rules: rules('shores'), n: 4, seed: 1, levels: Array(4).fill('hard') }); const r = K.mulberry(1); while (q.phase === 'setup' || q.phase === 'sea.gold') { const p = E.actors(q)[0]; q = E.apply(q, p, CG.game.bot({ state: q }, p, r)); }
  q.phase = 'main'; q.turn = 0; q.players.forEach((_, p) => cards(q, p, p ? [1, 0, 1, 1, 0] : [1, 1, 1, 1, 0])); const w = land(q, 0, 2); assert.deepStrictEqual(CG.game.bot({ state: q }, 0, K.mulberry(1)), { t: 'settle', v: w });
});
test('the computer reads nothing its seat could not know', () => {
  for (const id of IDS) for (const level of ['hard', 'medium', 'easy']) {
    let st = K.start({ rules: rules(id), n: 4, seed: 21, levels: Array(4).fill(level) }); const r = K.mulberry(5);
    for (let k = 0; k < 260 && st.phase !== 'over'; k++) {
      const p = E.actors(st)[0], seed = Math.floor(r() * 1e9), o = copy(st);
      if (X(o).hid) { const H = Object.keys(X(o).hid), V = H.map(h => X(o).hid[h]).reverse(); H.forEach((h, i) => { X(o).hid[h] = V[i]; }); }
      o.deck.reverse(); o.players.forEach((P, i) => { if (i === p) return; const c = E.sum(P.res); P.res = [0, 0, 0, 0, 0]; for (let j = 0; j < c; j++) P.res[(j + i) % 5]++; }); if (X(o).tribe) { const C = X(o).tribe.cards, H = Object.keys(C); H.forEach(e => { C[e] = C[e] === 'K' ? 'V' : 'K'; }); }
      const m = CG.game.bot({ state: st }, p, K.mulberry(seed)); if (['setup', 'main', 'build', 'roads', 'robber', 'roll'].includes(st.phase) || st.phase.startsWith('sea.')) assert.deepStrictEqual(CG.game.bot({ state: o }, p, K.mulberry(seed)), m, `${id} ${level} in ${st.phase}`);
      st = E.apply(st, p, m);
    }
  }
});

// ------------------------------------------------------------ the later maps (spec 3.8)
const FOUR = [4, 4, 4, 4, 4];
const beside = (st, e, x) => g(st).E[e].v.flatMap(v => g(st).V[v].edges).find(f => f !== e && (!x || x(f)) && E.seaEdge(st, f)); // a ship edge next to e
test('lost tribe: point tokens, cards and harbours', { skip: !IDS.includes('tribe') }, () => {
  let st = table('tribe', 4, FOUR), Z = X(st).tribe; X(st).pirate = -1; assert.strictEqual(Object.keys(Z.pts).length, 8); assert.strictEqual(Object.keys(Z.cards).length, 4); assert.strictEqual(st.deck.length, 21); assert.strictEqual(st.ports.length, 0); assert.deepStrictEqual(Object.values(Z.ports).sort(), ['any', 'brick', 'ore', 'sheep', 'wheat', 'wood']);
  for (const e of [...Object.keys(Z.pts), ...Object.keys(Z.cards), ...Object.keys(Z.ports)]) assert.ok(E.landEdge(st, +e) && E.seaEdge(st, +e), 'on a coast');
  const pt = +Object.keys(Z.pts)[0]; let q = copy(st); ship(q, 0, beside(q, pt)); let s = go(q, 0, { t: 'sea.ship', e: pt }); assert.deepStrictEqual(E.pointRows(s, 0), [['Tribe', 1]]); assert.strictEqual(E.publicVP(s, 0), 1); assert.ok(!X(s).tribe.pts[pt]);
  const cd = +Object.keys(Z.cards)[0]; q = copy(st); X(q).tribe.cards[cd] = 'V'; ship(q, 0, beside(q, cd)); s = go(q, 0, { t: 'sea.ship', e: cd }); assert.strictEqual(s.players[0].dev.length, 1); assert.strictEqual(s.players[0].vpCards, 1); assert.ok(!JSON.stringify(s.log.slice(-2)).includes('"V"')); assert.ok(X(E.view(q)).tribe.cards.every(Number.isInteger));
  X(q).tribe.cards[cd] = 'K'; s = go(q, 0, { t: 'sea.ship', e: cd }); assert.ok(!can(s, 0, { t: 'play', card: 'K' }), 'as if bought this turn');
  const hb = +Object.keys(Z.ports)[0], type = Z.ports[hb]; q = copy(st); ship(q, 0, beside(q, hb)); s = go(q, 0, { t: 'sea.ship', e: hb }); assert.strictEqual(s.phase, 'main', 'no town on the coast yet'); assert.deepStrictEqual(X(s).tribe.held[0], [type]);
  const coast = v => landC(st)(v) && T.regionAt(st, v) === 1 && g(st).V[v].edges.filter(e => E.landEdge(st, e) && E.seaEdge(st, e)).length > 1, v = corners(st, coast)[0]; // placed as soon as there is a place
  s.eOwner[g(s).V[v].edges.find(e => E.landEdge(s, e) && X(s).ship[e] < 0)] = 0; s = go(s, 0, { t: 'settle', v }); assert.strictEqual(s.phase, 'sea.port'); assert.ok(E.legal(s, 0).every(m => g(s).E[m.e].v.includes(v) && m.type === type)); s = go(s, 0, E.legal(s, 0)[0]); assert.strictEqual(s.phase, 'main'); assert.strictEqual(E.rate(s, 0, type === 'any' ? 0 : E.RES.indexOf(type)), type === 'any' ? 3 : 2);
  assert.ok(!T.portSpots(s, 0).length, 'no second harbour at the same town'); const far0 = corners(st, x => T.regionAt(st, x) > 1)[0]; q = copy(st); ship(q, 0, g(q).V[far0].edges.find(e => E.seaEdge(q, e))); no(q, 0, { t: 'settle', v: far0 }); q.phase = 'robber'; assert.ok(E.legal(q, 0).filter(m => m.t === 'robber').every(m => q.hexNum[m.h] > 0)); assert.ok(can(q, 0, { t: 'robber' }));
  const calm = [[2, 5], [3, 6], [4, 5]]; for (let i = 1; i <= 40; i++) { const m = deal('tribe', 4, i, true); calm.forEach(([r, c]) => assert.ok(![5, 6, 8, 9].includes(m.hexNum[{ 2: 13, 3: 21, 4: 30 }[r] + c]), 'calm tile')); }
});
test('cloth trade: villages, points, the pirate, the end', { skip: !IDS.includes('cloth') }, () => {
  let st = table('cloth', 4, FOUR); const C = X(st).cloth; assert.deepStrictEqual(C.v.map(V => V.n), [11, 8, 10, 9, 4, 5, 6, 3]); assert.strictEqual(new Set(C.v.map(V => V.at)).size, 8);
  assert.deepStrictEqual(deal('cloth', 3).order, [0, 1, 2, 2, 1, 0, 0, 1, 2]); C.v.forEach(V => assert.ok(!E.setupSpots(st).includes(V.at)));
  // seat 0 links village 0 with a line of ships
  const V0 = C.v[0].at, back = (s, v, home) => { const seen = { [v]: null }, q = [v]; for (const x of q) { if (home(x)) { const out = []; for (let y = x; seen[y] !== null; y = far(s, seen[y], y)) out.push(seen[y]); return { home: x, es: out }; } for (const e of g(s).V[x].edges) { const u = far(s, e, x); if (!(u in seen) && E.seaEdge(s, e) && X(s).ship[e] < 0) { seen[u] = e; q.push(u); } } } return null; };
  const free = v => T.regionAt(st, v) === 1 && E.farEnough(st, v), L = back(st, V0, free); X(st).pirate = -1; town(st, 0, L.home); ship(st, 0, ...L.es.slice(0, -1)); assert.ok(!E.legal(Object.assign(copy(st), { phase: 'robber' }), 0).some(m => m.t === 'sea.pirate'), 'no village, no pirate');
  let s = go(st, 0, { t: 'sea.ship', e: L.es[L.es.length - 1] }); assert.deepStrictEqual(X(s).cloth.link[0], [0]); assert.strictEqual(X(s).cloth.have[0], 1); assert.strictEqual(X(s).cloth.v[0].left, 4); X(s).built = []; C.v.forEach(V => { const y = table('cloth', 4, FOUR); ship(y, 0, g(y).V[V.at].edges.find(e => E.seaEdge(y, e))); no(y, 0, { t: 'settle', v: V.at }); }); assert.deepStrictEqual(T.movable(s, 0).filter(e => L.es.includes(e)), [], 'the line to a village is closed'); assert.strictEqual(E.longestRoad(s, 0), 0);
  s = roll(Object.assign(copy(s), { robber: -1 }), 11); assert.strictEqual(X(s).cloth.have[0], 2); assert.strictEqual(X(s).cloth.v[0].left, 3); assert.deepStrictEqual(E.pointRows(s, 0), [['Cloth', 1]]);
  const short = copy(s); X(short).cloth.link[2] = [0]; X(short).cloth.v[0].left = 1; const t = roll(short, 11); assert.deepStrictEqual(X(t).cloth.have, [3, 0, 1, 0]); assert.strictEqual(X(t).cloth.pool, 9, 'the supply fills in'); assert.strictEqual(X(roll(t, 11)).cloth.have[0], 3, 'an empty village gives nothing');
  const rob = copy(s); rob.phase = 'robber'; X(rob).cloth.have[1] = 2; const h = T.pirateHexes(rob, 0).find(x => x >= 0 && side(rob, x).every(e => X(rob).ship[e] < 0)); ship(rob, 1, side(rob, h)[0]); assert.ok(can(rob, 0, { t: 'sea.pirate', h, from: 1, cloth: 1 }) && can(rob, 0, { t: 'sea.pirate', h, from: 1 })); const r = go(rob, 0, { t: 'sea.pirate', h, from: 1, cloth: 1 }); assert.deepStrictEqual(X(r).cloth.have, [3, 1, 0, 0]); assert.deepStrictEqual(r.players.map(P => E.sum(P.res)), rob.players.map(P => E.sum(P.res)));
  const end = copy(s); X(end).cloth.v.slice(1, 6).forEach(V => { V.left = 0; }); X(end).cloth.have = [2, 2, 5, 4]; assert.strictEqual(go(end, 0, { t: 'end' }).winner, 2, 'one town and one point against two'); X(end).cloth.v[1].left = 1; assert.strictEqual(go(end, 0, { t: 'end' }).phase, 'roll', 'four empty villages are not enough');
});
test('great works: claims, levels, the two ways to win', { skip: !IDS.includes('wonders') }, () => {
  const st = table('wonders', 4, FOUR), W = X(st).wonder, A = deal('wonders', 4); assert.strictEqual(W.bad.length, 11); assert.ok(W.bad.every(v => E.landCorner(st, v) && !E.setupSpots(A).includes(v))); assert.ok(!can(st, 0, { t: 'sea.claim' })); assert.ok(!E.legal(Object.assign(copy(st), { phase: 'robber' }), 0).some(m => m.t === 'sea.pirate'));
  const q = copy(st), wall = W.wall[0], bridge = W.bridge[0]; town(q, 0, wall); assert.deepStrictEqual(T.claims(q, 0), ['wall']); no(q, 0, { t: 'sea.claim', w: 'castle' }); no(q, 0, { t: 'sea.wonder' }); let s = go(q, 0, { t: 'sea.claim', w: 'wall' }); town(s, 0, bridge); assert.deepStrictEqual(T.claims(s, 0), [], 'only one each'); s.turn = 1; town(s, 1, W.wall[1]); assert.ok(!T.claims(s, 1).includes('wall'), 'taken'); s.turn = 0;
  cards(s, 0, [9, 12, 0, 9, 0]); for (let l = 1; l <= 4; l++) { assert.strictEqual(s.phase, 'main'); s = go(s, 0, { t: 'sea.wonder' }); assert.strictEqual(X(s).wonder.lvl[0], l); } assert.strictEqual(s.winner, 0, 'the fourth level wins'); assert.deepStrictEqual(s.players[0].res, [5, 0, 0, 5, 0]);
  const land0 = corners(st, v => T.regionAt(st, v) === 1), c = copy(st); town(c, 0, land0[0], 2); town(c, 0, land0[8], 2); assert.deepStrictEqual(T.claims(c, 0), ['theater']); c.players[0].vpCards = 2; assert.deepStrictEqual(T.claims(c, 0), ['castle', 'theater']);
  const m = copy(st), pt = st.ports[0]; town(m, 0, g(m).E[pt.e].v[0], 2); m.roadLen[0] = 4; assert.deepStrictEqual(T.claims(m, 0), []); m.roadLen[0] = 5; assert.deepStrictEqual(T.claims(m, 0), ['monument']);
  const ten = copy(c); ten.players[0].vpCards = 6; X(ten).wonder.of = ['theater', 'wall', null, null]; X(ten).wonder.lvl = [1, 1, 0, 0]; cards(ten, 0, [4, 4, 9, 4, 4]); s = go(ten, 0, { t: 'buy' }); assert.notStrictEqual(s.phase, 'over', 'ten points, but not the highest work'); assert.strictEqual(go(ten, 0, { t: 'sea.wonder' }).winner, 0);
});
test('pirate islands: the start, the line west, the fleet, the attack', { skip: !IDS.includes('pirates') }, () => {
  for (const n of [3, 4]) { const st = deal('pirates', n), F = X(st).fleet; assert.strictEqual(st.deck.filter(c => c === 'sea.war').length, n === 3 ? 14 : 19); assert.strictEqual(st.deck.length, n === 3 ? 20 : 25); assert.ok(!st.deck.includes('V') && !st.deck.includes('K')); F.town.forEach((v, p) => { assert.strictEqual(st.vOwner[v], p); assert.ok(g(st).E[F.line[p][0]].v.includes(v), 'the first ship lies at the first town'); assert.strictEqual(T.regionAt(st, v), 1); assert.ok(T.ahead(st, p).left < 99); }); assert.ok(F.ring.every(h => E.isSea(st, h))); F.ring.forEach((h, i) => assert.ok(g(st).hexAdj[h].includes(F.ring[(i + 1) % 14]), 'the ring is a ring')); assert.strictEqual(st.robber, -1); }
  const st = table('pirates', 4, FOUR), F = X(st).fleet; st.players[0].res = [4, 4, 4, 4, 4]; const a = T.ahead(st, 0), out = edges(st, e => E.seaEdge(st, e) && !T.SC.pirates.coast(st, e));
  // straight on by a shortest way: exactly `left` ships; the landing spot lies on the way and takes a town
  let s = copy(st), k = 0, landed = false; while (T.ahead(s, 0).edges.length) { const A = T.ahead(s, 0); cards(s, 0, FOUR); for (const e of out) if (!A.edges.includes(e)) assert.ok(T.shipWhy(s, 0, e), 'only the line goes west'); if (T.lineOf(s, 0).includes(F.land[0]) && !landed) { landed = true; assert.ok(can(s, 0, { t: 'settle', v: F.land[0] })); s = go(s, 0, { t: 'settle', v: F.land[0] }); } else { assert.ok(!E.legal(s, 0).some(m => m.t === 'settle' && T.regionAt(s, m.v) !== 1)); s = go(s, 0, { t: 'sea.ship', e: A.edges[0] }); k++; } }
  assert.ok(landed); assert.strictEqual(k, a.left); assert.strictEqual(T.ahead(s, 0).tip, F.fort[0]); X(s).built = []; no(s, 0, { t: 'sea.move', from: X(s).fleet.line[0][k], to: a.edges[0] }, /line to the fortress/);
  const side0 = copy(st); ship(side0, 0, g(st).V[F.land[0]].edges.find(e => E.seaEdge(st, e))); no(side0, 0, { t: 'settle', v: F.land[0] });
  // the attack at the end of the turn: more warships than the die, as many, fewer
  const size = k + 1, seen = {}; for (let seed = 1; seed < 60; seed++) { const q = copy(s); X(q).fleet.war[0] = 3; q.dseed = seed; const z = go(q, 0, { t: 'end' }), l = z.log.filter(e => e.k === 'sea.attack')[0], G = X(z).fleet; seen[Math.sign(3 - l.d)] = 1; assert.deepStrictEqual([G.lairs[0], G.line[0].length], l.d < 3 ? [2, size] : [3, size - (l.d === 3 ? 1 : 2)]); assert.strictEqual(X(z).ship.filter(o => o === 0).length, G.line[0].length); } assert.strictEqual(Object.keys(seen).length, 3);
  const q = copy(s); X(q).fleet.war[0] = 7; X(q).fleet.lairs[0] = 1; q.players[0].vpCards = 8; const z = go(q, 0, { t: 'end' }); assert.strictEqual(z.vOwner[F.fort[0]], 0); assert.strictEqual(z.winner, 0, 'fortress and ten points'); assert.strictEqual(E.left(z, 0, 'settle'), E.left(q, 0, 'settle'), 'the fortress is not one of the five towns'); X(q).fleet.lairs[0] = 3; q.players[0].vpCards = 12; assert.strictEqual(go(q, 0, { t: 'end' }).phase, 'roll', 'points alone do not win');
  // the warship card
  const c = copy(st); c.players[0].dev = ['sea.war', 'sea.war']; const c1 = go(c, 0, { t: 'play', card: 'sea.war' }); assert.strictEqual(X(c1).fleet.war[0], 1); assert.strictEqual(c1.players[0].knights, 0); c1.devUsed = false; assert.ok(!can(c1, 0, { t: 'play' }), 'no ship left to arm');
  // the fleet: the lower die moves it, and it attacks whoever has a building there
  const f = copy(st); f.phase = 'roll'; for (let d = 1; d < 40; d++) { const y = copy(f); y.dseed = d; const r = E.apply(y, 0, { t: 'roll' }), G = X(r).fleet, low = Math.min(...r.dice); assert.strictEqual(G.at, low % 14); const by = [...new Set(g(r).hexVerts[G.ring[G.at]].map(v => r.vOwner[v]).filter(o => o >= 0))]; assert.strictEqual(r.log.filter(e => e.k === 'sea.raid').length, by.length); }
  const h = F.ring[1], raid = (war, city) => { const y = copy(f); y.vOwner = y.vOwner.map(() => -1); const v = g(y).hexVerts[h].find(landC(y)) || g(y).hexVerts[h][0]; town(y, 2, v, city ? 2 : 1); X(y).fleet.war[2] = war; for (let d = 1; ; d++) { const w = copy(y); w.dseed = d; const r = E.apply(w, 0, { t: 'roll' }); if (Math.min(...r.dice) === 1 && r.dice[0] + r.dice[1] !== 7) return r; } };
  assert.strictEqual(E.sum(raid(0).players[2].res), 19); assert.strictEqual(E.sum(raid(0, true).players[2].res), 18); assert.strictEqual(E.sum(raid(1).players[2].res), 20); const won = raid(2); assert.strictEqual(won.phase, 'sea.gold'); assert.deepStrictEqual(E.actors(won), [2]);
  // a 7: no robber, but a card from anyone
  const t = table('pirates', 4, [1, 1, 0, 0, 0]); t.vOwner = t.vOwner.map(() => -1); s = roll(t, 7); assert.strictEqual(s.phase, 'sea.take'); no(s, 0, { t: 'sea.take', from: 0 }); s = go(s, 0, { t: 'sea.take', from: 3 }); assert.deepStrictEqual(s.players.map(P => E.sum(P.res)), [3, 2, 2, 1]); assert.strictEqual(s.phase, 'main');
  // somebody builds a town at the tip of a line: it goes on from further back
  const b = copy(st), tip = T.ahead(b, 0).tip; town(b, 1, tip); const B = T.ahead(b, 0); assert.ok(B.edges.length && B.keep === 0); s = go(b, 0, { t: 'sea.ship', e: B.edges[0] }); assert.deepStrictEqual(X(s).fleet.line[0], [B.edges[0]]);
});
