// A6 of docs/master-plan.md: games at tables of three and with house rules, and the reader of its bar.
//   node --test tests/tables.test.js     (FAULT=seat|rules|board|table|four|points|odd|world|told: each must fail)
'use strict';
const test = require('node:test'), assert = require('node:assert'), T = require('../tools/own/teacher.js'), G = require('../tools/own/games.js'), M = require('../tools/own/master.js'), D = require('../tools/own/deep-part.js'), E = require('../js/engine.js'), N = require('../js/own/own-encode.js'), Deep = require('../js/own/own-deep.js'), { entries } = require('../tools/own/entries.js'), { mulberry } = require('./arena.js'), EASY = 'js/ai.js:easy', FAULT = process.env.FAULT;

// every table of a play() call: who sat where, on which board, by which rules
function watch(m) {
  const table = T.table, got = []; T.table = (seats, seed, ports, extra, each, rules) => { got.push({ seats: seats.map(s => s.level), seed, rules }); return table(seats, seed, ports, extra, each, rules); };
  try { return { rows: G.play(m), got }; } finally { T.table = table; }
}
test('three players: a board three times, the new player once in every seat, and the games end', () => {
  const { rows, got } = watch({ a: 'hard', b: EASY, ports: 'ours', seed: 5129, table: { players: FAULT === 'seat' ? 4 : 3 }, from: 0, to: 6 });
  assert.deepStrictEqual(got.slice(0, 3).map(x => x.seats), [['hard', 'easy', 'easy'], ['easy', 'hard', 'easy'], ['easy', 'easy', 'hard']]);
  assert.strictEqual(new Set(got.slice(0, 3).map(x => x.seed)).size, 1); assert.notStrictEqual(got[0].seed, got[3].seed); assert.strictEqual(rows.length, 6);
  for (const r of rows) { assert.ok(r[2] >= 0 && r[2] < 3 && r[4] > 10); assert.strictEqual(r[1], r[2] === r[0] % 3 ? 1 : 0); }
});
test('without a table: four seats and no rules, as before', () => {
  const { got } = watch({ a: 'hard', b: EASY, ports: 'ours', seed: 5129, from: 0, to: 4 }); assert.deepStrictEqual(got.map(x => [x.seats.indexOf('hard'), x.seats.length, x.seed, x.rules]), [0, 1, 2, 3].map(q => [q, 4, (5129 * 100003) >>> 0, undefined]));
});
test('house rules reach the game; one this engine does not know is refused', () => {
  const newGame = E.newGame, seen = []; E.newGame = (...a) => { const st = newGame(...a); seen.push(st.rules); return st; };
  try { for (const rules of [{ friendly: true }, { board: 'beginner' }, { balanced: true }, { spread: true }]) { seen.length = 0; G.play({ a: EASY, b: EASY, ports: 'ours', seed: 5129, table: { players: 4, rules: FAULT === 'rules' ? {} : rules }, from: 0, to: 1 }); for (const k in rules) assert.strictEqual(seen[0][k], rules[k]); } } finally { E.newGame = newGame; }
  if (!E.asking) assert.throws(() => G.play({ a: EASY, b: EASY, ports: 'ours', seed: 5129, table: M.A6.open.table, from: 0, to: 1 }), /does not know/);
});
// a stand-in network, as in own-deep.test.js: answers from a hash of the whole input
const quick = () => ({ run: (x, g, n) => { let h = 7; for (let i = 0; i < x.length; i++) h = Math.imul(h ^ x[i], 16777619) + i | 0; const r = mulberry(h), A = N.idsOf({ n }), l = Float32Array.from({ length: A.count }, () => r() * 2); for (let a = 0; a < A.road; a++) l[a] += 3; l[A.buy] += 1; l[A.end] += 1; return { logits: l, value: r() }; } });
for (const name of ['three', 'friendly', 'points13', 'points8', 'noports', 'sheepports', 'rocks', ...(E.asking ? ['notrades'] : [])]) {
  test(`the look-ahead plays whole games and keeps the rule: ${name}`, () => {
    const table = M.A6[name].table;
    const ai = { ...Deep.make(quick(), { limits: [2, 99], everyone: [2, 99], looks: 1, plans: { all: { top: 2, min: 0, sure: 1.1, worlds: 1, rounds: 1, c: 0.01 } } }), level: 'expert' };
    const st = T.table(Array(table.players).fill(ai), 5129, 'ours', null, null, table.rules); assert.strictEqual(st.players.length, table.players); assert.strictEqual(st.phase, 'over'); assert.ok(ai.stats.looked > 20);
    if ((table.rules || {}).vp) assert.strictEqual(st.rules.vp, FAULT === 'points' ? 10 : table.rules.vp);
    if (name === 'points8') assert.ok(E.vp(st, st.winner) < 10, 'the game ended at 8, not at 10');
    if ((table.rules || {}).trade) assert.ok(!st.log.some(e => e.k === (FAULT === 'deals' ? 'win' : 'deal')));
  });
}

