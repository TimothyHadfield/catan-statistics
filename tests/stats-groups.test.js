// The groups of the Stats sheet (js/stats.js, Tim 2026-12-31): every number checked against a small game worked out by hand,
// then real games of the base game and of every expansion with 2, 4 and 6 players, and games saved before the data existed.
const test = require('node:test');
const assert = require('node:assert');
const { E, CG, copy } = require('./x-base-kit.cjs');
const AI = require('../js/ai.js');
for (const k of ['sea', 'ck', 'ep', 'tb']) { require(`../js/x/${k}.js`); require(`../js/x/${k}-ai.js`); }
global.window = { CatanEngine: E };
require('../js/stats.js');
const S = global.window.CatanStats;
const sum = a => a.reduce((x, y) => x + y, 0);
const rowsOf = (g, o) => Object.assign({}, ...S.values(g, o).map(G => Object.fromEntries(G.rows.map(r => [r.k, r.v]))));
const line = (g, k, p) => g.hist.map((_, i) => S.val(g, i, p, k));

// ---- by hand. Three seats, the last one neutral. Columns: vp got hand blk stolen disc road town city kn buy len
//   after setup: A has 2 points and 3 cards, B has 2 and 2
//   turn 1 (A rolls 6): A gets 2 cards, B none, B has 1 blocked
//   turn 2 (B rolls 7): nobody gets anything, B steals 1 from A, A discards 4
//   turn 3 (A rolls 8): A gets 1 and builds a town (3 points), B gets 5
//   turn 4 (B rolls 4): B gets 1 and builds a town and a city (5 points)
const N = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
const HIST = [
  [-1, 0, /*A*/ 2, 3, 3, 0, 0, 0, 2, 2, 0, 0, 0, 1, /*B*/ 2, 2, 2, 0, 0, 0, 2, 2, 0, 0, 0, 1, ...N],
  [0, 6, /*A*/ 2, 5, 5, 0, 0, 0, 2, 2, 0, 0, 0, 1, /*B*/ 2, 2, 2, 1, 0, 0, 2, 2, 0, 0, 0, 1, ...N],
  [1, 7, /*A*/ 2, 5, 0, 0, 1, 4, 2, 2, 0, 0, 0, 1, /*B*/ 2, 2, 3, 1, 0, 0, 2, 2, 0, 0, 0, 1, ...N],
  [0, 8, /*A*/ 3, 6, 1, 0, 1, 4, 3, 3, 0, 0, 0, 2, /*B*/ 2, 7, 8, 1, 0, 0, 2, 2, 0, 0, 0, 1, ...N],
  [1, 4, /*A*/ 3, 6, 1, 0, 1, 4, 3, 3, 0, 0, 0, 2, /*B*/ 5, 8, 0, 1, 0, 0, 3, 2, 1, 0, 0, 1, ...N],
];
const stat = o => Object.assign({ got: [0, 0, 0, 0, 0], blk: [0, 0, 0, 0, 0], robbed: 0, stole: 0, monoLost: 0, monoGot: 0, yop: 0, disc: 0, discN: 0, bank: 0, port: 0, deal: 0, offer: 0, buy: 0, play: { K: 0, R: 0, P: 0, M: 0 }, sev: 0, spent: 0 }, o);
const hand = o => Object.assign({
  phase: 'over', turn: 1, turns: 4, winner: 1, log: [], dice: null, rolls: [0, 0, 0, 0, 1, 0, 1, 1, 1, 0, 0, 0, 0], roadLen: [2, 1, 0],
  players: [{ name: 'A', kind: 'human', res: 1, knights: 0 }, { name: 'B', kind: 'cpu', res: 0, knights: 0 }, { name: 'Neutral', kind: 'none', res: 0, knights: 0 }],
  vOwner: [], vLevel: [], eOwner: [], hist: HIST, histVp: HIST.map(() => [0, 0, 0]),
  stats: [stat({ got: [3, 1, 1, 1, 0], robbed: 1, disc: 4, discN: 1, bank: 1, port: 2, deal: 3, offer: 5, spent: 3 }), stat({ got: [2, 2, 2, 1, 1], blk: [1, 0, 0, 0, 0], stole: 1, deal: 3, sev: 1, spent: 8 }), stat()],
}, o);

