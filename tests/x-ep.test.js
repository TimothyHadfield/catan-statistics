// Explorers: rules, edge cases (numbers = section 7 of docs/expansions/ep-spec.md), whole games by random moves and by
// the computers. EP_GAMES=5 node --test tests/x-ep.test.js plays five times as many computer games.
'use strict';
const { test } = require('node:test'), assert = require('node:assert');
const K = require('./x-base-kit.cjs'), R = require('../js/x/ep.js'); require('../js/x/ep-ai.js');
const { E, CG, copy } = K, { SEA, HIDDEN } = E.TILE, { FIELD, SHOAL, VILLAGE, GUILD } = R;
const X = st => st.x.ep, none = [0, 0, 0, 0, 0], lots = [9, 9, 9, 9, 9];

// ------------------------------------------------------------ building situations
function game(sc, n, more) { // a game past its setup, seat 0 to roll
  let st = K.start({ rules: Object.assign({ x: { ep: { scenario: sc } } }, more), n: n || 4, seed: 11 });
  while (st.phase === 'ep.setup') { const p = E.actors(st)[0]; st = E.apply(st, p, E.legal(st, p)[0]); }
  st.turn = 0; return st;
}
const hand = (st, p, h) => { st.players[p].res.forEach((c, r) => { st.bank[r] += c - h[r]; }); st.players[p].res = h.slice(); return st; };
const main = (sc, n, more) => { const st = game(sc, n, more); st.phase = 'main'; st.players.forEach((_, p) => hand(st, p, none)); return st; };
const sailing = (sc, n, more) => { const st = main(sc, n, more); X(st).ships.length = 0; X(st).settlers = X(st).settlers.map(() => 2); return E.apply(st, 0, { t: 'ep.sail' }); };
const act = (st, a, p) => E.apply(copy(st), p || 0, Object.assign({}, a, { t: a.t.includes('.') ? a.t : 'ep.' + a.t }));
const no = (st, a, why, p) => assert.throws(() => act(st, a, p), why || Error, JSON.stringify(a));
function tile(st, h, c, more) { // turn tile h over by hand
  const D = X(st); if (D.region[h] >= 0 && D.secret.tiles[h]) { delete D.secret.tiles[h]; D.left[D.region[h]]--; }
  E.setTile(st, h, c, (more && more.pay) || 0);
  if (c === FIELD) D.lairs[h] = Object.assign({ crew: st.players.map(() => 0), taken: false }, more && more.lair);
  if (c === SHOAL) D.shoal[h] = Object.assign({ num: 4, fish: false }, more && more.shoal);
  if (c === VILLAGE) D.village[h] = Object.assign({ kind: 'wind', num: 0, crew: st.players.map(() => false) }, more && more.village);
  return st;
}
function open(st) { X(st).region.forEach((w, h) => { if (w >= 0) tile(st, h, SEA); }); return st; } // the whole map known, all sea
function ship(st, p, e, hold) { const s = { id: X(st).nextShip++, p, e, hold: hold || [], used: 0, boost: false, toll: false, tried: false, done: false }; X(st).ships.push(s); (hold || []).forEach(c => { if (c === 'settler') X(st).settlers[p]--; if (c === 'crew') X(st).crews[p]--; if (c === 'fish') X(st).fishLeft--; }); return s.id; }
const S = (st, id) => X(st).ships.find(s => s.id === id);
const water = st => E.geo(st).E.map((_, e) => e).filter(e => E.seaEdge(st, e));
const next = (st, e) => R.tab(st).next[e].filter(f => E.seaEdge(st, f));
const until = (make, ok) => { for (let k = 1; k < 3000; k++) { const s = make(k); if (ok(s)) return s; } throw new Error('never happened'); };
const rollTo = (st, t) => until(k => { const s = copy(st); s.phase = 'roll'; s.dseed = k; return E.apply(s, s.turn, { t: 'roll' }); }, s => s.dice[0] + s.dice[1] === t);
const seeded = (st, a, ok) => until(k => { const s = copy(st); s.seed = k * 7919; return act(s, a); }, ok);
const last = (st, k) => st.log.slice().reverse().find(e => e.k === k);
const clearTowns = st => { st.vOwner.fill(-1); st.vLevel.fill(0); st.eOwner.fill(-1); return st; };
const build = (st, p, v, l) => { st.vOwner[v] = p; st.vLevel[v] = l || 1; return v; };
const vert = (st, f) => { const v = E.geo(st).V.findIndex((V, i) => f(V, i)); assert.ok(v >= 0, 'no such corner'); return v; };
const field = st => X(st).region.findIndex((w, h) => w === 0 && E.geo(st).hexAdj[h].length === 6); // a tile inside the west region
const far = (st, h) => { const g = E.geo(st); return st.hexRes.findIndex((r, i) => (r === SEA) && i !== h && !g.hexAdj[i].some(j => X(st).home.includes(j)) && g.hexAdj[i].length === 6 && !g.hexVerts[i].some(v => g.hexVerts[h].includes(v))); };

// ------------------------------------------------------------ what must hold after every move
function check(st) {
  const D = X(st), T = E.geo(st);
  st.players.forEach((P, p) => {
    if (P.kind === 'none') { assert.ok(E.sum(P.res) === 0 && D.gold[p] === 0 && !D.ships.some(s => s.p === p), 'the neutral seat has something'); return; }
    const mine = D.ships.filter(s => s.p === p), docks = R.portsOf(st, p).map(v => R.dockAt(st, v)), all = [].concat(...mine.map(s => s.hold), ...docks), n = c => all.filter(x => x === c).length;
    assert.ok(Number.isInteger(D.gold[p]) && D.gold[p] >= 0, 'gold ' + D.gold[p]); assert.ok(mine.length <= 3 && E.settlesLeft(st, p) >= 0 && E.citiesLeft(st, p) >= 0 && E.roadsLeft(st, p) >= 0, 'piece limits');
    assert.strictEqual(D.settlers[p] + n('settler'), 2, 'settlers');
    if (D.missions) assert.strictEqual(D.crews[p] + n('crew') + E.sum(Object.values(D.lairs).map(l => l.crew[p])) + Object.values(D.village).filter(t => t.crew[p]).length, 9, 'crews');
    assert.ok(mine.every(s => R.fits(s.hold) && E.seaEdge(st, s.e) && T.E[s.e]) && docks.every(R.fits), 'cargo or place');
    let pts = st.vOwner.filter((o, v) => o === p && st.vLevel[v] === 1).length + 2 * st.vOwner.filter((o, v) => o === p && st.vLevel[v] === 2).length;
    for (const k of Object.keys(D.track)) { const t = D.track[k], top = Math.max(...t.pos), first = Math.min(...t.pos.map((c, i) => (c === top ? t.at[i] : 1e9))); pts += R.TRACK[k][t.pos[p]] + (top > 0 && t.pos[p] === top && t.at[p] === first ? 1 : 0); }
    assert.strictEqual(E.vp(st, p), pts, 'points');
    if (st.phase === 'over' && st.turns < 900 && st.winner === p) assert.ok(pts >= st.rules.vp);
  });
  for (const v of Object.keys(D.dock)) assert.ok(st.vLevel[v] === 2 && st.vOwner[v] >= 0, 'cargo without a port town');
  if (D.track.fish) assert.strictEqual(D.fishLeft + Object.values(D.shoal).filter(f => f.fish).length + [].concat(...D.ships.map(s => s.hold), ...Object.values(D.dock)).filter(c => c === 'fish').length, st.rules.big ? 8 : 6, 'catches');
  const at = {}; D.ships.forEach(s => { at[s.e] = (at[s.e] || 0) + 1; }); assert.ok(Object.keys(at).every(e => at[e] <= 2 || (['ep.move', 'ep.pirate', 'over'].includes(st.phase) && S(st, D.cur) && S(st, D.cur).e === +e)), 'three ships on an edge in ' + st.phase);
  assert.deepStrictEqual(D.left, [0, 1].map(w => st.hexRes.filter((r, h) => r === HIDDEN && D.region[h] === w).length)); assert.strictEqual(Object.keys(D.secret.tiles).length, D.left[0] + D.left[1]);
  if (D.pirate.h >= 0) assert.ok([SEA, SHOAL].includes(st.hexRes[D.pirate.h]) && !(D.shoal[D.pirate.h] || {}).fish);
}
// what everybody sees must not change when only the secrets do
function blind(st) {
  const s = copy(st), H = X(s).secret, k = Object.keys(H.tiles); if (s.phase === 'over') return;
  const v = k.map(h => H.tiles[h]).reverse(); k.forEach((h, i) => { H.tiles[h] = v[i]; }); H.nums = H.nums.map(a => a.slice().reverse()); H.lairs = [];
  assert.strictEqual(JSON.stringify(E.view(s)), JSON.stringify(E.view(st)), 'the view leaks'); assert.ok(!JSON.stringify(E.view(st)).includes('secret'));
}

