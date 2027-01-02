// The look-ahead TEST for Explorers with its tables shared out over workers (tools/x/tb-look-crew.cjs, x: 'ep') gives the one-core version's moves and numbers.
'use strict';
const test = require('node:test'), assert = require('node:assert');
const { E, mulberry, make, K, start, nextOf, looksAt, QUICK } = require('./x-ep-look-kit.cjs'), { crew } = require('../tools/x/tb-look-crew.cjs'), FORM = { x: 'ep', mover: 'light+old', worlds: 4, top: 4, rounds: 1 };
const pack = (looks, at) => x => { looks[at] = [x.kind, x.C.map(c => c.key), x.q, x.b]; };
async function compare(fault, step, most) {
  const looks = {}, one = make({ ...FORM, onLook: pack(looks, 'one') }), C = await crew(4, FORM, fault), R = { n: 0, off: 0, kinds: {} }; C.ai.options.onLook = pack(looks, 'two'); for (const a of [one, C.ai]) a.hard.tune({ MS: 1e12 }); // never by the clock
  try {
    for (const scen of K.SCEN) for (const n of [4, 2]) {
      const rng = mulberry(71 + n); let st = start(scen, n, 71), k = 0;
      while (st.phase !== 'over' && R.n < most) {
        const p = E.actors(st)[0];
        if (looksAt(st) && k++ % step === 0) {
          looks.one = looks.two = null; const r1 = mulberry(k), r2 = mulberry(k), a = one.choose(nextOf(st, p, r1), st, p, r1), b = await C.choose(nextOf(st, p, r2), st, p, r2);
          R.n++; R.kinds[st.phase] = (R.kinds[st.phase] || 0) + 1; if (JSON.stringify([a, looks.one]) !== JSON.stringify([b, looks.two])) { R.off++; R.first = R.first || `${scen} ${n} ${st.phase} turn ${st.turns}: ${JSON.stringify(a)} / ${JSON.stringify(b)}`; }
        }
        st = E.apply(st, p, QUICK.choose(nextOf(st, p, rng), st, p, rng));
      }
    }
    return Object.assign(R, { one: one.stats, two: C.ai.stats });
  } finally { await C.close(); }
}
test('shared out over 4 workers: the same moves and the same numbers as on one core; answers in the wrong order are noticed', async () => {
  const R = await compare(null, 9, 1e9); console.log(R.n, 'decisions', JSON.stringify(R.kinds), 'looks', R.one.looks); assert.strictEqual(R.off, 0, R.off + ' of ' + R.n + ' differ, first ' + R.first); assert.ok(R.n >= 150 && R.one.looks >= 100, `${R.n} decisions, ${R.one.looks} looks`); for (const k of ['looks', 'changed', 'playouts', 'broken']) assert.strictEqual(R.two[k], R.one[k], k);
  const bad = await compare('order', 9, 30); assert.ok(bad.off > 8, 'the planted fault was not noticed: ' + bad.off + ' of ' + bad.n);
});
