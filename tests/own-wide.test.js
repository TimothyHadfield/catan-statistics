// One network for more kinds of table (docs/own-wide-plan.md): 3 players, 8 to 13 points, no trades, open trading. Random nets here; the
// real weights are on the runners. The fixture holds what the code before the input grew (own-net 152dc9c) answered:
//   node tests/own-wide.test.js --fixture <folder of that version>
'use strict';
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const { mulberry } = require('./arena.js'), FIX = path.join(__dirname, 'own-wide-fixture.json');
const HERE = path.join(__dirname, '..'), load = root => ({ E: require(path.join(root, 'js/engine.js')), N: require(path.join(root, 'js/own/own-encode.js')), Net: require(path.join(root, 'js/own/own-net.js')), Player: require(path.join(root, 'js/own/own-player.js')) });

// a weights file of a tiny net with drawn weights, for the given input fields
function file(schema, seed) {
  const d = 16, e = 16, ge = 16, w = 16, ff = 16, H = 2, rows = l => l.reduce((a, f) => a + f[1], 0), T = { t_table: [rows(schema.table), ge], t_seat: [rows(schema.seat), e], t_tile: [78, e], t_corner_tile: [250, e], t_corner: [250, e], t_tile_corner: [78, e], t_road_corner: [35, e], t_road: [35, d], t_rob: [1, e], t_rob_corner: [1, e], b_table: [ge], b_seat: [e], b_tile: [e], b_corner: [e], b_road: [d] };
  const lin = (k, o, i) => { T[k + '.weight'] = [o, i]; T[k + '.bias'] = [o]; }, norm = k => { T[k + '.weight'] = [d]; T[k + '.bias'] = [d]; };
  lin('in_table', d, ge); lin('in_seat', d, e); lin('in_tile', d, e); lin('in_corner', d, e); lin('road_a', d, d); lin('road_b', d, d); norm('layers.0.ln1'); lin('layers.0.qkv', 3 * d, d); lin('layers.0.proj', d, d); norm('layers.0.ln2'); lin('layers.0.ff1', ff, d); lin('layers.0.ff2', d, ff); T['layers.0.rel'] = [H, 24]; norm('out_norm'); lin('trunk1', w, 5 * d + ge); lin('trunk2', w, w); lin('misc', schema.misc, w); lin('query', 7 * d, w); lin('value', 1, w);
  const r = mulberry(seed), tensors = {}, blob = []; let at = 0; for (const k in T) { const n = T[k].reduce((a, b) => a * b, 1); tensors[k] = { shape: T[k], at }; blob.push(Buffer.from(Float32Array.from({ length: n }, () => (r() - 0.5) * 0.8).buffer)); at += 4 * n; }
  const h = Buffer.from(JSON.stringify({ cfg: { d, heads: H, layers: 1, e, ge, w, ff }, schema, tensors })), head = Buffer.alloc(8 + h.length + (-(8 + h.length) & 3)); head.write('OWN1'); head.writeUInt32LE(h.length, 4); h.copy(head, 8);
  const b = Buffer.concat([head, ...blob]); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length);
}
// whole games of the standard kind played by that net; every answer goes into the hash, every bit of it
function standard(C, buffer) {
  const out = {}; for (const simd of [true, false]) {
    const net = C.Net.load(buffer, { simd }), sum = crypto.createHash('sha256'), rng = mulberry(3); let asked = 0;
    const ai = C.Player.make(C.Player.brain(net));
    for (let g = 0; g < 2; g++) {
      let st = C.E.newGame([0, 1, 2, 3].map(i => ({ name: 'P' + i, kind: 'cpu', level: 'hard' })), {}, 500 + g); const ctx = [0, 1, 2, 3].map(() => ({ memory: new Map(), trace: t => { asked++; sum.update(Buffer.from(Float32Array.from(t.logits).buffer)); sum.update(String(t.value)); if (rng() < 0.3) return t.ok[Math.floor(rng() * t.ok.length)]; } }));
      for (let i = 0; st.phase !== 'over' && i < 500; i++) { const p = C.E.actors(st)[0]; st = C.E.apply(st, p, ai.choose(st, p, rng, ctx[p])); for (let q = 0; q < 4; q++) ai.observe(st, q, ctx[q]); }
    }
    out[simd ? 'simd' : 'js'] = asked + ' ' + sum.digest('hex');
  }
  return out;
}

