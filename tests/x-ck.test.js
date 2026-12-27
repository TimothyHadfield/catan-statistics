// Cities and Knights (js/x/ck.js, js/x/ck-ai.js). The numbers in the names are the edge cases of docs/expansions/ck-spec.md, section 6.
//   node --test tests/x-ck.test.js                    rules, every card, random games, a few computer games
//   node tests/x-ck.test.js games 3 0 40              40 computer games with 3 players from seed 0, with the numbers
'use strict';
const assert = require('node:assert');
const K = require('./x-base-kit.cjs'), { E, CG, copy } = K, T = require('../js/x/ck.js'); require('../js/x/ck-ai.js');
const WOOD = 0, BRICK = 1, SHEEP = 2, WHEAT = 3, ORE = 4, CLOTH = 5, COIN = 6, PAPER = 7;

// ------------------------------------------------------------ what must hold after every move
const ALL = [].concat(...T.COUNT.map(D => [].concat(...Object.keys(D).map(id => Array(D[id]).fill(id))))).sort();
function check(st) {
  const D = st.x.ck, g = E.geo(st), n = st.n;
  assert.deepStrictEqual([].concat(...D.decks, ...D.hand, ...D.pts).sort(), ALL, 'the 54 cards');
  D.decks.forEach((d, k) => d.forEach(id => assert.strictEqual(T.DECK[id], k, id + ' is in the wrong deck')));
  D.hand.forEach(h => assert.ok(!h.some(id => T.POINT.includes(id)), 'point cards are never in hand'));
  for (let p = 0; p < n; p++) {
    const side = D.side.filter(v => st.vOwner[v] === p).length, l1 = T.corners(st, p, 1).length, l2 = T.corners(st, p, 2).length, metros = D.metro.filter(m => m && m.p === p).length;
    assert.ok(l1 - side <= 5 && l2 + side <= 4 && st.eOwner.filter(o => o === p).length <= 15, 'pieces of ' + p);
    for (const s of [1, 2, 3]) assert.ok(T.knightsOf(st, p).filter(k => k.s === s).length <= 2, 'knights of level ' + s);
    assert.ok(T.wallsOf(st, p) <= 3);
    const pts = l1 + 2 * l2 + 2 * metros + (st.longest.p === p ? 2 : 0) + D.def[p] + (D.merch.p === p ? 1 : 0) + D.pts[p].length;
    assert.strictEqual(E.vp(st, p), pts, 'points of ' + p); assert.strictEqual(E.publicVP(st, p), pts);
    if (p !== st.turn && !['setup', 'ck.toss', 'ck.reward', 'over'].includes(st.phase)) assert.ok(D.hand[p].length <= 4, `seat ${p} holds ${D.hand[p].length} cards in ${st.phase}`);
  }
  assert.ok(D.ship >= 0 && D.ship < 7); assert.strictEqual(st.deck.length, 0); assert.strictEqual(st.army.p, -1);
  const at = D.kn.map(k => k.v); assert.strictEqual(new Set(at).size, at.length, 'one knight a corner'); assert.ok(at.every(v => st.vOwner[v] < 0), 'no knight on a building');
  D.kn.forEach(k => assert.ok(g.V[k.v].edges.some(e => st.eOwner[e] === k.p) , 'a knight without a road'));
  assert.ok(D.walls.every(v => st.vLevel[v] === 2) && new Set(D.walls).size === D.walls.length, 'walls under cities');
  assert.ok(D.side.every(v => st.vLevel[v] === 1)); D.metro.forEach((m, k) => { if (m) { assert.ok(st.vOwner[m.v] === m.p && st.vLevel[m.v] === 2); assert.ok(D.lvl[m.p][k] >= 4); } });
  assert.strictEqual(new Set(D.metro.filter(Boolean).map(m => m.v)).size, D.metro.filter(Boolean).length, 'one metropolis a city');
  if (!st.phase.startsWith('ck.')) { const L = st.longest, now = st.players.map((_, p) => E.longestRoad(st, p)); if (L.p >= 0) assert.ok(now[L.p] === L.len && L.len === Math.max(...now), 'longest road'); }
  if (st.turns % 5 === 0) secret(st);
}
// 62: nothing hidden in what the others get
function secret(st) {
  if (st.phase === 'over') return;
  const v = E.view(st), D = st.x.ck; assert.ok(!('notes' in v.x.ck) && !('esc' in v.x.ck)); assert.ok(v.x.ck.hand.every(Number.isInteger) && v.x.ck.decks.every(Number.isInteger));
  const text = x => { const c = copy(x); c.log = c.log.filter(e => e.k !== 'ck.play' && e.k !== 'ck.point'); delete c.x.ck.pts; delete c.x.ck.me; const out = []; (function go(o, k) { if (typeof o === 'string') { if (k !== 'why') out.push(o); } else if (o && typeof o === 'object') Object.keys(o).forEach(q => go(o[q], q)); })(c); return out; };
  for (const id of new Set(ALL)) assert.ok(!text(v).includes(id), id + ' shows in the public view');
  st.players.forEach((_, p) => {
    const me = CG.game.privateView(st, p).x.ck; assert.deepStrictEqual(me.hand, D.hand[p].slice().sort()); assert.deepStrictEqual(me.notes, D.notes[p]);
    if (me.peek) assert.ok(p === st.turn && ['ck.guild', 'ck.spy'].includes(st.phase)); if (me.esc) assert.strictEqual(p, st.turn);
    for (const e of me.notes) assert.ok(e.n <= st.logN);
  });
}

// ------------------------------------------------------------ whole computer games
const RULES = { vp: 13, x: { ck: {} } };
function computers(n, from, count, levels) {
  const R = { games: 0, turns: [], seats: Array(n).fill(0), refused: 0, attacks: 0, lost: 0, moves: 0, ms: 0, slow: 0, types: {}, phases: {}, cards: {}, timeout: 0, lv: {}, last: null };
  for (let i = 0; i < count; i++) {
    const lv = levels || ['hard', 'medium', 'easy', 'hard', 'medium', 'easy'].map((_, j, L) => L[(j + i) % 6]);
    let seen = 0; const bot = CG.game.bot;
    CG.game.bot = (c, p, r) => { const t = process.hrtime.bigint(), a = bot(c, p, r), ms = Number(process.hrtime.bigint() - t) / 1e6; R.ms += ms; if (ms > R.slow) R.slow = ms; return a; };
    let g; try {
      g = K.playComputers({ rules: Object.assign({ first: i % n }, RULES), n, seed: 1000 * n + from + i, levels: lv, check(st) { check(st); const A = st.x.ck.last; if (A && st.x.ck.attacks > seen) { seen = st.x.ck.attacks; R.attacks++; if (!A.win) R.lost++; } const e = st.log[st.log.length - 1]; for (const x of st.log.slice(-4)) if (x.k === 'ck.play' && x.n > (R.n || 0)) { R.cards[x.card] = (R.cards[x.card] || 0) + 1; } R.n = e ? e.n : 0; } });
    } finally { CG.game.bot = bot; }
    R.n = 0; R.games++; R.turns.push(g.st.turns); R.seats[(g.st.winner - (i % n) + n) % n]++; R.lv[lv[g.st.winner]] = (R.lv[lv[g.st.winner]] || 0) + 1; R.refused += g.refused; if (g.refused) R.last = g.lastRefused; R.moves += g.moves; if (g.st.turns >= g.st.rules.maxTurns) R.timeout++;
    for (const [a, b] of [[R.types, g.types], [R.phases, g.phases]]) for (const k of Object.keys(b)) a[k] = (a[k] || 0) + b[k];
  }
  return R;
}
if (process.argv[2] === 'games') {
  const [n, from, count] = process.argv.slice(3).map(Number), R = computers(n, from, count, process.argv[6] ? process.argv[6].split(',') : null);
  const t = R.turns.slice().sort((a, b) => a - b), q = f => t[Math.min(t.length - 1, Math.floor(f * t.length))];
  console.log(JSON.stringify({ n, games: R.games, turns: { min: t[0], median: q(0.5), p90: q(0.9), max: t[t.length - 1] }, winsFromFirstSeat: R.seats, winsByLevel: R.lv, attacks: R.attacks, barbariansWin: R.lost, refused: R.refused, last: R.last, timeout: R.timeout, moves: R.moves, msPerMove: +(R.ms / R.moves).toFixed(2), slowest: +R.slow.toFixed(1) }));
  console.log(JSON.stringify(R.types)); console.log(JSON.stringify(R.phases)); console.log(JSON.stringify(R.cards)); process.exit(0);
}
const { test } = require('node:test');

