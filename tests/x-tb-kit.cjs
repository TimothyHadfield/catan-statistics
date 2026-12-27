// What must hold after every move of a game with variants or scenarios (tests/x-tb.test.js), and running many games:
//   node tests/x-tb-kit.cjs computers '{"scenario":"fish"}' 4 1 20     options, players (0 = 3 to 6 in turn), first seed, games
'use strict';
const assert = require('node:assert');
const K = require('./x-base-kit.cjs'); require('../js/x/tb.js'); require('../js/x/tb-ai.js');
const { E, CG, copy } = K, tb = E.X.mods.tb, F = tb.fn, D = tb.data;
const sum = a => a.reduce((x, y) => x + y, 0), S = st => st.x.tb;

// the shown points of a seat, counted here from the rules and not with the code under test
function pointsOf(st, p) {
  const s = S(st), g = E.geo(st); let n = (st.longest.p === p ? 2 : 0) + (st.army.p === p ? 2 : 0);
  if (st.players[p].kind === 'none') return n + sum(st.vOwner.map((o, v) => (o === p ? st.vLevel[v] : 0))); // a neutral colour: buildings only
  const lost = v => s.attack && g.V[v].hexes.every(h => s.attack.barb[h] === 3);
  st.vOwner.forEach((o, v) => { if (o !== p) return; if (!lost(v)) n += st.vLevel[v]; if (s.caravans && s.caravans.wagons.filter(w => g.E[w.e].v.includes(v)).length > 1) n++; });
  if (s.harbour && s.harbour.p === p) n += 2;
  if (s.rivers) { const a = st.players.map((P, i) => (P.kind === 'none' ? null : s.gold[i])).filter(x => x !== null), x = s.gold[p]; if (a.every(y => y <= x) && a.filter(y => y === x).length === 1) n++; if (a.every(y => y >= x)) n -= 2; }
  if (s.attack) n += Math.floor(s.attack.pris[p] / 2);
  if (s.traders) n += s.traders.done[p] + (s.traders.col[p] === 5 ? 1 : 0);
  return n;
}

