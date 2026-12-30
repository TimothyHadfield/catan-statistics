// Do the PyTorch net and the JavaScript net give the same numbers? (docs/own-net-plan.md: within 0.0001 on 5,000 positions)
//   node tools/own/agree.js --positions 5000 --x FILE.x        records from real games: any data file, or
//   node tools/own/agree.js --make 5000 --x FILE.x             made here from games of Hard (every kind of question)
//        --aids next,win,dev  with the numbers of js/own/own-aids.js behind each row (model.py --aids FILE --more bytes)
//   node tools/own/agree.js --net W.bin --x FILE.x --y FILE.y  compares; exit code 1 above 0.0001
'use strict';
const fs = require('fs'), E = require('../../js/engine.js'), N = require('../../js/own/own-encode.js'), Net = require('../../js/own/own-net.js'), Player = require('../../js/own/own-player.js');
const { mulberry } = require('../../tests/arena.js'), M = require('../match/map.js'), W = require('./wild.js'), info = require('./data.js').info;
const BAR = 1e-4, { house } = require('./teacher.js');

// positions from games played by random answers and by Hard, so that every kind of question comes up
const A = require('../../js/own/own-aids.js'), board = P => (P > 4 ? E.BIG : E.G), more = (P, on) => (on ? A.size(P, board(P).V.length, on) : 0);
// a quarter at tables of other kinds: 8 and 13 points, no trades, open trading, and wild ones (tools/own/wild.js); all of them if there are
// not four players: make(count, seed, 2 to 6)
function make(count, seed, P = 4, on = null) {
  const X = [], kinds = {}, rng = mulberry(seed || 7), Hard = require('../../js/ai.js');
  const wild = Player.make({ everyOffer: true, ask: vw => ({ logits: Float32Array.from({ length: N.idsOf(vw).count }, () => rng()), value: 0 }) });
  for (let g = 0; X.length < count; g++) {
    const all = Array.from({ length: P }, (_, i) => i), other = g % 4 === 3 || P !== 4, k = P === 4 ? g >> 2 : g, odd = other && k % 2 === 0, rules = !other || odd ? {} : [{ vp: 8 }, { vp: 13, trade: 'open' }, { trade: 'none' }][(k >> 1) % 3]; let st = E.newGame(all.map(i => ({ name: 'P' + i, kind: 'cpu', level: 'hard' })), rules, 900 + g); if (odd) W.put(st, W.wild(900 + g, { n: P })); st = house(st); if (g % 2 && P < 5 && !odd) st.ports = st.ports.map((x, i) => ({ e: M.ports[i], type: x.type }));
    const ctx = all.map(() => ({ memory: new Map(), trace: t => { if (rng() < 0.2) { X.push(on ? Buffer.concat([N.encode(t.vw, t.me, t.sit, t.notes), A.encode(t.vw, t.me, t.sit, t.notes, on)]) : N.encode(t.vw, t.me, t.sit, t.notes)); const k = require('./data.js').phaseOf(t); kinds[k] = (kinds[k] || 0) + 1; } } }));
    for (let i = 0; st.phase !== 'over' && i < 700; i++) { const p = E.actors(st)[0], a = rng() < 0.4 || st.phase === 'setup' ? wild.choose(st, p, rng, ctx[p]) : Hard.choose(st, p, rng); st = house(E.apply(st, p, a)); for (let q = 0; q < P; q++) wild.observe(st, q, ctx[q]); }
  }
  return { X: X.slice(0, count), kinds };
}
function compare(net, x, y, P = 4) { // x: bytes, y: 32-bit floats (moves, then the chance of winning), row by row
  const { length: L0, moves: M1 } = info(P), L = L0 + more(P, net.aids && net.aids.on), g = board(P), W = M1 + 1, n = x.length / L; let worst = 0, sum = 0, top = 0, spread = 0;
  if (y.length !== n * W) throw new Error('rows do not match');
  for (let i = 0; i < n; i++) {
    const r = net.run(x.subarray(i * L, i * L + L), g, P), at = i * W; let m = Math.abs(r.value - y[at + M1]), a = 0, b = 0;
    for (let k = 0; k < M1; k++) { m = Math.max(m, Math.abs(r.logits[k] - y[at + k])); if (r.logits[k] > r.logits[a]) a = k; if (y[at + k] > y[at + b]) b = k; }
    worst = Math.max(worst, m); sum += m; if (a === b) top++; spread += r.logits[a] - r.logits.reduce((p, q) => Math.min(p, q));
  }
  return { positions: n, largest: worst, averageOfLargest: sum / n, sameTop: top / n, averageRange: spread / n };
}
module.exports = { make, compare, BAR };
if (require.main === module) {
  const o = {}, v = process.argv.slice(2); for (let i = 0; i < v.length; i += 2) o[v[i].slice(2)] = v[i + 1];
  if (o.make) { const on = o.aids && o.aids.split(','), P = +(o.players || 4), { X, kinds } = make(+o.make, 7, P, on); if (on) { fs.writeFileSync(o.x + '.aids.json', JSON.stringify(A.schema(on))); console.log('more', more(P, on)); } fs.writeFileSync(o.x, Buffer.concat(X)); console.log(JSON.stringify(kinds)); }
  else {
    const b = fs.readFileSync(o.net), x = new Uint8Array(fs.readFileSync(o.x)), f = fs.readFileSync(o.y), y = new Float32Array(f.buffer.slice(f.byteOffset, f.byteOffset + f.length)); let bad = 0;
    for (const simd of [true, false]) { const net = Net.load(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), { simd }), t0 = performance.now(), r = compare(net, x, y, +(o.players || 4)); if (!(r.largest <= BAR)) bad++; console.log(JSON.stringify({ kernel: net.simd ? 'WebAssembly' : 'plain JS', ...r, msPerPosition: +((performance.now() - t0) / r.positions).toFixed(3), agree: r.largest <= BAR })); }
    process.exit(bad ? 1 : 0);
  }
}
