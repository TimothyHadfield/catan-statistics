// Search on top of Good Settler (js/gs/gs-search.js, docs/gs-web-plan.md step 3a), without its weights: the net here is a fixed
// made-up function of what it is shown, so equal inputs give equal answers and hidden cards matter once they are dealt.
'use strict';
const test = require('node:test'), assert = require('node:assert');
const E = require('../js/engine.js'), X = require('../js/expert.js'), B = require('../js/gs/gs-board.js');
const Player = require('../js/gs/gs-player.js'), Search = require('../js/gs/gs-search.js'), { actor } = require('../tools/gs-web/value.js'), { mulberry } = require('./arena.js');

function toy(value) {
  const rng = mulberry(77), W = Array.from({ length: 1147 }, () => rng() - 0.5), L = Array.from({ length: 286 }, () => Array.from({ length: 24 }, () => rng() - 0.5));
  const net = { MEMORY: 256, bits: 0, calls: 0, run(x, h) {
    net.calls++; const f = new Float64Array(24); let v = 0; for (let i = 0; i < 1147; i++) if (x[i]) { v += W[i] * x[i]; f[i % 24] += x[i] * (1 + W[i]); }
    const logits = Float32Array.from(L, (l, a) => { let s = h[a % 256] * 0.1; for (let i = 0; i < 24; i++) s += l[i] * Math.sin(3 * f[i]); return (a >= 268 && a < 278 ? s - 1.5 : s); });
    return { logits, value: value ? value(x) : Math.tanh(Math.sin(9 * v)), h: Float32Array.from(h, (y, i) => Math.tanh(0.5 * y + f[i % 24] * 0.1)) };
  } };
  return net;
}
const newGame = seed => { const st = E.newGame([0, 1, 2, 3].map(i => ({ name: 'P' + i, kind: 'cpu', level: 'hard' })), {}, seed); st.ports = st.ports.map((p, i) => ({ e: B.homePorts[i], type: p.type })); return st; };
const clone = x => JSON.parse(JSON.stringify(x)), mapCopy = m => new Map(clone([...m]));

// plays whole games; see(st, p, memory before the move, move, looks) after every choice
function games(ai, n, see, from) {
  for (let g = 0; g < n; g++) {
    let st = newGame((from || 60) + g); const memory = new Map();
    for (let i = 0; st.phase !== 'over' && i < 260; i++) {
      const p = actor(st), before = mapCopy(memory), was = JSON.stringify(st), looks = [], a = ai.choose(st, p, mulberry(i), { memory, look: l => looks.push(l) });
      assert.strictEqual(JSON.stringify(st), was, 'choosing changes nothing on the table');
      if (see(st, p, before, a, looks, memory, i) === false) return;
      st = E.apply(st, p, a); for (let q = 0; q < 4; q++) ai.observe(st, q, { memory });
    }
  }
}

function swap(st, p, rng) { // other hands and unseen dev cards dealt again, counts and bank kept
  const k = clone(st), o = [0, 1, 2, 3].filter(q => q !== p), pool = o.flatMap(q => k.players[q].res.flatMap((c, r) => Array(c).fill(r))), dev = o.flatMap(q => k.players[q].dev).concat(k.deck);
  const mix = l => { for (let j = l.length - 1; j > 0; j--) { const z = Math.floor(rng() * (j + 1)); [l[j], l[z]] = [l[z], l[j]]; } }; mix(pool); mix(dev);
  for (const q of o) { const Q = k.players[q], s = E.sum(Q.res), d = Q.dev.length; Q.res = [0, 0, 0, 0, 0]; pool.splice(0, s).forEach(r => { Q.res[r]++; }); Q.dev = dev.splice(0, d); Q.vpCards = Q.dev.filter(c => c === 'V').length; } k.deck = dev;
  k.seed = (k.seed ^ 0x5bd1e995) >>> 0; return k;
}
function leaks(o) { // searched decisions, and how many come out differently when the real hidden cards (and coming dice) are others
  const ai = Search.make(toy(), o), rng = mulberry(8); let n = 0, off = 0;
  const run = (st, p, m, i) => { const l = [], a = ai.choose(st, p, mulberry(i), { memory: m, look: x => l.push(x.C) }); return JSON.stringify([a, l]); };
  games(ai, 3, (st, p, before, a, looks, memory, i) => { if (!looks.length || i % 2) return; n++; if (run(st, p, mapCopy(before), i) !== run(swap(st, p, rng), p, mapCopy(before), i)) off++; });
  return { n, off };
}

