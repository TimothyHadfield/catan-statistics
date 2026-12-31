// The record for the Stats sheet (st.rec, js/engine.js; docs/statistics-plan.md): every counter by hand, the turn list against the
// counters in every edition, nothing secret in it, no computer ever gets it, old saves never do, its size, and the file versions.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), path = require('path');
const K = require('./x-base-kit.cjs'), { E, CG, copy, mulberry } = K, AI = require('../js/ai.js');
for (const k of ['sea', 'ck', 'ep', 'tb']) { require(`../js/x/${k}.js`); require(`../js/x/${k}-ai.js`); }
global.window = { CatanEngine: E }; require('../js/stats.js'); const S = global.window.CatanStats;
const sum = a => a.reduce((x, y) => x + y, 0), eq = assert.deepStrictEqual, G = E.G;
const next = (st, p, a) => E.apply(copy(st), p, a); // E.apply changes the game it is given
const col = (st, k) => st.rec.c.map(c => c[k]);
/** The turn list written out in full: one row per finished turn. */
function rows(R) { const L = []; let r = Array(R.c.length * R.k.length).fill(0); for (const e of R.d) { r = r.slice(); for (let i = 0; i < e.length; i += 2) r[e[i]] = e[i + 1]; L.push(r); } return L; }
/** What the last row must be, worked out here: counters from where they live, dots from the board. */
function now(st) {
  const D = E.dots(st);
  return [].concat(...st.players.map((_, p) => st.rec.k.map(k => { const m = /^(got|dot)(\d+)$/.exec(k); return m ? (m[1] === 'got' ? st.stats[p].got : D[p])[m[2]] : k in st.rec.c[p] ? st.rec.c[p][k] : st.stats[p][k]; })));
}

// ---- by hand. Wood tile X (8), ore tile Y (6), wheat tile Z (4), all other tiles have no number. Player 0: a city on X, a town
// on Y and one on Z; player 1: a town on X and one on Z; player 3: a city on Z. The robber starts far away.
const far = (a, b) => !G.hexVerts[a].some(v => G.hexVerts[b].includes(v)), X = 0, Y = G.hexVerts.findIndex((_, h) => far(0, h)), Z = G.hexVerts.findIndex((_, h) => far(X, h) && far(Y, h) && h !== Y), OFF = G.hexVerts.findIndex((_, h) => ![X, Y, Z].includes(h));
function table(rules, n) {
  let st = E.newGame(Array.from({ length: n || 4 }, (_, i) => ({ name: 'P' + i, kind: 'cpu', level: 'easy' })), Object.assign({ board: 'beginner', diceSeed: 1 }, copy(rules || {})), 5); const r = mulberry(3);
  while (E.actors(st).length && (st.phase === 'setup' || /setup/.test(st.phase) || !st.hist)) { const p = E.actors(st)[0]; st = E.apply(st, p, CG.game.bot({ state: st }, p, r)); }
  st = copy(st); st.vOwner.fill(-1); st.vLevel.fill(0); st.eOwner.fill(-1); st.hexNum.fill(0); st.ports = []; st.turn = 0; st.phase = 'roll'; st.robber = OFF;
  st.players.forEach(P => { P.res.fill(0); }); st.bank.fill(19);
  [[X, 0, 8], [Y, 4, 6], [Z, 3, 4]].forEach(([h, res, num]) => { st.hexRes[h] = res; st.hexNum[h] = num; });
  [[X, 0, 0, 2], [X, 2, 1, 1], [Y, 0, 0, 1], [Z, 0, 0, 1], [Z, 2, 1, 1], [Z, 4, 3, 2]].forEach(([h, i, p, l]) => { if (p < st.n) { st.vOwner[G.hexVerts[h][i]] = p; st.vLevel[G.hexVerts[h][i]] = l; } });
  st.rec.c.forEach(c => { for (const k in c) c[k] = 0; }); return st;
}
/** Seat p's turn begins with this roll. */
function roll(st, t, p) { st = Object.assign(copy(st), { phase: 'roll', turn: p || 0 }); for (let s = 1; s < 5000; s++) { st.dseed = s; const g = next(st, st.turn, { t: 'roll' }); if (g.dice[0] + g.dice[1] === t) return g; } throw new Error('no such roll'); }
const rob = (st, p, h, from) => E.apply(Object.assign(copy(st), { phase: 'robber', robberBack: 'main', turn: p }), p, { t: 'robber', h, from });