// branch master-open only (an engine that knows the rule Trading)
test('an open table: network players ask, name prices and trade by the layer every computer has on the page; an ask never reaches the network', { skip: !E.asking }, () => {
  const raw = { ...Deep.make(quick(), { limits: [2, 99], everyone: [2, 99], looks: 1, plans: { all: { top: 2, min: 0, sure: 1.1, worlds: 1, rounds: 1, c: 0.01 } } }), level: 'expert' }; let sawAsk = 0, n = { ask: 0, price: 0, offer: 0, deal: 0 };
  const seen = { ...raw, choose: (st, ...a) => { if (st.phase === 'trade' && st.offer.ask) sawAsk++; return raw.choose(st, ...a); } }, ai = FAULT === 'ask' ? seen : T.traded(seen);
  for (let g = 0; g < 2; g++) { const st = T.table(Array(4).fill(ai), 5129 + g, 'ours', null, (s, p, a) => { if (a.t === 'answer' && a.want) n.price++; else if (a.t in n) n[a.t]++; }, M.A6.open.table.rules); assert.strictEqual(st.phase, 'over'); }
  assert.strictEqual(sawAsk, 0); assert.ok(n.ask > 0 && n.price > 0 && n.offer > 0 && n.deal > 0, JSON.stringify(n));
});

// the games of an entry as its jobs would save them; win(master?, game) = 0 or 1
function made(name, win) {
  const [e] = entries('3918707', 'a6-' + name); assert.ok(e.jobs <= (name === 'points13hard' ? 9 : 4) && e.config.sealed);
  return D.split(e.config.parts).map(p => ({ kind: 'games', a: p.a.startsWith('own@') ? p.a + ':x' : p.a, b: p.b.startsWith('own@') ? p.b + ':x' : p.b, seed: p.seed, table: FAULT === 'table' ? { players: 4 } : p.table, rows: Array.from({ length: p.range[1] - p.range[0] }, (_, i) => p.range[0] + i).map(g => [g, win(p.a === 'own@look16', g), 0, 0, 0, 0, 0, 0, 0]) }));
}
test('jobs get whole boards of three; an entry plays exactly the games its reader wants', () => {
  const l = made('three', () => 0); for (const x of l) { assert.strictEqual(x.rows[0][0] % 3, 0); assert.strictEqual(x.rows.length % 3, 0); }
  for (const name of Object.keys(M.A6).filter(k => !(M.A6[k].table.rules || {}).trade || E.asking)) { const r = M.a6(made(name, () => 0), name); assert.strictEqual(r.games, M.A6[name].table.players === 3 ? 2001 : 2000); assert.ok(!r.pass && r.gain.difference === 0); }
  if (!E.asking) assert.throws(() => entries('3918707', 'a6-open'), /does not know/); assert.strictEqual(new Set(Object.values(M.A6).map(s => s.seed)).size, 17);
  for (const [name, base] of [['threehard', 'own@plain'], ['friendlyhard', 'v42'], ['points13hard', 'v42'], ...(E.asking ? [['openhard', 'own@plain'], ['notradeshard', 'v42']] : [])]) { const h = entries('3918707', 'a6-' + name)[0].config.parts; assert.deepStrictEqual(h.map(p => [p.a, p.b]), [['own@look16', FAULT === 'hards' ? 'own@plain' : 'hard'], [base, 'hard']]); for (const p of h) assert.deepStrictEqual(p.table, M.A6[name].table); }
  const seeds = Object.values(M.A6).map(s => s.seed); assert.ok(seeds.every(s => (s >= 5123 && s <= 5128) || (s >= 5133 && s <= 5139) || (s >= 5160 && s <= 5163))); // 5129 = rehearsals
});

