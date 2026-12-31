// The look-ahead with its tables shared out over several players must give the reference's moves and scores (js/own/own-deep.js), whatever
// order the results come back in; with a time limit it must give a legal move in time. FAULT=<name> plants a fault the test must catch.
'use strict';
const test = require('node:test'), assert = require('node:assert');
const K = require('../tools/look/kit.js'), L = require('../js/own/own-look.js'), N = require('../js/own/own-encode.js'), FAULT = process.env.FAULT || '';
const quick = () => ({ run: (x, g, n) => { let h = 7; for (let i = 0; i < x.length; i++) h = Math.imul(h ^ x[i], 16777619) + i | 0; const r = K.mulberry(h), A = N.idsOf({ n }), l = Float32Array.from({ length: A.count }, () => r() * 2); for (let a = 0; a < A.road; a++) l[a] += 3; l[A.buy] += 1; for (let a = A.give; a < A.open; a++) l[a] -= 1; return { logits: l, value: r() }; } });
// a stand-in for look-worker.js: answers after a random wait, so results overtake each other
function worker(rng, wait) {
  const ai = K.D.make(quick(), {}), w = { postMessage(d) { const m = JSON.parse(JSON.stringify(d)); setTimeout(() => { const c = ai.counter.calls, r = ai.playout(m.g.w, { me: m.S.me, notes: m.S.notes, vw: { phase: m.S.setup ? 'setup' : 'main' } }, m.g.forced, [m.g.rounds], false); w.onmessage({ job: m.job, at: FAULT === 'order' ? m.at ^ 1 : m.at, v: r.v[0], calls: ai.counter.calls - c }); }, wait ? wait() : rng() * 3); } }; return w;
}
const plan = { top: 4, min: 0, sure: 1.1, worlds: 8, rounds: 1, c: 0.01, z: 0, halve: true }, SET = { plans: { all: plan }, limits: K.LIMITS, everyone: K.LIMITS, looks: 4 };
const crew = (n, wait) => { const rng = K.mulberry(n); return L.pool(Array.from({ length: n }, () => worker(rng, wait))); };

test('shared out over 3 workers: the same moves, scores, notes and tables as the reference', async () => {
  const ref = K.D.make(quick(), SET), ai = L.make(quick(), crew(3), SET), plain = K.P.make(K.P.brain(quick()), { quick: true, limits: K.LIMITS }), kinds = {}; let looks = 0, st = K.newGame(5); const ctx = [0, 1, 2, 3].map(() => ({ memory: new Map() })), rng = K.mulberry(2);
  for (let i = 0; st.phase !== 'over' && i < 300; i++) {
    const p = K.D.actor(st); let a;
    if (st.phase === 'setup' || rng() < 0.2) {
      const m = () => new Map([...ctx[p].memory].map(([k, v]) => [k, JSON.parse(JSON.stringify(v))])), one = [], two = [], A = m(), B = m(), pack = l => x => { l.push([x.kind, x.C, x.q, x.best, x.W, x.calls]); kinds[x.kind] = 1; };
      a = ref.choose(st, p, K.mulberry(i), { memory: A, look: pack(one) }); const b = await ai.choose(st, p, K.mulberry(i), { memory: B, look: pack(two) });
      assert.deepStrictEqual(b, a, 'move ' + i); assert.deepStrictEqual(two, one, 'looks of move ' + i); assert.deepStrictEqual([...B], [...A], 'notes after move ' + i); looks += one.length;
    }
    st = K.E.apply(st, p, plain.choose(st, p, null, ctx[p])); for (let q = 0; q < 4; q++) ref.observe(st, q, ctx[q]);
  }
  assert.ok(looks > 60 && ['town1', 'town2', 'build', 'end'].every(k => kinds[k]), looks + ' ' + Object.keys(kinds));
});

test('a time limit: the move comes in time, is legal, and is made from the worlds that are in', async () => {
  let late = 0, some = 0, st = K.newGame(6); const ai = L.make(quick(), crew(3, () => 25), { ...SET, plans: { all: { ...plan, worlds: 32 } } }), plain = K.P.make(K.P.brain(quick()), { quick: true, limits: K.LIMITS }), ctx = [0, 1, 2, 3].map(() => ({ memory: new Map() })), most = [];
  for (let i = 0; i < 40; i++) {
    const p = K.D.actor(st), t = performance.now(), until = t + (i % 2 ? 0 : 150); const m = new Map([...ctx[p].memory].map(([k, v]) => [k, JSON.parse(JSON.stringify(v))]));
    const a = await ai.choose(st, p, K.mulberry(i), { memory: m, until: () => (FAULT === 'nolimit' ? undefined : until), look: x => { const n = x.q[0].length; if (n < 32) late++; if (n) some++; if (i % 2) { assert.strictEqual(n, 0); assert.strictEqual(x.best, x.C[0].a, 'no worlds: the network\'s own answer'); } } }); most.push(performance.now() - until);
    K.E.apply(JSON.parse(JSON.stringify(st)), p, a); st = K.E.apply(st, p, plain.choose(st, p, null, ctx[p])); for (let q = 0; q < 4; q++) plain.observe(st, q, ctx[q]);
  }
  assert.ok(late > 10 && some > 5, late + ' ' + some); most.sort((a, b) => a - b); assert.ok(most[36] < 250, 'over the limit by ' + most[36]);
});