// ------------------------------------------------------------ fixed positions on the beginner board
// tiles: 0 ore 10 | 1 sheep 2 | 2 wood 9 | 3 wheat 12 | 4 brick 6 | 5 sheep 4 | 6 brick 10 | 7 wheat 9 | 8 wood 11 | 9 desert | 10 wood 3 | 11 ore 8 | 12 wood 8 | 13 ore 3 | 14 wheat 4 | 15 sheep 5 | 16 brick 5 | 17 wheat 6 | 18 sheep 11
const G = E.G;
function blank(n = 4, more) { // an empty table, seat 0 on turn, in the middle of its turn
  const st = K.start({ rules: Object.assign({ board: 'beginner' }, copy(RULES), more), n, seed: 5 });
  Object.assign(st, { phase: 'main', step: st.order.length, turn: 0, lastV: -1 }); return st;
}
const solo = (h, i = 0) => G.hexVerts[h].filter(v => G.V[v].hexes.length === 1)[i]; // a corner that touches only tile h
const town = (st, p, ...vs) => vs.forEach(v => { st.vOwner[v] = p; st.vLevel[v] = 1; });
const city = (st, p, ...vs) => vs.forEach(v => { st.vOwner[v] = p; st.vLevel[v] = 2; });
const kn = (st, p, v, s = 1, on = 0, rest = 0) => { st.x.ck.kn.push({ p, v, s, on, rest, up: 0 }); };
const edge = (a, b) => G.V[a].edges.find(e => G.E[e].v.includes(b));
// a line of corners with p's roads along it
function line(st, p, vs) { for (let i = 1; i < vs.length; i++) { const e = edge(vs[i - 1], vs[i]); assert.ok(e !== undefined, vs.join()); st.eOwner[e] = p; } E.updateLongest(st); return vs; }
const rim = h => { const o = []; for (let i = 0; i < 6; i++) o.push(G.hexVerts[h][i]); return o; }; // the six corners round tile h
const has = (st, p, res) => Object.keys(res).forEach(r => { st.players[p].res[r] += res[r]; st.bank[r] -= res[r]; });
function card(st, p, ...cs) { const D = st.x.ck; cs.forEach(id => { const d = D.decks[T.DECK[id]], i = d.indexOf(id); assert.ok(i >= 0, 'no ' + id + ' left'); d.splice(i, 1); D.hand[p].push(id); }); }
const act = (st, p, a) => { const s = E.apply(copy(st), p, a); check(s); return s; };
const no = (st, p, a, re) => assert.throws(() => E.apply(copy(st), p, a), e => (re.test(e.message) ? true : assert.fail(`${JSON.stringify(a)}: "${e.message}" is not ${re}`)));
const play = (st, p, id, a) => act(st, p, Object.assign({ t: 'ck.play', card: id }, a));
const list = (st, p, t) => E.legal(st, p).filter(m => m.t === t);
const SHIP = 1, FACE = [4, 5, 6];
function roll(st, y, r, face, p = st.turn) { // yellow, red, event die (1-3 ship, 4 science, 5 trade, 6 politics)
  const s = copy(st); s.phase = 'roll'; s.turn = p; s.x.ck.force = [y, r]; for (let k = 1; ; k++) { s.dseed = k; if (E.die(copy(s)) === face) break; } const o = E.apply(s, p, { t: 'roll' }); check(o); return o;
}
const rolls = (st, k) => { let s = st; for (let i = 0; i < k; i++) { s = roll(s, 1, 1, SHIP); s.phase = 'main'; } return s; }; // k ships
const quiet = (st, p, ...hs) => hs.forEach(h => city(st, p, solo(h))); // cities far from the action

test('1: the setup gives a town, a city, 3 points and resources only', () => {
  for (const n of [3, 4, 5, 6]) {
    let st = K.start({ rules: RULES, n, seed: 11 }); while (st.phase === 'setup') { const p = E.actors(st)[0]; st = E.apply(st, p, E.legal(st, p)[0]); }
    st.players.forEach((P, p) => { assert.strictEqual(T.corners(st, p, 1).length, 1); assert.strictEqual(T.corners(st, p, 2).length, 1); assert.strictEqual(E.vp(st, p), 3); assert.ok(E.sum(P.res) <= 3); assert.strictEqual(E.sum(P.res.slice(5)), 0); });
    assert.deepStrictEqual(st.bank.slice(5), n > 4 ? [18, 18, 18] : [12, 12, 12]); assert.strictEqual(st.phase, 'roll'); assert.ok(!E.legal(st, st.turn).some(m => m.t === 'buy')); check(st);
    const c = T.corners(st, 0, 2)[0]; assert.strictEqual(E.sum(st.players[0].res), E.geo(st).V[c].hexes.filter(h => st.hexRes[h] >= 0).length, 'one card a tile');
  }
});

test('2, 3, 4, 27: what cities pay, a short bank, the robber', () => {
  const st = blank(); city(st, 0, solo(2)); city(st, 1, solo(6)); town(st, 2, solo(2, 1));
  let s = roll(st, 4, 5, 4); assert.deepStrictEqual(s.players[0].res, [1, 0, 0, 0, 0, 0, 0, 1]); assert.deepStrictEqual(s.players[2].res, [1, 0, 0, 0, 0, 0, 0, 0]);
  s = roll(st, 5, 5, 4); assert.deepStrictEqual(s.players[1].res, [0, 2, 0, 0, 0, 0, 0, 0]);
  for (const [h, y, r, a, b] of [[1, 1, 1, SHEEP, CLOTH], [0, 5, 5, ORE, COIN]]) { const q = blank(); city(q, 0, solo(h)); const o = roll(q, y, r, 4); assert.strictEqual(o.players[0].res[a], 1); assert.strictEqual(o.players[0].res[b], 1); }
  const t = blank(); city(t, 0, solo(2)); city(t, 1, solo(2, 1)); has(t, 3, { [WOOD]: 14, [PAPER]: 11 }); s = roll(t, 4, 5, 4);
  assert.deepStrictEqual([s.players[0].res[WOOD], s.players[1].res[WOOD], s.players[0].res[PAPER], s.players[1].res[PAPER], s.bank[PAPER]], [1, 1, 0, 0, 1]);
  st.robber = 2; st.x.ck.attacks = 1; s = roll(st, 4, 5, 4); assert.strictEqual(E.sum(s.players[0].res), 0);
  const f = blank(); city(f, 0, solo(2)); f.x.ck.ship = 6; s = roll(f, 4, 5, SHIP); assert.strictEqual(s.vLevel[solo(2)], 1); assert.deepStrictEqual(s.players[0].res, [1, 0, 0, 0, 0, 0, 0, 0], '27: a city that just fell pays as a town');
});