function check(st) {
  const s = S(st), g = E.geo(st), b = st.rules.big ? 1 : 0, n = st.players.length;
  st.bank.forEach((c, r) => assert.strictEqual(c + sum(st.players.map(P => P.res[r])), b ? 24 : 19, 'cards of kind ' + r));
  st.players.forEach((P, p) => {
    const br = s.rivers ? s.rivers.bridges.filter(e => st.eOwner[e] === p).length : 0, inner = s.traders ? s.traders.inner.filter(o => o === p).length : 0;
    assert.ok(st.vOwner.filter((o, v) => o === p && st.vLevel[v] === 1).length <= 5 && st.vOwner.filter((o, v) => o === p && st.vLevel[v] === 2).length <= 4, 'towns and cities');
    assert.ok(st.eOwner.filter(o => o === p).length - br + inner <= 15 && br <= 3, 'roads and bridges');
    assert.strictEqual(E.publicVP(st, p), pointsOf(st, p), 'points of seat ' + p);
  });
  if (s.harbour) {
    const on = new Set(st.ports.flatMap(t => g.E[t.e].v)), hp = st.players.map((P, p) => (P.kind === 'none' ? 0 : sum([...on].map(v => (st.vOwner[v] === p && !(s.attack && g.V[v].hexes.every(h => s.attack.barb[h] === 3)) ? st.vLevel[v] : 0)))));
    if (s.harbour.p >= 0) assert.ok(hp[s.harbour.p] >= 3 && hp[s.harbour.p] === Math.max(...hp), 'harbour master'); else assert.ok(hp.filter(x => x === Math.max(...hp)).length > 1 || Math.max(...hp) < 3, 'no harbour master');
  }
  if (s.ev) { const all = s.ev.deck.length + sum(s.ev.out); assert.strictEqual(all, 37 - (s.ev.deck.some(c => c.k === 'year') ? 0 : 1), 'event cards'); assert.ok(s.ev.broken.every(e => st.eOwner[e] >= 0) && new Set(s.ev.broken).size === s.ev.broken.length, 'damaged roads'); }
  if (s.two) { assert.strictEqual(sum(s.two.tokens) + s.two.stock, s.fish ? 0 : 20, 'trade tokens'); assert.ok(s.two.tokens.every(x => x >= 0)); assert.ok(st.players[st.turn].kind !== 'none'); assert.ok([2, 3].every(p => !sum(st.players[p].res))); }
  if (s.fish) { const [a, c, d] = [[11, 10, 8], [15, 15, 13]][b], t = [a, c, d].map((_, i) => sum(s.fish.have.map(h => h[i])) + s.fish.used[i] + s.fish.pile.filter(x => x === i + 1).length); assert.deepStrictEqual(t, [a, c, d], 'fish tokens'); assert.strictEqual(s.fish.pile.filter(x => x === 'boot').length + (s.fish.boot >= 0 ? 1 : 0), 1, 'one boot'); s.fish.have.forEach(h => assert.ok(sum(h) <= 7 && h.every(x => x >= 0), 'at most 7 fish tokens')); }
  if (s.gold) assert.ok(s.gold.every(x => Number.isInteger(x) && x >= 0) && s.goldBuys.every(x => x <= 2), 'gold');
  if (s.rivers) { const at = F.sites(st); st.eOwner.forEach((o, e) => { if (o >= 0) assert.strictEqual(at.includes(e), s.rivers.bridges.includes(e), 'bridges on bridge sites, roads elsewhere'); }); }
  if (s.caravans) { const C = s.caravans; assert.strictEqual(C.wagons.length + C.left, b ? 33 : 22, 'wagons'); assert.strictEqual(new Set(C.wagons.map(w => w.e)).size, C.wagons.length); assert.strictEqual(new Set(C.wagons.filter(w => !D.STARTS[b].some(x => x.e === w.e && x.from === w.from)).map(w => w.from)).size, C.wagons.filter(w => !D.STARTS[b].some(x => x.e === w.e && x.from === w.from)).length, 'no branches'); }
  if (s.attack) {
    const A = s.attack, c = st.log.map(l => l.k).lastIndexOf('tb.card'), won = st.phase !== 'over' ? 0 : sum(st.log.slice(c).map(l => (l.k === 'tb.treason' ? (l.on ? -1 : 1) : 0))); // won in the middle of Treason: a freed town gave the point, the barbarian is still in hand
    const d = st.phase === 'tb.treason' ? E.phaseData(st).held : Math.max(0, won), coast = D.ATTACK[b].coast;
    assert.strictEqual(sum(A.barb) + A.stock + sum(A.pris) + d, b ? 48 : 36, 'barbarians'); A.barb.forEach((x, h) => assert.ok(x >= 0 && x <= 3 && (coast.includes(h) || !x), 'barbarians on tile ' + h));
    assert.strictEqual(A.deck.length + A.used.length, 26, 'cards'); assert.strictEqual(new Set(A.knights.map(k => k.e)).size, A.knights.length, 'one knight an edge'); st.players.forEach((_, p) => assert.ok(A.knights.filter(k => k.p === p).length <= 6)); assert.strictEqual(st.robber, -1);
  }
  if (s.traders) {
    const T = s.traders; assert.strictEqual(sum(Object.values(T.piles).map(x => x.length)) + T.load.filter(Boolean).length + sum(T.done), b ? 54 : 36, 'goods'); assert.strictEqual(new Set(T.barb).size, 3); assert.strictEqual(st.longest.p, -1); assert.strictEqual(st.robber, -1);
    D.TRADE[b].closed.forEach(e => assert.ok(st.eOwner[e] < 0, 'no road on the sea side')); st.players.forEach((P, p) => { if (P.kind !== 'none' && st.phase !== 'setup') assert.ok(T.wagon[p] >= 0); });
  }
  if (Math.abs(st.logN || 0) % 5 === 0 && st.phase !== 'over') noLeak(st);
  assert.ok(n <= 6);
}
// the same game with everything hidden changed must look the same to the table and to the other seats
function stir(st, me) {
  const x = copy(st), s = S(x), turn = L => L.push(L.shift());
  if (x.deck.length > 1) x.deck.reverse();
  if (s.ev) { s.ev.deck.reverse(); if (s.ev.give) for (const p of Object.keys(s.ev.give)) if (+p !== me) s.ev.give[p] = (s.ev.give[p] + 1) % 5; }
  if (s.last) { if (s.last.p !== me && s.last.from !== me) s.last.cards = s.last.cards.map(r => (r + 1) % 5); }
  if (s.fish) { s.fish.pile.reverse(); s.fish.have.forEach((h, p) => { if (p !== me) turn(h); }); }
  if (s.attack) s.attack.deck.reverse();
  if (s.traders) for (const k of Object.keys(s.traders.piles)) s.traders.piles[k].reverse();
  x.players.forEach((P, p) => { if (p !== me) { turn(P.res); P.dev = P.dev.map((c, i) => (i % 2 ? 'V' : 'M')); } });
  return x;
}
function noLeak(st) {
  assert.deepStrictEqual(copy(E.view(stir(st, -1))), copy(E.view(st)), 'something hidden shows in the public view');
  const p = E.actors(st)[0]; assert.deepStrictEqual(copy(CG.seatView(stir(st, p), p)), copy(CG.seatView(st, p)), 'something hidden shows to seat ' + p);
}

