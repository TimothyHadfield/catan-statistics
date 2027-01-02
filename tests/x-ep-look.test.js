// The look-ahead TEST for Explorers (tools/x/ep-look.cjs, docs/expansions/ep-look-log.md). Not on the site.
'use strict';
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const { E, CG, mulberry, copy, HARD, make, K, X, start, ask, walk, check, hide, QUICK } = require('./x-ep-look-kit.cjs');
const SMALL = { mover: 'old', worlds: 4, top: 3, rounds: 1, k: 1 }, TABLES = [2, 3, 4, 6].flatMap(n => K.scensFor(n).map(scen => [scen, n]));

test('a made-up table is a possible one, and the seat sees exactly what it sees at the real one', () => {
  const L = make(SMALL); let seen = 0, hands = 0, tiles = 0;
  TABLES.forEach(([scen, n], i) => walk(scen, n, 40 + i, 7, (st, p, k) => {
    check(st); check(hide(st, p, k)); const W = L.world(HARD.look(st, p), p, mulberry(k)), V = copy(CG.seatView(W, p)), S = copy(CG.seatView(st, p)); check(W);
    for (const v of [V, S]) for (const x of ['log', 'logN', 'stats', 'hist', 'histVp', 'seed', 'rec']) delete v[x]; assert.deepStrictEqual(V, S, `${scen} ${n}: seat ${p} sees another table in ${st.phase}`); seen++;
    if (JSON.stringify(W.players.map(P => P.res)) !== JSON.stringify(st.players.map(P => P.res))) hands++; if (JSON.stringify(X(W).secret) !== JSON.stringify(X(st).secret)) tiles++;
  }));
  console.log(seen, 'tables, other hands in', hands, 'other tiles or tokens in', tiles); assert.ok(seen > 200 && hands > seen / 2 && tiles > seen / 2, `${seen} tables, other hands in ${hands}, other tiles in ${tiles}`);
});

test('whole games: no refused moves, none in the made-up games, the same seed gives the same game, every kind of look, moves of its own', () => {
  const play = (scen, n, seed, L) => { const C = []; L.options.onLook = x => C.push([x.kind, x.b, x.q]); L.hard.tune({ MS: 1e12 }); // never by the clock: a busy laptop must not change a move
 E.X.ai('ep', { choose: (next, st, p, rng) => (p === seed % n ? L : QUICK).choose(next, st, p, rng) }); try { const rng = mulberry(seed), r0 = CG.refused.n; let st = start(scen, n, seed); while (st.phase !== 'over') { const p = E.actors(st)[0], m = CG.game.bot({ state: st }, p, rng); C.push([p, m]); st = E.apply(st, p, m); } assert.strictEqual(CG.refused.n, r0, `${scen} ${n}: ` + JSON.stringify(CG.refused.last)); return C; } finally { E.X.ai('ep', HARD); } };
  let changed = 0; const kinds = {}; [['s1', 4], ['s2', 4], ['s3', 4], ['s4', 4], ['s5', 4], ['s1', 3], ['s2', 2], ['s3', 6]].forEach(([scen, n], i) => { const L = make(SMALL), a = play(scen, n, 80 + i, L), s = L.stats; if (i === 0 || i === 6) assert.deepStrictEqual(play(scen, n, 80 + i, make(SMALL)), a, scen + ': another game from the same seed'); changed += s.changed; for (const k in s.kinds) kinds[k] = (kinds[k] || 0) + s.kinds[k].looks; assert.strictEqual(s.broken, 0, `${scen} ${n}: moves refused in the made-up games, ${s.why}`); assert.strictEqual(s.skipped, 0, `${scen} ${n}: Hard's own move not found, ${s.skip}`); });
  console.log('looks', JSON.stringify(kinds), 'other moves than Hard', changed); assert.ok(changed > 20, 'the look-ahead changed only ' + changed + ' moves'); for (const k of ['turn', 'sail', 'pirate', 'setup']) assert.ok(kinds[k] > 3, 'no looks at ' + k);
});