for (const [name, rules] of [['base', {}], ['an expansion', { x: { tb: {} } }]]) {
  test(`by hand, ${name}: probability, expected cards, cards from the dice`, () => {
    let st = table(rules);
    eq(E.dots(st), [[10, 0, 0, 3, 5], [5, 0, 0, 3, 0], [0, 0, 0, 0, 0], [0, 0, 0, 6, 0]], 'an 8 and a 6 are 5 dots, a 4 is 3; a city counts twice');
    st = roll(st, 8); eq(col(st, 'exp'), [18, 8, 0, 6]); eq(col(st, 'dice'), [2, 1, 0, 0]);
    st = roll(st, 6); eq(col(st, 'exp'), [36, 16, 0, 12]); eq(col(st, 'dice'), [3, 1, 0, 0]);
    st = roll(st, 7); eq(col(st, 'exp'), [54, 24, 0, 18], 'a 7 pays nobody, and that is part of the average'); eq(col(st, 'dice'), [3, 1, 0, 0]);
    st.robber = Z; eq(E.dots(st)[3], [0, 0, 0, 6, 0], 'the dots stay with the robber on the tile');
    st = roll(st, 4); eq(col(st, 'exp'), [69, 29, 0, 18], 'the robber\'s tile can\'t pay: not expected'); eq(col(st, 'dice'), [3, 1, 0, 0]);
  });
  test(`by hand, ${name}: damage your robber did`, () => {
    let st = table(rules); st.players[1].res[1] = 1; st = rob(st, 0, Z, 1); eq(col(st, 'hurt'), [1, 0, 0, 0], 'one card stolen');
    st = roll(st, 4, 1); eq(col(st, 'hurt'), [4, 0, 0, 0], 'player 1 lost 1 and player 3 lost 2; the own blocked town is not damage');
    st = roll(st, 8, 1); eq(col(st, 'hurt'), [4, 0, 0, 0], 'another tile pays'); st.players.forEach(P => { P.res.fill(0); });
    st = rob(st, 3, X, -1); eq(col(st, 'hurt'), [4, 0, 0, 0], 'nothing to steal');
    st = roll(st, 8, 1); eq(col(st, 'hurt'), [4, 0, 0, 3], 'now it is player 3\'s robber'); st = roll(st, 4, 1); eq(col(st, 'hurt'), [4, 0, 0, 3]);
    st = copy(st); st.rec.rob = -1; st = roll(st, 8, 1); eq(col(st, 'hurt'), [4, 0, 0, 3], 'where the game itself put it: nobody\'s');
  });
  test(`by hand, ${name}: cards given and received, offers accepted`, () => {
    let st = Object.assign(table(rules), { phase: 'main' }); st.players[0].res = [6, 0, 0, 0, 0]; st.players[1].res = [0, 0, 0, 0, 1]; st.players[2].res = [0, 0, 1, 0, 0];
    const now = () => ['gave', 'took', 'acc'].map(k => col(st, k));
    st = E.apply(st, 0, { t: 'bank', give: 0, get: 1 }); eq(now(), [[4, 0, 0, 0], [1, 0, 0, 0], [0, 0, 0, 0]], '4 for 1');
    st = E.apply(st, 0, { t: 'offer', give: [2, 0, 0, 0, 0], get: [0, 0, 0, 0, 1] }); eq(now()[2], [0, 0, 0, 0], 'an offer alone changes nothing');
    st = E.apply(st, 1, { t: 'answer', yes: true }); st = E.apply(st, 0, { t: 'deal', with: 1 });
    eq(now(), [[6, 1, 0, 0], [2, 2, 0, 0], [1, 0, 0, 0]], '2 wood for 1 ore: both sides count, the offer is player 0\'s');
    st = E.apply(st, 0, { t: 'offer', give: [0, 1, 0, 0, 0], get: [0, 0, 1, 0, 0] }); st = E.apply(st, 2, { t: 'answer', yes: true }); st = E.apply(st, 0, { t: 'cancel' }); eq(now()[2], [1, 0, 0, 0], 'a yes, but dropped');
    st = copy(st); st.players[0].res = [2, 0, 0, 0, 0]; const e = G.E.findIndex(q => q.v.includes(G.hexVerts[X][0])); st.ports = [{ e, type: 'wood' }];
    st = E.apply(st, 0, { t: 'bank', give: 0, get: 1 }); eq(now().slice(0, 2), [[8, 1, 0, 0], [3, 2, 0, 0]], 'a harbour, 2 for 1');
  });
}

