// Opening check (docs/expert-v4-plan.md, sixth audit item 2): is there anything left to win in v4.2's first town?
// One first town per game, the seat taken in turn (game g -> seat g % 4). The opening net's top 4 towns are each played on
// to the END n times, every seat by v4.2 with fewer lines (PLAY), same hidden cards, dice and random numbers for every town.
// Split halves (lossmap.js loss): the best town is picked on one half of the playouts and scored on the other.
//   node tools/v4/towncheck.js --games 0-5 [--n 120] [--seed 1300] [--procs 4] [--play b60] --json out/part-0.json
//   node tools/v4/towncheck.js --merge parts/
//   node tools/v4/towncheck.js --score parts/ --knobs b60/oop3 [--seed 1300]   another opening net on the same towns, by the stored playouts
'use strict';
const fs = require('fs'), path = require('path'), { fork } = require('child_process');
const E = require('../../js/engine.js'), X = require('../../js/expert.js'), { loss, playOn } = require('./lossmap.js');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1]; };
const TOP = 4;
const mulberry = a => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

function townGame(g, N, seed, play) {
  const pick = mulberry(seed * 7919 + g), rng = mulberry(seed * 104729 + g), me = g % 4, mem = new Map();
  let st = E.newGame([0, 1, 2, 3].map(i => ({ name: 'P' + i, kind: 'cpu', level: 'expert' })), {}, seed * 1000 + g), pr = null;
  X._t.setProbe(x => { pr = x; });
  for (;;) {
    const p = E.actors(st)[0]; pr = null;
    const a = X.choose(st, p, rng, { memory: mem });
    if (st.phase !== 'setup') throw new Error('setup ended before seat ' + me + ' built');
    if (p === me && a.t === 'settle') {
      if (!pr || !pr.open) throw new Error('the opening net was not used: is js/expert-net-w.js the v4.2 file?');
      X._t.setProbe(null);
      const top = pr.sc.slice().sort((x, y) => y.v - x.v).slice(0, TOP), o = top.map(x => [x.c.a]);
      if (o[0][0].v !== a.v) throw new Error('the top town is not the one Expert built');
      const vw = X.seatView(st, p), B = X._t.beliefs(vw, p, null), w = o.map(() => [0, 0]), c = o.map(() => [0, 0]);
      for (let i = 0; i < N; i++) {
        const world = X._t.sampleWorld(vw, p, B, pick), ds = Math.floor(pick() * 2147483647), rs = Math.floor(pick() * 2147483647);
        o.map(acts => playOn(world, p, acts, ds, rs, play)).forEach((x, j) => { if (x != null) { w[j][i % 2] += x; c[j][i % 2]++; } });
      }
      return { g, me, towns: o.map(x => x[0].v), net: top.map(x => +x.v.toFixed(4)), w, c };
    }
    st = E.apply(st, p, a); for (let i = 0; i < 4; i++) X.observe(st, i, { memory: mem });
  }
}
const ci = l => { const n = l.length, m = l.reduce((a, b) => a + b, 0) / n, sd = Math.sqrt(l.reduce((a, b) => a + (b - m) ** 2, 0) / Math.max(1, n - 1)), e = 1.96 * sd / Math.sqrt(n); return `${(100 * m).toFixed(2)} (${(100 * (m - e)).toFixed(2)} to ${(100 * (m + e)).toFixed(2)})`; };
function report(T) {
  const rate = (d, j) => (d.w[j][0] + d.w[j][1]) / Math.max(1, d.c[j][0] + d.c[j][1]);
  console.log(`${T.length} first towns, ${T.reduce((a, d) => a + d.c.reduce((x, y) => x + y[0] + y[1], 0), 0)} games played out`);
  console.log(`Win points left on the table by the town Expert builds (95%): ${ci(T.map(loss).filter(x => x != null))}`);
  for (const s of [0, 1, 2, 3]) { const l = T.filter(d => d.me === s); if (l.length > 1) console.log(`  seat ${s + 1}: ${ci(l.map(loss).filter(x => x != null))}, n=${l.length}`); }
  console.log(`Win rate of the town it builds: ${ci(T.map(d => rate(d, 0)))}`);
  for (let j = 1; j < TOP; j++) { const l = T.filter(d => d.w.length > j); if (l.length) console.log(`  the net's choice ${j + 1} against it: ${ci(l.map(d => rate(d, j) - rate(d, 0)))}; the net says ${ci(l.map(d => d.net[j] - d.net[0]))}`); }
}

/** The town another opening net picks on each stored board, scored by the stored playouts against the town v4.2 built. */
function score(T, knobs, seed) {
  const d = [], rate = (t, j) => (t.w[j][0] + t.w[j][1]) / Math.max(1, t.c[j][0] + t.c[j][1]); let same = 0, outside = 0;
  for (const t of T) {
    const rng = mulberry(seed * 104729 + t.g), mem = new Map();
    let st = E.newGame([0, 1, 2, 3].map(i => ({ name: 'P' + i, kind: 'cpu', level: 'expert' })), {}, seed * 1000 + t.g);
    for (;;) {
      const p = E.actors(st)[0], a = X.choose(st, p, rng, { memory: mem });
      if (p === t.me && a.t === 'settle') {
        if (a.v !== t.towns[0]) throw new Error('game ' + t.g + ' does not replay');
        const v = X.choose(st, p, mulberry(1), { memory: new Map(), knobs }).v, j = t.towns.indexOf(v);
        if (j < 0) outside++; else { d.push(rate(t, j) - rate(t, 0)); if (!j) same++; }
        break;
      }
      st = E.apply(st, p, a); for (let i = 0; i < 4; i++) X.observe(st, i, { memory: mem });
    }
  }
  const other = d.filter(x => x !== 0);
  console.log(`${knobs}: ${ci(d)} win points against v4.2's town, ${d.length} towns, same town in ${same}, a town without playouts in ${outside}`);
  if (other.length > 1) console.log(`  only where it picks another town: ${ci(other)}, n=${other.length}`);
}

if (process.send && process.argv[2] === 'child') process.on('message', m => process.send(townGame(m.g, m.n, m.seed, m.play)));
else if (arg('merge')) report(fs.readdirSync(arg('merge')).filter(f => f.endsWith('.json')).flatMap(f => JSON.parse(fs.readFileSync(path.join(arg('merge'), f), 'utf8'))));
else if (arg('score')) score(fs.readdirSync(arg('score')).filter(f => f.endsWith('.json')).flatMap(f => JSON.parse(fs.readFileSync(path.join(arg('score'), f), 'utf8'))), arg('knobs'), +arg('seed', 1300));
else if (require.main === module) {
  const [a, b] = arg('games', '0-0').split('-').map(Number), n = +arg('n', 120), seed = +arg('seed', 1300), play = arg('play', 'b60'), out = [], q = []; for (let g = a; g <= b; g++) q.push(g);
  const P = Math.min(+arg('procs', 1), q.length); let live = P;
  for (let i = 0; i < P; i++) {
    const c = fork(__filename, ['child']), next = () => { if (q.length) c.send({ g: q.shift(), n, seed, play }); else { c.kill(); if (!--live) { if (arg('json')) { fs.mkdirSync(path.dirname(arg('json')), { recursive: true }); fs.writeFileSync(arg('json'), JSON.stringify(out)); } report(out); } } };
    c.on('message', r => { out.push(r); next(); }); c.on('exit', code => { if (code) { console.error('child failed', code); process.exit(1); } }); next();
  }
}
module.exports = { townGame };