test('by hand: every worked-out line, turn by turn', () => {
  const g = hand(), want = {
    rate: [[0, 2, 1, 1, .75], [0, 0, 0, 5 / 3, 1.5]],   // cards since setup / turns so far
    best: [[0, 2, 2, 2, 2], [0, 0, 0, 5, 5]],
    dry: [[0, 0, 1, 1, 2], [0, 1, 2, 2, 2]],
    share: [[60, 500 / 7, 500 / 7, 600 / 13, 600 / 14], [40, 200 / 7, 200 / 7, 700 / 13, 800 / 14]],
    pp10: [[20 / 3, 4, 4, 5, 5], [10, 10, 10, 20 / 7, 50 / 8]],
    lead: [[0, 0, 0, 1, -2], [0, 0, 0, -1, 2]],
    big: [[0, 0, 0, 1, 1], [0, 0, 0, 0, 2]],
    front: [[0, 0, 0, 1, 1], [0, 0, 0, 0, 1]],
    robber: [[0, 0, 5, 5, 5], [0, 1, 1, 1, 1]],
    total: [[3, 5, 0, 1, 1], [2, 1, 1, 6, 7]],
  };
  for (const k of Object.keys(want)) for (const p of [0, 1]) line(g, k, p).forEach((v, i) => assert.ok(Math.abs(v - want[k][p][i]) < 1e-9, `${k} of ${'AB'[p]} after turn ${i}: ${v}, by hand ${want[k][p][i]}`));
});

test('by hand: the tables, neutral seats left out', () => {
  const g = hand(), r = rowsOf(g);
  const two = (k, a, b) => assert.deepStrictEqual(r[k], [a, b, null], k);
  two('vp', 3, 5); two('got', 6, 8); two('got0', 3, 2); two('got4', 0, 1); two('blk', 0, 1); two('blk0', 0, 1); two('stolen', 1, 0); two('robbed', 1, 0); two('stole', 0, 1);
  two('disc', 4, 0); two('discN', 1, 0); two('trades', 6, 3); two('bank', 1, 0); two('port', 2, 0); two('deal', 3, 3); two('offer', 5, 0); two('sev', 0, 1);
  two('lead', -2, 2); two('front', 1, 1); two('big', 1, 2);
  assert.ok(!S.sheetHTML(g, 0, () => '#888', x => 'R' + x).includes('Neutral'), 'no column for the neutral seat');
  assert.deepStrictEqual(S.miniData(g, 'lead').order, [1, 0]);
  assert.match(S.miniHTML(g, 0, () => '#888', 'share'), />57%</);
});

test('hidden point cards count in the lead once the game is over', () => {
  const g = hand({ histVp: HIST.map((_, i) => [i > 2 ? 3 : 0, 0, 0]) });
  assert.deepStrictEqual(line(g, 'lead', 0), [0, 0, 0, 4, 1]);
  assert.deepStrictEqual(line(g, 'front', 0), [0, 0, 0, 1, 2]);
});

test('a turn still being played is not an empty turn and not a turn in the lead', () => {
  const g = hand(); g.hist = HIST.slice(); g.hist.now = true;
  assert.deepStrictEqual(line(g, 'dry', 0), [0, 0, 1, 1, 1]);
  assert.deepStrictEqual(line(g, 'front', 1), [0, 0, 0, 0, 0]);
  assert.deepStrictEqual(line(g, 'lead', 1), [0, 0, 0, -1, 2]);
});

test('dice luck: only with enough expected cards, only in the base game', () => {
  const lk = { exp: [8, 2, 0], got: [6, 5, 0], was: [], n: 3 };
  assert.deepStrictEqual(rowsOf(hand({ lk })).luck, [75, null, null]);
  assert.ok(!('luck' in rowsOf(hand())));
});