test('by hand: a roll chosen with a card is neither expected nor lucky; the next one counts again', () => {
  let st = table({ x: { ck: {} } }); st.x.ck.force = [4, 4]; st.phase = 'roll'; st = E.apply(st, 0, { t: 'roll' }); eq(st.dice, [4, 4]); eq(col(st, 'exp'), [0, 0, 0, 0]); eq(col(st, 'dice'), [0, 0, 0, 0]); assert.ok(sum(st.players[0].res) > 0);
  st = copy(st); st.x.ck.force = null; st = roll(st, 6, 1); eq(col(st, 'exp'), [18, 8, 0, 6]);
});

// the same roll with 3000 different dice: the average paid is the number expected
for (const [name, rules, n, prep] of [['base', {}, 4], ['Cities & Knights', { x: { ck: {} } }, 4], ['Traders & Barbarians with 4 (a 2 or 12 is rolled again)', { x: { tb: { scenario: 'traders' } } }, 4], ['two players, first roll', { x: { tb: { two: true } } }, 2, st => { st.x.tb.two.rolls = []; }], ['two players, second roll (never the same total)', { x: { tb: { two: true } } }, 2, st => { st.x.tb.two.rolls = [8]; }]]) {
  test('expected cards are the average of many rolls: ' + name, () => {
    const st = table(rules, n); let exp = 0, paid = 0; if (prep) prep(st); const N = 3000;
    for (let s = 1; s <= N; s++) { st.dseed = s * 7717; const g = next(st, 0, { t: 'roll' }); exp += g.rec.c[0].exp / 36; paid += g.rec.c[0].dice; }
    assert.ok(exp > N * .2 && Math.abs(paid / exp - 1) < .06, `${(paid / N).toFixed(3)} cards a roll, ${(exp / N).toFixed(3)} expected`);
  });
}

// ---- whole games
const EDITIONS = [];
for (const n of [2, 3, 4, 5, 6]) EDITIONS.push(['base', n, {}], ['ck', n, { x: { ck: {} }, vp: 13 }], ['ep', n, { x: { ep: { scenario: 's' + (n - 1) } } }]);
for (const n of [3, 4, 5, 6]) EDITIONS.push(['sea', n, { x: { sea: {} } }], ['tb', n, { x: { tb: { scenario: ['fish', 'rivers', 'attack', 'traders'][n - 3], events: n % 2 === 0 } } }]);
EDITIONS.push(['sea+ck', 4, { x: { sea: {}, ck: {} } }], ['tb', 2, { x: { tb: { two: true, scenario: 'caravans' } } }], ['tb', 4, { x: { tb: { scenario: 'caravans' } } }]);
// What each move costs in cards, from the rule books. Any other move costs nothing, unless it is one of the special cases below.
const PRICE = { road: 2, 'tb.path': 2, settle: 4, city: 5, buy: 3, 'tb.card': 3, 'sea.ship': 2, 'sea.wonder': 5, 'ck.wall': 2, 'ck.recruit': 2, 'ck.activate': 1, 'ck.promote': 2, 'tb.bridge': 3, 'tb.repair': 2, 'ep.ship': 2, 'ep.port': 4, 'ep.settler': 4, 'ep.crew': 2, 'ep.boost': 1 };
const price = (st, p, a) => { // the ones that depend: improvements cost their level (a crane takes 1 off), wagons 3 or 4 (docs/expansions), bids what was bid, wheat for a march or a wagon 1
  if (a.t === 'ck.improve') return null; if (a.t === 'tb.upgrade') return null; if (a.t === 'tb.bid') return a.s + a.w; if (a.t === 'tb.march') return a.w ? 1 : 0; if (/^tb\.wagon/.test(a.t)) return a.wheat ? 1 : 0; if (a.t === 'ck.play') return a.card === 'medicine' ? 3 : a.card === 'crane' ? null : 0;
  return st.phase === 'main' || st.phase === 'build' || a.t === 'ep.boost' ? PRICE[a.t] || 0 : 0; };
