// The tools of the pilot for tables of 5 and 6 (docs/big-seats-plan.md, step 1): seats, games to learn from, drawn looks, the reader, the plan of a run.
// FAULT=board (the games of a board get different dice), FAULT=seat (a result row seen by the wrong seat), FAULT=draw (every look gets its tables),
// FAULT=pays (the look-ahead wins no more than plain), FAULT=missing (a game is missing), FAULT=line (a net under the kill line counted as staying), FAULT=held (processes begin on held-out boards) must each fail.
'use strict';
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path'), os = require('os');
const FAULT = process.env.FAULT || '', G = require('../tools/own/games.js'), T = require('../tools/own/teacher.js'), B = require('../tools/own/big-load.js'), BG = require('../tools/own/big-games.js'), R = require('../tools/own/big-read.js'), { info } = require('../tools/own/big-net.js'), E = require('../js/engine.js'), AD = require('../js/adapter.js'), N = B.N;

test('one computer among its own kind wins exactly one game a board, at 5 and at 6', () => {
  const real = T.table; let k = 0; if (FAULT === 'board') T.table = (s, seed, ...r) => real(s, seed + 977 * k++, ...r);
  for (const n of [5, 6]) { const rows = G.play({ a: 'hard', b: 'hard', ports: 'ours', seed: 5129, table: { players: n }, from: 0, to: 3 * n }); for (let b = 0; b < 3; b++) { const l = rows.filter(r => Math.floor(r[0] / n) === b); assert.strictEqual(l.length, n); assert.strictEqual(l.reduce((a, r) => a + r[1], 0), 1, `${n} players, board ${b}`); assert.ok(l.every(r => r[2] === l[0][2] && r[4] === l[0][4])); } }
  T.table = real;
});

test('fast games: result rows fit the schema and are seen by the seat they are kept under', () => {
  const T0 = N.SCHEMA.table.length, S = N.SCHEMA.seat.length;
  for (const n of [5, 6]) { const g = BG.hard(40930000 + n, n); let c = 0;
    g.rows.forEach((l, q) => l.forEach(([x, , turn, phase, flags, , ok, p]) => { c++; assert.strictEqual(x.length, info(n).length); N.SCHEMA.table.forEach((f, k) => assert.ok(x[k] < f[1], f[0])); assert.strictEqual(flags, 0); assert.deepStrictEqual([ok, p], [[0], [1]]); assert.strictEqual(phase, N.SCHEMA.phases.indexOf('roll')); }));
    assert.ok(c >= 1 && E.vp(g.st, g.st.winner) >= 10);
    // the towns on the final board read back from every row's owners: a town a seat has early is still its own at the end
    const geo = E.geo(g.st), atV = T0 + n * S + 1 + geo.HEXES.length; g.rows.forEach((l, q) => l.forEach(([x]) => { const me = FAULT === 'seat' ? (q + 1) % n : q; for (let v = 0; v < geo.V.length; v++) { const c0 = Math.floor(x[atV + v] / 25), near = x[atV + v] % 5; if (c0 === 0 || c0 === 9) continue; const late = c0 >= 3 && near === 1, k = late ? c0 - 3 : c0 - 1, rel = (late ? 4 : 0) + Math.floor(k / 2); assert.strictEqual((me + rel) % n, g.st.vOwner[v]); } })); }
});

test('the network\'s own games: shares of the allowed moves add to 1, and both kinds of rows are there', () => {
  const r = require('./arena.js').mulberry(5), net = { run: (x, g, n) => ({ logits: Float32Array.from({ length: 2 * g.V.length + g.E.length + g.HEXES.length + 2 * n + 79 }, () => r() * 2), value: r() }) };
  const g = BG.own(40930010, 5, net); let res = 0, mov = 0; for (const l of g.rows) for (const [x, pick, , , flags, v, ok, p] of l) { assert.strictEqual(x.length, info(5).length); if (flags & 1) { mov++; assert.ok(ok.length > 1 && ok.length === p.length && ok.includes(pick) && v >= 0 && v <= 1); assert.ok(Math.abs(p.reduce((a, b) => a + b, 0) - 1) < 1e-6); } else res++; } assert.ok(res > 5 && mov > 5, `${res} ${mov}`);
});