// ------------------------------------------------------------ boards and start
test('every board: tiles, regions, numbers, harbour corners, and all of it can be reached', () => {
  const rows = { s1: [59, 8, 15, 148, 206], s2: [68, 11, 15, 169, 236, 17], s3: [68, 11, 15, 169, 236, 17], s4: [76, 13, 15, 186, 261, 15], s5: [76, 16, 15, 186, 261, 15] };
  const big = { s2: [85, 14, 22, 207, 291, 15], s3: [85, 16, 22, 207, 291, 15], s4: [85, 16, 22, 207, 291, 15], s5: [102, 20, 22, 245, 346, 15] };
  for (const [T, n] of [[rows, 4], [big, 6]]) for (const sc of Object.keys(T)) {
    const st = K.start({ rules: { x: { ep: { scenario: sc } } }, n, seed: 3 }), g = E.geo(st), D = X(st), r = T[sc];
    assert.deepStrictEqual([g.HEXES.length, D.left[0], D.home.length, g.V.length, g.E.length], r.slice(0, 5), sc + n); assert.strictEqual(D.left[1], D.left[0]); if (r[5]) assert.strictEqual(D.spots.length, r[5]);
    assert.strictEqual(st.rules.vp, R.SCEN[sc].goal); assert.strictEqual(st.bank[0] + E.sum(st.players.map(P => P.res[0])), n > 4 ? 24 : 19);
    D.home.forEach(h => { assert.ok(!g.hexAdj[h].some(j => st.hexNum[j] === st.hexNum[h])); if ([6, 8].includes(st.hexNum[h])) assert.ok(!g.hexAdj[h].some(j => [6, 8].includes(st.hexNum[j]))); });
    g.V.forEach(V => assert.ok(V.hexes.reduce((a, h) => a + E.pips(st.hexNum[h]), 0) <= 12)); g.hexAdj.forEach((a, h) => assert.ok(D.region[h] < 0 || !a.some(j => D.region[j] === 1 - D.region[h]), 'regions touch'));
    const w = water(st), seen = new Set([w.find(e => !R.unknown(st, e).length)]); for (const e of seen) if (!R.unknown(st, e).length) next(st, e).forEach(f => seen.add(f)); assert.ok([0, 1].every(z => [...seen].some(e => R.unknown(st, e).some(h => D.region[h] === z))));
    // hidden kinds and numbers
    const count = c => Object.values(D.secret.tiles).filter(t => (c === 'land' ? t.c >= 0 : t.c === c)).length; assert.strictEqual(count('land'), n > 4 ? 18 : 12); assert.strictEqual(E.sum(D.secret.nums.map(a => a.length)), count('land'));
    assert.strictEqual(count(VILLAGE), sc === 's4' || sc === 's5' ? 6 : 0); assert.ok(D.secret.lairs.length >= count(FIELD));
  }
  const s3 = Object.entries(X(K.start({ rules: { x: { ep: { scenario: 's3' } } }, n: 4, seed: 5 })).secret.tiles).map(e => e[1]).filter(t => t.c === SHOAL).map(t => t.num).sort(); assert.strictEqual(s3.length, 5); assert.deepStrictEqual(s3.slice(2), [4, 5, 6]);
});
const EDGES = { 2: [138, 149], 3: [149, 138, 140], 4: [138, 149, 140, 147] }; // where the first ships lie
test('First Crossing starts as written, unused seats leave neutral towns', () => {
  for (const n of [2, 3, 4]) {
    const st = K.start({ rules: { x: { ep: { scenario: 's1' } } }, n, seed: 2 }), D = X(st), g = E.geo(st); check(st);
    assert.strictEqual(st.phase, 'roll'); assert.strictEqual(st.rules.vp, 8); assert.strictEqual(st.n, n < 4 ? n + 1 : 4); assert.strictEqual(D.ships.length, n);
    for (let p = 0; p < n; p++) { assert.strictEqual(E.vp(st, p), 3); assert.strictEqual(E.sum(st.players[p].res), 3); const s = D.ships.find(q => q.p === p); assert.deepStrictEqual(s.hold, ['settler']); assert.ok(g.E[s.e].v.some(v => st.vOwner[v] === p && st.vLevel[v] === 2)); }
    const turned = K.start({ rules: { x: { ep: { scenario: 's1' } }, first: 1 }, n, seed: 2 }); // the start and its gold go by turn order, not by seat
    D.ships.forEach((s, i) => { assert.strictEqual(X(turned).ships[i].e, s.e); assert.strictEqual(X(turned).ships[i].p, (s.p + 1) % n); assert.strictEqual(X(turned).gold[(s.p + 1) % n], D.gold[s.p]); });
    assert.deepStrictEqual(D.gold.slice(0, n), { 2: [5, 2], 3: [0, 6, 7], 4: [1, 2, 5, 7] }[n]); assert.deepStrictEqual(D.ships.map(s => s.e), EDGES[n]);
    assert.strictEqual(st.vOwner.filter(o => o >= 0).length, 8); assert.strictEqual(st.eOwner.filter(o => o >= 0).length, 4); assert.ok(st.vOwner.every((o, v) => o < 0 || g.V[v].adj.every(u => st.vOwner[u] < 0)));
  }
});
test('setup: port towns, towns back again, roads and ships in turn; cards only for the town (51: neutral pieces for two)', () => {
  let st = K.start({ rules: { x: { ep: { scenario: 's2' } }, first: 2 }, n: 4, seed: 9 }); const d = E.phaseData(st);
  assert.deepStrictEqual(d.steps, [[2, 'port'], [3, 'port'], [0, 'port'], [1, 'port'], [1, 'town'], [0, 'town'], [3, 'town'], [2, 'town'], [2, 'road'], [2, 'ship'], [3, 'road'], [3, 'ship'], [0, 'road'], [0, 'ship'], [1, 'road'], [1, 'ship']]);
  assert.throws(() => E.apply(copy(st), 2, { t: 'ep.setup', v: 0 })); while (st.phase === 'ep.setup') { const p = E.actors(st)[0]; st = E.apply(st, p, E.legal(st, p)[0]); check(st); }
  assert.strictEqual(st.turn, 2); st.players.forEach((P, p) => { const v = st.vOwner.findIndex((o, i) => o === p && st.vLevel[i] === 1), due = [0, 0, 0, 0, 0]; E.geo(st).V[v].hexes.forEach(h => { if (st.hexRes[h] >= 0) due[st.hexRes[h]]++; }); assert.deepStrictEqual(P.res, due); });
  st = K.start({ rules: { x: { ep: { scenario: 's2' } } }, n: 2, seed: 9 }); assert.deepStrictEqual(E.phaseData(st).steps.map(s => s[1]), ['port', 'port', 'nport', 'nport', 'town', 'town', 'ntown', 'ntown', 'road', 'ship', 'road', 'ship']); assert.deepStrictEqual(E.phaseData(st).steps.slice(2, 8).map(s => s[0]), [0, 1, 1, 0, 1, 0]);
  for (const [sc, n, first, want] of [['s2', 2, 1, [4, 2, 0]], ['s4', 3, 2, [6, 4, 2]], ['s4', 4, 1, [3, 2, 4, 2]], ['s3', 3, 1, [2, 2, 2]], ['s3', 6, 4, [3, 2, 2, 2, 4, 5]]]) assert.deepStrictEqual(X(K.start({ rules: { x: { ep: { scenario: sc } }, first }, n, seed: 1 })).gold, want, 'the harder seats get more gold, by turn order');
  while (st.phase === 'ep.setup') { const p = E.actors(st)[0]; st = E.apply(st, p, E.legal(st, p)[0]); }
  assert.strictEqual(st.vOwner.filter(o => o === 2).length, 4); const v = st.vOwner.findIndex((o, i) => o === 2 && st.vLevel[i] === 1), u = E.geo(st).V[v].adj[0], e = E.geo(st).V[v].edges.find(f => E.landEdge(st, f));
  st.eOwner[E.geo(st).V[u].edges[0]] = 0; assert.ok(!E.settleOk(st, 0, u)); const a = E.geo(st).E[e].v.find(x => x !== v); E.geo(st).V[a].edges.forEach(f => { st.eOwner[f] = f === e ? 0 : -1; });
  assert.ok(!E.geo(st).V[v].edges.some(f => f !== e && E.roadOk(st, 0, f) && !E.geo(st).E[f].v.some(x => st.vOwner[x] === 0)), 'no road through a neutral town');
  for (let t = 2; t < 13; t++) if (t !== 7) { const s = rollTo(st, t); assert.strictEqual(E.sum(s.players[2].res) + X(s).gold[2], 0); }
});
test('setup: every port town finds a corner, wherever the others go (five in the worst places used to take all 15 from the sixth player)', () => {
  const near = (g, v, w) => v === w || g.V[v].adj.includes(w);
  for (const sc of ['s2', 's3', 's4', 's5']) for (const n of [2, 3, 4, 5, 6]) for (let k = 0; k < 6; k++) {
    const rng = K.mulberry(k * 131 + n), first = k % n; let st = K.start({ rules: { x: { ep: { scenario: sc } }, first }, n, seed: 5 + k });
    const g = E.geo(st), steps = E.phaseData(st).steps, all = X(st).spots; let refused = 0;
    while (st.phase === 'ep.setup') {
      const d = E.phaseData(st), [p, what] = d.steps[d.i], L = E.legal(st, p); assert.ok(L.length, `${sc}, ${n} players: no place for step ${d.i}, ${what}`);
      if (what.endsWith('port')) refused += all.filter(v => E.farEnough(st, v)).length - L.length;
      // the greediest choice: the one that takes the most open places away
      const open = L.map(m => m.v).filter(v => v !== undefined), cost = m => (m.v === undefined ? 0 : open.filter(v => near(g, m.v, v)).length + rng() * (k < 3 ? 0.5 : 0));
      // k = 0: the places that shut the sixth player out, one after the other (every third corner of the line)
      let m = L.map(a => [cost(a), a]).sort((a, b) => b[0] - a[0])[0][1];
      if (k === 0 && what === 'port') { const line = [all.find(v => all.filter(w => near(g, v, w)).length === 2)]; for (let v; (v = all.find(w => !line.includes(w) && near(g, line[line.length - 1], w))) !== undefined;) line.push(v); m = L.find(a => line.indexOf(a.v) % 3 === 1) || L[0]; }
      st = E.apply(st, p, m);
    }
    assert.strictEqual(steps.length, n === 2 ? 12 : n * 4);
    if (n < 6) assert.strictEqual(refused, 0, 'with fewer players every open corner stays allowed'); else if (k === 0) assert.ok(refused > 0, 'the worst case came up');
  }
});