// cards that come or go outside every counter: gold, a fleet's or raiders' raid, a progress card that makes others give cards back
const OTHER = new Set(['ck.pay', 'ep.sell', 'tb.goldSell']);
for (const [name, n, rules] of EDITIONS) test(`${name}, ${n} players: the turn list ends on the counters, and every card paid is counted`, () => {
  const r = mulberry(41 + n), any = a => a[Math.floor(r() * a.length)]; let st = K.start({ n, seed: 6 + n, rules: Object.assign({ maxTurns: 45 }, rules) }), seen = 0; const held = g => sum(g.players.map(P => sum(P.res)));
  const known = g => sum(E.stats(g).map((s, p) => { const c = g.rec.c[p]; return sum(s.got) + s.yop - s.disc - c.spent + c.took - c.gave; }));
  for (let i = 0; i < (name === 'ep' ? 500 : 1200) && st.phase !== 'over'; i++) {
    const p = any(E.actors(st)), L = E.legal(st, p), t = any([...new Set(L.map(m => m.t))]), a = i % 3 ? any(L.filter(m => m.t === t)) : CG.game.bot({ state: st }, p, r), was = copy(st), h = held(st), c = known(st);
    st = E.apply(st, p, a); const after = st.log.filter(l => l.n > (was.logN || 0)).map(l => l.k);
    if (!OTHER.has(a.t) && !after.includes('sea.raid')) assert.strictEqual(held(st) - h, known(st) - c, `cards moved uncounted by ${JSON.stringify(a)} in ${was.phase}`);
    const cost = price(was, p, a); if (cost !== null) eq(st.rec.c.map((q, j) => q.spent - was.rec.c[j].spent), st.players.map((_, j) => (j === p ? cost : 0)), `the price of ${JSON.stringify(a)} in ${was.phase}`);
    assert.strictEqual(st.rec.d.length, (st.hist || []).length, 'one entry per finished turn');
    if (st.rec.d.length !== seen) { seen = st.rec.d.length; if (!E.actors(st).length || st.phase !== 'over') { const L2 = rows(st.rec), last = L2[L2.length - 1]; if (after.every(k => k !== 'roll')) eq(last, now(st), 'after turn ' + seen); } }
  }
  assert.ok(seen > 3, 'turns were played'); assert.ok(sum(col(st, 'spent')) > 0 && sum(col(st, 'exp')) > 0);
  if (st.rec.k.includes('bank') && name === 'base') eq(col(st, 'spent'), st.stats.map(s => s.spent), 'the base game\'s own counter');
  // the Stats sheet draws it: every new row in the tables is the number of the last point of its line
  const g = JSON.parse(JSON.stringify(CG.game.publicView(st))); eq(g.rec, copy(st.rec), 'what is sent online is the whole record');
  const T = Object.assign({}, ...S.values(g).map(q => Object.fromEntries(q.rows.map(x => [x.k, x]))));
  for (const k of ['dots', 'gave', 'took', 'gain', 'acc', 'bank', 'port', 'deal', 'offer', 'trades', 'got0', 'dot0', 'eff']) assert.ok(T[k] && T[k].f === null, k + ' is a line');
  eq(T.gain.v, col(st, 'took').map((x, p) => (st.players[p].kind === 'none' ? null : x - st.rec.c[p].gave)));
});

