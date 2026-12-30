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
  const C = load(HERE), { E, N, Net, Player } = C, F = JSON.parse(fs.readFileSync(FIX, 'utf8')), AD = require('../js/adapter.js'), T = require('../tools/own/teacher.js'), Wild = require('../tools/own/wild.js'), GN = require('../js/gs/gs-encode.js'), Data = require('../tools/own/data.js');
  const TABLES = [[3, {}], [3, { vp: 8 }], [4, { vp: 8 }], [4, { vp: 13 }], [4, { trade: 'none' }], [4, { trade: 'open' }], [3, { vp: 12, trade: 'open' }]];

  test('4 players to 10 points: an old net answers exactly as before, bit for bit', () => { assert.deepStrictEqual(standard(C, file(F.schema, 11)), F.answers); });

  test('an old net reads other tables as 4 players to 10 points until it learns better; raw leaves it alone', () => {
    const b = file(F.schema, 12), net = Net.load(b), raw = Net.load(b, { raw: true }), at = k => N.SCHEMA.table.findIndex(f => f[0] === k);
    const st = E.newGame([0, 1, 2, 3].map(i => ({ name: 'P' + i })), {}, 4), m = N.freshNotes(4), x = N.encode(AD.seatView(st, 0), 0, { draft: m.draft }, m), y = x.slice(); y[at('target')] = 13; y[at('goal')] = 13; y[at('trade')] = 0; y[at('need')] = 9; y[at('seats')] = 3; y[at('friendly')] = 1; y[at('limit')] = 1; y[at('banked')] = 12; y[at('mix0')] = 4; y[at('style0')] = 9;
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

  const seats = n => Array.from({ length: n }, (_, i) => ({ name: 'P' + i })), deal = (seed, o) => { const w = Wild.wild(seed, o); return [T.house(Wild.put(E.newGame(seats(w.n), {}, seed), w)), w]; };
  test('wild tables: 3,000 of them hold a full board, the mixes kept out of training never come, and come alone when asked for', () => {
    const k = { players: new Set(), goals: new Set(), harbours: new Set(), rock: 0, reds: 0 };
    for (let i = 0; i < 3000; i++) {
      const [st, w] = deal(i, {}), g = E.geo(st), nH = g.HEXES.length; assert.ok(!Wild.HELD.some(f => f(w.tags)));
      assert.ok(st.hexRes.length === nH && st.hexNum.length === nH && g.V.length === (w.n > 4 ? 80 : 54)); assert.ok(new Set(st.ports.map(p => p.e)).size === st.ports.length);
      st.hexRes.forEach((r, h) => { assert.ok(r < 0 ? st.hexNum[h] === 0 : st.hexNum[h] >= 2 && st.hexNum[h] <= 12 && st.hexNum[h] !== 7); }); for (let r = 0; r < 5; r++) assert.ok(st.hexRes.includes(r)); assert.ok(st.robber >= 0 && st.robber < nH);
      k.players.add(w.n); k.goals.add(w.vp); k.harbours.add(st.ports.length); if (st.hexRes.some((r, h) => r === 4 && g.hexAdj[h].filter(j => st.hexRes[j] === 4).length > 2)) k.rock++; if (st.hexNum.some((x, h) => (x === 6 || x === 8) && g.hexAdj[h].some(j => st.hexNum[j] === 6 || st.hexNum[j] === 8))) k.reds++;
    }
    assert.deepStrictEqual([[...k.players].sort(), [...k.goals].sort((a, b) => a - b)], [[2, 3, 4, 5, 6], [5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]]); assert.ok(k.harbours.has(0) && k.harbours.has(14) && k.rock > 300 && k.reds > 1000, JSON.stringify([k.rock, k.reds]));
    for (let i = 0; i < 300; i++) { const w = Wild.wild(i, { held: true, gs: true }); assert.ok(Wild.HELD.some(f => f(w.tags)) && w.ports.length <= 9 && w.n < 5 && w.bank === 19 && w.mix.join() === '14,5,2,2,2'); }
  });

  test('every wild setting can be seen: change one thing about a table and the input changes', () => {
    const enc = st => { const n = st.n, m = N.freshNotes(n); return N.encode(AD.seatView(T.house(st), 0), 0, { draft: m.draft }, m); };
    for (const n of [2, 3, 4, 5, 6]) {
      const base = () => { const st = T.house(Wild.put(E.newGame(seats(n), {}, 5), { ...Wild.wild(5, { n }), vp: 10, trade: 'standard', limit: 3, friendly: false, mix: [14, 5, 2, 2, 2], bank: 19 })); st.phase = 'main'; return st; }, a = enc(base()), seen = {};
      const change = { vp: s => { s.rules.vp = 15; }, vp14: s => { s.rules.vp = 14; }, friendly: s => { s.rules.friendly = true; }, limit: s => { s.rules.wild.limit = 2; }, none: s => { s.rules.trade = 'none'; }, open: s => { s.rules.trade = 'open'; }, bank: s => { s.rules.wild.bank = 24; }, mix: s => { s.rules.wild.mix[4] = 3; }, deck: s => { s.deck = Array(33).fill('K'); }, tile: s => { const h = s.hexRes.findIndex(r => r === 1); s.hexRes[h] = 4; }, number: s => { const h = s.hexNum.findIndex(x => x === 6 || x === 8); s.hexNum[h] = 3; }, harbour: s => { s.ports = s.ports.slice(1).concat(s.ports.length ? [] : [{ e: 0, type: 'any' }]); }, robber: s => { s.robber = (s.robber + 1) % s.hexRes.length; } };
      if (n > 4) change.build = s => { s.phase = 'build'; s.build = { queue: [0] }; };
      for (const k in change) { const s = base(); change[k](s); seen[k] = Buffer.from(enc(s)).toString('hex'); assert.notStrictEqual(seen[k], Buffer.from(a).toString('hex'), n + ' players: ' + k); } assert.strictEqual(new Set(Object.values(seen)).size, Object.keys(change).length);
      const own = new Set(), way = new Set(); for (let q = 0; q < n; q++) for (const lv of [1, 2]) { const s = base(); s.vOwner[20] = q; s.vLevel[20] = lv; const x = enc(s); own.add(x[N.SCHEMA.table.length + n * N.SCHEMA.seat.length + 1 + s.hexRes.length + 20]); const t = base(); t.eOwner[9] = q; way.add(enc(t)[x.length - t.eOwner.length + 9]); }
      assert.strictEqual(own.size, 2 * n, 'whose town, ' + n); assert.strictEqual(way.size, n, 'whose road, ' + n);
    }
  });

  test('wild tables are played to the end by a player that asks at random: legal moves only, the same rows as the net expects', () => {
    const rng = mulberry(8), base = { ask: (vw, me, sit, m) => { const x = N.encode(vw, me, sit, m), A = N.idsOf(vw), i = Data.info(vw.n); assert.ok(x.length === i.length && A.count === i.moves); return { logits: Float32Array.from({ length: A.count }, (_, a) => rng() - (a === A.end ? 0.5 : 0) + (a < A.road ? 1 : 0)), value: 0 }; } }, p = { ...Player.make(base), level: 'expert' }; let built = 0, over = 0;
    for (let i = 0; i < 25; i++) { const w = Wild.wild(100 + i, { n: 2 + i % 5 }); let k = 0, now = -1; const st = T.table(Array(w.n).fill(p), 100 + i, 'ours', null, (s, q, a) => { if (s.turns !== now) { now = s.turns; k = 0; } if (s.phase === 'build' && a.t !== 'end') built++; if (a.t === 'offer') { k++; assert.ok(w.trade === 'open' || k <= Math.min(2, w.limit)); assert.notStrictEqual(w.trade, 'none'); } }, { wild: w }); assert.strictEqual(st.phase, 'over'); if (st.turns < st.rules.maxTurns) { over++; assert.ok(E.vp(st, st.winner) >= w.vp); } }
    assert.ok(built > 0 && over > 5, JSON.stringify([built, over]));
  });

  test('a seat remembers who robbed it and who took or refused its offers; shown only when asked for', () => {
    const st = E.newGame(seats(4), {}, 3), m = N.freshNotes(4), say = e => E.log(st, e), z = [0, 0, 0, 0, 0]; say({ k: 'robber', p: 2, h: 1, from: 0, r: 1 }); say({ k: 'robber', p: 0, h: 1, from: 1, r: 1 }); say({ k: 'offer', p: 0, give: z, get: z }); say({ k: 'nodeal', p: 0 }); N.follow(st, 0, m);
    say({ k: 'offer', p: 0, give: z, get: z }); st.phase = 'trade'; st.offer = { from: 0, give: z, get: z, resp: [false, true, false, false], stage: 'pick' }; N.follow(st, 0, m); N.follow(st, 0, m); say({ k: 'deal', p: 0, with: 1, give: z, get: z }); st.phase = 'main'; st.offer = null; N.follow(st, 0, m);
    say({ k: 'offer', p: 3, give: z, get: z }); say({ k: 'nodeal', p: 3 }); N.follow(st, 0, m); assert.deepStrictEqual(m.mem, [[0, 0, 0, 0, 0], [0, 1, 1, 1, 1], [1, 0, 2, 0, 0], [0, 0, 2, 0, 0]]);
    const at = N.SCHEMA.table.length + N.SCHEMA.seat.length + N.SCHEMA.seat.findIndex(f => f[0] === 'robbedMe'), row = () => Array.from(N.encode(AD.seatView(st, 0), 0, { draft: m.draft }, m).slice(at, at + 5)); assert.deepStrictEqual(row(), z); m.tell = true; assert.deepStrictEqual(row(), m.mem[1]);
  });

  test('teacher games of several kinds: every board gets one, rows fit their file, standard boards stay as they were', () => {
    const l = Data.tables('3-10-standard*3,4-8-standard-shift,4-10-none,4-10-open-free'), c = {}; assert.strictEqual(l.length, 6); for (let b = 0; b < 6000; b++) { const t = Data.tableOf(l, b), k = `${t.n}-${t.vp}-${t.trade}-${t.show}`; c[k] = (c[k] || 0) + 1; }
    assert.ok(Math.abs(c['3-10-standard-'] - 3000) < 150 && Math.abs(c['4-10-none-'] - 1000) < 100, JSON.stringify(c)); assert.deepStrictEqual(Data.tables(''), [{ n: 4, vp: 10, trade: 'standard', show: '' }]); assert.throws(() => Data.tables('4-10-ask')); assert.deepStrictEqual(Data.tables('3-wild-held-shift*2')[1], { n: 3, wild: true, held: true, show: 'shift' });
    assert.strictEqual(Data.info(3).length, N.size(54, 72, 19, 3)); assert.strictEqual(Data.info(3).moves, N.idsOf(AD.seatView(E.newGame([0, 1, 2].map(i => ({ name: 'P' + i })), {}, 1), 0)).count);
  });
}
