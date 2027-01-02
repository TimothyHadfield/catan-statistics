// The look-ahead TESTS of the expansions on the page's clock (tools/x/look-tables.cjs): the deadline holds however slow a made-up game is, a look
// that is cut short never uses half-finished tables, no look = plain Hard's own move, and the clock is the page's own.
// FAULT=late | half | hard | limit plants the fault each test must catch.
'use strict';
const test = require('node:test'), assert = require('node:assert');
const { E, mulberry } = require('./x-tb-kit.cjs'), { make } = require('../tools/x/tb-look.cjs'), L = require('../tools/x/look-tables.cjs'), K = require('../js/own/look-clock.js'), { pool } = require('../js/own/own-look.js'), KIT = require('../tools/x/kits.cjs').kits.tb, FAULT = process.env.FAULT || '';
const FORM = { mover: 'light', worlds: 8, top: 4, rounds: 1 }, mean = (i, v) => v.reduce((a, b) => a + b, 0) / v.length;
const start = (scen, seed) => { const G = KIT.game({ g: seed, n: 4, seed, scen }), st = E.newGame([0, 1, 2, 3].map(k => ({ name: 'P' + k, kind: 'cpu', level: 'hard' })), Object.assign({ first: G.first }, G.rules), seed * 977 + 4); st.stats = null; return st; };

// drives the ranking with workers that answer after ms(game) with value(game); a game = [table, answer]
async function ranked(n, worlds, left, ms, value) {
  const P = pool(Array.from({ length: 6 }, () => { const w = { onmessage: null, postMessage: d => setTimeout(() => w.onmessage({ data: { job: d.job, at: d.at, v: value(d.g), calls: 0 } }), ms(d.g)) }; return w; })), until = performance.now() + left;
  const it = L.rank(n, { worlds, until }, () => {}, (k, i) => [k, i], mean), t = performance.now(); let s = it.next();
  while (!s.done) { let got = Array.from(await P.run({ me: 0, notes: null, vw: {} }, s.value, FAULT === 'late' ? undefined : s.value.until)); if (FAULT === 'half') got = got.map(v => (v === undefined ? 0 : v)); s = it.next(got); }
  return Object.assign(s.value, { took: performance.now() - t });
}
test('a slow made-up game: the look ends at its deadline', async () => {
  const r = await ranked(4, 8, 250, g => (g[0] >= 4 ? 1500 : 5), () => 0.5); assert.ok(r.took < 400, 'took ' + r.took); assert.strictEqual(r.tables, 4); assert.ok(r.late);
  const z = await ranked(4, 8, 120, () => 1500, () => 0.5); assert.ok(z.took < 270, 'took ' + z.took); assert.deepStrictEqual([z.tables, z.best, z.late], [0, 0, true]);
});
test('a look cut short decides from 4 whole tables or none, never from half a step', async () => {
  // tables 0-3: answer 1 is best; on 4-7 answer 2 looks far better, but one game of that step never comes in time
  const value = g => (g[0] < 4 ? [0.3, 0.6, 0.5, 0.1][g[1]] : [0.3, 0, 1, 1][g[1]]), slow = g => (g[0] === 7 && g[1] === 1 ? 1500 : 4);
  const cut = await ranked(4, 8, 200, slow, value), four = await ranked(4, 4, 200, () => 4, value), all = await ranked(4, 8, 2000, () => 4, value);
  assert.deepStrictEqual([cut.tables, cut.best, cut.q], [4, four.best, four.q]); assert.strictEqual(four.best, 1); assert.deepStrictEqual([all.tables, all.best], [8, 2], 'whole, it changes its mind');
  const none = await ranked(4, 8, 200, g => (g[0] === 3 && g[1] === 0 ? 1500 : 4), value); assert.deepStrictEqual([none.tables, none.best], [0, 0], 'the step to 4 cut short: Hard\'s own move');
});