test('by the log: trades and the robber, with every kind of trade', () => {
  for (const trade of ['open', 'ask']) {
    let st = E.newGame(Array.from({ length: 4 }, () => ({ kind: 'cpu', level: 'hard' })), { trade }, 12), last = 0, robber = -1; const r = mulberry(8), z = () => [0, 0, 0, 0], w = { gave: z(), took: z(), acc: z(), hurt: z() };
    while (st.phase !== 'over') {
      const p = E.actors(st)[0], b = st.stats ? st.stats.map(s => sum(s.blk)) : z(); st = E.apply(st, p, AI.choose(st, p, r));
      for (const e of st.log) if (e.n > last) {
        if (e.k === 'bank') { w.gave[e.p] += e.c; w.took[e.p]++; } if (e.k === 'robber') { robber = e.p; if (e.from >= 0) w.hurt[e.p]++; }
        if (e.k === 'deal') { w.acc[e.p]++; w.gave[e.p] += sum(e.give); w.took[e.p] += sum(e.get); w.gave[e.with] += sum(e.get); w.took[e.with] += sum(e.give); }
      }
      last = st.logN; if (st.stats && robber >= 0) st.stats.forEach((s, q) => { if (q !== robber) w.hurt[robber] += sum(s.blk) - b[q]; });
    }
    for (const k in w) eq(col(st, k), w[k], k + ' with ' + trade); assert.ok(sum(w.hurt) > 5 && sum(w.gave) > 5);
  }
});

// ---- nothing secret
test('two games that differ only in the stolen card write the same record', () => {
  const st = table(); st.players[1].res = [1, 1, 1, 1, 1]; const seen = new Map();
  for (let s = 1; s < 60; s++) { st.seed = s; const g = rob(st, 0, Z, 1), kind = g.players[0].res.indexOf(1), done = E.apply(g, 0, { t: 'end' }); seen.set(kind, JSON.stringify([E.view(g).rec, E.view(done).rec])); }
  assert.strictEqual(seen.size, 5, 'all five kinds were stolen'); assert.strictEqual(new Set(seen.values()).size, 1);
});
for (const [name, n, rules] of [['base', 4, {}], ['ck', 4, { x: { ck: {} }, vp: 13 }], ['sea', 4, { x: { sea: {} } }], ['tb', 4, { x: { tb: { scenario: 'fish' } } }], ['ep', 3, { x: { ep: { scenario: 's4' } } }]]) test(`${name}: hands, bought cards and the deck changed in secret leave the record as it is, turn by turn`, () => {
  let st = K.start({ n, seed: 17, rules }), checked = 0; const r = mulberry(23);
  const stir = g => { const x = copy(g); x.players.forEach(P => { P.res.push(P.res.shift()); if (!rules.x) { P.dev = P.dev.map((c, i) => (i % 2 ? 'V' : 'M')); P.vpCards = 2; } }); if (Array.isArray(x.deck)) x.deck.reverse(); return x; };
  for (let i = 0; i < 500 && st.phase !== 'over'; i++) {
    const p = E.actors(st)[0], a = CG.game.bot({ state: st }, p, r); assert.strictEqual(JSON.stringify(E.view(stir(st)).rec), JSON.stringify(E.view(st).rec));
    if (a.t === 'end' || a.t === 'roll') { let x = null; try { x = E.apply(stir(st), p, a); } catch (e) { /* not possible with those cards */ } if (x) { checked++; eq(copy(x.rec), copy(next(st, p, a).rec), a.t); } }
    st = E.apply(st, p, a);
  }
  assert.ok(checked > 20, checked + ' turns checked');
});
test('only counts in it: names, whole numbers, no more', () => {
  let st = K.start({ n: 4, seed: 9 }); const r = mulberry(4); while (st.phase !== 'over') { const p = E.actors(st)[0]; st = E.apply(st, p, AI.choose(st, p, r)); }
  eq(st.rec.k, ['spent', 'exp', 'dice', 'gave', 'took', 'acc', 'hurt', 'bank', 'port', 'deal', 'offer', ...[0, 1, 2, 3, 4].map(i => 'got' + i), ...[0, 1, 2, 3, 4].map(i => 'dot' + i)]);
  eq(Object.keys(st.rec), ['k', 'c', 'rob', 'set', 'd']); st.rec.c.forEach(c => eq(Object.keys(c), ['spent', 'exp', 'dice', 'gave', 'took', 'acc', 'hurt'])); assert.ok(st.rec.d.every(e => e.every(Number.isInteger)));
});

