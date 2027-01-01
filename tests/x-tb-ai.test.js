// The Traders & Barbarians computer. The first version is frozen in tests/tb-ai-old.js: Easy and Medium (and Hard, while no net
// is embedded) must still play exactly like it. The new Hard may use nothing hidden and must never be refused a move.
'use strict';
const test = require('node:test'), assert = require('node:assert');
const { E, CG, mulberry, tb, stir } = require('./x-tb-kit.cjs');
const OLD = require('./tb-ai-old.js'), NEW = require('../js/x/tb-ai.js');
let who = NEW; E.X.ai('tb', { choose: (...a) => who.choose(...a) });
const ask = (V, st, p, seed) => { who = V; return CG.game.bot({ state: st }, p, mulberry(seed)); };
const table = (levels, seed, o) => E.newGame(levels.map((level, i) => ({ name: 'P' + i, kind: 'cpu', level })), { vp: tb.goal(o), x: { tb: o } }, seed);
const SCEN = ['none', 'fish', 'rivers', 'caravans', 'attack', 'traders'], ALL = { harbour: true, events: true, friendly: true };
const LIVE = NEW.H && NEW.hasNet(); // a net is embedded
const someNet = () => { const r = mulberry(5), h = [16], w = []; let a = NEW.NF; for (const b of h.concat(1)) { for (let i = 0; i < b * (a + 1); i++) w.push(Math.round((r() - 0.5) * 400)); a = b; } NEW.setNet({ nf: NEW.NF, h, w }); };
const stirred = (st, p) => { const x = stir(st, p); if (st.phase === 'trade' && st.offer.stage !== 'ask') x.players.forEach((P, q) => { P.res = st.players[q].res.slice(); }); return x; }; // a "yes" in public means the cards are there: other cards would make an impossible table
const next = st => { const L = E.actors(st); return L[st.turns % L.length]; };

test('Easy and Medium play exactly as before, move for move, in every scenario', () => {
  let moves = 0; const mix = [['easy', 'medium', 'easy', 'medium'], ['easy', 'medium', 'medium'], ['medium', 'easy'], ['medium', 'easy', 'medium', 'easy', 'medium', 'easy'], ['medium', 'medium', 'medium', 'medium']];
  SCEN.forEach((scenario, i) => mix.forEach((m, j) => {
    const levels = !LIVE && j === 4 ? ['hard', 'medium', 'hard', 'easy'] : m; // without a net Hard is the first version too
    const o = Object.assign({ scenario }, (i + j) % 2 || scenario === 'none' ? ALL : {}, levels.length === 2 ? { two: true } : {}), seed = 31 * i + j + 1; let st = table(levels, seed, o), k = 0;
    while (st.phase !== 'over') { const L = E.actors(st), p = L[k++ % L.length], a = ask(OLD, st, p, seed * 1e5 + k), b = ask(NEW, st, p, seed * 1e5 + k); assert.deepStrictEqual(b, a, `move ${k} in ${JSON.stringify(o)}`); st = E.apply(st, p, a); }
    moves += k;
  }));
  console.log(moves, 'moves compared'); assert.ok(moves > 10000);
});

test('Hard: whole games with any net, no refused moves, nothing hidden used, quick, and its points are the real ones', () => {
  if (!LIVE) someNet(); const r0 = CG.refused.n; let asked = 0;
  try {
    for (const [i, scenario] of SCEN.entries()) for (const n of [2, 4, 6]) {
      const o = Object.assign({ scenario }, (i + n / 2) % 2 || scenario === 'none' ? ALL : {}, n === 2 ? { two: true } : {}); let st = table(Array(n).fill('hard'), 900 + 10 * i + n, o), k = 0, all = 0, slow = 0;
      while (st.phase !== 'over' && st.turns < (LIVE ? 999 : 80)) { // a net of random numbers would need hundreds of turns
        const p = next(st), t = process.hrtime.bigint(), a = ask(NEW, st, p, k), ms = Number(process.hrtime.bigint() - t) / 1e6; k++; all += ms; if (ms > slow) slow = ms;
        if (k % 3 === 0) { asked++; assert.deepStrictEqual(ask(NEW, stirred(st, p), p, k - 1), a, `seat ${p} uses something hidden in ${st.phase} of ${JSON.stringify(o)}`); }
        if (k % 20 === 0) for (let q = 0; q < n; q++) { NEW.feats(st, q, 1); st.players.forEach((P, c) => { if (P.kind !== 'none') assert.strictEqual(NEW.points()[c], E.publicVP(st, c), 'points of ' + c + ' in ' + scenario); }); }
        st = E.apply(st, p, a);
      }
      assert.strictEqual(CG.refused.n, r0, JSON.stringify(CG.refused.last)); assert.ok(all / k < 100 && slow < 1500, `${scenario} ${n}: ${all / k} ms a move, slowest ${slow}`);
    }
  } finally { if (!LIVE) NEW.tune({ net: null }); }
  console.log(asked, 'answers compared with everything hidden changed');
});