test('refused: other expansions, too many or too few players', () => {
  const go = (x, n) => K.start({ rules: { x }, n, seed: 1 }); E.X.add('tb', {}); assert.throws(() => go({ ep: {}, tb: {} }, 4), /combined/);
  assert.throws(() => go({ ep: { scenario: 's1' } }, 5), /2-4/); assert.doesNotThrow(() => go({ ep: { scenario: 's5' } }, 6)); assert.strictEqual(go({ ep: { scenario: 's5', vp: 30 } }, 4).rules.vp, 20); assert.strictEqual(go({ ep: { scenario: 'zz' } }, 4).rules.x.ep.scenario, 's1');
});

// ------------------------------------------------------------ the roll
test('1-4 production: one card a building, gold for empty hands, gold fields, nothing on a 7', () => {
  const st = clearTowns(game('s2')), g = E.geo(st), D = X(st); st.players.forEach((_, p) => hand(st, p, none)); D.gold = [0, 0, 0, 0];
  const h = D.home[3], t = st.hexNum[h]; D.home.forEach(x => { if (x !== h && st.hexNum[x] === t) st.hexNum[x] = 0; }); build(st, 0, g.hexVerts[h][0], 2); build(st, 1, g.hexVerts[h][2], 1);
  let s = rollTo(st, t); assert.strictEqual(E.sum(s.players[0].res), 1, '3: a port town gives one'); assert.strictEqual(E.sum(s.players[1].res), 1); assert.deepStrictEqual(X(s).gold, [0, 0, 1, 1]);
  const f = field(st); tile(st, f, FIELD, { pay: 2, lair: { taken: true } }); build(st, 2, g.hexVerts[f][0]); build(st, 2, g.hexVerts[f][2], 2);
  s = rollTo(st, 2); assert.strictEqual(X(s).gold[2], 5, '1 and 4: 2 x 2 and the consolation gold'); assert.strictEqual(X(s).gold[3], 1);
  X(st).lairs[f].taken = false; assert.strictEqual(X(rollTo(st, 2)).gold[2], 1);
  s = rollTo(st, 7); assert.deepStrictEqual(X(s).gold, [0, 0, 0, 0], '2'); assert.strictEqual(s.phase, 'ep.pirate');
  const one = main('s1'); X(one).gold = [1, 1, 1, 1]; s = rollTo(one, 7); assert.strictEqual(s.phase, 'main'); assert.deepStrictEqual(X(s).gold, [1, 1, 1, 1]);
});
test('the bank is short: no card, so the gold instead', () => {
  const st = clearTowns(game('s2')), g = E.geo(st), h = X(st).home[3], t = st.hexNum[h], r = st.hexRes[h]; st.players.forEach((_, p) => hand(st, p, none)); X(st).home.forEach(x => { if (x !== h && st.hexNum[x] === t) st.hexNum[x] = 0; });
  build(st, 0, g.hexVerts[h][0]); build(st, 1, g.hexVerts[h][2]); st.bank[r] = 1; X(st).gold = [0, 0, 0, 0]; const s = rollTo(st, t); assert.deepStrictEqual(X(s).gold, [1, 1, 1, 1]);
});
test('5 giving back half: gold does not count', () => {
  const st = main('s2'); hand(st, 0, [7, 0, 0, 0, 0]); X(st).gold[0] = 10; hand(st, 1, [9, 0, 0, 0, 0]);
  const s = rollTo(st, 7); assert.deepStrictEqual(s.discard, { 1: 4 }); assert.strictEqual(E.apply(copy(s), 1, { t: 'discard', cards: [4, 0, 0, 0, 0] }).phase, 'ep.pirate');
});