// ---- the computers never get it
test('no record in a seat\'s view, in a made-up table, or in a view cut for thinking', () => {
  const D = require('../tools/look/kit.js'); let st = D.newGame(5); const r = mulberry(2);
  while (st.turns < 6) { const p = E.actors(st)[0]; st = E.apply(st, p, AI.choose(st, p, r)); }
  assert.ok(st.rec.d.length > 5); const before = JSON.stringify(st), v = CG.seatView(st, 0); assert.ok(!('rec' in v)); assert.strictEqual(JSON.stringify(st), before);
  const s = JSON.stringify(D.D.start(st, 0, { memory: new Map() })), w = D.D.world(D.D.start(st, 0, { memory: new Map() }), D.mulberry(1));
  assert.ok(!s.includes('"rec"') && !w.includes('"rec"')); let m = JSON.parse(w); assert.ok(m.stats && m.players, 'a table that is played on');
  for (let i = 0; i < 60 && m.phase !== 'over'; i++) { const p = E.actors(m)[0]; m = E.apply(m, p, AI.choose(m, p, r)); assert.ok(!m.rec); }
  assert.ok(!('rec' in E.view(Object.assign({}, st, { hist: undefined, histVp: undefined }))), 'the expansions\' computers cut the turn list');
  const quiet = Object.assign(copy(st), { stats: null, phase: 'roll' }); eq(copy(E.apply(quiet, quiet.turn, { t: 'roll' }).rec), copy(st.rec), 'a copy without stats writes nothing');
});

// ---- games from before
test('a game under way from before never gets a record: plays on, today\'s bars', () => {
  for (const [rules, n] of [[{}, 4], [{ x: { ck: {} }, vp: 13 }, 3], [{ x: { tb: { two: true } } }, 2]]) {
    let st = K.start({ n, seed: 31, rules }); const r = mulberry(6); while (st.turns < 5) { const p = E.actors(st)[0]; st = E.apply(st, p, CG.game.bot({ state: st }, p, r)); }
    delete st.rec; st = copy(st);
    for (let i = 0; i < 300 && st.phase !== 'over'; i++) { const p = E.actors(st)[0]; st = E.apply(st, p, CG.game.bot({ state: st }, p, r)); assert.ok(!('rec' in st)); }
    const T = Object.assign({}, ...S.values(CG.game.publicView(st)).map(q => Object.fromEntries(q.rows.map(x => [x.k, x])))); for (const k of ['dots', 'dot0', 'gave', 'took', 'gain', 'acc', 'hurt', 'luck']) assert.ok(!(k in T), k + ' is not shown');
    for (const k of ['bank', 'port', 'deal', 'offer', 'got0', 'trades']) assert.strictEqual(typeof T[k].f, 'function', k + ' is a bar'); assert.strictEqual('eff' in T, !rules.x);
  }
  // a record that doesn't fit the turns is not used
  let st = K.start({ n: 3, seed: 2 }); const r = mulberry(6); while (st.turns < 5) { const p = E.actors(st)[0]; st = E.apply(st, p, AI.choose(st, p, r)); } st = copy(st); st.rec.d.pop();
  assert.ok(![].concat(...S.values(CG.game.publicView(st)).map(q => q.rows.map(x => x.k))).includes('dots'));
});

test('a replay shows the record too: the seat\'s view plus the public record of that moment', () => {
  const RV = require('../js/review.js'); let st = K.start({ n: 4, seed: 15 }); const r = mulberry(3); while (st.turns < 6) { const p = E.actors(st)[0]; st = E.apply(st, p, AI.choose(st, p, r)); }
  const g = RV.view(CG, { st }, 0); eq(copy(g.rec), copy(st.rec)); delete g.rec; eq(copy(g), copy(CG.seatView(st, 0)));
  const old = copy(st); delete old.rec; assert.ok(!('rec' in RV.view(CG, { st: old }, 0)));
});

