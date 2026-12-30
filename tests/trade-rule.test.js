// House rule "Trading" (rules.trade): no trades / Standard (not written down) / 'ask' = Ask or offer / 'open' = Open table.
//   node --test tests/trade-rule.test.js        SIM=200 GAMES per version (default 200)
const test = require('node:test');
const assert = require('node:assert');
const E = require('../js/engine.js'), AI = require('../js/ai.js'), CG = require('../js/adapter.js'), LOG = require('../js/gamelog.js');
for (const k of ['sea', 'ck', 'tb', 'ep']) { require('../js/x/' + k + '.js'); require('../js/x/' + k + '-ai.js'); }

function mulberry(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const LV = ['easy', 'medium', 'hard'], copy = o => JSON.parse(JSON.stringify(o));
const seats = lv => lv.map((level, i) => ({ name: 'P' + i, kind: 'cpu', level }));
// seat 0 on turn in its main phase; hands: seat 0 = 3 wood, 1 = 1 ore, 2 = 1 ore + 1 wheat, 3 = 2 sheep
function table(trade, rules, lv) {
  let st = E.newGame(seats(lv || ['hard', 'hard', 'hard', 'hard']), Object.assign(trade ? { trade } : {}, rules || {}), 5); const r = mulberry(9);
  while (st.phase === 'setup' || st.phase.includes('.')) { const p = E.actors(st)[0]; st = E.apply(st, p, CG.game.bot({ state: st }, p, r)); }
  st.turn = 0; st.phase = 'main';
  const set = (p, h) => { const P = st.players[p]; h = h.concat(P.res.slice(h.length).map(() => 0)); h.forEach((c, i) => { st.bank[i] += P.res[i] - c; }); P.res = h; };
  set(0, [3, 0, 0, 0, 0]); set(1, [0, 0, 0, 0, 1]); set(2, [0, 0, 0, 1, 1]); set(3, [0, 0, 2, 0, 0]);
  return st;
}
const ORE = [0, 0, 0, 0, 1], WOOD = [1, 0, 0, 0, 0], no = { t: 'answer', yes: false }, want = w => ({ t: 'answer', want: w });

test('Standard is never written down, and unknown values become Standard', () => {
  for (const t of [undefined, 'standard', 'counter', null, 7]) assert.ok(!('trade' in E.newGame(seats(LV), { trade: t }, 1).rules), String(t));
  for (const t of ['none', 'ask', 'open']) { assert.strictEqual(E.newGame(seats(LV), { trade: t }, 1).rules.trade, t); assert.strictEqual(E.newGame(seats(LV), { trade: t, x: { sea: {} } }, 1).rules.trade, t); }
  const st = table(); assert.throws(() => E.apply(st, 0, { t: 'ask', get: ORE }), /No asking/); assert.notStrictEqual(E.can(st, 0, 'ask'), true); assert.strictEqual(E.can(st, 0, 'offer'), true);
  for (let i = 0; i < 3; i++) { E.apply(st, 0, { t: 'offer', give: WOOD, get: ORE }); while (st.phase === 'trade') E.apply(st, E.actors(st)[0], no); }
  assert.throws(() => E.apply(st, 0, { t: 'offer', give: WOOD, get: ORE }), /Three offers a turn/);
});

test('No trades: no offers or asks, the bank still trades', () => {
  const st = table('none');
  assert.throws(() => E.apply(st, 0, { t: 'offer', give: WOOD, get: ORE }), /No trades/); assert.throws(() => E.apply(st, 0, { t: 'ask', get: ORE }), /No trades/);
  assert.notStrictEqual(E.can(st, 0, 'offer'), true); assert.strictEqual(E.offersLeft(st), 0);
  st.players[0].res = [4, 0, 0, 0, 0]; E.apply(st, 0, { t: 'bank', give: 0, get: 4 }); assert.strictEqual(st.players[0].res[4], 1);
});

test('an ask: those who can give it name a price or pass, the asker picks one', () => {
  const st = table('ask');
  E.apply(st, 0, { t: 'ask', get: ORE });
  assert.deepStrictEqual(E.actors(st), [1, 2], 'only seats holding an ore are asked'); assert.strictEqual(st.offers, 1);
  assert.throws(() => E.apply(st, 1, { t: 'answer', yes: true }), /what you want/);
  assert.throws(() => E.apply(st, 1, want(ORE)), /Don't ask/); assert.throws(() => E.apply(st, 1, want([0, 0, 0, 0, 0])), /what you want/); assert.throws(() => E.apply(st, 1, want([1, 0])), /what you want/);
  E.apply(st, 1, want([0, 2, 0, 0, 0])); // the asker has no brick: seat 1 is told nothing
  assert.throws(() => E.apply(st, 1, want(WOOD)), /Not your turn/, 'one answer each');
  E.apply(st, 2, want([2, 0, 0, 0, 0]));
  assert.strictEqual(st.offer.stage, 'pick'); assert.deepStrictEqual(st.offer.want, [null, [0, 2, 0, 0, 0], [2, 0, 0, 0, 0], null]);
  const s2 = JSON.stringify(st); assert.throws(() => E.apply(st, 0, { t: 'deal', with: 1 }), /You don't have those/); assert.strictEqual(JSON.stringify(st), s2, 'a refused pick changes nothing');
  assert.throws(() => E.apply(st, 0, { t: 'deal', with: 3 }), /Pick who/);
  assert.deepStrictEqual(E.legal(st, 0), [{ t: 'cancel' }, { t: 'deal', with: 2 }]);
  assert.deepStrictEqual(st.log.slice(-3).map(({ n, ...e }) => e), [{ k: 'ask', p: 0, get: ORE }, { k: 'answer', p: 1, with: 0, give: ORE, get: [0, 2, 0, 0, 0] }, { k: 'answer', p: 2, with: 0, give: ORE, get: [2, 0, 0, 0, 0] }]);
  E.apply(st, 0, { t: 'deal', with: 2 });
  assert.deepStrictEqual(st.players[0].res, [1, 0, 0, 0, 1]); assert.deepStrictEqual(st.players[2].res, [2, 0, 0, 1, 0]);
  const e = st.log[st.log.length - 1]; assert.deepStrictEqual(Object.keys(e).sort(), ['get', 'give', 'k', 'n', 'p', 'with'], 'the same log line as any trade'); assert.deepStrictEqual([e.k, e.p, e.with, e.give, e.get], ['deal', 0, 2, [2, 0, 0, 0, 0], ORE]);
  assert.strictEqual(st.phase, 'main');
});

test('can\'t give it and passed look the same; an unanswered ask uses up an action', () => {
  const st = table('ask'); E.apply(st, 0, { t: 'ask', get: ORE }); E.apply(st, 1, no); E.apply(st, 2, want(WOOD));
  assert.strictEqual(st.offer.resp[1], st.offer.resp[3]); assert.strictEqual(st.offer.want[1], st.offer.want[3]);
  E.apply(st, 0, { t: 'cancel' });
  assert.throws(() => E.apply(st, 0, { t: 'ask', get: ORE }), /already/, 'no repeated ask');
  E.apply(st, 0, { t: 'ask', get: [0, 5, 0, 0, 0] }); assert.strictEqual(st.phase, 'main', 'nobody can: over at once'); assert.strictEqual(st.log[st.log.length - 1].k, 'nodeal');
  assert.strictEqual(E.offersLeft(st), 1); E.apply(st, 0, { t: 'offer', give: WOOD, get: [0, 9, 0, 0, 0] });
  assert.throws(() => E.apply(st, 0, { t: 'ask', get: [0, 0, 1, 0, 0] }), /Three/); assert.throws(() => E.apply(st, 0, { t: 'offer', give: WOOD, get: ORE }), /Three/);
});

test('Open table: no limit, but the same offer or ask only once a turn', () => {
  const st = table('open');
  for (let k = 5; k < 12; k++) { E.apply(st, 0, { t: 'ask', get: [0, k, 0, 0, 0] }); E.apply(st, 0, { t: 'offer', give: WOOD, get: [0, k, 0, 0, 0] }); }
  assert.strictEqual(st.offers, 14); assert.strictEqual(E.offersLeft(st), Infinity);
  assert.throws(() => E.apply(st, 0, { t: 'ask', get: [0, 5, 0, 0, 0] }), /already/); assert.throws(() => E.apply(st, 0, { t: 'offer', give: WOOD, get: [0, 5, 0, 0, 0] }), /already/);
});

test('a friend\'s screen: the ask and the answers travel, hands stay hidden', () => {
  const st = table('ask'); E.apply(st, 0, { t: 'ask', get: ORE }); E.apply(st, 1, want([0, 2, 0, 0, 0]));
  const g = CG.merge(copy(E.view(st)), copy(CG.game.privateView(st, 2)), 2);
  assert.strictEqual(g.rules.trade, 'ask'); assert.deepStrictEqual(E.actors(g), [2]); assert.ok(E.legal(g, 2).some(m => m.want)); assert.strictEqual(typeof g.players[0].res, 'number');
  CG.game.apply(st, 2, copy(want(WOOD))); const h = CG.merge(copy(E.view(st)), copy(CG.game.privateView(st, 0)), 0);
  assert.deepStrictEqual(E.legal(h, 0), [{ t: 'cancel' }, { t: 'deal', with: 2 }], 'the asker sees which answers it can pay');
});

test('the rule shows in the game log', () => {
  assert.strictEqual(LOG.ruleName({ vp: 10 }), 'Standard'); assert.strictEqual(LOG.ruleName({ vp: 10, trade: 'none' }), 'No trades');
  assert.strictEqual(LOG.ruleName({ vp: 10, trade: 'ask' }), 'Ask or offer'); assert.strictEqual(LOG.ruleName({ vp: 10, trade: 'open' }), 'Open table');
});

test('a computer prices an ask, and picks only an answer it can pay and likes', () => {
  const st = table('ask'); st.players[2].res = [0, 2, 0, 0, 3]; st.players[1].res = [0, 0, 0, 0, 4]; st.players[0].res = [4, 1, 1, 1, 0];
  E.apply(st, 0, { t: 'ask', get: ORE });
  for (const p of [1, 2]) { const a = AI.choose(st, p, mulberry(1)); assert.ok(a.want, 'seat ' + p + ' names a price for a spare ore: ' + JSON.stringify(a)); assert.strictEqual(a.want[4], 0); E.apply(st, p, a); }
  const a = AI.choose(st, 0, mulberry(1)); assert.ok(['deal', 'cancel'].includes(a.t)); E.apply(st, 0, a);
  const s2 = table('ask'); E.apply(s2, 0, { t: 'ask', get: ORE }); E.apply(s2, 1, want([0, 9, 0, 0, 0])); E.apply(s2, 2, no);
  assert.deepStrictEqual(AI.choose(s2, 0, mulberry(1)), { t: 'cancel' }, 'the only answer can\'t be paid');
});

// whole games; per turn: how many offers + asks, and none twice
function games(trade, count, lv, rules, seed) {
  const T = { games: 0, moves: 0, offers: 0, asks: 0, answers: 0, passes: 0, askDeals: 0, deals: 0, most: 0, timeout: 0 };
  for (let g = 0; g < count; g++) {
    const L = lv(g); let st = E.newGame(seats(L), Object.assign({ trade }, copy(rules || {})), seed + g); const rng = mulberry(g * 13 + 7);
    let turn = -1, seen = new Set(), n = 0; const tot = st.bank.map((b, r) => b + st.players.reduce((a, P) => a + P.res[r], 0));
    while (st.phase !== 'over') {
      const who = E.actors(st), p = who[Math.floor(rng() * who.length)], was = st.phase === 'trade' && st.offer.ask, a = CG.game.bot({ state: st }, p, rng);
      if (st.turns !== turn) { turn = st.turns; seen = new Set(); }
      if (a.t === 'offer' || a.t === 'ask') { T[a.t + 's']++; const k = a.t + (a.give || '') + '>' + a.get + JSON.stringify(a.gx || 0); assert.ok(!seen.has(k), 'twice in a turn: ' + k); seen.add(k); T.most = Math.max(T.most, seen.size); }
      if (was && a.t === 'answer') T[a.want ? 'answers' : 'passes']++;
      if (a.t === 'deal') { T.deals++; if (was) T.askDeals++; }
      st = E.apply(st, p, a); T.moves++; assert.ok(++n < 40000, 'the game ends');
    }
    if (!st.x) assert.deepStrictEqual(st.bank.map((b, r) => b + st.players.reduce((a, P) => a + P.res[r], 0)), tot, 'no card appears or vanishes');
    T.games++; if (st.log[st.log.length - 1].timeout) T.timeout++;
  }
  return T;
}
const N = +(process.env.SIM || 200), mix = g => Array.from({ length: 3 + g % 4 }, (_, i) => LV[(g + i * (1 + g % 2)) % 3]);
for (const trade of ['none', 'ask', 'open']) test(`${N} whole games, all levels mixed, 3-6 players: ${trade}`, t => {
  const T = games(trade, N, mix, {}, 900); t.diagnostic(JSON.stringify(T));
  if (trade === 'none') assert.strictEqual(T.offers + T.asks + T.deals, 0);
  else { assert.ok(T.asks > N / 2 && T.answers > N / 10 && T.askDeals > 0, 'asks happen and end in deals'); assert.ok(T.offers > N, 'exact offers still happen'); assert.ok(T.most <= 2, 'the computers keep their own caps'); }
  assert.ok(T.timeout <= N * 0.02, 'games are won, not run out');
});
for (const k of ['sea', 'ck', 'tb', 'ep']) test(`expansion ${k}: whole games under every version, no move refused`, t => {
  for (const trade of ['none', 'ask', 'open']) { const r0 = CG.refused.n, T = games(trade, 2, () => ['easy', 'medium', 'hard', 'hard'], { x: { [k]: {} } }, 70); t.diagnostic(trade + ' ' + JSON.stringify(T)); if (trade === 'none') assert.strictEqual(T.offers + T.asks + T.deals, 0); assert.ok(CG.refused.n - r0 <= 1, 'refused: ' + JSON.stringify(CG.refused.last)); }
});