// ------------------------------------------------------------ trade and build
test('6 gold: two buys a turn, quick sales, 3 for 1', () => {
  let st = main('s4'); X(st).gold[0] = 9; hand(st, 0, [4, 0, 0, 0, 0]);
  st = act(act(st, { t: 'buy', get: 4 }), { t: 'buy', get: 4 }); assert.strictEqual(X(st).gold[0], 5); assert.strictEqual(st.players[0].res[4], 2); no(st, { t: 'buy', get: 4 }, /two gold buys/); no(st, { t: 'sale', give: 0 }, /trading village/);
  tile(st, field(st), VILLAGE, { village: { kind: 'sale', crew: [true, false, false, false] } }); st = act(st, { t: 'sale', give: 0 }); assert.strictEqual(X(st).gold[0], 6); no(st, { t: 'sale', give: 0 }, /No quick sales/);
  st = act(st, { t: 'sell', give: 0 }); assert.strictEqual(X(st).gold[0], 7); assert.strictEqual(st.players[0].res[0], 0); no(st, { t: 'sell', give: 4 }, /Need 3/);
  hand(st, 0, [3, 0, 0, 0, 0]); assert.strictEqual(E.apply(copy(st), 0, { t: 'bank', give: 0, get: 1 }).players[0].res[1], 1); X(st).gold[0] = 1; X(st).buys = 0; no(st, { t: 'buy', get: 0 }, /Need 2 gold/);
  for (const t of ['city', 'buy', 'play']) assert.throws(() => E.apply(copy(st), 0, { t, v: 0, card: 'K' }), /Not in this mode/);
});
test('gold in a trade with players', () => {
  let st = main('s2'); X(st).gold = [2, 0, 0, 1]; hand(st, 1, [1, 0, 0, 0, 0]); st = E.apply(st, 0, { t: 'offer', give: none, get: [1, 0, 0, 0, 0], gx: { 'ep.gold': 2 } }); st = E.apply(st, 1, { t: 'answer', yes: true }); st = E.apply(st, 0, { t: 'deal', with: 1 });
  assert.deepStrictEqual(X(st).gold, [0, 2, 0, 1]); assert.strictEqual(st.players[0].res[0], 1);
});
test('16-19 port towns on the coast only; roads near unexplored land and hideouts', () => {
  let st = clearTowns(main('s2')); const g = E.geo(st), D = X(st); hand(st, 0, lots); hand(st, 1, none);
  const inland = vert(st, V => V.hexes.length === 3 && V.hexes.every(h => D.home.includes(h))), coast = D.spots[2]; build(st, 0, inland); build(st, 0, coast);
  no(st, { t: 'port', v: inland }, /coast settlements/); const s = act(st, { t: 'port', v: coast }); assert.strictEqual(s.vLevel[coast], 2); assert.deepStrictEqual(s.players[0].res, [9, 9, 9, 7, 7]); assert.strictEqual(E.settlesLeft(s, 0), 4); no(s, { t: 'port', v: coast }, /coast settlements/);
  no(E.apply(copy(st), 0, { t: 'ep.sail' }), { t: 'port', v: coast }, /Not now/); // 16
  const L = field(st), nb = g.hexAdj[L][0]; tile(st, L, 0, { pay: 5 }); // land with unexplored neighbours
  const e = g.E.findIndex(x => x.hexes.includes(L) && x.hexes.includes(nb)), [a, b] = g.E[e].v; build(st, 0, a); assert.ok(!E.roadOk(st, 0, e), '19'); const other = g.hexAdj[L].find(j => j !== nb && g.hexVerts[j].includes(b));
  tile(st, nb, 1, { pay: 4 }); assert.ok(E.roadOk(st, 0, e), '18: only its end touches ' + other); const seen = X(E.apply(copy(st), 0, { t: 'road', e })).left; assert.deepStrictEqual(seen, D.left);
  tile(st, nb, FIELD); assert.ok(!E.roadOk(st, 0, e)); X(st).lairs[nb].taken = true; assert.ok(E.roadOk(st, 0, e));
  tile(st, nb, VILLAGE, { village: { crew: [false, true, true, true] } }); assert.ok(!E.roadOk(st, 0, e), '47'); X(st).village[nb].crew[0] = true; assert.ok(E.roadOk(st, 0, e));
});
test('20-25 building ships: where, two on an edge, a fourth one, no toll', () => {
  let st = open(main('s2')); const D = X(st), p0 = R.portsOf(st, 0)[0], E0 = E.geo(st).V[p0].edges.filter(e => E.seaEdge(st, e)), e = E0.find(x => E.landEdge(st, x)) || E0[0]; D.ships.length = 0; D.settlers = [2, 2, 2, 2]; hand(st, 0, lots);
  st.eOwner[e] = 0; st = act(act(st, { t: 'ship', e }), { t: 'ship', e }); assert.strictEqual(R.shipsAt(st, e), 2, '20'); no(st, { t: 'ship', e }, /Two ships/); no(st, { t: 'ship', e: water(st)[0] }, /next to your port/);
  st = act(st, { t: 'ship', e: E0.find(x => x !== e) }); const a = X(st).ships[0]; a.hold = ['settler']; X(st).settlers[0]--; no(st, { t: 'ship', e }, /ship to replace/);
  const s = act(st, { t: 'ship', e, scrap: a.id }); assert.strictEqual(X(s).ships.length, 3); assert.strictEqual(X(s).settlers[0], 2, '23'); assert.strictEqual(R.shipsAt(s, e), 2);
  X(st).ships.pop(); no(st, { t: 'ship', e, scrap: a.id }, /still have a ship/);
  const t = main('s2'); X(t).ships.length = 0; hand(t, 0, lots); const near = water(t).find(x => R.unknown(t, x).length), v = E.geo(t).E[near].v[0]; build(t, 0, v, 2); no(t, { t: 'ship', e: near }, /unexplored/); // 24
  const h = E.geo(st).E[e].hexes.find(x => E.isSea(st, x)); X(st).pirate = { p: 1, h }; X(st).gold[0] = 3; let q = act(st, { t: 'ship', e: E0.find(x => x !== e) }); assert.strictEqual(X(q).gold[0], 3, '25'); // then moving off costs one
  q = E.apply(q, 0, { t: 'ep.sail' }); assert.strictEqual(X(act(q, { t: 'step', s: a.id, e: next(q, e)[0] })).gold[0], 2);
});
test('settlers and crews: room, supply, throwing away', () => {
  let st = main('s2'); const v = R.portsOf(st, 0)[0], D = X(st); D.ships.length = 0; D.settlers = [2, 2, 2, 2]; hand(st, 0, lots); D.dock = {};
  st = act(st, { t: 'crew', v }); st = act(st, { t: 'crew', v }); no(st, { t: 'crew', v }, /No room/); st = act(st, { t: 'settler', v, drop: ['crew', 'crew'] }); assert.deepStrictEqual(X(st).dock[v], ['settler']); assert.deepStrictEqual([X(st).crews[0], X(st).settlers[0]], [9, 1]);
  const id = ship(st, 0, E.geo(st).V[v].edges.find(e => E.seaEdge(st, e))); no(st, { t: 'crew', v, drop: ['settler'] }, /No room/); st = act(st, { t: 'crew', s: id }); assert.deepStrictEqual(S(st, id).hold, ['crew']); X(st).crews[0] = 0; no(st, { t: 'crew', s: id }, /No crews left/); check(Object.assign(copy(st), { x: Object.assign({}, st.x, { ep: Object.assign({}, X(st), { crews: [8, 9, 9, 9] }) }) }));
  const one = main('s1'); hand(one, 0, lots); no(one, { t: 'crew', v: R.portsOf(one, 0)[0] }, /Not in this scenario/); assert.ok(!E.legal(one, 0).some(m => m.t === 'ep.crew'));
});