// docs/big-look-plan.md: boards no real game would have
const Odd = require('../tools/own/odd-boards.js'), plainBoard = s => E.newGame(Array(4).fill({}), {}, s), counts = l => [-1, 0, 1, 2, 3, 4].map(r => l.filter(x => x === r).length);
function dealt(kind, seed) { // the board as a whole game of the tools really has it, and every harbour price the engine gives on the way
  let first = null; const st = T.table(Array(4).fill(T.player(EASY)), seed, 'ours', null, s => { first = first || JSON.parse(JSON.stringify(s)); }, FAULT === 'odd' ? {} : { odd: kind }); return { first, st };
}
test('odd boards: only the one thing is odd, and the same seed gives the same board', () => {
  for (let s = 1; s <= 12; s++) {
    const was = plainBoard(s), types = was.ports.map(p => p.type);
    for (const kind of Odd.ODD) {
      const { first: b } = dealt(kind, s), again = dealt(kind, s).first; assert.deepStrictEqual([b.hexRes, b.hexNum, b.ports], [again.hexRes, again.hexNum, again.ports]); assert.deepStrictEqual(b.hexNum, was.hexNum); assert.strictEqual(b.robber, was.robber); assert.strictEqual(b.hexRes[b.robber], -1); assert.strictEqual(b.rules.odd, undefined);
      if (kind !== 'rocks') assert.deepStrictEqual(b.hexRes, was.hexRes);
      if (kind === 'noports') assert.deepStrictEqual(b.ports, []); else assert.deepStrictEqual(b.ports, was.ports.map((p, i) => ({ e: p.e, type: kind === 'sheepports' ? 'sheep' : types[i] })));
      if (kind === 'rocks') {
        const adj = E.geo(b).hexAdj, ore = b.hexRes.flatMap((r, h) => (r === Odd.ORE ? [h] : [])), got = [ore[0]]; for (let i = 0; i < got.length; i++) for (const h of adj[got[i]]) if (ore.includes(h) && !got.includes(h)) got.push(h);
        assert.strictEqual(ore.length, 4); assert.strictEqual(got.length, 4, 'one clump'); const a = counts(b.hexRes), o = counts(was.hexRes); assert.strictEqual(a.slice(1, 5).reduce((x, y) => x + y, 0), o.slice(1, 5).reduce((x, y) => x + y, 0) - 1);
      }
    }
  }
  assert.ok(new Set(Array.from({ length: 12 }, (_, s) => JSON.stringify(Odd.layout('rocks', s + 1)))).size === 12); assert.throws(() => Odd.layout('nothing', 1), /no such odd board/);
});
test('odd boards: the network is told (no harbours, sheep harbours), and made-up tables keep the board', () => {
  const see = kind => { const d = Odd.deal({ odd: kind }, 9), st = d.after(E.newGame(Array(4).fill({}), d.rules, 9)), S = Deep.start(st, st.order[0], { memory: new Map() }), w = JSON.parse(Deep.world(S, mulberry(3))); return { st, w: FAULT === 'world' ? plainBoard(9) : w }; };
  for (const kind of Odd.ODD) { const { st, w } = see(kind); assert.deepStrictEqual([w.hexRes, w.hexNum, w.ports], [st.hexRes, st.hexNum, st.ports]); }
  const input = kind => { const d = Odd.deal(kind ? { odd: kind } : {}, 9), st = d.after(E.newGame(Array(4).fill({}), d.rules, 9)); let x = null; const ai = { ...Deep.make({ run: (a, g, n) => { x = x || JSON.stringify([Array.from(a), g && Array.from(g.port || [])]); return quick().run(a, g, n); } }, { limits: [2, 99], everyone: [2, 99], looks: 1, plans: {} }) }; ai.choose(st, st.order[0], mulberry(1), { memory: new Map(), key: 'g' }); return x; };
  const l = [input(null), ...Odd.ODD.map(k => input(FAULT === 'told' ? null : k))]; assert.strictEqual(new Set(l).size, 4);
});
test('the bar: the three games of a board are one draw; passed only above 0 for sure', () => {
  // whole boards won or lost together: 667 boards, the margin must be that of boards, not of games
  const rng = mulberry(5), w = Array.from({ length: 667 }, () => (rng() < 0.3 ? 1 : 0)), l = made('three', (m, g) => (m ? w[FAULT === 'board' ? g % 667 : Math.floor(g / 3)] : 0)), r = M.a6(l, 'three'), p = w.reduce((a, b) => a + b, 0) / 667, se = Math.sqrt(p * (1 - p) / 667);
  assert.ok(Math.abs(r.gain.high - r.gain.low - 100 * 2 * 1.96 * se) < 0.03, JSON.stringify(r.gain)); assert.ok(r.pass); assert.deepStrictEqual(r.master.bySeat.length, 3);
  const even = M.a6(made('three', (m, g) => (m ? (g % 2) : ((g + 1) % 2))), 'three'); assert.ok(!even.pass);
  const hole = made('three', () => 0); hole[0].rows.pop(); assert.throws(() => M.a6(hole, 'three'), /not complete/);
  const other = made('three', () => 0); other[1].table = FAULT === 'four' ? M.A6.three.table : { players: 4 }; assert.throws(() => M.a6(other, 'three'), /another table/);
});
test('the log of a sealed run of three says every board is there', () => assert.match(M.count(made('three', () => 1)), /look16 vs plain, seed 5123: 2001 games, 0 to 2000, first missing boards \(first game of each\): none/));
