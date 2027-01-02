// The look-ahead TEST with its tables shared out over workers (tools/x/tb-look-crew.cjs) gives the one-core version's moves and numbers.
// FULL=1: with form B's own 16 worlds (minutes); without it with 4, so that several hundred decisions take about a minute.
'use strict';
const test = require('node:test'), assert = require('node:assert');
const { E, mulberry } = require('./x-tb-kit.cjs'), { make } = require('../tools/x/tb-look.cjs'), { crew } = require('../tools/x/tb-look-crew.cjs'), K = require('../tools/x/kits.cjs'), KIT = K.kits.tb;
const FORM = { mover: 'light', worlds: process.env.FULL ? 16 : 4, top: 4, rounds: 1 }, QUICK = make({ mover: 'old' }).mover; QUICK.tune({ net: null });

// Hard's first version leads the games; at every step-th moment both think about it
async function compare(C, one, looks, step, seed, most) {
  const R = { n: 0, off: 0, kinds: {} };
  for (const scen of K.TB) for (const n of [4, 2]) {
    const G = KIT.game({ g: seed, n, seed, scen }), rng = mulberry(seed + n); let st = E.newGame(Array.from({ length: n }, (_, k) => ({ name: 'P' + k, kind: 'cpu', level: 'hard' })), Object.assign({ first: G.first }, G.rules), seed * 977 + n), k = 0; st.stats = null;
    while (st.phase !== 'over') {
      const p = E.actors(st)[0];
      if ((['main', 'build', 'robber'].includes(st.phase) || (st.phase === 'setup' && st.sub === 'settle')) && k++ % step === 0) {
        looks.one = looks.two = null; const r1 = mulberry(k), r2 = mulberry(k), a = one.choose(() => KIT.next(st, p, r1), st, p, r1), b = await C.choose(() => KIT.next(st, p, r2), st, p, r2);
        R.n++; R.kinds[st.phase] = (R.kinds[st.phase] || 0) + 1; if (JSON.stringify([a, looks.one]) !== JSON.stringify([b, looks.two])) { R.off++; R.first = R.first || `${scen} ${n} ${st.phase} turn ${st.turns}: ${JSON.stringify(a)} / ${JSON.stringify(b)}`; } if (most && R.n >= most) return R;
      }
      st = E.apply(st, p, QUICK.choose(() => KIT.next(st, p, rng), st, p, rng));
    }
  }
  return R;
}
const pack = (looks, at) => ({ onLook: x => { looks[at] = [x.kind, x.C.map(c => c.key), x.q, x.b]; } });

test('shared out over 4 workers: the same moves and the same numbers as on one core; answers in the wrong order are noticed', async () => {
  const looks = {}, one = make({ ...FORM, ...pack(looks, 'one') }), C = await crew(4, FORM); C.ai.options.onLook = pack(looks, 'two').onLook;
  try { const R = await compare(C, one, looks, 5, 71); console.log(JSON.stringify(R), 'looks', one.stats.looks); assert.strictEqual(R.off, 0, R.off + ' of ' + R.n + ' differ, first ' + R.first); assert.ok(R.n >= 300 && one.stats.looks >= 250, `${R.n} decisions, ${one.stats.looks} looks`); assert.ok(C.ai.stats.looks === one.stats.looks && C.ai.stats.changed === one.stats.changed && C.ai.stats.playouts === one.stats.playouts); } finally { await C.close(); }
  const bad = await crew(4, FORM, 'order'); bad.ai.options.onLook = pack(looks, 'two').onLook;
  try { const R = await compare(bad, make({ ...FORM, ...pack(looks, 'one') }), looks, 5, 71, 30); assert.ok(R.off > 10, 'the planted fault was not noticed: ' + R.off + ' of ' + R.n); } finally { await bad.close(); }
});