// ---- real games
function play(seats, rules, seed, stop) {
  let st = E.newGame(seats, copy(rules), seed), q = seed * 9301 + 7; const r = () => { q = (q * 16807) % 2147483647; return q / 2147483647; };
  for (let i = 0; i < 20000 && st.phase !== 'over' && !(stop && stop(st)); i++) { const p = E.actors(st)[0]; st = E.apply(st, p, rules.x ? CG.game.bot({ state: st }, p, r) : AI.choose(st, p, r)); }
  return st;
}
const seats = n => Array.from({ length: n }, (_, i) => ({ name: 'Player number ' + i, kind: 'cpu', level: 'easy' }));
const GAMES = [
  ...[2, 4, 6].map(n => ['base', n, {}]),
  ...[2, 4, 6].map(n => ['ck', n, { x: { ck: {} }, vp: 13 }]),
  ['sea', 4, { x: { sea: {} } }], ['sea', 6, { x: { sea: {} } }],
  ...[3, 4, 6].map(n => ['sea+ck', n, { x: { sea: {}, ck: {} } }]), // Seafarers starts at 3 players
  ...[2, 4, 6].map(n => ['ep', n, { x: { ep: { scenario: n > 4 ? 's2' : 's1' } } }]),
  ['tb', 2, { x: { tb: { two: true } } }], ['tb', 4, { x: { tb: {} } }], ['tb', 6, { x: { tb: {} } }],
];
for (const [x, n, rules] of GAMES) test(`${x}, ${n} players: the tables are the game's own counters, midway and at the end`, () => {
  const mid = play(seats(n), rules, 31 + n, st => st.turns >= 17 && st.phase === 'main'), end = play(seats(n), rules, 31 + n, st => st.turns > 260);
  for (const st of [mid, end]) {
    const g = CG.game.publicView(st), who = g.players.map((P, i) => i).filter(i => g.players[i].kind !== 'none'), r = rowsOf(g);
    const same = (k, f) => who.forEach(i => assert.strictEqual(r[k][i], f(i), `${k} of seat ${i}`));
    same('got', i => sum(g.stats[i].got)); same('blk', i => sum(g.stats[i].blk)); same('hand', i => sum(st.players[i].res));
    same('trades', i => g.stats[i].bank + g.stats[i].port + g.stats[i].deal); same('road', i => st.eOwner.filter(o => o === i).length);
    if (st.phase === 'over') same('vp', i => E.vp(st, i)); else same('vp', i => E.publicVP(g, i));
    E.kinds(g).forEach((_, c) => { same('got' + c, i => g.stats[i].got[c]); same('blk' + c, i => g.stats[i].blk[c]); });
    assert.ok(Math.abs(sum(who.map(i => r.share[i])) - 100) < 1e-6, 'the shares add up to 100%');
    g.players.forEach((P, i) => { if (P.kind === 'none') assert.ok(Object.values(r).every(v => v[i] === null), 'neutral seat left out'); });
    for (const G of S.values(g)) for (const q of G.rows) { assert.ok(q.tip && q.l, q.k + ' has a name and an explanation'); who.forEach(i => assert.ok(q.v[i] === null || Number.isFinite(q.v[i]), `${q.k}: ${q.v[i]}`)); }
    const html = S.sheetHTML(g, who[0], () => '#888', c => 'R' + c); assert.ok(!/undefined|NaN|Infinity/.test(html));
    if (/sea/.test(x)) same('ships', i => st.x.sea.ship.filter(o => o === i).length);
    if (/ck/.test(x)) { const K = i => st.x.ck.kn.filter(k => k.p === i); same('ckKn', i => K(i).length); same('ckOn', i => sum(K(i).filter(k => k.on).map(k => k.s))); same('ckLvl', i => sum(st.x.ck.lvl[i])); same('ckWall', i => st.x.ck.walls.filter(v => st.vOwner[v] === i).length); }
    if (/ck/.test(x)) assert.ok(sum(who.map(i => r.got5[i] + r.got6[i] + r.got7[i])) > 0 || st === mid, 'commodities are shown');
  }
});

test('saved before the data existed: no charts, charts from the middle, no counts, no card efficiency', () => {
  const st = play(seats(4), {}, 77, s => s.turns >= 20 && s.phase === 'main'), full = CG.game.publicView(st), want = rowsOf(full);
  const noHist = copy(full); delete noHist.hist; delete noHist.histVp;
  const a = rowsOf(noHist); for (const k of ['vp', 'got', 'hand', 'road', 'town', 'robber', 'bank', 'got2', 'share', 'lead']) assert.deepStrictEqual(a[k], want[k], 'no charts: ' + k);
  for (const k of ['rate', 'best', 'dry', 'big', 'front']) assert.ok(!(k in a) && k in want, k + ' is left out: nobody counted it');
  const late = copy(full); late.hist = late.hist.slice(8);
  const b = rowsOf(late); for (const k of ['vp', 'got', 'hand', 'total', 'pp10', 'lead']) assert.deepStrictEqual(b[k], want[k], 'late charts: ' + k);
  const none = copy(full); delete none.hist; delete none.stats;
  assert.deepStrictEqual(S.values(none), []); assert.match(S.sheetHTML(none, 0, () => '#888', c => 'R' + c), /No counts yet/);
  const old = copy(full); delete old.rec; old.stats.forEach(s => { delete s.spent; delete s.discN; });
  const d = rowsOf(old); assert.ok(!('eff' in d)); assert.deepStrictEqual(d.discN, [0, 0, 0, 0]);
});

test('the last rolls are the rolls of the game, in order', () => {
  const g = CG.game.publicView(play(seats(4), {}, 78, s => s.turns >= 25 && s.phase === 'main')), R = S.rollList(g), n = Array(13).fill(0);
  R.all.forEach(([, d]) => { n[d]++; }); assert.ok(R.exact); assert.deepStrictEqual(n.slice(2), g.rolls.slice(2)); assert.deepStrictEqual(R.all[R.all.length - 1], [g.turn, g.dice[0] + g.dice[1]]);
});
