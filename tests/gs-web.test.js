// Good Settler in the browser (docs/gs-web-plan.md): everything that can be checked without its weights. The net here has the
// real sizes and random numbers; that its answers equal the original's is checked on the runner (tools/gs-web/).
'use strict';
const test = require('node:test'), assert = require('node:assert');
const E = require('../js/engine.js'), AD = require('../js/adapter.js'), Hard = require('./hard-2026-12.js'), M = require('../tools/match/map.js');
const B = require('../js/gs/gs-board.js'), N = require('../js/gs/gs-encode.js'), Net = require('../js/gs/gs-net.js'), Player = require('../js/gs/gs-player.js');
const { mulberry } = require('./arena.js'), { fakeFile } = require('../tools/gs-web/fake.js');

const near = (a, b, tol) => { let m = 0; for (let i = 0; i < a.length; i++) m = Math.max(m, Math.abs(a[i] - b[i])); assert.ok(m <= tol, 'largest difference ' + m); };
const newGame = seed => { const st = E.newGame([0, 1, 2, 3].map(i => ({ name: 'P' + i, kind: 'cpu', level: 'hard' })), {}, seed); st.ports = st.ports.map((p, i) => ({ e: B.homePorts[i], type: p.type })); return st; };

test('board numbering is the match bridge\'s', () => {
  for (const [a, b] of [[B.v, M.v], [B.h, M.h], [B.e, M.e], [B.vT, M.vT], [B.eT, M.eT], [B.homePorts, M.ports], [B.EDGE_NODES, M.edges], [B.HOME_PORTS, M.PORT_NODES]]) assert.deepStrictEqual(a, b);
  B.HEX_NODES.forEach((l, h) => assert.deepStrictEqual(l.map(n => B.v[n]).sort((a, b) => a - b), E.G.hexVerts[B.h[h]].slice().sort((a, b) => a - b)));
});

test('gelu table', () => {
  assert.ok(Math.abs(Net.gelu(1) - 0.8413447460685429) < 1e-7); assert.ok(Math.abs(Net.gelu(-2.3) + 0.0246655) < 1e-6); assert.ok(Math.abs(Net.gelu(0.0039) - 0.0039 * 0.501555868) < 1e-7);
  assert.strictEqual(Net.gelu(9), 9); assert.ok(Math.abs(Net.gelu(-9)) < 1e-12); assert.ok(Math.abs(Net.gelu(3.5) - 3.4991857) < 1e-6);
});

test('plain JS, WebAssembly and the 8-bit file agree', () => {
  const f = fakeFile(32, 5), js = Net.load(f, { simd: false }), wa = Net.load(f), rng = mulberry(3), x = Float32Array.from({ length: 1147 }, () => rng()), h = Float32Array.from({ length: 256 }, () => rng() - 0.5);
  assert.strictEqual(js.simd, false); assert.strictEqual(wa.simd, true);
  const a = js.run(x, h, B.HOME_PORTS), b = wa.run(x, h, B.HOME_PORTS); near(a.logits, b.logits, 2e-4); near(a.h, b.h, 1e-5); assert.ok(Math.max(...a.logits) - Math.min(...a.logits) > 0.1);
  const q = Net.load(fakeFile(8, 5)).run(x, h, B.HOME_PORTS); near(a.logits, q.logits, 0.05); assert.notDeepStrictEqual(Array.from(q.logits), Array.from(b.logits));
  const c = wa.run(x, new Float32Array(256), B.HOME_PORTS); assert.ok(c.logits.some((v, i) => Math.abs(v - b.logits[i]) > 1e-3), 'memory must matter');
  assert.deepStrictEqual(Array.from(wa.run(x, h, B.HOME_PORTS).logits), Array.from(b.logits), 'a run leaves nothing behind');
});