test('a look gets its tables in the share asked for, the same for the same game', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'big-')); fs.writeFileSync(dir + '/p.json', JSON.stringify({ look6: { limits: [2, 99], looks: 12, share: FAULT === 'draw' ? 1 : 0.85, plans: { all: { top: 4, min: 0.02, sure: 0.9, worlds: 8, rounds: 1, c: 0.01, halve: true } } } })); process.env.OWN_PLAYERS = dir + '/p.json';
  const P = require('../tools/own/big-player.js'), load = B.Net.load; B.Net.load = () => ({ run() { throw new Error('not asked'); } }); fs.writeFileSync(dir + '/w.bin', 'x'); const p = P.player('big@look6:' + dir + '/w.bin'); B.Net.load = load;
  const a = p.want(77), b = p.want(77), c = p.want(78), A = Array.from({ length: 4000 }, () => a()), m = A.filter(Boolean).length / 4000; assert.ok(Math.abs(m - 0.85) < 0.02, m); assert.deepStrictEqual(Array.from({ length: 4000 }, () => b()), A); assert.notDeepStrictEqual(Array.from({ length: 4000 }, () => c()), A); assert.strictEqual(p.options.plans.all.worlds, 8); fs.rmSync(dir, { recursive: true });
});

// made-up results: w wins of 600 spread over the boards
const part = (k, n, seed, w, games = 600) => ({ kind: 'games', a: `big:/x/nets/${k}.bin`, b: 'v42', seed, table: { players: n }, rows: Array.from({ length: games }, (_, g) => [g, (g * 7) % games < w ? 1 : 0, 0, 5, 60, 0, 0, 0, 0]) });
test('the reader: kill lines, the untrained network, the better net, nothing on incomplete sets', () => {
  const set = (c6, r6, b6, c5, r5, b5) => [part('C', 6, 5240, c6), part('R', 6, 5240, r6), part('wide', 6, 5240, b6), part('C', 5, 5241, c5), part('R', 5, 5241, r5), part('wide', 5, 5241, b5)];
  const l = set(FAULT === 'line' ? 83 : 84, 83, 60, 101, 110, 70); if (FAULT === 'missing') l[0].rows.pop();
  let o = R.p3(l); assert.strictEqual(o[6].on, 'C'); assert.strictEqual(o[5].on, 'R'); o = R.p3(set(100, 120, 120, 110, 110, 60)); assert.strictEqual(o[6].on, null); assert.strictEqual(o[5].on, 'C');
  const gone = set(90, 90, 60, 110, 110, 70); gone[4].rows.splice(17, 1); assert.throws(() => R.p3(gone), /game 17 is missing/); gone[4].rows.push(gone[4].rows[0]); assert.throws(() => R.p3(gone), /twice/);
});

test('the reader, P4: look against plain over both sizes, then each size\'s own lines', () => {
  const set = (l6, p6, l5, p5) => { const s = [part('wide', 6, 5248, l6, 1200), part('wide', 6, 5248, p6, 1200), part('wide', 5, 5249, l5, 1000), part('wide', 5, 5249, p5, 1000)]; s[0].a = 'big@look6:/x/nets/wide.bin'; s[2].a = 'big@look5:/x/nets/wide.bin'; return s; }, V = (...w) => { const o = R.p4(set(...w)); return [o[6].verdict.slice(0, 2), o[5].verdict.slice(0, 2)]; };
  assert.deepStrictEqual(V(FAULT === 'pays' ? 240 : 290, 240, 290, 240), ['GO', 'GO']); assert.deepStrictEqual(V(225, 190, 222, 190), ['GO', 'NO']); assert.deepStrictEqual(V(224, 190, 223, 190), ['NO', 'GO']); // the lines
  assert.deepStrictEqual(V(240, 240, 320, 240), ['NO', 'GO']); assert.deepStrictEqual(V(241, 240, 241, 240), ['NO', 'NO']); assert.deepStrictEqual(V(300, 240, 240, 320), ['NO', 'NO']); // level with plain; no margin; one up and one down
  const r = set(290, 240, 290, 240), m = R.minus(r[2].rows, r[3].rows, 5), q = G.paired(r[2].rows, r[3].rows, 5); assert.ok(Math.abs(m.d - q.difference) < 0.006 && Math.abs(m.d - 1.96 * m.se - q.low) < 0.011); r[3].rows.splice(5, 1); assert.throws(() => R.p4(r), /game 5 is missing/);
});

test('a run\'s jobs: whole boards, every game once, and no process begins on held-out boards', () => {
  const { split, from } = require('../tools/own/big-part.js'), l = split([{ id: 'b6', kind: 'games', players: 6, games: 600, jobs: 7 }]), seen = new Set(); for (const p of l) { assert.strictEqual(p.range[0] % 6, 0); for (let g = p.range[0]; g < p.range[1]; g++) { assert.ok(!seen.has(g)); seen.add(g); } } assert.strictEqual(seen.size, 600);
  const held = b => Math.floor(b / 40) % 25 === 0; let h = 0, all = 0; for (let job = 0; job < 8; job++) for (let k = 0; k < 4; k++) { const f = FAULT === 'held' ? 40000000 + job * 20000 + k * 5000 : from({ from: 40000000, job }, k, 4); for (let b = f; b < f + 65; b++) { all++; if (held(b)) h++; } } assert.ok(h / all > 0.01 && h / all < 0.1, `${h} of ${all} held out`);
});
