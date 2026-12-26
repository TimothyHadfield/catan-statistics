// Is the opening loss real under v4 play? The loss map (lossmap.js) plays every option on with the fast v3 search. This takes its
// first-town decisions and plays a few options on with a v4 search instead, on new random numbers.
// Options per decision: v4.0's own town, the two towns the v3 playouts liked best, and an opening net's pick (--net).
//   node tools/v4/rejudge.js <lossmap folder> --part 0/20 [--n 120] [--play b60] [--net op1] [--others hard] [--seed 900] [--procs 4] --json out/part-0.json
// --others hard: after the pick the three other seats are frozen Hard (their towns placed before it are still v4.0's).
//   node tools/v4/rejudge.js --merge parts/
'use strict';
const fs = require('fs'), path = require('path'), { fork } = require('child_process');
const E = require('../../js/engine.js'), X = require('../../js/expert.js'), { options, playOn, loss } = require('./lossmap.js');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1]; };
const mulberry = a => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const readAll = dir => fs.readdirSync(dir).filter(f => f.endsWith('.json')).sort().flatMap(f => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')));
const rate = (d, j) => (d.w[j][0] + d.w[j][1]) / Math.max(1, d.c[j][0] + d.c[j][1]);

/** The table before every stored first town of game g (the same stream of numbers as lossmap.js mapGame). */
function positions(g, seed) {
  const want = g.decs.filter(d => d.kind === 'settle'), rng = mulberry(seed * 104729 + g.g), mem = new Map(), out = [];
  let st = E.newGame([0, 1, 2, 3].map(i => ({ name: 'P' + i, kind: 'cpu', level: 'expert' })), {}, seed * 1000 + g.g), towns = 0;
  while (towns < 4) {
    const p = E.actors(st)[0], a = X.choose(st, p, rng, { memory: mem });
    if (a.t === 'settle') {
      towns++;
      const key = JSON.stringify(options('settle', st, X.seatView(st, p), p, a, null, rng).map(o => o.acts)), d = want.find(x => JSON.stringify(x.acts) === key);
      if (d) out.push({ g: g.g, p, st: JSON.stringify(st), d });
    }
    st = E.apply(st, p, a); for (let i = 0; i < 4; i++) X.observe(st, i, { memory: mem });
  }
  return out;
}
function judge(m) {
  const hard = m.others === 'hard' ? require('../../tests/hard-2026-12.js') : null;
  const { q, n, play, net } = m, st = JSON.parse(q.st), vw = X.seatView(st, q.p), d = q.d, order = d.w.map((_, j) => j).slice(1).sort((a, b) => rate(d, b) - rate(d, a));
  const v = [d.acts[0][0].v], who = ['v4.0'], add = (x, name) => { const i = v.indexOf(x); if (i < 0) { v.push(x); who.push(name); } else who[i] += '+' + name; };
  add(d.acts[order[0]][0].v, 'v3best'); add(d.acts[order[1]][0].v, 'v3second');
  if (net) add(X.choose(st, q.p, mulberry(1), { memory: new Map(), knobs: 'b180/o' + net }).v, 'net');
  const pick = mulberry(77777 + q.g * 101 + q.p), B = X._t.beliefs(vw, q.p, null), w = v.map(() => [0, 0]), c = v.map(() => [0, 0]);
  for (let i = 0; i < n; i++) {
    const world = X._t.sampleWorld(vw, q.p, B, pick), ds = Math.floor(pick() * 2147483647), rs = Math.floor(pick() * 2147483647);
    v.forEach((x, j) => { const r = playOn(world, q.p, [{ t: 'settle', v: x }], ds, rs, play, hard); if (r != null) { w[j][i % 2] += r; c[j][i % 2]++; } });
  }
  return { g: q.g, p: q.p, v, who, w, c, old: v.map(x => { const j = d.acts.findIndex(a => a[0].v === x); return j < 0 ? null : rate(d, j) }) };
}
function report(rows) {
  const line = (name, l) => { const n = l.length, m = l.reduce((a, b) => a + b, 0) / n, sd = Math.sqrt(l.reduce((a, b) => a + (b - m) ** 2, 0) / (n - 1)); console.log(`| ${name} | ${(100 * m).toFixed(1)} | ${(100 * (m - 1.96 * sd / Math.sqrt(n))).toFixed(1)} to ${(100 * (m + 1.96 * sd / Math.sqrt(n))).toFixed(1)} | ${n} |`); };
  const of = (d, name) => d.who.findIndex(x => x.split('+').includes(name));
  console.log(`${rows.length} first towns, playouts per town ${rows[0].c[0][0] + rows[0].c[0][1]}\n\n| Win points against v4.0's town | Mean | 95% | Towns |\n|---|---|---|---|`);
  for (const name of ['v3best', 'v3second', 'net']) { const l = rows.filter(d => of(d, name) >= 0); if (l.length > 1) line(name, l.map(d => rate(d, of(d, name)) - rate(d, 0))); }
  line('best of these towns (picked on one half, scored on the other)', rows.map(loss).filter(x => x != null));
}

if (process.send && process.argv[2] === 'child') process.on('message', m => process.send(judge(m)));
else if (arg('merge')) report(readAll(arg('merge')));
else if (require.main === module) {
  const [i, k] = arg('part', '0/1').split('/').map(Number), seed = +arg('seed', 900), n = +arg('n', 120), play = arg('play', 'b60'), net = arg('net', ''), others = arg('others', '');
  const all = readAll(process.argv[2]).sort((a, b) => a.g - b.g).flatMap(g => positions(g, seed)), q = all.filter((_, j) => j % k === i).slice(0, +arg('max', 1e9)), out = [];
  console.log(`${all.length} first towns stored, ${q.length} in this part, play ${play}, others ${others || 'the same'}`);
  if (net) require(path.join(__dirname, '..', '..', 'nets', net + '-w.js')); // stop now if the net is missing: the knob would quietly do nothing
  const P = Math.min(+arg('procs', 1), q.length); let live = P; const t0 = Date.now();
  for (let j = 0; j < P; j++) {
    const c = fork(__filename, ['child']), next = () => { if (q.length) c.send({ q: q.shift(), n, play, net, others }); else { c.kill(); if (!--live) { if (arg('json')) { fs.mkdirSync(path.dirname(arg('json')), { recursive: true }); fs.writeFileSync(arg('json'), JSON.stringify(out)); } console.log(`${((Date.now() - t0) / 1000).toFixed(0)} s`); if (out.length > 1) report(out); } } };
    c.on('message', r => { out.push(r); next(); }); c.on('exit', code => { if (code) { console.error('child failed', code); process.exit(1); } }); next();
  }
}