// positions of a game led by the first version's Hard
function* walk(scen, seed, step) { const q = make({ mover: 'old' }).mover; q.tune({ net: null }); const rng = mulberry(seed); let st = start(scen, seed), k = 0; while (st.phase !== 'over') { const p = E.actors(st)[0]; if (k++ % step === 0) yield [st, p, k]; st = E.apply(st, p, q.choose(() => KIT.next(st, p, rng), st, p, rng)); } }
test('no look = plain Hard\'s own move; 8 tables on the clock = the form with 8 tables', () => {
  const H = make(FORM).hard, never = make(FORM), eight = make(FORM), plain = make(FORM), no = { plan: () => (FAULT === 'hard' ? { worlds: 8 } : null), done() {} }, yes = { plan: () => ({ worlds: 8 }), done() {} }; let n = 0, other = 0, looks = 0;
  const ask = (f, st, p, k, ctx) => { const r = mulberry(k); return JSON.stringify(f(() => KIT.next(st, p, r), st, p, r, ctx)); };
  for (const scen of ['none', 'attack', 'caravans']) for (const [st, p, k] of walk(scen, 77, 7)) {
    const h = ask(H.choose, st, p, k); assert.strictEqual(ask(never.choose, st, p, k, no), h, `${scen} ${st.phase} turn ${st.turns}`); n++;
    if (k % 3 === 0) { const a = ask(eight.choose, st, p, k, yes), b = ask(plain.choose, st, p, k); assert.strictEqual(a, b); looks++; if (a !== h) other++; }
  }
  assert.ok(n > 100 && never.stats.none > 30 && never.stats.looks === 0 && other > 2, JSON.stringify({ n, none: never.stats.none, looks, other }));
});

const COST = { round: 15, looks: 3.5, pause: 2600, weight: { setup: 3, robber: 0.7 }, times: { setup: 2 } }, human = (st, me) => Object.assign({}, st, { players: st.players.map((_, i) => ({ kind: i === me ? 'human' : 'cpu' })) });
test('it is the page\'s clock: with the base game\'s numbers, what is to come is look-clock.js\'s own', () => {
  let n = 0; for (const [st] of walk('none', 78, 1)) for (let me = 0; me < 4; me++) { const s = human(st, me), on = s.phase === 'setup' ? s.order[s.step] : s.turn; if (s.players[on].kind === 'human') continue; const a = L.ahead(s, on, L.MASTER), b = K.ahead(s, on); assert.ok(Math.abs(a.looks - b.looks) < 1e-9 && a.pause === b.pause, JSON.stringify([s.phase, a, b])); n++; } assert.ok(n > 200);
});
test('whole rounds on a clock of numbers stay under 15 s, also when everything is 6 times slower than it believes or the turns are long', () => {
  const st = human(start('none', 3), 0), rng = mulberry(5); st.phase = 'main';
  for (const slow of [0.5, 1, 6]) for (const moves of [6, 17]) {
    const T = L.timer(COST); let t = 0, longest = 0;
    for (let r = 0; r < 60; r++) {
      st.turn = 0; st.turns = r * 4; T.stop(st, t); const t0 = t;
      for (st.turn = 1; st.turn < 4; st.turn++) { st.turns++; for (let m = 0; m < moves; m++) {
        T.go(st, t); const d = T.pause(m ? 260 : 610, t), B = T.budget(st, st.turn, d, t); let gone = 30; // Hard's own move
        if (rng() < 0.35) { const C = 2 + Math.floor(rng() * 3), y = FAULT === 'limit' ? { worlds: 8, ms: 1e9 } : T.plan(B, 'turn', C, gone); if (y) gone += Math.min(y.ms, L.games(C, y.worlds) * 15 * slow) + 5; } t += Math.max(d, gone);
      } } longest = Math.max(longest, t - t0);
    }
    assert.ok(longest < 15000, `slow ${slow}, ${moves} moves a turn: ${Math.round(longest)} ms`);
  }
});