if (process.argv[2] === '--fixture') {
  const C = load(path.resolve(process.argv[3])), schema = C.N.SCHEMA; fs.writeFileSync(FIX, JSON.stringify({ schema, answers: standard(C, file(schema, 11)) })); console.log('written');
} else {
  const C = load(HERE), { E, N, Net, Player } = C, F = JSON.parse(fs.readFileSync(FIX, 'utf8')), AD = require('../js/adapter.js'), T = require('../tools/own/teacher.js'), GN = require('../js/gs/gs-encode.js'), Data = require('../tools/own/data.js');
  const TABLES = [[3, {}], [3, { vp: 8 }], [4, { vp: 8 }], [4, { vp: 13 }], [4, { trade: 'none' }], [4, { trade: 'open' }], [3, { vp: 12, trade: 'open' }]];

  test('4 players to 10 points: an old net answers exactly as before, bit for bit', () => { assert.deepStrictEqual(standard(C, file(F.schema, 11)), F.answers); });

  test('an old net reads other tables as 4 players to 10 points until it learns better; raw leaves it alone', () => {
    const b = file(F.schema, 12), net = Net.load(b), raw = Net.load(b, { raw: true }), at = k => N.SCHEMA.table.findIndex(f => f[0] === k);
    const st = E.newGame([0, 1, 2, 3].map(i => ({ name: 'P' + i })), {}, 4), m = N.freshNotes(4), x = N.encode(AD.seatView(st, 0), 0, { draft: m.draft }, m), y = x.slice(); y[at('target')] = 13; y[at('goal')] = 13; y[at('trade')] = 0; y[at('need')] = 9; y[at('seats')] = 3;
    const run = (k, z) => Array.from(k.run(z, E.G, 4).logits); assert.deepStrictEqual(run(net, y), run(net, x)); assert.notDeepStrictEqual(run(raw, y), run(raw, x)); assert.deepStrictEqual(run(raw, x), run(net, x));
  });

  test('the input tells the table: players, points to win and still missing, trade rule', () => {
    for (const [n, rules] of TABLES) {
      const st = E.newGame(Array.from({ length: n }, (_, i) => ({ name: 'P' + i })), rules, 8), m = N.freshNotes(n); st.vOwner[0] = 1; st.vLevel[0] = 2; const x = N.encode(AD.seatView(st, 0), 0, { draft: m.draft }, m), get = k => x[N.SCHEMA.table.findIndex(f => f[0] === k)], nT = N.SCHEMA.table.length, nS = N.SCHEMA.seat.length, need = N.SCHEMA.seat.findIndex(f => f[0] === 'need');
      assert.deepStrictEqual([get('seats'), get('goal'), get('need'), N.TRADE[get('trade')], x[nT + nS + need], x[nT + 2 * nS + need]], [n, rules.vp || 10, rules.vp || 10, rules.trade || 'standard', (rules.vp || 10) - 2, rules.vp || 10]);
    }
  });

  test('a player that asks at random plays whole games at every kind of table and keeps to its trade rule', () => {
    const rng = mulberry(6), base = { ask: vw => ({ logits: Float32Array.from({ length: N.idsOf(vw).count }, (_, a) => rng() + (a >= N.idsOf(vw).give && a <= N.idsOf(vw).open ? 0.6 : 0)), value: 0 }) };
    for (const [n, rules] of TABLES) {
      const p = { ...Player.make(base), level: 'expert' }; let most = 0, near = 0, offers = 0, now = -1, k = 0;
      const st = T.table(Array(n).fill(p), 77, 'ours', null, (s, q, a) => { if (s.turns !== now) { now = s.turns; k = 0; } if (a.t === 'offer') { offers++; most = Math.max(most, ++k); if (s.players.some((_, o) => o !== q && E.publicVP(s, o) >= (rules.vp || 10) - 2)) near++; } }, rules);
      assert.strictEqual(st.phase, 'over'); assert.strictEqual(near, 0, 'no offers near the end'); assert.ok(st.turns >= 600 || E.vp(st, st.winner) >= (rules.vp || 10));
      if (rules.trade === 'none') assert.strictEqual(offers, 0); else if (rules.trade === 'open') assert.ok(most > 3, 'most ' + most); else assert.strictEqual(most, 2);
    }
  });

  test('Good Settler at other tables: its own list of moves on what it is shown is our list, and three players look like four with an empty seat', () => {
    const rng = mulberry(5), seen = {}; let shown = 0;
    const net = { MEMORY: 256, run: x => { assert.strictEqual(x.length, 1147); for (const v of x) assert.ok(Number.isFinite(v)); return { logits: Float32Array.from({ length: 286 }, () => rng()), value: 0, h: new Float32Array(256) }; } };
    for (const [n, rules] of TABLES) {
      const p = { ...Player.make(T.teacher(net, false, { show: 'shift', offers: rules.trade === 'open' ? 0 : 2 })), level: 'expert' };
      T.table(Array(n).fill(p), 91, 'ours', () => ({ trace: t => {
        const [v4, s4] = T.fourSeats(t.vw, t.me, t.sit), map = T.moveMap(N.idsOf(t.vw), t.me); seen[n + Data.phaseOf(t)] = 1;
        if (rules.trade !== 'open' || v4.offers < 3) assert.deepStrictEqual(t.legal.map(a => map[a]).sort((a, b) => a - b), GN.moves(v4, t.me, T.theirSit(s4)));
        if (n === 3) { const x = GN.observe(v4, t.me, T.theirSit(s4)), r = 3 - t.me; assert.deepStrictEqual(Array.from(x.slice(r * 16, r * 16 + 5)), [0, 0, 0, 0, 0]); assert.strictEqual(x[1006 + (t.vw.phase !== 'setup' ? 2 : t.vw.step < 3 ? 0 : 1)], 1); }
        else if (rules.vp && t.vw.phase !== 'setup') { const x = T.points(GN.observe(v4, t.me, T.theirSit(s4)), v4, t.me, 'shift'), real = E.vp(t.vw, t.me); assert.ok(Math.abs(x[0] * 10 - Math.max(t.vw.longest.p === t.me ? 2 : 0, real + 10 - rules.vp)) < 2.01); shown++; }
      } }), null, rules);
    }
    assert.ok(shown > 100); for (const n of [3, 4]) for (const k of N.SCHEMA.phases) assert.ok(seen[n + k], n + k);
  });

  test('teacher games of several kinds: every board gets one, rows fit their file, standard boards stay as they were', () => {
    const l = Data.tables('3-10-standard*3,4-8-standard-shift,4-10-none,4-10-open-free'), c = {}; assert.strictEqual(l.length, 6); for (let b = 0; b < 6000; b++) { const t = Data.tableOf(l, b), k = `${t.n}-${t.vp}-${t.trade}-${t.show}`; c[k] = (c[k] || 0) + 1; }
    assert.ok(Math.abs(c['3-10-standard-'] - 3000) < 150 && Math.abs(c['4-10-none-'] - 1000) < 100, JSON.stringify(c)); assert.deepStrictEqual(Data.tables(''), [{ n: 4, vp: 10, trade: 'standard', show: '' }]); assert.throws(() => Data.tables('4-10-ask'));
    assert.strictEqual(Data.info(3).length, N.size(54, 72, 19, 3)); assert.strictEqual(Data.info(3).moves, N.idsOf(AD.seatView(E.newGame([0, 1, 2].map(i => ({ name: 'P' + i })), {}, 1), 0)).count);
  });
}