test('the sheet: lines turn by turn, the moment itself, no luck or efficiency before there is one', () => {
  let st = K.start({ n: 4, seed: 71 }), want = []; const r = mulberry(9), hist = () => (st.hist || []).length;
  while (st.turns < 24 || st.phase !== 'main') { const p = E.actors(st)[0], h = hist(); st = E.apply(st, p, AI.choose(st, p, r)); if (hist() > h) want.push([0, 1, 2, 3].map(q => ({ bank: st.stats[q].bank, got1: st.stats[q].got[1], gain: st.rec.c[q].took - st.rec.c[q].gave, dots: sum(E.dots(st)[q]) }))); }
  const g = CG.game.publicView(st); want.forEach((w, i) => w.forEach((o, p) => { for (const k in o) assert.strictEqual(S.val(g, i, p, k), o[k], `${k} of ${p} after turn ${i}`); }));
  assert.strictEqual(S.val(g, 0, 0, 'luck'), null); assert.strictEqual(S.val(g, want.length - 1, 0, 'luck'), g.rec.c[0].dice / rows(g.rec)[want.length - 1][1] * 3600 || S.val(g, want.length - 1, 0, 'luck'));
  // a card for a card moves nothing in the old rows: the open sheet still has the moment
  const x = copy(st); x.players[0].res = [1, 0, 0, 0, 0]; x.players[1].res = [0, 1, 0, 0, 0]; const y = copy(x); y.rec.c[0].gave++; y.rec.c[0].took++; assert.ok(S.liveRows(CG.game.publicView(y)).now);
});

test('size: 6 players and 150 turns stay far under what an online room holds', () => {
  for (const rules of [{}, { vp: 13, x: { ck: {} } }]) {
    let st = K.start({ n: 6, seed: 3, rules }); st.rules.vp = 99; const r = mulberry(12); for (let i = 0; i < 6000 && st.phase !== 'over' && st.turns < 150; i++) { const p = E.actors(st)[0]; st = E.apply(st, p, CG.game.bot({ state: st }, p, r)); }
    const rec = JSON.stringify(st.rec).length, all = JSON.stringify(E.view(st)).length; if (process.env.SHOW) console.log(rules.x ? 'Cities & Knights' : 'base', st.turns, 'turns', st.phase, 'record', rec, 'the whole view', all, 'without', all - rec - 7);
    assert.ok(st.turns > 100, st.turns + ' turns'); assert.ok(rec < 30000 && all < 100000, `${rec} of ${all}`);
  }
});

test('one engine on a page: the versions agree everywhere', () => {
  const F = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), all = (f, re) => [...F(f).matchAll(re)].map(m => m[1]);
  for (const [k, files] of [['engine', ['index.html', 'tracker.html', 'speed.html']], ['adapter', ['index.html', 'speed.html']]]) {
    const v = files.flatMap(f => { const a = all(f, new RegExp(`js/${k}\\.js\\?v=(\\d+)"`, 'g')); assert.strictEqual(a.length, 1, f + ' loads ' + k); return a; });
    for (const f of ['js/app.js', 'speed.html']) { const a = all(f, new RegExp(`expert-worker\\.js\\?[^']*[?&]${k}=(\\d+)`, 'g')); assert.strictEqual(a.length, 1, f); v.push(...a); }
    assert.strictEqual(new Set(v).size, 1, `${k}: ${v}`); assert.ok(+v[0] >= (k === 'engine' ? 18 : 8));
  }
  assert.match(F('js/own/look-lead.js'), /'\.\.\/engine\.js'.*'\.\.\/adapter\.js'.*f => f \+ v/); eq(all('js/app.js', /look-lead\.js\?v=look(\d+)'/g).map(v => +v >= 2), [true], 'Master\'s workers load the engine with their own number: raise it with the engine');
  assert.strictEqual(all('tracker.html', /js\/x\/ck\.js\?v=(\d+)"/g)[0], String(require('../js/x/list.js').ck.v), 'the tracker and the game load the same Cities & Knights');
});