const LV = ['hard', 'medium', 'hard', 'easy', 'medium', 'hard'];
/** Many whole games; mode 'random' or 'computers'. Returns counts for the report. */
function many(mode, o, n, from, games, more) {
  const R = { games: 0, turns: [], wins: {}, refused: 0, types: {}, phases: {}, moves: 0, timeouts: 0, slowest: 0, last: null };
  for (let i = from; i < from + games; i++) {
    const N = n || 3 + (i % 4), m = Object.assign({ rules: { x: { tb: copy(o) }, vp: mode === 'random' ? 7 : tb.goal(o), first: i % (o.two ? 2 : N) }, n: N, seed: i, levels: LV.map((_, k) => LV[(k + i) % 6]), check }, more);
    let g; try { g = K[mode === 'random' ? 'playRandom' : 'playComputers'](m); } catch (e) { e.message = `${JSON.stringify(o)} n ${N} seed ${i}: ${e.message}`; throw e; }
    for (const [a, b] of [[R.types, g.types], [R.phases, g.phases]]) for (const k of Object.keys(b)) a[k] = (a[k] || 0) + b[k];
    R.games++; R.turns.push(g.st.turns); R.moves += g.moves; if (g.st.turns >= g.st.rules.maxTurns) R.timeouts++;
    const w = (g.st.winner - g.st.x.first + N) % N; R.wins[w] = (R.wins[w] || 0) + 1; if (g.refused) { R.refused += g.refused; R.last = g.lastRefused; }
  }
  R.turns.sort((a, b) => a - b); return R;
}
module.exports = Object.assign({}, K, { tb, F, D, S, sum, check, stir, many, pointsOf });

if (require.main === module) {
  const T = [], bot = CG.game.bot; CG.game.bot = (...a) => { const b = process.hrtime.bigint(), m = bot(...a); T.push(Number(process.hrtime.bigint() - b) / 1e6); return m; }; // thinking times
  const [mode, o, n, from, games] = process.argv.slice(2), t = Date.now(), r = many(mode, JSON.parse(o), +n, +from, +games);
  console.log(JSON.stringify({ o: JSON.parse(o), n: +n, games: r.games, turns: [r.turns[0], r.turns[r.games >> 1], r.turns[r.games - 1]], timeouts: r.timeouts, winsBySeatFromFirst: r.wins, refused: r.refused, last: r.last, thinkMs: T.length ? [0.5, 0.99, 1].map(q => +T.sort((a, b) => a - b)[Math.min(T.length - 1, Math.floor(q * T.length))].toFixed(1)) : 0, ms: Date.now() - t }));
  if (process.env.TYPES) console.log(JSON.stringify(r.types));
}