test('the copy inside plays as the live Hard, move for move; using it changes nothing in that one; no page knows it', () => {
  const f = require.resolve('../js/x/ep-ai.js'), old = require.cache[f]; delete require.cache[f]; const CLEAN = require(f); require.cache[f] = old; E.X.ai('ep', HARD); const L = make(SMALL), MS = HARD.H.MS; let n = 0; assert.deepStrictEqual(L.hard.H, CLEAN.H); for (const a of [CLEAN, HARD, L.hard]) a.tune({ MS: 1e12 });
  for (const scen of ['s1', 's5']) walk(scen, 4, 101, 11,(st, p, k) => { const a = ask(CLEAN, st, p, k); ask(L, st, p, k); n++; L.forget(); assert.deepStrictEqual(ask(L.hard, st, p, k), a, 'the copy'); assert.deepStrictEqual(ask(HARD, st, p, k), a, 'the live one'); }); assert.ok(n > 20, n + ' positions'); for (const a of [CLEAN, HARD]) a.tune({ MS }); assert.deepStrictEqual(HARD.H, CLEAN.H);
  const root = path.join(__dirname, '..'); for (const file of ['index.html', 'js/app.js', 'js/x/list.js', 'js/x/ep-ai.js', 'js/x/ep-ui.js', 'sw.js']) if (fs.existsSync(path.join(root, file))) assert.ok(!fs.readFileSync(path.join(root, file), 'utf8').includes('ep-look'), file);
});

test('on the clock: no look = plain Hard\'s own move, 8 tables = the form with 8 tables; the clock sees the start as what is left of it', () => {
  const { FORMS, clockView } = require('../tools/x/ep-look.cjs'), F = { ...FORMS.A }, never = make(F), eight = make(F), plain = make(F), done = [], FAULT = process.env.FAULT || ''; for (const a of [never, eight, plain]) a.hard.tune({ MS: 1e12 });
  const no = { plan: () => (FAULT === 'hard' ? { worlds: 8 } : null), done() {} }, yes = { plan: () => ({ worlds: FAULT === 'four' ? 4 : 8 }), done: (k, C, r) => done.push(r.tables) }, on = (ai, ctx) => ({ forget: ai.forget, choose: (next, st, p, rng) => ai.choose(next, st, p, rng, ctx) }); let n = 0, other = 0, starts = 0;
  for (const scen of ['s2', 's5']) walk(scen, 4, 105, 9, (st, p, k) => {
    never.hard.test.forget(); const h = ask({ choose: never.hard.choose, forget: never.hard.test.forget }, st, p, k); assert.deepStrictEqual(ask(on(never, no), st, p, k), h, `${scen} ${st.phase} turn ${st.turns}`); n++;
    if (k % 2) { const a = ask(on(eight, yes), st, p, k); assert.deepStrictEqual(a, ask(plain, st, p, k)); if (JSON.stringify(a) !== JSON.stringify(h)) other++; }
  });
  let st = start('s2', 4, 106); const rng = mulberry(3); while (st.phase === 'ep.setup') { const p = E.actors(st)[0], d = E.phaseData(st), v = clockView(st, 2); assert.strictEqual(v.order[v.step], p); assert.strictEqual(v.order[0], d.steps[0][0]); assert.strictEqual(v.order.length - 2, d.steps.slice(d.i + 1).filter(x => /^(port|town)$/.test(x[1])).length); assert.deepStrictEqual(v.players.map(P => P.kind), ['cpu', 'cpu', 'human', 'cpu']); starts++; st = E.apply(st, p, ask(QUICK, st, p, Math.floor(rng() * 1e9))); }
  assert.ok(n > 30 && never.stats.none > 15 && never.stats.looks === 0 && other > 1 && done.length > 8 && done.every(t => t === 8) && starts === 16, JSON.stringify({ n, none: never.stats.none, other, done: done.length, starts }));
});

test('my next turn is judged as the net was trained: one roll away', () => {
  const L = make(SMALL), sig = z => 1 / (1 + Math.exp(-z)); let n = 0, other = 0; for (const [scen, seats] of [['s5', 4], ['s2', 2]]) { const rng = mulberry(7); let st = start(scen, seats, 103); while (st.phase !== 'over') {
    const p = E.actors(st)[0]; if (st.phase === 'roll') { // as tools/x/ck-data.cjs writes a position down before a roll
      const far = ((p - st.turn + seats) % seats) + 1, g = HARD.look(st, p), want = sig(HARD.judgeH(g, p, far)); assert.strictEqual(L.chance(st, p), want, `turn ${st.turns}`); n++; if (Math.abs(sig(HARD.judgeH(g, p)) - want) > 1e-6) other++; }
    st = E.apply(st, p, ask(QUICK, st, p, Math.floor(rng() * 1e9)));
  } } assert.ok(n > 30 && other > n / 2, `${n} positions, another number without it in ${other}`);
});