// a net that answers at random but quickly: whole games touch every kind of question
const quick = seed => { const rng = mulberry(seed); return { MEMORY: 256, bits: 0, run: (x, h) => ({ logits: Float32Array.from({ length: 286 }, () => rng()), value: 0, h: Float32Array.from(h, v => v + 1) }) }; };

test('whole games: only legal moves, every question type comes up, notes survive as plain data', () => {
  const seen = new Set();
  for (let g = 0; g < 6; g++) {
    let st = newGame(50 + g), ctx = [0, 1, 2, 3].map(() => ({ memory: new Map(), trace: t => { assert.strictEqual(t.x.length, 1147); assert.ok(t.x.every(Number.isFinite)); for (const a of t.legal) seen.add(a); assert.ok(t.legal.length > 0); } }));
    const ai = Player.make(quick(g)), rng = mulberry(g); let asked = 0;
    for (let i = 0; st.phase !== 'over' && i < 6000; i++) {
      const p = E.actors(st)[0], gs = p !== 3 || g < 3, a = gs ? ai.choose(st, p, rng, ctx[p]) : Hard.choose(st, p, rng); if (a.t === 'answer') asked++;
      st = E.apply(st, p, a); // throws on anything illegal
      for (let q = 0; q < 4; q++) ai.observe(st, q, ctx[q]);
      if (i % 50 === 0) ctx = ctx.map(c => ({ trace: c.trace, memory: new Map(JSON.parse(JSON.stringify([...c.memory]))) }));
    }
    assert.ok(asked > 5);
  }
  for (const [k, n] of [['settle', 54], ['city', 54], ['road', 72], ['roll', 1], ['end', 1], ['discard', 5], ['robber', 19], ['steal', 3], ['buy', 1], ['knight', 1], ['roads', 1], ['yop', 25], ['mono', 5], ['give', 5], ['want', 5], ['open', 1], ['yes', 1], ['no', 1], ['deal', 4], ['cancel', 1]]) {
    let c = 0; for (let i = 0; i < n; i++) if (seen.has(N.A[k] + i)) c++; assert.ok(c >= Math.min(n, Math.ceil(n * (k === 'city' ? 0.3 : 0.6))), `${k}: ${c} of ${n} seen`);
  }
});

test('the input holds nothing the seat can\'t know', () => {
  let st = newGame(9), n = 0; const rng = mulberry(4);
  for (let i = 0; st.phase !== 'over' && i < 900; i++) {
    const p = E.actors(st)[0];
    if (st.phase === 'main' || st.phase === 'robber') {
      // swap the hidden cards about: other hands among themselves and with the bank's kinds, dev cards with the deck
      const k = JSON.parse(JSON.stringify(st)), o = [0, 1, 2, 3].filter(q => q !== p), pool = o.flatMap(q => k.players[q].res.flatMap((c, r) => Array(c).fill(r))), dev = o.flatMap(q => k.players[q].dev).concat(k.deck);
      const mix = l => { for (let j = l.length - 1; j > 0; j--) { const z = Math.floor(rng() * (j + 1)); [l[j], l[z]] = [l[z], l[j]]; } }; mix(pool); mix(dev);
      for (const q of o) { const Q = k.players[q], s = E.sum(Q.res), d = Q.dev.length; Q.res = [0, 0, 0, 0, 0]; pool.splice(0, s).forEach(r => { Q.res[r]++; }); Q.dev = dev.splice(0, d); Q.vpCards = Q.dev.filter(c => c === 'V').length; Q.fresh = []; } k.deck = dev;
      if (JSON.stringify(k.players) !== JSON.stringify(st.players)) n++;
      const see = s => { const vw = AD.seatView(s, p); return [Array.from(N.input(vw, p, {})), N.moves(vw, p, { draft: { give: [0, 0, 0, 0, 0], want: [0, 0, 0, 0, 0], n: 0 } })]; };
      assert.deepStrictEqual(see(k), see(st));
    }
    st = E.apply(st, p, Hard.choose(st, p, rng));
  }
  assert.ok(n > 100);
});