test('5, 6, 26: science 3 takes a resource when the roll gave nothing', () => {
  const st = blank(); city(st, 0, solo(2)); town(st, 1, solo(6)); st.x.ck.lvl[0] = [3, 0, 0]; st.x.ck.lvl[1] = [3, 0, 0]; st.robber = 2; st.x.ck.attacks = 1; st.turn = 2;
  let s = roll(st, 4, 5, 5); assert.strictEqual(s.phase, 'ck.aqua'); assert.deepStrictEqual(E.actors(s), [0, 1]); assert.deepStrictEqual(list(s, 0, 'ck.aqua').map(m => m.r), [0, 1, 2, 3, 4, -1]);
  no(s, 0, { t: 'ck.aqua', r: CLOTH }, /can't/); s = act(s, 1, { t: 'ck.aqua', r: ORE }); s = act(s, 0, { t: 'ck.aqua', r: -1 }); assert.strictEqual(s.phase, 'main'); assert.strictEqual(s.players[1].res[ORE], 1); assert.strictEqual(E.sum(s.players[0].res), 0);
  s = roll(st, 5, 5, 5); assert.deepStrictEqual(E.actors(s), [0], '6: seat 1 got brick'); s = roll(st, 3, 4, 5); assert.notStrictEqual(s.phase, 'ck.aqua', 'not on a 7');
  st.x.ck.lvl[0] = [2, 0, 0]; assert.deepStrictEqual(E.actors(roll(st, 4, 5, 5)), [1]);
  st.vLevel[solo(2)] = 1; st.x.ck.lvl[0] = [3, 1, 0]; has(st, 0, { [CLOTH]: 5, [PAPER]: 5 }); assert.deepStrictEqual(E.actors(roll(st, 4, 5, 6)), [0, 1], '26: still works without a city'); st.turn = 0; no(st, 0, { t: 'ck.improve', k: 1, v: -1 }, /need a city/);
});

test('7, 8, 9, 10, 12: the 7, walls and the sleeping robber', () => {
  const st = blank(); city(st, 1, solo(2), solo(6)); st.x.ck.walls = [solo(2), solo(6)]; has(st, 1, { 0: 4, 1: 4, 5: 3 });
  let s = roll(st, 3, 4, 4); assert.strictEqual(s.phase, 'main', '9: no robber'); assert.strictEqual(s.robber, st.robber); assert.strictEqual(E.handLimit(st, 1), 11);
  has(st, 1, { 7: 1 }); s = roll(st, 3, 4, 4); assert.deepStrictEqual(s.discard, { 1: 6 }); s = act(s, 1, { t: 'discard', cards: [2, 0, 0, 0, 0, 3, 0, 1] }); assert.strictEqual(s.phase, 'main'); assert.strictEqual(s.robber, st.robber);
  const u = blank(); has(u, 2, { 0: 3, 5: 3, 6: 2 }); assert.deepStrictEqual(roll(u, 3, 4, 4).discard, { 2: 4 });
  const w = blank(); w.x.ck.ship = 6; city(w, 1, solo(2)); w.x.ck.walls = [solo(2)]; has(w, 1, { 0: 9 }); s = roll(w, 3, 4, SHIP); assert.deepStrictEqual(s.x.ck.walls, []); assert.deepStrictEqual(s.discard, { 1: 4 }, '12: the wall is gone'); w.x.ck.ship = 0; assert.strictEqual(roll(w, 3, 4, SHIP).discard, null);
  const c = blank(); line(c, 0, rim(9).slice(0, 3)); kn(c, 0, rim(9)[0], 1, 1); card(c, 0, 'tax'); no(c, 0, { t: 'ck.chase', v: rim(9)[0], h: 0, from: -1 }, /asleep/); no(c, 0, { t: 'ck.play', card: 'tax', h: 0 }, /asleep/);
});

test('11: the first attack and a 7 on one roll: attack, giving back, then the robber', () => {
  const st = blank(); st.x.ck.ship = 6; city(st, 1, solo(2), solo(6)); town(st, 1, solo(0)); has(st, 2, { 0: 8 }); let s = roll(st, 3, 4, SHIP);
  assert.strictEqual(s.phase, 'ck.pillage'); assert.strictEqual(s.discard, null); s = act(s, 1, { t: 'ck.pillage', v: solo(6) }); assert.strictEqual(s.phase, 'discard'); s = act(s, 2, { t: 'discard', cards: [4, 0, 0, 0, 0, 0, 0, 0] }); assert.strictEqual(s.phase, 'robber'); assert.deepStrictEqual(E.actors(s), [0]);
  s = act(s, 0, { t: 'robber', h: 2, from: 2 === s.vOwner[solo(2)] ? 2 : E.victims(s, 0, 2).concat(-1)[0] }); assert.strictEqual(s.phase, 'main'); assert.strictEqual(s.robber, 2);
});

test('13, 14, 15, 16: the ship, the strengths', () => {
  const st = blank(); quiet(st, 1, 2, 6); quiet(st, 2, 0, 11); let s = rolls(st, 6); assert.strictEqual(s.x.ck.ship, 6); assert.strictEqual(s.x.ck.attacks, 0); assert.ok(s.vLevel.filter(l => l === 2).length === 4);
  s.x.ck.lvl[1][0] = 4; s.x.ck.metro[0] = { p: 1, v: solo(2) }; quiet(s, 3, 16); s.x.ck.lvl[3][0] = 0;
  const set = (...L) => { const q = copy(s); q.x.ck.kn = []; q.eOwner.fill(-1); const V = rim(9); line(q, 0, V.slice(0, 5)); L.forEach(([lv, on], i) => kn(q, 0, V[i], lv, on)); return q; };
  let a = roll(set([3, 1], [2, 1]), 1, 1, SHIP); assert.strictEqual(a.x.ck.last.barb, 5); assert.strictEqual(a.x.ck.last.def, 5); assert.strictEqual(a.x.ck.last.win, true, '15'); assert.strictEqual(a.x.ck.def[0], 1, '25: no city needed');
  assert.ok(a.x.ck.kn.every(k => !k.on)); assert.strictEqual(a.x.ck.ship, 0); assert.strictEqual(a.x.ck.attacks, 1); assert.strictEqual(rolls(a, 6).x.ck.attacks, 1);
  a = roll(set([3, 1], [2, 0], [2, 0]), 1, 1, SHIP); assert.strictEqual(a.x.ck.last.def, 3, '16'); assert.strictEqual(a.x.ck.last.win, false); assert.deepStrictEqual(E.actors(a), [2], 'seat 1 has one plain city, seat 3 one'); assert.deepStrictEqual(a.x.ck.last.lost, [{ p: 1, v: solo(6) }, { p: 3, v: solo(16) }]);
});

test('17, 18, 19, 20: who loses a city', () => {
  const st = blank(); st.x.ck.ship = 6; quiet(st, 0, 2); quiet(st, 1, 6, 0); quiet(st, 2, 11, 7); quiet(st, 3, 16); st.x.ck.lvl[0][1] = 4; st.x.ck.metro[1] = { p: 0, v: solo(2) };
  const V = rim(9), W = rim(13).filter(v => !V.includes(v)); line(st, 1, V.slice(0, 2)); line(st, 2, V.slice(2, 4)); line(st, 3, W.slice(0, 2)); kn(st, 1, V[0], 1, 1); kn(st, 2, V[3], 1, 1); kn(st, 3, W[0], 2, 1);
  let s = roll(st, 1, 1, SHIP); assert.deepStrictEqual([s.x.ck.last.barb, s.x.ck.last.def], [6, 4]); assert.deepStrictEqual(E.actors(s), [1, 2]); assert.deepStrictEqual(list(s, 1, 'ck.pillage').map(m => m.v).sort(), [solo(6), solo(0)].sort());
  no(s, 1, { t: 'ck.pillage', v: solo(2) }, /can't/); s = act(s, 2, { t: 'ck.pillage', v: solo(7) }); s = act(s, 1, { t: 'ck.pillage', v: solo(0) }); assert.strictEqual(s.phase, 'main'); assert.deepStrictEqual(s.vOwner.map((o, v) => (o >= 0 ? s.vLevel[v] : 0)).filter(Boolean).sort(), [1, 1, 2, 2, 2, 2]);
  const t = blank(); t.x.ck.ship = 6; town(t, 0, solo(2)); quiet(t, 1, 6); quiet(t, 2, 0, 11); line(t, 1, V.slice(0, 2)); kn(t, 1, V[0], 1, 1); s = roll(t, 1, 1, SHIP); assert.deepStrictEqual(E.actors(s), [2], '18: only towns = skipped'); assert.strictEqual(s.vLevel[solo(6)], 2);
  const m = blank(); m.x.ck.ship = 6; quiet(m, 0, 2); quiet(m, 1, 6); m.x.ck.lvl[0][2] = 4; m.x.ck.lvl[1][1] = 4; m.x.ck.metro = [null, { p: 1, v: solo(6) }, { p: 0, v: solo(2) }]; line(m, 0, V.slice(0, 2)); kn(m, 0, V[0], 1, 1); s = roll(m, 1, 1, SHIP);
  assert.strictEqual(s.phase, 'main'); assert.deepStrictEqual(s.x.ck.last.lost, []); assert.strictEqual(s.x.ck.last.win, false); assert.strictEqual(s.x.ck.kn[0].on, 0); assert.strictEqual(E.robberOn(s), true, '19');
  const z = blank(); z.x.ck.ship = 6; s = roll(z, 1, 1, SHIP); assert.strictEqual(s.phase, 'main'); assert.strictEqual(E.sum(s.x.ck.def), 0, 'strength 0: nobody is a hero');
});

test('21, 22: a fallen city with no town piece left lies on its side and is rebuilt first', () => {
  const st = blank(); st.x.ck.ship = 6; town(st, 0, solo(0), solo(1), solo(2), solo(6), solo(7)); city(st, 0, solo(11)); let s = roll(st, 1, 1, SHIP); const v = solo(11);
  assert.deepStrictEqual(s.x.ck.side, [v]); assert.strictEqual(s.vLevel[v], 1); assert.strictEqual(E.vp(s, 0), 6); assert.strictEqual(E.settlesLeft(s, 0), 0); has(s, 0, { 3: 2 - s.players[0].res[3], 4: 3 });
  assert.strictEqual(roll(s, 4, 4, 4).players[0].res[ORE], 4, 'pays as a town'); assert.deepStrictEqual(list(s, 0, 'city'), [{ t: 'city', v }]); no(s, 0, { t: 'city', v: solo(0) }, /Upgrade/); card(s, 0, 'medicine'); assert.deepStrictEqual(list(s, 0, 'ck.play').map(m => m.v), [v]);
  city(s, 0, solo(16), solo(17), solo(18)); s = act(s, 0, { t: 'city', v }); assert.deepStrictEqual(s.x.ck.side, []); assert.strictEqual(s.vLevel[v], 2); assert.strictEqual(E.citiesLeft(s, 0), 0); assert.strictEqual(E.settlesLeft(s, 0), 0);
});

test('23, 24: two heroes draw a card each, over 4 goes back before the cards are paid', () => {
  const st = blank(); st.x.ck.ship = 6; const V = rim(9); line(st, 1, V.slice(0, 2)); line(st, 3, V.slice(3, 5)); kn(st, 1, V[0], 2, 1); kn(st, 3, V[3], 2, 1); st.turn = 3; town(st, 0, solo(1)); card(st, 1, 'spy', 'spy', 'wedding', 'mining');
  let s = roll(st, 1, 1, SHIP); assert.strictEqual(s.phase, 'ck.reward'); assert.deepStrictEqual(E.actors(s), [3]); assert.strictEqual(E.sum(s.x.ck.def), 0); const top = s.x.ck.decks[2].at(-1); s = act(s, 3, { t: 'ck.reward', k: 2 }); assert.ok(s.x.ck.hand[3].concat(s.x.ck.pts[3]).includes(top));
  s.x.ck.decks[0] = s.x.ck.decks[0].filter(c => c !== 'crane').concat('crane', 'crane'); assert.deepStrictEqual(E.actors(s), [1]); s = act(s, 1, { t: 'ck.reward', k: 0 }); assert.strictEqual(s.phase, 'ck.toss'); assert.deepStrictEqual(E.actors(s), [1]); assert.strictEqual(E.sum(s.players[0].res), 0, 'not paid yet');
  no(s, 1, { t: 'ck.toss', i: 'tax' }, /can't/); s = act(s, 1, { t: 'ck.toss', i: 'spy' }); assert.strictEqual(s.phase, 'main'); assert.strictEqual(s.players[0].res[SHEEP], 1); assert.strictEqual(s.x.ck.decks[2][0], 'spy', 'under the deck'); assert.ok(!s.log.some(e => e.k === 'ck.toss' && JSON.stringify(e).includes('spy')));
});

test('28: 13 points through the defender point win at once, on another turn when it comes round', () => {
  const st = blank(4, { vp: 3 }); st.x.ck.ship = 6; const V = rim(9); line(st, 0, V.slice(0, 2)); kn(st, 0, V[0], 1, 1); town(st, 0, solo(0), solo(2)); let s = roll(st, 1, 1, SHIP); assert.strictEqual(s.phase, 'over'); assert.strictEqual(s.winner, 0);
  s = roll(st, 1, 1, SHIP, 1); assert.strictEqual(s.phase, 'main'); s = act(s, 1, { t: 'end' }); s.turn = 0; s = E.apply(s, 0, { t: 'roll' }); assert.strictEqual(s.winner, 0);
});

test('29, 47, 48: drawing cards', () => {
  const st = blank(); assert.deepStrictEqual(st.x.ck.decks.map(d => d.length), [18, 18, 18]);
  for (let l = 0; l <= 5; l++) for (let red = 1; red <= 6; red++) for (const k of [0, 1, 2]) { const q = copy(st); q.x.ck.lvl[2][k] = l; const s = roll(q, 1, red, FACE[k]); assert.strictEqual(s.x.ck.hand[2].length + s.x.ck.pts[2].length, l && red <= l + 1 ? 1 : 0, `level ${l}, red ${red}`); }
  st.x.ck.lvl[0][2] = 5; st.x.ck.lvl[1][2] = 5; card(st, 0, 'spy', 'spy', 'tax', 'tax'); card(st, 1, 'crane', 'crane', 'mining', 'mining'); town(st, 3, solo(1)); const D = st.x.ck.decks[2]; D.push(...['wedding', 'treason'].map(c => D.splice(D.indexOf(c), 1)[0]));
  let s = roll(st, 1, 1, 6); assert.deepStrictEqual(E.actors(s), [1]); assert.strictEqual(s.x.ck.hand[0].length, 5, 'the turn player draws first and may hold 5'); assert.ok(s.x.ck.hand[0].includes('treason')); assert.strictEqual(s.players[3].res[SHEEP], 0);
  s = act(s, 1, { t: 'ck.toss', i: 'crane' }); assert.strictEqual(s.phase, 'main'); assert.strictEqual(s.players[3].res[SHEEP], 1); s = act(s, 0, { t: 'end' }); assert.strictEqual(s.phase, 'ck.toss'); assert.deepStrictEqual(E.actors(s), [0]); assert.strictEqual(s.turn, 0); s = act(s, 0, { t: 'ck.toss', i: 'tax' }); assert.strictEqual(s.phase, 'roll'); assert.strictEqual(s.turn, 1);
  const e = blank(); e.x.ck.lvl.forEach(l => { l[1] = 5; }); e.x.ck.hand[3] = e.x.ck.decks[1].splice(0, 17); e.x.ck.hand[3].splice(0, 17).forEach((c, i) => e.x.ck.hand[i % 4].push(c)); /* one card left */ s = E.apply(Object.assign(e, { phase: 'roll' }), 0, { t: 'roll' }); check(s);
  const f = blank(); f.x.ck.lvl[1][0] = 1; f.x.ck.decks[0] = f.x.ck.decks[0].filter(c => c !== 'printing').concat('printing'); s = roll(f, 1, 1, 4); assert.deepStrictEqual(s.x.ck.pts[1], ['printing']); assert.strictEqual(E.vp(s, 1), 1); assert.ok(s.log.some(x => x.k === 'ck.point' && x.card === 'printing'));
});

test('30, 31, 32, 33: levels and metropolises', () => {
  const st = blank(); quiet(st, 0, 2, 6); quiet(st, 1, 0); has(st, 0, { [PAPER]: 5, [CLOTH]: 6 }); has(st, 1, { [PAPER]: 7 }); st.x.ck.lvl[0] = [3, 0, 0]; st.x.ck.lvl[1] = [3, 0, 0];
  assert.deepStrictEqual(list(st, 0, 'ck.improve').filter(m => m.k === 0).map(m => m.v).sort(), [solo(2), solo(6)].sort()); no(st, 0, { t: 'ck.improve', k: 0, v: -1 }, /Pick a city/); no(st, 0, { t: 'ck.improve', k: 2, v: -1 }, /Need 1 coin/);
  let s = act(st, 0, { t: 'ck.improve', k: 0, v: solo(2) }); assert.strictEqual(E.vp(s, 0), 6); assert.strictEqual(s.players[0].res[PAPER], 1); s = act(s, 0, { t: 'ck.improve', k: 1, v: -1 }); s = act(s, 0, { t: 'ck.improve', k: 1, v: -1 }); assert.deepStrictEqual(s.x.ck.lvl[0], [4, 2, 0]);
  s.turn = 1; s = act(s, 1, { t: 'ck.improve', k: 0, v: -1 }); assert.strictEqual(s.x.ck.metro[0].p, 0, 'second at 4 gets nothing'); s.bank[PAPER] -= 2; s.players[1].res[PAPER] += 2; assert.strictEqual(s.players[1].res[PAPER], 5);
  s = act(s, 1, { t: 'ck.improve', k: 0, v: solo(0) }); assert.deepStrictEqual(s.x.ck.metro[0], { p: 1, v: solo(0) }); assert.strictEqual(E.vp(s, 0), 4); assert.strictEqual(E.vp(s, 1), 4);
  s.turn = 0; has(s, 0, { [PAPER]: 4 }); s = act(s, 0, { t: 'ck.improve', k: 0, v: -1 }); assert.strictEqual(s.x.ck.metro[0].p, 1, '30, 32: it stays'); no(s, 0, { t: 'ck.improve', k: 0, v: -1 }, /top/);
  const a = copy(s); a.x.ck.ship = 6; assert.deepStrictEqual(list(roll(a, 1, 1, SHIP), 0, 'ck.pillage').map(m => m.v).sort(), [solo(2), solo(6)].sort(), '33'); assert.strictEqual(roll(a, 1, 1, SHIP).vLevel[solo(0)], 2);
  const o = blank(); quiet(o, 0, 2); o.x.ck.lvl[0] = [0, 4, 3]; o.x.ck.metro[1] = { p: 0, v: solo(2) }; has(o, 0, { [CLOTH]: 5, [COIN]: 4 }); no(o, 0, { t: 'ck.improve', k: 2, v: -1 }, /without a metropolis/); s = act(o, 0, { t: 'ck.improve', k: 1, v: -1 }); assert.strictEqual(s.x.ck.lvl[0][1], 5); assert.strictEqual(s.x.ck.metro[1].v, solo(2));
});

test('34, crane; walls; engineering', () => {
  const st = blank(); card(st, 0, 'crane', 'crane', 'engineering'); no(st, 0, { t: 'ck.play', card: 'crane', k: 0, v: -1 }, /No improvement/); no(st, 0, { t: 'ck.play', card: 'engineering', v: 3 }, /No city/); quiet(st, 0, 2, 6, 0, 11);
  let s = play(st, 0, 'crane', { k: 0, v: -1 }); assert.deepStrictEqual(s.x.ck.lvl[0], [1, 0, 0]); no(s, 0, { t: 'ck.play', card: 'crane', k: 0, v: -1 }, /No improvement/); has(s, 0, { [PAPER]: 1 }); s = play(s, 0, 'crane', { k: 0, v: -1 }); assert.strictEqual(s.players[0].res[PAPER], 0); assert.strictEqual(s.x.ck.decks[0].length, 17);
  s = play(st, 0, 'engineering', { v: solo(2) }); no(s, 0, { t: 'ck.wall', v: solo(6) }, /2 brick/); has(s, 0, { [BRICK]: 6 }); no(s, 0, { t: 'ck.wall', v: solo(2) }, /has a wall/); no(s, 0, { t: 'ck.wall', v: solo(18) }, /under your cities/); s = act(s, 0, { t: 'ck.wall', v: solo(6) }); s = act(s, 0, { t: 'ck.wall', v: solo(0) }); no(s, 0, { t: 'ck.wall', v: solo(11) }, /No walls left/); assert.strictEqual(E.handLimit(s, 0), 13); assert.strictEqual(s.players[0].res[BRICK], 2);
});

test('35, 36, 37, 38: knights: recruiting, waking, promoting, acting', () => {
  const st = blank(), V = line(st, 0, rim(9).slice(0, 5)); has(st, 0, { [SHEEP]: 9, [ORE]: 9, [WHEAT]: 9 }); no(st, 0, { t: 'ck.recruit', v: solo(2) }, /empty corner/);
  let s = act(st, 0, { t: 'ck.recruit', v: V[0] }); assert.deepStrictEqual([s.players[0].res[SHEEP], s.players[0].res[ORE]], [8, 8]); s = act(s, 0, { t: 'ck.activate', v: V[0] }); assert.strictEqual(s.players[0].res[WHEAT], 8); no(s, 0, { t: 'ck.activate', v: V[0] }, /already active/);
  no(s, 0, { t: 'ck.move', v: V[0], to: V[2] }, /earlier turn/); let n = act(s, 0, { t: 'end' }); assert.strictEqual(n.x.ck.kn[0].rest, 0); n.turn = 0; n.phase = 'main'; n = act(n, 0, { t: 'ck.move', v: V[0], to: V[2] }); assert.deepStrictEqual(n.x.ck.kn[0], { p: 0, v: V[2], s: 1, on: 0, rest: 0, up: 0 });
  n = act(n, 0, { t: 'ck.activate', v: V[2] }); no(n, 0, { t: 'ck.move', v: V[2], to: V[0] }, /earlier turn/); assert.strictEqual(T.strength(n, 0), 1);
  const u = blank(); line(u, 0, V); kn(u, 0, V[0], 1, 1); has(u, 0, { [SHEEP]: 4, [ORE]: 4 }); card(u, 0, 'smithing'); n = act(u, 0, { t: 'ck.promote', v: V[0] }); no(n, 0, { t: 'ck.promote', v: V[0] }, /Already promoted/); no(n, 0, { t: 'ck.play', card: 'smithing', v: V[0], v2: -1 }, /No knight/); n = act(n, 0, { t: 'ck.move', v: V[0], to: V[1] }); assert.strictEqual(n.x.ck.kn[0].s, 2);
  no(s, 0, { t: 'ck.recruit', v: V[0] }, /empty corner/); s = act(s, 0, { t: 'ck.recruit', v: V[1] }); no(s, 0, { t: 'ck.recruit', v: V[2] }, /No basic/); s = act(s, 0, { t: 'ck.promote', v: V[0] }); s = act(s, 0, { t: 'ck.recruit', v: V[2] }); assert.strictEqual(s.x.ck.kn.length, 3); s.x.ck.kn[0].up = 0; no(s, 0, { t: 'ck.promote', v: V[0] }, /politics level 3/); s.x.ck.lvl[0][2] = 3; s = act(s, 0, { t: 'ck.promote', v: V[0] }); assert.strictEqual(s.x.ck.kn[0].s, 3); no(s, 0, { t: 'ck.promote', v: V[0] }, /No stronger/);
});

test('39: smithing: the order of the two knights matters', () => {
  const st = blank(), V = line(st, 0, rim(9).slice(0, 5)); st.x.ck.lvl[0][2] = 3; kn(st, 0, V[0], 2); kn(st, 0, V[1], 2); kn(st, 0, V[2], 1); card(st, 0, 'smithing');
  no(st, 0, { t: 'ck.play', card: 'smithing', v: V[2], v2: V[0] }, /No knight/); const s = play(st, 0, 'smithing', { v: V[0], v2: V[2] }); assert.deepStrictEqual(s.x.ck.kn.map(k => k.s), [3, 2, 2]); assert.deepStrictEqual(st.x.ck.kn.map(k => k.s), [2, 2, 1]);
});

test('40, 45: others\' knights stop roads and knights, own pieces don\'t', () => {
  const st = blank(), V = line(st, 0, rim(9)); st.eOwner[edge(V[0], V[5])] = -1; E.updateLongest(st); kn(st, 0, V[0], 1, 1); town(st, 0, V[1]); kn(st, 1, V[3], 1, 0); let to = list(st, 0, 'ck.move').map(m => m.to); assert.deepStrictEqual(to, [V[2]]);
  const out = G.V[V[3]].edges.find(e => st.eOwner[e] < 0); assert.ok(!E.legalRoads(st, 0).includes(out)); st.x.ck.kn.pop(); assert.ok(E.legalRoads(st, 0).includes(out)); assert.deepStrictEqual(list(st, 0, 'ck.move').map(m => m.to).sort(), [V[2], V[3], V[4], V[5]].sort());
  kn(st, 1, V[3], 1, 0); const u = G.E[out].v.find(v => v !== V[3]), more = G.V[u].edges.find(e => e !== out); st.eOwner[more] = 0; assert.ok(E.legalRoads(st, 0).includes(out), '45: another way in'); town(st, 1, V[2]); st.vOwner[V[1]] = -1; st.vLevel[V[1]] = 0; assert.deepStrictEqual(list(st, 0, 'ck.move').map(m => m.to), [V[1]]);
});

test('41, 42: pushing knights away', () => {
  const st = blank(), V = rim(9); line(st, 0, V.slice(0, 3)); kn(st, 0, V[0], 2, 1); kn(st, 1, V[2], 1, 1, 1); st.eOwner[edge(V[2], V[3])] = 1; st.eOwner[edge(V[3], V[4])] = 1;
  let s = act(st, 0, { t: 'ck.displace', v: V[0], to: V[2] }); assert.strictEqual(s.phase, 'ck.flee'); assert.deepStrictEqual(E.actors(s), [1]); assert.deepStrictEqual(list(s, 1, 'ck.flee').map(m => m.to).sort(), [V[3], V[4]].sort()); s = act(s, 1, { t: 'ck.flee', to: V[4] }); assert.strictEqual(s.phase, 'main'); assert.strictEqual(T.knightAt(s, V[4]).on, 1, '42: stays awake'); assert.strictEqual(T.knightAt(s, V[2]).on, 0);
  st.x.ck.kn[1].s = 2; no(st, 0, { t: 'ck.displace', v: V[0], to: V[2] }, /weaker/); st.x.ck.kn[1].s = 1; st.eOwner[edge(V[2], V[3])] = -1; st.eOwner[edge(V[3], V[4])] = -1; s = E.apply(copy(st), 0, { t: 'ck.displace', v: V[0], to: V[2] }); assert.strictEqual(s.phase, 'main'); assert.strictEqual(s.x.ck.kn.length, 1, 'nowhere to go');
  const f = blank(); line(f, 0, V.slice(0, 3)); f.eOwner[edge(V[1], V[2])] = 1; f.eOwner[edge(V[2], V[3])] = 0; f.eOwner[edge(V[3], V[4])] = 0; f.eOwner[edge(V[4], V[5])] = 0; f.eOwner[edge(V[5], V[0])] = 1; f.eOwner[edge(V[0], V[1])] = 1; // seat 1 can walk back to where the attacker came from
  kn(f, 0, V[5], 3, 1); kn(f, 1, V[2], 2, 0); assert.ok(T.reach(f, 1, V[2]).to.includes(V[1])); s = act(f, 0, { t: 'ck.displace', v: V[5], to: V[2] }); assert.ok(list(s, 1, 'ck.flee').some(m => m.to === V[5]), '41');
});

test('43, 44: a knight cuts a road; towns next to and under a knight', () => {
  const st = blank(), a = rim(9), b = a.concat(); line(st, 0, b); st.eOwner[edge(b[5], b[0])] = -1; const x = G.V[b[5]].adj.find(v => !b.includes(v)); st.eOwner[edge(b[5], x)] = 0; E.updateLongest(st); assert.deepStrictEqual([st.longest.p, st.longest.len], [0, 6]);
  const out = G.V[b[3]].adj.find(v => !b.includes(v)); st.eOwner[edge(b[3], out)] = 1; st.turn = 1; has(st, 1, { [SHEEP]: 1, [ORE]: 1 }); let s = act(st, 1, { t: 'ck.recruit', v: b[3] }); assert.strictEqual(s.longest.p, -1); assert.strictEqual(s.roadLen[0], 3); s.x.ck.kn[0].on = 1; s = act(s, 1, { t: 'ck.move', v: b[3], to: out }); assert.strictEqual(s.longest.p, 0);
  const t = blank(), V = line(t, 0, rim(9).slice(0, 4)); has(t, 0, { 0: 2, 1: 2, 2: 2, 3: 2 }); kn(t, 0, V[2]); assert.ok(!E.settleOk(t, 0, V[2])); no(t, 0, { t: 'settle', v: V[2] }, /./); assert.ok(E.settleOk(t, 0, V[3])); act(t, 0, { t: 'settle', v: V[3] });
});

test('46: the build step of 5-6 players: knights may be woken there and act on the own turn', () => {
  let st = K.start({ rules: RULES, n: 5, seed: 3 }); while (st.phase === 'setup') { const p = E.actors(st)[0]; st = E.apply(st, p, E.legal(st, p)[0]); }
  st.phase = 'main'; const p = (st.turn + 1) % 5; st.players.forEach(P => { P.res.forEach((c, r) => { st.bank[r] += c; P.res[r] = 0; }); }); const e = st.eOwner.indexOf(p), v = E.geo(st).E[e].v.find(u => st.vOwner[u] < 0); kn(st, p, v); has(st, p, { [WHEAT]: 1, [PAPER]: 1 });
  let s = act(st, st.turn, { t: 'end' }); assert.strictEqual(s.phase, 'build'); assert.deepStrictEqual(E.actors(s), [p]); assert.deepStrictEqual([...new Set(E.legal(s, p).map(m => m.t))].sort(), ['ck.activate', 'ck.improve', 'end']); s = act(s, p, { t: 'ck.improve', k: 0, v: -1 }); assert.strictEqual(s.phase, 'build'); s = act(s, p, { t: 'ck.activate', v }); assert.strictEqual(s.phase, 'roll'); assert.strictEqual(s.turn, p); assert.ok(T.ready(s.x.ck.kn[0]));
});

test('49: alchemy sets the dice, only before the roll', () => {
  const st = blank(); card(st, 0, 'alchemy'); no(st, 0, { t: 'ck.play', card: 'alchemy' }, /before you roll/); st.phase = 'roll'; st.x.ck.ship = 2; st.x.ck.lvl[1] = [5, 5, 5]; assert.strictEqual(list(st, 0, 'ck.alchemy').length, 36); no(st, 0, { t: 'ck.alchemy', y: 7, r: 1 }, /1 to 6/);
  let s = act(st, 0, { t: 'ck.alchemy', y: 3, r: 4 }); assert.strictEqual(s.phase, 'roll'); const two = copy(s); card(two, 0, 'alchemy'); no(two, 0, { t: 'ck.alchemy', y: 1, r: 1 }, /already set/); town(two, 0, solo(4)); two.players[0].level = 'hard'; const was = CG.refused.n; assert.deepStrictEqual(CG.game.bot({ state: two }, 0, () => 0.5), { t: 'roll' }); assert.strictEqual(CG.refused.n, was, 'a computer with a second one just rolls'); s = act(s, 0, { t: 'roll' }); assert.deepStrictEqual(s.dice, [3, 4]); const D = s.x.ck; assert.strictEqual(D.ev.red, 4); assert.ok(D.ship === 3 || D.hand[1].length + D.pts[1].length === 1); assert.strictEqual(D.force, null); assert.strictEqual(D.decks[0].includes('alchemy'), true);
});

test('50, 51: irrigation, mining, monopolies', () => {
  const st = blank(); card(st, 0, 'mining', 'irrigation', 'monoRes', 'monoCom'); no(st, 0, { t: 'ck.play', card: 'mining' }, /no building/); assert.strictEqual(st.x.ck.hand[0].length, 4);
  city(st, 0, ...G.hexVerts[3].filter(v => G.V[v].hexes.every(h => h === 3 || st.hexRes[h] !== 3)).filter((v, i, L) => i === 0 || i === L.length - 1).slice(0, 2)); town(st, 0, solo(7)); let s = play(st, 0, 'irrigation'); assert.strictEqual(s.players[0].res[WHEAT], 4, 'two different fields'); st.robber = 3; assert.strictEqual(play(st, 0, 'irrigation').players[0].res[WHEAT], 4);
  has(st, 1, { [WHEAT]: 16 }); s = play(st, 0, 'irrigation'); assert.strictEqual(s.players[0].res[WHEAT], 3); has(st, 1, { [WHEAT]: 3 }); no(st, 0, { t: 'ck.play', card: 'irrigation' }, /bank/);
  town(st, 0, solo(0)); assert.strictEqual(play(st, 0, 'mining').players[0].res[ORE], 2 * T.tilesBeside(st, 0).filter(h => st.hexRes[h] === ORE).length);
  has(st, 2, { [WHEAT]: 0, [ORE]: 1, [CLOTH]: 3 }); has(st, 3, { [ORE]: 5, [CLOTH]: 1 }); s = play(st, 0, 'monoRes', { r: ORE }); assert.strictEqual(s.players[0].res[ORE], 3); s = play(st, 0, 'monoRes', { r: SHEEP }); assert.strictEqual(s.x.ck.hand[0].length, 3, 'spent for nothing'); s = play(st, 0, 'monoCom', { r: CLOTH }); assert.deepStrictEqual([0, 1, 2, 3].map(p => s.players[p].res[CLOTH]), [2, 0, 2, 0]); no(st, 0, { t: 'ck.play', card: 'monoCom', r: ORE }, /commodity/);
});

test('52: invention', () => {
  const st = blank(); card(st, 0, 'invention'); for (const h of [1, 3, 4, 11, 9]) no(st, 0, { t: 'ck.play', card: 'invention', h: Math.min(0, h), h2: Math.max(0, h) }, /two different/); no(st, 0, { t: 'ck.play', card: 'invention', h: 0, h2: 6 }, /two different/);
  st.robber = 5; const s = play(st, 0, 'invention', { h: 0, h2: 5 }); assert.deepStrictEqual([s.hexNum[0], s.hexNum[5], s.robber], [4, 10, 5]);
});

test('medicine, encouragement, road building', () => {
  const st = blank(); card(st, 0, 'medicine', 'encourage', 'roads'); town(st, 0, solo(2)); no(st, 0, { t: 'ck.play', card: 'medicine', v: solo(2) }, /2 ore/); has(st, 0, { [ORE]: 2, [WHEAT]: 1 }); let s = play(st, 0, 'medicine', { v: solo(2) }); assert.strictEqual(s.vLevel[solo(2)], 2); assert.strictEqual(E.sum(s.players[0].res), 0);
  no(st, 0, { t: 'ck.play', card: 'encourage' }, /active/); const V = line(st, 0, rim(9).slice(0, 4)); kn(st, 0, V[0]); kn(st, 0, V[1], 2, 1); s = play(st, 0, 'encourage'); assert.deepStrictEqual(s.x.ck.kn.map(k => [k.on, k.rest]), [[1, 1], [1, 0]]);
  s = play(st, 0, 'roads'); assert.strictEqual(s.phase, 'ck.roads'); const e = list(s, 0, 'ck.roads')[0]; s = act(s, 0, e); assert.strictEqual(s.phase, 'ck.roads'); assert.strictEqual(act(s, 0, { t: 'ck.roads', e: -1 }).phase, 'main'); s = act(s, 0, list(s, 0, 'ck.roads')[0]); assert.strictEqual(s.phase, 'main'); assert.strictEqual(s.eOwner.filter(o => o === 0).length, 5); assert.strictEqual(E.sum(s.players[0].res), 3);
  const all = blank(); card(all, 0, 'roads'); let c = 0; for (let i = 0; i < 72 && c < 14; i++) { all.eOwner[i] = 0; c++; } E.updateLongest(all); s = play(all, 0, 'roads'); assert.strictEqual(E.phaseData(s).left, 1); s = act(s, 0, list(s, 0, 'ck.roads')[0]); assert.strictEqual(s.phase, 'main', 'the 15th road ends it'); no(s, 0, { t: 'ck.play', card: 'roads' }, /don't have/);
});

test('53, 54: diplomacy', () => {
  const st = blank(); card(st, 0, 'diplomacy'); const V = line(st, 0, rim(9)); st.eOwner[edge(V[5], V[0])] = -1; E.updateLongest(st); line(st, 1, rim(17).filter((v, i, L) => true).slice(0, 6)); assert.strictEqual(st.longest.p, 0);
  let s = play(st, 0, 'diplomacy', { e: edge(V[0], V[1]) }); assert.strictEqual(s.phase, 'ck.roads'); assert.strictEqual(s.longest.p, 0, 'not looked at in between'); s = act(s, 0, { t: 'ck.roads', e: edge(V[0], V[1]) }); assert.strictEqual(s.longest.p, 0, '53'); assert.strictEqual(s.phase, 'main');
  s = act(play(st, 0, 'diplomacy', { e: edge(V[0], V[1]) }), 0, { t: 'ck.roads', e: -1 }); assert.strictEqual(s.longest.p, 1);
  no(st, 0, { t: 'ck.play', card: 'diplomacy', e: edge(V[1], V[2]) }, /open end/);
  const t = blank(), W = line(t, 1, rim(9).slice(0, 3)); card(t, 0, 'diplomacy'); town(t, 0, W[2]); town(t, 1, W[0]); assert.ok(T.openRoad(t, edge(W[1], W[2])), '54: an enemy town does not close it'); assert.ok(!T.openRoad(t, edge(W[0], W[1]))); s = play(t, 0, 'diplomacy', { e: edge(W[1], W[2]) }); assert.strictEqual(s.phase, 'main'); assert.strictEqual(s.eOwner[edge(W[1], W[2])], -1);
  const k = blank(); card(k, 0, 'diplomacy'); line(k, 1, W); town(k, 1, W[0]); kn(k, 1, W[2]); assert.ok(!T.openRoad(k, edge(W[1], W[2]))); no(k, 0, { t: 'ck.play', card: 'diplomacy', e: edge(W[1], W[2]) }, /open end/); const r = blank(); line(r, 1, rim(9).concat(rim(9)[0])); assert.ok(!r.eOwner.some((o, e) => T.openRoad(r, e)), 'a ring has no open road');
});

test('55: treason', () => {
  const st = blank(), V = rim(9), W = rim(4); card(st, 0, 'treason'); no(st, 0, { t: 'ck.play', card: 'treason', to: 1 }, /no knight/); line(st, 0, V.slice(0, 5)); line(st, 1, W.slice(0, 3).filter(v => true)); kn(st, 1, W[0], 3, 1); kn(st, 1, W[1], 1, 0); kn(st, 0, V[0], 3); kn(st, 0, V[1], 3);
  let s = play(st, 0, 'treason', { to: 1 }); assert.strictEqual(s.phase, 'ck.desert'); assert.deepStrictEqual(E.actors(s), [1]); s = act(s, 1, { t: 'ck.desert', v: W[0] }); assert.strictEqual(s.phase, 'ck.post'); assert.deepStrictEqual(E.actors(s), [0]); const free = V.slice(2, 5).find(v => !T.knightAt(s, v));
  no(s, 0, { t: 'ck.post', v: free, s: 3 }, /can't/); s = act(s, 0, { t: 'ck.post', v: free, s: 2 }); assert.deepStrictEqual(T.knightAt(s, free), { p: 0, v: free, s: 2, on: 1, rest: 0, up: 0 }); assert.ok(list(s, 0, 'ck.move').length, 'may act at once');
  st.eOwner = st.eOwner.map(o => (o === 0 ? -1 : o)); st.x.ck.kn = st.x.ck.kn.slice(1, 2); s = play(st, 0, 'treason', { to: 1 }); assert.strictEqual(s.phase, 'main', 'nowhere to put it: no questions'); assert.strictEqual(s.x.ck.kn.length, 0);
});

test('56, 57: sabotage and wedding', () => {
  const st = blank(); card(st, 0, 'sabotage', 'wedding'); no(st, 0, { t: 'ck.play', card: 'wedding' }, /more points/); town(st, 0, solo(2)); town(st, 1, solo(6)); city(st, 3, solo(0)); st.x.ck.walls = [solo(0)]; has(st, 1, { 0: 4, 5: 3 }); has(st, 2, { 1: 8 }); has(st, 3, { 6: 1 });
  let s = play(st, 0, 'sabotage'); assert.deepStrictEqual(E.phaseData(s).left, { 1: 3 }); no(s, 1, { t: 'ck.pay', cards: [2, 0, 0, 0, 0, 0, 0, 0] }, /exactly 3/); no(s, 1, { t: 'ck.pay', cards: [0, 3, 0, 0, 0, 0, 0, 0] }, /don't have/); s = act(s, 1, { t: 'ck.pay', cards: [0, 0, 0, 0, 0, 3, 0, 0] }); assert.strictEqual(s.phase, 'main'); assert.strictEqual(s.bank[CLOTH], 12); assert.strictEqual(E.sum(s.players[2].res), 8);
  s = play(st, 0, 'wedding'); assert.strictEqual(s.phase, 'main', '57: one card, no question'); assert.strictEqual(s.players[0].res[COIN], 1); has(st, 3, { 0: 3 }); s = play(st, 0, 'wedding'); assert.deepStrictEqual(E.actors(s), [3]); s = act(s, 3, { t: 'ck.pay', cards: [1, 0, 0, 0, 0, 0, 1, 0] }); assert.deepStrictEqual(s.players[0].res, [1, 0, 0, 0, 0, 0, 1, 0]);
});

test('58: commercial harbor', () => {
  const st = blank(); card(st, 0, 'harbor'); no(st, 0, { t: 'ck.play', card: 'harbor' }, /need a resource/); has(st, 0, { [WOOD]: 2 }); no(st, 0, { t: 'ck.play', card: 'harbor' }, /somebody with cards/); has(st, 1, { [WHEAT]: 2 }); has(st, 2, { [CLOTH]: 1, [COIN]: 1 }); has(st, 3, { [PAPER]: 2 }); no(st, 0, { t: 'ck.offer', to: 1, r: 0 }, /already/);
  let s = play(st, 0, 'harbor'); s = act(s, 0, { t: 'ck.offer', to: 1, r: WOOD }); assert.strictEqual(s.phase, 'main'); assert.strictEqual(s.players[0].res[WOOD], 2); no(s, 0, { t: 'ck.offer', to: 1, r: WOOD }, /already/); s = act(s, 0, { t: 'ck.offer', to: 3, r: WOOD }); assert.strictEqual(s.phase, 'main', 'one kind: no question'); assert.strictEqual(s.players[0].res[PAPER], 1); assert.strictEqual(s.players[3].res[WOOD], 1);
  s = act(s, 0, { t: 'ck.offer', to: 2, r: WOOD }); assert.strictEqual(s.phase, 'ck.pay'); assert.deepStrictEqual(E.actors(s), [2]); assert.ok(!('esc' in E.view(s).x.ck)); assert.ok(!CG.game.privateView(s, 2).x.ck.esc); assert.deepStrictEqual(CG.game.privateView(s, 0).x.ck.esc, { r: WOOD }); no(s, 2, { t: 'ck.pay', cards: [0, 0, 0, 0, 0, 0, 0, 1] }, /don't have/); s = act(s, 2, { t: 'ck.pay', cards: [0, 0, 0, 0, 0, 0, 1, 0] }); assert.deepStrictEqual(s.players[0].res, [0, 0, 0, 0, 0, 0, 1, 1]); assert.strictEqual(s.players[2].res[WOOD], 1);
  const w = blank(); card(w, 0, 'harbor'); has(w, 0, { 0: 1 }); has(w, 1, { 0: 1, 5: 1, 6: 1 }); s = act(play(w, 0, 'harbor'), 0, { t: 'ck.offer', to: 1, r: 0 }); no(s, 1, { t: 'ck.pay', cards: [1, 0, 0, 0, 0, 0, 0, 0] }, /commodity/); s = act(play(w, 0, 'harbor'), 0, { t: 'end' }); assert.deepStrictEqual(s.x.ck.harbor, [0, 0, 0, 0]);
});

test('59: taxation; a knight chases the robber', () => {
  const st = blank(); card(st, 0, 'tax'); st.x.ck.attacks = 1; const W = G.hexVerts[4]; town(st, 1, W[0], W[2]); town(st, 2, W[4]); has(st, 1, { 0: 3 }); has(st, 2, { 5: 3 }); let s = play(st, 0, 'tax', { h: 4 }); assert.deepStrictEqual([0, 1, 2].map(p => E.sum(s.players[p].res)), [2, 2, 2]); assert.strictEqual(s.robber, 4); no(st, 0, { t: 'ck.play', card: 'tax', h: st.robber }, /./);
  s = play(st, 0, 'tax', { h: 18 }); assert.strictEqual(s.robber, 18); assert.strictEqual(E.sum(s.players[0].res), 0);
  const c = blank(); c.x.ck.attacks = 1; const V = line(c, 0, rim(9).slice(0, 3)); kn(c, 0, V[0], 1, 1); town(c, 1, solo(2)); has(c, 1, { 5: 2 }); no(c, 0, { t: 'ck.chase', v: V[0], h: 2, from: -1 }, /who to rob/); s = act(c, 0, { t: 'ck.chase', v: V[0], h: 2, from: 1 }); assert.strictEqual(s.players[0].res[CLOTH], 1); assert.strictEqual(s.robber, 2); assert.strictEqual(s.x.ck.kn[0].on, 0); s.x.ck.kn[0].on = 1; no(s, 0, { t: 'ck.chase', v: V[0], h: 9, from: -1 }, /not next to/);
});

test('60: merchant, merchant fleet and the bank rates', () => {
  const st = blank(); card(st, 0, 'merchant', 'fleet'); card(st, 1, 'merchant'); town(st, 0, G.hexVerts[9][0]); town(st, 1, G.hexVerts[9][3]); no(st, 0, { t: 'ck.play', card: 'merchant', h: 0 }, /next to/); const h = G.V[G.hexVerts[9][0]].hexes.find(x => x !== 9), r = st.hexRes[h];
  let s = play(st, 0, 'merchant', { h }); assert.strictEqual(E.vp(s, 0), 2); assert.strictEqual(E.rate(s, 0, r), 2); assert.strictEqual(E.rate(s, 0, (r + 1) % 5), 4); assert.strictEqual(E.rate(s, 1, r), 4); s.turn = 1; s = play(s, 1, 'merchant', { h: 9 }); assert.strictEqual(E.vp(s, 0), 1); assert.strictEqual(E.vp(s, 1), 2, 'on the desert: the point'); assert.strictEqual(E.rate(s, 0, r), 4);
  s = play(st, 0, 'fleet', { r: COIN }); assert.strictEqual(E.rate(s, 0, COIN), 2); assert.strictEqual(E.rate(s, 0, PAPER), 4); has(s, 0, { [COIN]: 2 }); assert.strictEqual(act(s, 0, { t: 'bank', give: COIN, get: WOOD }).players[0].res[WOOD], 1); s = act(s, 0, { t: 'end' }); assert.strictEqual(E.rate(s, 0, COIN), 4); assert.deepStrictEqual(s.x.ck.fleet, [], 'for one turn only');
  st.x.ck.lvl[0][1] = 3; assert.deepStrictEqual([CLOTH, COIN, PAPER, WOOD].map(x => E.rate(st, 0, x)), [2, 2, 2, 4]); const pt = st.ports.find(q => q.type === 'any'); town(st, 2, G.E[pt.e].v[0]); assert.strictEqual(E.rate(st, 2, CLOTH), 3); const wd = st.ports.find(q => q.type === 'wood'); town(st, 3, G.E[wd.e].v[0]); assert.strictEqual(E.rate(st, 3, WOOD), 2); assert.strictEqual(E.rate(st, 3, PAPER), 4);
});

test('61, 62: espionage, guild dues, and who may see what', () => {
  const st = blank(); card(st, 0, 'spy', 'guild'); no(st, 0, { t: 'ck.play', card: 'spy', to: 1 }, /no progress cards/); card(st, 1, 'alchemy', 'mining'); let s = play(st, 0, 'spy', { to: 1 }); assert.deepStrictEqual(CG.game.privateView(s, 0).x.ck.peek, { p: 1, cards: ['alchemy', 'mining'] }); for (const p of [1, 2, 3]) assert.ok(!('peek' in CG.game.privateView(s, p).x.ck)); secret(s);
  assert.strictEqual(act(s, 0, { t: 'ck.spy', i: '' }).x.ck.hand[1].length, 2); s = act(s, 0, { t: 'ck.spy', i: 'alchemy' }); assert.deepStrictEqual(s.x.ck.hand[1], ['mining']); assert.ok(!E.legal(s, 0).some(m => m.card === 'alchemy' || m.t === 'ck.alchemy')); secret(s); assert.ok(s.x.ck.notes[1].some(e => e.card === 'alchemy')); assert.ok(!JSON.stringify(s.log).includes('alchemy'));
  has(st, 2, { 0: 2, 7: 1 }); no(st, 0, { t: 'ck.play', card: 'guild', to: 2 }, /more points/); town(st, 2, solo(2)); s = play(st, 0, 'guild', { to: 2 }); assert.deepStrictEqual(CG.game.privateView(s, 0).x.ck.peek.res, st.players[2].res); assert.strictEqual(E.view(s).players[2].res, 3); no(s, 0, { t: 'ck.guild', cards: [1, 0, 0, 0, 0, 0, 0, 0] }, /exactly 2/); s = act(s, 0, { t: 'ck.guild', cards: [1, 0, 0, 0, 0, 0, 0, 1] }); assert.strictEqual(s.players[0].res[PAPER], 1); assert.ok(s.log.filter(e => e.k === 'ck.give').every(e => !('cards' in e)));
  const m = CG.merge(E.view(play(st, 0, 'guild', { to: 2 })), copy(CG.game.privateView(play(st, 0, 'guild', { to: 2 }), 0)), 0); assert.ok(E.legal(m, 0).length > 1, 'the page can list them too');
});

test('intrigue: a card pushes a knight off your road', () => {
  const st = blank(), V = rim(9); line(st, 0, V.slice(0, 3)); card(st, 0, 'intrigue'); no(st, 0, { t: 'ck.play', card: 'intrigue', v: V[2] }, /No knight/); kn(st, 1, V[2], 3, 1); st.eOwner[edge(V[2], V[3])] = 1; let s = play(st, 0, 'intrigue', { v: V[2] }); assert.strictEqual(s.phase, 'main', 'one corner: no question'); assert.ok(T.knightAt(s, V[3])); assert.strictEqual(s.x.ck.kn[0].on, 1);
});

test('random games to the end, saved and reloaded on the way, reach every move, phase and card', () => {
  const M = {}, P = {}, C = {}; let n = 0;
  for (let i = 0; i < 24; i++) {
    // random players hardly ever get far: they start with some levels, and end a turn less often than they could
    const g = K.playRandom({ rules: { vp: 11, friendly: i % 4 === 0, x: { ck: {} } }, n: 3 + (i % 4), seed: 500 + i, maxMoves: 60000, check(st) { check(st); for (const e of st.log.slice(-3)) if (e.k === 'ck.play') C[e.card] = 1; }, pick: (L, st, p, r) => { const own = L.filter(m => /^(ck\.(play|displace|chase|offer|alchemy|improve)|city|settle)$/.test(m.t)); return own.length && r() < 0.5 ? own[Math.floor(r() * own.length)] : null; } });
    for (const [a, b] of [[M, g.types], [P, g.phases]]) for (const k of Object.keys(b)) a[k] = (a[k] || 0) + b[k]; n += g.moves;
  }
  for (const k of ['alchemy', 'improve', 'wall', 'recruit', 'activate', 'promote', 'move', 'displace', 'chase', 'play', 'offer']) assert.ok(M['ck.' + k], k + ' never played');
  for (const k of ['pillage', 'reward', 'toss', 'aqua', 'flee', 'pay', 'guild', 'spy', 'desert', 'post', 'roads']) assert.ok(P['ck.' + k], k + ' never came up');
  for (const k of new Set(ALL)) if (!T.POINT.includes(k)) assert.ok(C[k], k + ' never played');
});

test('the computers finish games with 3 to 6 players: nothing refused, every phase answered, most cards played', () => {
  const P = {}, C = {}, M = {};
  for (const n of [3, 4, 5, 6]) {
    const R = computers(n, 900, 2); assert.strictEqual(R.refused, 0, JSON.stringify(R.last)); assert.strictEqual(R.timeout, 0); assert.ok(R.ms / R.moves < 60, 'too slow');
    for (const [a, b] of [[P, R.phases], [C, R.cards], [M, R.types]]) for (const k of Object.keys(b)) a[k] = (a[k] || 0) + b[k];
  }
  for (const k of ['improve', 'wall', 'recruit', 'activate', 'promote', 'chase', 'play']) assert.ok(M['ck.' + k], k + ' never used');
  for (const k of ['reward', 'aqua', 'pay', 'spy', 'roads']) assert.ok(P['ck.' + k], k + ' never came up');
  assert.ok(Object.keys(C).length >= 15, Object.keys(C).join());
});

// everything a seat can't see is dealt again (hands of others, their cards, the decks, the seeds): the move must stay the same
function redeal(st, p, r) {
  const s = copy(st), D = s.x.ck, mix = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const O = s.players.map((_, q) => q).filter(q => q !== p), size = O.map(q => E.sum(s.players[q].res)), pool = mix([].concat(...O.map(q => [].concat(...s.players[q].res.map((c, k) => Array(c).fill(k))))));
  O.forEach((q, i) => { const h = s.players[q].res.map(() => 0); pool.splice(0, size[i]).forEach(k => h[k]++); s.players[q].res = h; });
  for (let k = 0; k < 3; k++) { const seen = D.hand[p].concat(...D.pts), all = []; T.COUNT.forEach((set, j) => { if (j === k) Object.keys(set).forEach(id => { for (let c = seen.filter(x => x === id).length; c < set[id]; c++) all.push(id); }); }); mix(all); // points in a hand don't exist, so they stay in the deck
    O.forEach(q => { D.hand[q] = D.hand[q].map(id => { if (T.DECK[id] !== k) return id; const i = all.findIndex(x => !T.POINT.includes(x)); return all.splice(i, 1)[0]; }); }); D.decks[k] = all; }
  O.forEach(q => { D.notes[q] = []; }); s.seed = 1 + Math.floor(r() * 1e9); if ('dseed' in s) s.dseed = 1 + Math.floor(r() * 1e9); return s;
}
test('a computer decides without what it cannot see', () => {
  for (const [n, seed] of [[4, 61], [5, 62]]) {
    let st = K.start({ rules: copy(RULES), n, seed, levels: ['hard', 'medium', 'hard', 'easy', 'hard'] }), k = 0, tried = 0, r = K.mulberry(seed), changed = 0;
    while (st.phase !== 'over' && k < 900) {
      const p = E.actors(st)[0], a = CG.game.bot({ state: st }, p, K.mulberry(++k));
      if (!['ck.guild', 'ck.spy'].includes(st.phase) && !(st.phase === 'trade' && st.offer.stage !== 'ask')) { // there it was shown a hand, or somebody said yes and so holds the cards
         const s = redeal(st, p, r); if (JSON.stringify(s.players) !== JSON.stringify(st.players)) changed++; assert.deepStrictEqual(CG.game.bot({ state: s }, p, K.mulberry(k)), a, `${st.phase}, move ${k}`); tried++; }
      st = E.apply(st, p, a);
    }
    assert.ok(tried > 200 && changed > 150);
  }
});