// ------------------------------------------------------------ sailing and exploring
const edgeBy = (st, k) => { for (const e of water(st)) if (k === 2 || !R.unknown(st, e).length) for (const f of next(st, e)) if (R.unknown(st, f).length === k) return [e, f]; throw new Error('no such edge'); };
test('7-11 exploring: the ship stops, one tile only, sea pays gold and draws no number', () => {
  const st = sailing('s2'), [e, f] = edgeBy(st, 1), h = R.unknown(st, f)[0], id = ship(st, 0, e); X(st).gold[0] = 0; hand(st, 0, [0, 0, 1, 0, 0]);
  const w = X(st).region[h], put = t => { const k = Object.keys(X(st).secret.tiles).find(x => t(X(st).secret.tiles[x]) && X(st).region[x] === w), T = X(st).secret.tiles; [T[h], T[k]] = [T[k], T[h]]; };
  put(t => t.c === 3); const n = X(st).secret.nums[w].slice(); let s = act(st, { t: 'step', s: id, e: f });
  assert.strictEqual(s.hexRes[h], 3); assert.strictEqual(s.hexNum[h], n[n.length - 1]); assert.strictEqual(s.players[0].res[3], 1); assert.strictEqual(X(s).gold[0], 0); assert.strictEqual(S(s, id).used, 1); assert.ok(S(s, id).done);
  no(s, { t: 'step', s: id, e }, /finished/); no(s, { t: 'boost', s: id }, /finished/); // 7, 11
  put(t => t.c === SEA); s = act(st, { t: 'step', s: id, e: f }); assert.strictEqual(X(s).gold[0], 2); assert.deepStrictEqual(X(s).secret.nums[w], n); assert.strictEqual(s.hexNum[h], 0); // 10
  put(t => t.c === 3); st.bank[3] = 0; s = act(st, { t: 'step', s: id, e: f }); assert.strictEqual(X(s).gold[0], 2); assert.strictEqual(s.players[0].res[3], 0);
  const m = sailing('s2'), [a, b] = edgeBy(m, 2), i2 = ship(m, 0, a), two = R.unknown(m, b); s = act(m, { t: 'step', s: i2, e: b }); assert.strictEqual(s.phase, 'ep.pick'); assert.deepStrictEqual(E.legal(s, 0).map(x => x.h), two); // 8
  no(s, { t: 'done' }); s = act(copy(s), { t: 'ep.pick', h: two[1] }); assert.strictEqual(s.phase, 'ep.move'); assert.strictEqual(s.hexRes[two[0]], HIDDEN); assert.notStrictEqual(s.hexRes[two[1]], HIDDEN);
  s = act(s, { t: 'done' }); assert.strictEqual(s.turn, 1); assert.strictEqual(s.hexRes[two[0]], HIDDEN); s.turn = 0; s.phase = 'main'; s = E.apply(s, 0, { t: 'ep.sail' }); assert.strictEqual(s.hexRes[two[0]], HIDDEN, '9');
});
test('8 in a real game a ship never touches two unexplored tiles at once: a step from a clear edge adds one tile at most', () => {
  for (const sc of ['s1', 's2', 's3', 's4', 's5']) for (const n of sc === 's1' ? [4] : [4, 6]) {
    const st = K.start({ rules: { x: { ep: { scenario: sc } } }, n, seed: 3 }), t = R.tab(st);
    t.touch.forEach((H, e) => t.next[e].forEach(f => assert.ok(t.touch[f].filter(h => !H.includes(h)).length <= 1, `${sc} ${n}: ${e} to ${f}`)));
  }
});
test('12-15 landing a settler', () => {
  const st = sailing('s2'), g = E.geo(st), [e, f] = edgeBy(st, 1), h = R.unknown(st, f)[0], v = g.E[f].v.find(x => g.V[x].hexes.includes(h)); g.V[v].hexes.forEach(x => { if (x !== h && st.hexRes[x] === HIDDEN) tile(st, x, SEA); });
  const T = X(st).secret.tiles, k = Object.keys(T).find(x => T[x].c === 3); [T[h], T[k]] = [T[k], T[h]]; const id = ship(st, 0, e, ['settler']); no(st, { t: 'land', s: id, v }); let s = act(st, { t: 'step', s: id, e: f });
  assert.strictEqual(s.players[0].res[3], 1); s = act(s, { t: 'land', s: id, v }); assert.strictEqual(s.vOwner[v], 0); assert.strictEqual(X(s).ships.length, 0); assert.strictEqual(X(s).settlers[0], 2); assert.strictEqual(X(s).cur, null); check(s); // 12, 15
  const by = act(st, { t: 'step', s: id, e: f }); build(by, 1, g.V[v].adj[0]); no(by, { t: 'land', s: id, v }, /Too close/);
  assert.strictEqual(E.vp(s, 0), 4); no(s, { t: 'port', v }, /Not now/);
  const u = act(st, { t: 'step', s: id, e: f }), z = g.V[v].hexes.find(x => x !== h); if (z !== undefined) { u.hexRes[z] = HIDDEN; no(u, { t: 'land', s: id, v }, /Explore that tile/); u.hexRes[z] = SEA; } // 13
  const free = g.V.map((_, i) => i).filter(i => i !== v && !g.V[v].adj.includes(i) && u.vOwner[i] < 0); while (E.settlesLeft(u, 0) > 0) build(u, 0, free.pop()); no(u, { t: 'land', s: id, v }, /No settlements left/); assert.strictEqual(X(u).ships.length, 1); // 14
});
test('21-22 a full edge may be passed, not stopped on; one ship after the other', () => {
  const st = open(sailing('s2')), hub = water(st).find(e => next(st, e).length === 4 && next(st, e).every(f => next(st, f).length > 2)), [a, b] = next(st, hub), id = ship(st, 0, a), i2 = ship(st, 0, b); ship(st, 1, hub); ship(st, 2, hub);
  let s = act(st, { t: 'step', s: id, e: hub }); no(s, { t: 'done' }, /Two ships/); no(s, { t: 'step', s: i2, e: next(st, b)[0] }, /Two ships/); s = act(s, { t: 'step', s: id, e: next(st, hub).find(f => f !== a) });
  s = act(s, { t: 'step', s: i2, e: next(s, b).find(f => f !== hub) }); no(s, { t: 'step', s: id, e: hub }, /finished/); // 22
  S(st, id).used = 3; no(st, { t: 'step', s: id, e: hub }, /Two ships/); hand(st, 0, [0, 0, 1, 0, 0]); assert.doesNotThrow(() => act(act(st, { t: 'boost', s: id }), { t: 'step', s: id, e: hub }));
  S(st, id).used = 4; no(st, { t: 'step', s: id, e: next(st, a).find(f => f !== hub) }, /No moves left/); no(st, { t: 'step', s: id, e: 0 });
  // full edges all round: entering with one move left would strand the ship
  S(st, id).used = 2; for (const f of next(st, hub)) if (f !== a) while (R.shipsAt(st, f) < 2) ship(st, 3, f); ship(st, 3, a); ship(st, 3, a); X(st).ships = X(st).ships.filter(q => q.id !== i2 || true); no(st, { t: 'step', s: id, e: hub }, /Two ships/);
});
test('26-28 the toll', () => {
  const st = open(sailing('s2')), h = far(st, 0), ring = R.tab(st).round[h], e = ring[0], f = next(st, e).find(x => ring.includes(x)), out = next(st, e).find(x => !ring.includes(x)), id = ship(st, 0, e), i2 = ship(st, 0, f); X(st).pirate = { p: 1, h }; X(st).gold[0] = 2;
  let s = act(act(act(st, { t: 'step', s: id, e: out }), { t: 'step', s: id, e }), { t: 'step', s: id, e: f }); assert.strictEqual(X(s).gold[0], 1); s = act(s, { t: 'step', s: i2, e }); assert.strictEqual(X(s).gold[0], 0); // 26
  X(st).gold[0] = 0; no(st, { t: 'step', s: id, e: out }, /toll/); const i3 = ship(st, 0, out), away = next(st, out).find(x => !ring.includes(x)); no(st, { t: 'step', s: i3, e }, /toll/); assert.doesNotThrow(() => act(st, { t: 'step', s: i3, e: away })); // 27
  X(st).pirate.p = 0; assert.strictEqual(X(act(st, { t: 'step', s: id, e: out })).gold[0], 0); // 28
});
test('29-33 chasing and placing the pirate, stealing', () => {
  const st = open(sailing('s3')), h = far(st, 0), ring = R.tab(st).round[h], id = ship(st, 0, ring[0]), i2 = ship(st, 0, ring[1]); X(st).pirate = { p: 1, h }; X(st).gold = [5, 2, 0, 0];
  let s = seeded(st, { t: 'chase', s: id }, x => last(x, 'ep.chase').d !== 6); no(s, { t: 'chase', s: id }, /already tried/); s = act(s, { t: 'step', s: id, e: next(s, ring[0])[0] }); assert.strictEqual(X(s).gold[0], 4); no(s, { t: 'chase', s: id }, /already moved/); // 29
  s = seeded(st, { t: 'chase', s: id }, x => last(x, 'ep.chase').d === 6); assert.strictEqual(s.phase, 'ep.pirate'); const all = E.legal(s, 0).map(m => m.h), g = E.geo(st), D = X(st);
  assert.ok(!all.includes(h) && !all.includes(D.guild) && !all.some(x => g.hexAdj[x].some(j => D.home.includes(j)))); // 31
  const to = all.find(x => !g.hexVerts[x].some(v => g.hexVerts[h].includes(v))); let q = act(s, { t: 'ep.pirate', h: to, from: -1 }); assert.deepStrictEqual(X(q).pirate, { p: 0, h: to }); assert.strictEqual(q.phase, 'ep.move'); no(q, { t: 'chase', s: i2 }, /No pirate/); // 30
  const e = R.tab(s).round[to][0]; ship(s, 1, e); assert.deepStrictEqual(R.prey(s, 0, to), [1]); no(s, { t: 'ep.pirate', h: to, from: -1 }); q = act(s, { t: 'ep.pirate', h: to, from: 1 }); assert.deepStrictEqual(X(q).gold.slice(0, 2), [6, 1]); // 32
  hand(s, 1, [0, 1, 0, 0, 0]); q = act(s, { t: 'ep.pirate', h: to, from: 1 }); assert.deepStrictEqual(X(q).gold.slice(0, 2), [5, 2]); assert.strictEqual(q.players[0].res[1], 1); const v = E.view(q); assert.strictEqual(v.log.find(x => x.k === 'robber').r, -2, 'which card stays hidden');
  tile(s, to, SHOAL, { shoal: { num: 2, fish: true } }); X(s).fishLeft--; q = act(s, { t: 'ep.pirate', h: to, from: 1 }); assert.strictEqual(X(q).shoal[to].fish, false); assert.strictEqual(X(q).fishLeft, 6); assert.strictEqual(X(seeded(q, { t: 'nets' }, x => X(x).fishDie === 2)).shoal[to].fish, false); // 33
  tile(st, field(st), VILLAGE, { village: { kind: 'guard', num: 5, crew: [true, false, false, false] } }); for (const d of [4, 5]) assert.strictEqual(seeded(st, { t: 'chase', s: id }, x => last(x, 'ep.chase').d === d).phase, d === 5 ? 'ep.pirate' : 'ep.move');
  const far0 = sailing('s2'); X(far0).ships.length = 0; const hidden = field(far0); assert.ok(!R.pirateTiles(far0, -1).includes(hidden));
});
test('34-35 cargo', () => {
  for (const [L, ok] of [[[], 1], [['settler'], 1], [['fish'], 1], [['crew', 'spice'], 1], [['spice', 'spice'], 1], [['crew', 'settler'], 0], [['fish', 'spice'], 0], [['crew', 'crew', 'crew'], 0], [['settler', 'settler'], 0]]) assert.strictEqual(R.fits(L), !!ok, String(L));
  const st = sailing('s4'), v = R.portsOf(st, 0)[0], id = ship(st, 0, E.geo(st).V[v].edges.find(e => E.seaEdge(st, e)), ['crew', 'crew']); X(st).dock[v] = ['settler']; X(st).settlers[0]--; S(st, id).done = true;
  const s = act(st, { t: 'cargo', s: id, v, hold: ['settler'], dock: ['crew', 'crew'] }); assert.deepStrictEqual([S(s, id).hold, X(s).dock[v]], [['settler'], ['crew', 'crew']]); check(s);
  no(st, { t: 'cargo', s: id, v, hold: ['settler', 'crew'], dock: ['crew'] }, /doesn't fit/); no(st, { t: 'cargo', s: id, v, hold: ['settler'], dock: [] }, /doesn't fit/); no(st, { t: 'cargo', s: id, v, hold: ['crew', 'crew'], dock: ['settler'] }, /changes nothing/);
  const d = act(st, { t: 'dump', s: id, what: 'crew' }); assert.strictEqual(X(d).crews[0], 8); no(st, { t: 'dump', s: id, what: 'fish' }, /Nothing/); S(st, id).e = water(st)[0]; no(st, { t: 'cargo', s: id, v, hold: ['settler'], dock: ['crew', 'crew'] }, /isn't at/);
});

// ------------------------------------------------------------ missions
function atTile(sc, c, more, hold) { const st = open(sailing(sc)), h = field(st); tile(st, h, c, more); return { st, h, id: ship(st, 0, R.tab(st).round[h][0], hold) }; }
test('36-40 hideouts', () => {
  let { st, h, id } = atTile('s2', FIELD, { lair: { crew: [2, 0, 0, 0] } }, ['crew', 'crew']); X(st).crews[0] -= 2; no(st, { t: 'raid', s: id, h, c: 2 }, /Only 3/); // 37
  X(st).gold = [0, 0, 0, 0]; let s = act(st, { t: 'raid', s: id, h, c: 1 }); assert.deepStrictEqual(X(s).toResolve, [h]); assert.ok(R.shutAt(s, 0, [h]), '38'); no(s, { t: 'raid', s: id, h, c: 1 }, /Only 3/); no(s, { t: 'pickup', s: id, h, c: 1 }, /No crews/);
  s = act(s, { t: 'done' }); check(s); assert.deepStrictEqual(X(s).track.lair.pos, [2, 0, 0, 0]); assert.strictEqual(X(s).gold[0], 2); assert.strictEqual(X(s).lairs[h].crew[0], 2); assert.ok(s.hexNum[h] >= 3 && !R.shutAt(s, 0, [h])); assert.strictEqual(E.vp(s, 0), 5); // 40: step 2 = 1 point, +1 lead
  s.turn = 0; s.phase = 'main'; s = E.apply(s, 0, { t: 'ep.sail' }); s = act(s, { t: 'pickup', s: id, h, c: 1 }); assert.deepStrictEqual(S(s, id).hold, ['crew', 'crew']); no(s, { t: 'pickup', s: id, h, c: 1 }, /No room/); check(s);
  const seen = {}; for (let k = 1; k < 80; k++) { // 36: red 1, blue 2
    const q = atTile('s2', FIELD, { lair: { crew: [0, 1, 0, 0] } }, ['crew', 'crew']); X(q.st).crews[1]--; X(q.st).gold = [0, 0, 0, 0]; let z = act(q.st, { t: 'raid', s: q.id, h: q.h, c: 2 }); z.seed = k; z = act(z, { t: 'done' }); check(z);
    const e = last(z, 'ep.lair'), hero = e.hero, r = e.rolls[0], a = r[0].d + 2, b = r[1].d + 1; assert.strictEqual(hero, a >= b ? 0 : 1, 'more crews win a tie'); if (a === b) seen.tie = 1; seen[hero] = 1;
    assert.deepStrictEqual(X(z).gold, [2, 2, 0, 0]); assert.deepStrictEqual(X(z).track.lair.pos, hero ? [1, 2, 0, 0] : [2, 1, 0, 0]); assert.deepStrictEqual(X(z).lairs[q.h].crew, hero ? [2, 0, 0, 0] : [1, 1, 0, 0]);
  } assert.deepStrictEqual(Object.keys(seen).sort(), ['0', '1', 'tie']);
  ({ st, h, id } = atTile('s2', FIELD, { lair: { crew: [0, 1, 1, 0] } }, ['crew'])); X(st).crews[1]--; X(st).crews[2]--; let again = 0; for (let k = 1; k < 60; k++) { let z = act(st, { t: 'raid', s: id, h, c: 1 }); z.seed = k; z = act(z, { t: 'done' }); again += last(z, 'ep.lair').rolls.length > 1 ? 1 : 0; } assert.ok(again > 0, 'three equal: roll again');
});
test('39 a hideout wins the game for whose turn it is; the others wait for their own turn', () => {
  const { st, h, id } = atTile('s2', FIELD, { lair: { crew: [0, 2, 0, 0] } }, ['crew']); X(st).crews[1] -= 2; const s0 = act(st, { t: 'raid', s: id, h, c: 1 });
  let s = until(k => { const z = copy(s0); z.seed = k; z.rules.vp = 5; return act(z, { t: 'done' }); }, z => last(z, 'ep.lair').hero === 0); assert.strictEqual(s.phase, 'over'); assert.strictEqual(s.winner, 0);
  s = until(k => { const z = copy(s0); z.seed = k; z.rules.vp = 5; return act(z, { t: 'done' }); }, z => last(z, 'ep.lair').hero === 1); assert.ok(E.vp(s, 1) >= 5); assert.deepStrictEqual([s.turn, s.winner], [1, 1], 'as soon as the own turn begins');
});
test('41-45 fish: the die, loading, delivering', () => {
  const { st, h, id } = atTile('s3', SHOAL, { shoal: { num: 3 } }); assert.throws(() => act(sailing('s2'), { t: 'nets' }), /Not in this scenario/);
  let s = seeded(st, { t: 'nets' }, x => X(x).fishDie === 5); assert.ok(!X(s).shoal[h].fish); assert.strictEqual(X(s).fishLeft, 6); no(s, { t: 'nets' }, /Already rolled/); // 41
  X(st).fishLeft = 0; no(st, { t: 'nets' }, /No catches/); X(st).fishLeft = 6; // 42
  S(st, id).used = 4; X(st).cur = id; s = seeded(st, { t: 'nets' }, x => X(x).fishDie === 3); check(s); assert.ok(X(s).shoal[h].fish && S(s, id).done); s = act(s, { t: 'net', s: id, h }); assert.deepStrictEqual(S(s, id).hold, ['fish']); check(s); // 43
  const c = seeded(st, { t: 'nets' }, x => X(x).fishDie === 3); S(c, id).hold = ['crew']; no(c, { t: 'net', s: id, h }, /must be empty/); // 44
  no(s, { t: 'deliver', s: id }, /dock first/); S(s, id).e = E.geo(s).V[X(s).docks[0]].edges.find(e => E.seaEdge(s, e)); s = act(s, { t: 'deliver', s: id }); assert.deepStrictEqual([X(s).track.fish.pos[0], X(s).fishLeft], [1, 6]); check(s);
  S(s, id).hold = ['spice', 'spice']; const z = open(sailing('s4')), i2 = ship(z, 0, E.geo(z).V[X(z).docks[1]].edges.find(e => E.seaEdge(z, e)), ['spice', 'spice']); assert.strictEqual(X(act(z, { t: 'deliver', s: i2 })).track.spice.pos[0], 2); // 45
});
test('46-48 villages', () => {
  const { st, h, id } = atTile('s4', VILLAGE, {}, ['crew', 'crew']); S(st, id).used = 4; X(st).cur = id; const e = next(st, S(st, id).e)[0]; no(st, { t: 'step', s: id, e }, /No moves/);
  let s = act(st, { t: 'trade', s: id, h }); assert.deepStrictEqual(S(s, id).hold, ['crew', 'spice']); no(s, { t: 'trade', s: id, h }, /already have/); s = act(s, { t: 'step', s: id, e }); no(s, { t: 'step', s: id, e: next(s, e)[0] }, /No moves/); check(s); // 46, 48
  assert.strictEqual(R.shutAt(s, 0, [h]), ''); assert.match(R.shutAt(s, 1, [h]), /village first/); // 47
});
test('49-50 tracks: the first to arrive leads; nothing past the last step', () => {
  const st = open(sailing('s4')), dock = E.geo(st).V[X(st).docks[0]].edges.find(e => E.seaEdge(st, e)), go = (s, p, n) => { s.turn = p; for (let i = 0; i < n; i++) { X(s).ships.length = 0; const id = ship(s, p, dock, ['spice']); s = act(s, { t: 'deliver', s: id }, p); } return s; };
  let s = go(st, 0, 2); s = go(s, 1, 2); assert.strictEqual(R.leader(s, 'spice'), 0); s = go(s, 1, 1); assert.strictEqual(R.leader(s, 'spice'), 1); s = go(s, 1, 6); s = go(s, 0, 9); assert.deepStrictEqual(X(s).track.spice.pos, [6, 6, 0, 0]); assert.strictEqual(R.leader(s, 'spice'), 1);
  assert.deepStrictEqual(E.pointRows(s, 1), [['Spice', 3], ['Spice: in the lead', 1]]); assert.deepStrictEqual([0, 1, 2, 3].map(p => E.pointRows(s, p).reduce((a, r) => a + r[1], 0)), [3, 4, 0, 0]);
});
test('52 five or six players: the extra build step', () => {
  let st = main('s2', 5); hand(st, 1, [1, 0, 1, 0, 0]); X(st).gold = [9, 9, 9, 9, 9]; st = E.apply(st, 0, { t: 'ep.sail' }); st = act(st, { t: 'done' }); assert.strictEqual(st.phase, 'build'); assert.deepStrictEqual(E.actors(st), [1]);
  assert.ok(E.legal(st, 1).every(m => ['ep.ship', 'end'].includes(m.t)), JSON.stringify(E.legal(st, 1))); no(st, { t: 'buy', get: 0 }, /Not now/, 1); no(st, { t: 'sail' }, /Not now/, 1); assert.throws(() => E.apply(copy(st), 1, { t: 'offer', give: [1, 0, 0, 0, 0], get: [0, 1, 0, 0, 0] }));
  const s = act(st, E.legal(st, 1).find(m => m.t === 'ep.ship'), 1); assert.strictEqual(s.phase, 'roll'); assert.strictEqual(s.turn, 1);
});
test('53 saved while picking a tile, placing the pirate or sailing, it goes on the same', () => {
  const st = sailing('s2'), [a, b] = edgeBy(st, 2), id = ship(st, 0, a), s = act(st, { t: 'step', s: id, e: b }), m = E.legal(s, 0)[0]; assert.deepStrictEqual(E.apply(copy(s), 0, m), copy(E.apply(s, 0, m)));
});

// ------------------------------------------------------------ the computers
test('a computer never uses what it cannot see', () => {
  for (const [sc, lv] of [['s1', 'hard'], ['s5', 'hard'], ['s3', 'medium'], ['s4', 'easy']]) {
    const r = K.mulberry(4); let st = K.start({ rules: { x: { ep: { scenario: sc } } }, n: 4, seed: 8, levels: [lv, lv, lv, lv] }), k = 0;
    while (st.phase !== 'over' && k < 500) {
      const p = E.actors(st)[0], s = copy(st), H = X(s).secret; Object.keys(H.tiles).forEach(h => { H.tiles[h] = { c: SEA }; }); H.nums = [[], []]; H.lairs = []; s.seed = 5;
      s.players.forEach((P, i) => { if (i !== p) { const n = E.sum(P.res); P.res = [n, 0, 0, 0, 0]; } });
      const a = E.X.ais.ep.choose(() => null, st, p, K.mulberry(k)); assert.deepStrictEqual(E.X.ais.ep.choose(() => null, s, p, K.mulberry(k)), a, st.phase); st = E.apply(st, p, a); k++; r();
    }
  }
});
const ALL = [['s1', [2, 3, 4]], ['s2', [2, 3, 4, 5, 6]], ['s3', [2, 3, 4, 5, 6]], ['s4', [2, 3, 4, 5, 6]], ['s5', [2, 3, 4, 5, 6]]];
const T = {}, P = {}, seen = g => { for (const [a, b] of [[T, g.types], [P, g.phases]]) for (const q of Object.keys(b)) a[q] = (a[q] || 0) + b[q]; };
test('whole games of random moves: everything stays in order', () => {
  const FEW = [['s1', [3]], ['s2', [2]], ['s3', [4]], ['s4', [3]], ['s5', [2]]]; let k = 0; // EP_ALL=1: every number of players (minutes)
  for (const [sc, N] of process.env.EP_ALL ? ALL : FEW) for (const n of N) {
    const t0 = Date.now();
    const g = K.playRandom({ rules: { x: { ep: { scenario: sc, vp: 1 } } }, n, seed: 50 + k++, maxMoves: 60000, check: st => { check(st); if (st.logN % 37 === 0) blind(st); },
      pick: (L, st, p, r) => { // a little sense, or random games would never explore: useful moves first, throwing away rarely
        const good = L.filter(m => ['ep.land', 'ep.raid', 'ep.trade', 'ep.deliver', 'ep.net', 'ep.nets', 'ep.settler', 'ep.crew', 'ep.chase', 'ep.port', 'ep.sale', 'settle'].includes(m.t)); if (good.length && r() < 0.6) return good[Math.floor(r() * good.length)];
        const s = L.filter(m => m.t === 'ep.step'); if (s.length && r() < 0.8) return s[Math.floor(r() * s.length)]; return null; } });
    if (process.env.EP_LOG) console.log(sc, n, g.moves, 'moves', Date.now() - t0, 'ms');
    seen(g);
  }
});
test('whole games of the computers, every scenario and number of players, no refused move', () => {
  const times = +process.env.EP_GAMES || 1; let seed = 700;
  for (let i = 0; i < times; i++) for (const [sc, N] of ALL) for (const n of N) {
    const g = K.playComputers({ rules: { x: { ep: { scenario: sc } }, first: i % n }, n, seed: seed++, levels: ['hard', 'medium', 'easy', 'hard', 'medium', 'easy'], check });
    seen(g); assert.strictEqual(g.refused, 0, sc + n + ' ' + JSON.stringify(g.lastRefused)); assert.ok(g.st.turns < 400, sc + n + ' took ' + g.st.turns + ' turns'); assert.ok(E.vp(g.st, g.st.winner) >= g.st.rules.vp);
  }
});
test('every move and phase came up in those games', () => {
  for (const m of Object.keys(E.X.mods.ep.moves)) assert.ok(T['ep.' + m] > 0, 'ep.' + m + ' never played'); for (const f of ['ep.setup', 'ep.move', 'ep.pirate', 'main', 'build', 'trade', 'discard', 'roll']) assert.ok(P[f] > 0, 'phase ' + f);
});