for (const o of [{ calls: 40, far: true }, { calls: 10, far: false }]) {
  const name = `${o.calls} calls, ${o.far ? 'far' : 'near'}`;
  test(name + ': the real hidden cards make no difference, and a leak is caught', () => {
    const a = leaks(o); assert.ok(a.n > 60, a.n + ' decisions'); assert.strictEqual(a.off, 0);
    const T = X._t, real = T.sampleWorld, choose = Search.make; let now = null;
    // planted leak: the worlds are dealt with the real hands and deck
    Search.make = (net, opt) => { const s = choose(net, opt), c = s.choose; s.choose = (st, ...r) => { now = st; return c(st, ...r); }; return s; };
    T.sampleWorld = (...r) => { const s = real(...r); now.players.forEach((Q, q) => { s.players[q].res = Q.res.slice(); s.players[q].dev = Q.dev.slice(); }); s.deck = now.deck.slice(); return s; };
    try { const b = leaks(o); assert.ok(b.off > 3, 'the planted leak must show: ' + b.off + ' of ' + b.n); } finally { T.sampleWorld = real; Search.make = choose; }
  });

  test(name + ': judging leaves the real memory alone, calls stay within the budget, moves are legal', () => {
    const net = toy(), ai = Search.make(net, o), plain = Player.make(net); let n = 0, changed = 0;
    games(ai, 3, (st, p, before, a, looks, memory, i) => {
      if (looks.length) { n++; if (looks.some(l => l.best !== l.C[0].a)) changed++; }
      if (i % 4) return;
      // the plain player with the same answers ends with the same notes
      const m = mapCopy(before), want = []; let k = 0;
      const c0 = net.calls; ai.choose(st, p, mulberry(1), { memory: mapCopy(before), trace: t => { want.push(t.pick); } }); assert.ok(net.calls - c0 <= Math.max(o.calls, want.length), `${net.calls - c0} calls`);
      const m2 = mapCopy(before), got = ai.choose(st, p, mulberry(1), { memory: m2 }); const b = plain.choose(st, p, null, { memory: m, trace: () => want[k++] });
      assert.deepStrictEqual(b, got); assert.deepStrictEqual(clone([...m].filter(x => x[0].startsWith('gs:'))), clone([...m2].filter(x => x[0].startsWith('gs:'))));
    });
    assert.ok(n > 100 && changed > 10, `${n} searched, ${changed} changed`); assert.ok(ai.stats.most <= o.calls, 'most calls ' + ai.stats.most);
  });
}

test('every candidate gets the same dice', () => {
  const ai = Search.make(toy(x => { for (let d = 2; d < 13; d++) if (x[1018 + d] > 0.5) return Math.sin(d * 5) * 0.9; return 0; }), { calls: 40, far: true }); let n = 0, spread = 0;
  games(ai, 2, (st, p, before, a, looks) => { for (const l of looks) if (l.phase === 'main') { n++; const q = l.C.map(c => c.q / l.n); assert.ok(Math.max(...q) - Math.min(...q) < 1e-9, JSON.stringify(q)); if (Math.abs(q[0] - 0.5) > 0.02) spread++; } }, 90);
  assert.ok(n > 40 && spread > 20, `${n} questions, ${spread}`);
});

test('near-certain and forced moves are not searched', () => {
  const net = toy(), run = net.run; net.run = (x, h) => { const r = run(x, h); for (let i = 0; i < 286; i++) r.logits[i] *= 40; return r; };
  const ai = Search.make(net, { calls: 40, far: true, sure: 0.6 }); games(ai, 1, (st, p, before, a, looks) => { for (const l of looks) assert.ok(l.C[0].p < 0.6 && l.C.length > 1); });
  const s = ai.stats; assert.ok(s.searched < s.questions * 0.2, `${s.searched} of ${s.questions}`);
});
