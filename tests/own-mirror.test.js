// Four tables that are the same to a player (tools/own/mirror.js): wood and brick change places, numbers n become 14 - n. The table itself is changed
// in the engine's state and written down again: that must be the changed input. And the judge's points a game (tools/own/judge.js).
// FAULT=swap (one field forgotten), FAULT=freq (kinds not weighed) must fail.
'use strict';
const test = require('node:test'), assert = require('node:assert');
const E = require('../js/engine.js'), N = require('../js/own/own-encode.js'), P = require('../js/own/own-player.js'), T = require('../tools/own/teacher.js'), M = require('../tools/own/mirror.js'), J = require('../tools/own/judge.js'), { mulberry } = require('./arena.js');
const FAULT = process.env.FAULT || '', copy = o => (o === undefined ? undefined : JSON.parse(JSON.stringify(o)));
const quick = () => ({ run: (x, g, n) => { let h = 7; for (let i = 0; i < x.length; i++) h = Math.imul(h ^ x[i], 16777619) + i | 0; const r = mulberry(h), A = N.idsOf({ n }), l = Float32Array.from({ length: A.count }, () => r() * 2); for (let a = 0; a < A.road; a++) l[a] += 3; l[A.buy] += 1; for (let a = A.give; a < A.open; a++) l[a] -= 1; return { logits: l, value: r() }; } });

function table(o, k) { // the same change made by hand: { vw, sit, notes }
  const five = a => (k & 1 && Array.isArray(a) ? M.SWAP.map(r => a[r]) : a), num = n => (k & 2 && n ? 14 - n : n), offer = f => { if (f) { f.give = five(f.give); f.get = five(f.get); } }, t = copy({ vw: o.vw, sit: o.sit || {}, notes: { ...o.notes, sig: {} } }), { vw, sit, notes } = t;
  if (k & 1) { vw.hexRes = vw.hexRes.map(r => (r < 0 ? r : M.SWAP[r])); for (const p of vw.ports) p.type = { wood: 'brick', brick: 'wood' }[p.type] || p.type; } vw.hexNum = vw.hexNum.map(num); if (vw.dice && k & 2) vw.dice = vw.dice.map(d => 7 - d);
  vw.bank = five(vw.bank); for (const Q of vw.players) Q.res = five(Q.res); offer(vw.offer); offer(sit.offer); if (sit.discard) { sit.discard.res = five(sit.discard.res); sit.discard.back = five(sit.discard.back); } if (sit.draft) { sit.draft.give = five(sit.draft.give); sit.draft.want = five(sit.draft.want); }
  notes.est = notes.est.map(five); notes.want = notes.want.map(five); notes.draft.give = five(notes.draft.give); notes.draft.want = five(notes.draft.want); return t;
}
test('wood and brick swapped, numbers mirrored: the changed table gives the changed input and the changed moves', () => {
  const base = P.make(P.brain(quick()), { quick: true }), seen = {}; let asked = 0, moved = [0, 0, 0, 0], near = 0;
  for (let g = 0; g < 4; g++) {
    let st = E.newGame([0, 1, 2, 3].map(i => ({ name: 'P' + i, kind: 'cpu', level: 'expert' })), {}, 700 + g); const ctx = [0, 1, 2, 3].map(() => ({ memory: new Map() }));
    for (let i = 0; st.phase !== 'over' && i < 500; i++) {
      const p = T.actor(st); st = E.apply(st, p, base.choose(st, p, null, { memory: ctx[p].memory, trace: t => {
        const x = N.encode(t.vw, t.me, t.sit, { ...t.notes, sig: {} }); asked++; seen[t.vw.phase] = 1;
        for (let k = 0; k < 4; k++) {
          const c = table(t, k), y = N.encode(c.vw, t.me, c.sit, c.notes), z = M.mirror(x, k); if (FAULT === 'swap' && k & 1) z[0] = x[0];
          for (let j = 0; j < y.length; j++) if (y[j] !== z[j]) { const f = j - N.SCHEMA.table.length, name = f >= 0 && f < 4 * N.SCHEMA.seat.length ? N.SCHEMA.seat[f % N.SCHEMA.seat.length][0] : ''; assert.ok(name === 'est' && Math.abs(y[j] - z[j]) === 1, `version ${k}, byte ${j} ${name}: ${y[j]} ${z[j]}`); near++; } // others' cards are rounded: sums in another order
          if (k && y.some((v, j) => v !== x[j])) moved[k]++;
          const A = M.of(k, 4).move; assert.deepStrictEqual(N.moves(c.vw, t.me, c.sit, c.notes).sort((a, b) => a - b), N.moves(t.vw, t.me, t.sit, t.notes).map(a => A[a]).sort((a, b) => a - b), 'moves, version ' + k + ' ' + t.vw.phase);
          assert.deepStrictEqual([...M.mirror(M.mirror(x, k), k)], [...x], 'twice is nothing');
        }
      } })); for (let q = 0; q < 4; q++) base.observe(st, q, ctx[q]);
    }
  }
  assert.ok(asked > 500 && moved.slice(1).every(m => m > asked * 0.9) && near < asked, [asked, moved, near].join()); for (const k of ['setup', 'main', 'discard', 'robber', 'trade']) assert.ok(seen[k], 'never asked: ' + k);
});
test('four answers averaged: a net that only knows one version of the table gets the same answer on all four', () => {
  const net = quick(), st = E.newGame([0, 1, 2, 3].map(i => ({ name: 'P' + i, kind: 'cpu', level: 'expert' })), {}, 9), x = N.encode(st, T.actor(st), {}, N.freshNotes(4)), ok = [0, 1, 208, 214, 215, 216, 219], a = M.views(net, x, ok); for (let k = 1; k < 4; k++) { const m = M.of(k, 4).move, b = M.views(net, M.mirror(x, k), ok.map(y => m[y])); a.forEach((y, i) => assert.ok(Math.abs(y - b[i]) < 1e-6)); }
});
test('points a game weigh every kind by how often it comes, and look-ahead scored on other worlds than it chose with is not flattered', () => {
  const r = { boards: [1, 1, 2, 2, 3, 3], kind: ['town1', 'end', 'town1', 'end', 'end', 'end'], freq: { town1: 1, end: 5 } }, v = [2, 0.5, 4, 0.5, 0.5, 0.5]; const g = J.perGame(FAULT === 'freq' ? { ...r, freq: { town1: 1, end: 1 } } : r, v); assert.ok(Math.abs(g[0] - 5.5) < 1e-9); assert.ok(Math.abs(g[2] - g[0] - 1.96 * Math.sqrt(0.5)) < 1e-9, String(g)); assert.ok(Math.abs(J.perGame(r, v, k => k === 'end')[0] - 2.5) < 1e-9);
  const rng = mulberry(5), D = require('../js/own/own-deep.js'), L = require('../tools/own/label.js'); let own = 0, fair = 0; const n = 4000, p = [0.4, 0.3, 0.2, 0.1]; for (let i = 0; i < n; i++) { const { best, q } = D.rank(p, { ...L.PLAN }, () => 0.25 + (rng() - 0.5) * 0.4), l = { p }; own += J.points(l, q, best) / n; fair += J.fair(l, q) / n; }
  assert.ok(own > 1 && Math.abs(fair) < 0.12, 'noise only: ' + own + ' ' + fair);
});
