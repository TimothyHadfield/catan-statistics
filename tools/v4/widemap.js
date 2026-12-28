// Wide loss map for the build phase (docs/expert-v4-plan.md, fifth audit): does Expert miss good moves because they never get
// on its shortlist? lossmap.js compares only the shortlist's own top moves. This takes build decisions from Expert self-play and
// adds WIDE random legal plans that were NOT on the shortlist (any road, town, city, card, card play, bank trade, or a bank
// trade and then a build). Two stages, so luck can't look like a hole:
//   1. every plan is played to the end N times by the fast old search; the best outsider is picked;
//   2. only if it looked better than Expert's move, both are played to the end N times again, new cards and dice, by a v4 search.
// Score of a decision = stage 2's difference, or 0 when Expert's move looked best. Mean > 0 = a wider list would win games.
//   node tools/v4/widemap.js --games 0-5 [--n 120] [--seed 1000] [--procs 4] [--own end] --json out/part-0.json
//   node tools/v4/widemap.js --merge parts/
// --own end: control, "Expert" always passes. The map must then find a clear gain, or it can't see holes.
'use strict';
const fs = require('fs'), path = require('path'), { fork } = require('child_process');
const E = require('../../js/engine.js'), X = require('../../js/expert.js'), { playOn } = require('./lossmap.js');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1]; };
const WIDE = 5, PER_GAME = 5, JUDGE = 'b60';
const mulberry = a => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const clone = x => JSON.parse(JSON.stringify(x));

/** Every single build or card play seat p may make now. */
function builds(st, p) {
  const R = st.players[p].res, out = [];
  if (E.canPay(R, E.COST.road) && E.roadsLeft(st, p)) E.legalRoads(st, p).forEach(e => out.push({ t: 'road', e }));
  if (E.canPay(R, E.COST.settle) && E.settlesLeft(st, p)) E.legalSettles(st, p).forEach(v => out.push({ t: 'settle', v }));
  if (E.canPay(R, E.COST.city) && E.citiesLeft(st, p)) st.vOwner.forEach((o, v) => { if (o === p && st.vLevel[v] === 1) out.push({ t: 'city', v }); });
  if (E.canPay(R, E.COST.dev) && st.deck.length) out.push({ t: 'buy' });
  if (!st.devUsed) {
    if (E.playable(st, p, 'K')) out.push({ t: 'play', card: 'K' });
    if (E.playable(st, p, 'R') && E.roadsLeft(st, p)) out.push({ t: 'play', card: 'R' });
    for (let a = 0; a < 5; a++) { if (E.playable(st, p, 'M')) out.push({ t: 'play', card: 'M', r1: a }); if (E.playable(st, p, 'P')) for (let b = a; b < 5; b++) if (st.bank[a] > (a === b ? 1 : 0) && st.bank[b] > 0) out.push({ t: 'play', card: 'P', r1: a, r2: b }); }
  }
  return out;
}
const tagOf = acts => acts.map(a => (a.t === 'play' ? 'play ' + a.card : a.t)).join('+');
/** All legal plans, grouped by what they do: { road: [acts...], 'bank+city': [...] }. */
function plans(st, p) {
  const by = {}, add = acts => { const k = tagOf(acts); (by[k] = by[k] || []).push(acts); };
  builds(st, p).forEach(a => add([a]));
  for (let g = 0; g < 5; g++) for (let r = 0; r < 5; r++) {
    if (g === r || st.players[p].res[g] < E.rate(st, p, g) || st.bank[r] < 1) continue;
    const b = { t: 'bank', give: g, get: r }, s = E.apply(clone(st), p, b), had = new Set(builds(st, p).map(a => JSON.stringify(a)));
    add([b]); builds(s, p).forEach(a => { if (!had.has(JSON.stringify(a))) add([b, a]); }); // builds the trade makes possible
  }
  return by;
}
/** WIDE random plans that aren't Expert's move or on its shortlist: first a random kind, then a random plan of that kind. */
function outsiders(st, p, known, pick) {
  const by = plans(st, p), out = [], keys = () => Object.keys(by).filter(k => by[k].length);
  for (const k of keys()) by[k] = by[k].filter(acts => !known.has(JSON.stringify(acts)));
  if (!keys().some(k => k !== 'bank')) return []; // nothing but bank trades to add
  while (out.length < WIDE && keys().length) { const ks = keys(), l = by[ks[Math.floor(pick() * ks.length)]]; out.push(l.splice(Math.floor(pick() * l.length), 1)[0]); }
  return out;
}
function rounds(vw, p, B, opts, n, pick, play) {
  const w = opts.map(() => 0), c = opts.map(() => 0);
  for (let i = 0; i < n; i++) {
    const world = X._t.sampleWorld(vw, p, B, pick), ds = Math.floor(pick() * 2147483647), rs = Math.floor(pick() * 2147483647);
    const r = opts.map(o => playOn(world, p, o, ds, rs, play)); // the same cards, dice and luck for every plan
    if (r[0] == null) continue;
    r.forEach((x, j) => { if (x != null) { w[j] += x; c[j]++; } });
  }
  return { w, c };
}
function mapGame(g, N, seed, own) {
  const pick = mulberry(seed * 7919 + g), rng = mulberry(seed * 104729 + g), all = [], decs = [], mem = new Map();
  let st = E.newGame([0, 1, 2, 3].map(i => ({ name: 'P' + i, kind: 'cpu', level: 'expert' })), {}, seed * 1000 + g), pr = null, count = 0;
  X._t.setProbe(x => { pr = x; });
  while (st.phase !== 'over') {
    const p = E.actors(st)[0]; pr = null;
    const main = st.phase === 'main', a = X.choose(st, p, rng, { memory: mem });
    if (main && a.t !== 'offer') { count++; all.push({ st: JSON.stringify(st), p, a, known: pr ? pr.sc.map(y => JSON.stringify((y.c.tr || []).concat([y.c.a]))) : [] }); }
    st = E.apply(st, p, a); for (let i = 0; i < 4; i++) X.observe(st, i, { memory: mem });
  }
  X._t.setProbe(null);
  for (let k = 0; k < PER_GAME && all.length;) {
    const d = all.splice(Math.floor(pick() * all.length), 1)[0], s = JSON.parse(d.st), vw = X.seatView(s, d.p), mine = own === 'end' ? { t: 'end' } : d.a;
    const out = outsiders(s, d.p, new Set(own === 'end' ? [] : d.known.concat([JSON.stringify([d.a])])), pick);
    if (!out.length) continue;
    k++;
    const B = X._t.beliefs(vw, d.p, null), opts = [[mine]].concat(out), f = rounds(vw, d.p, B, opts, N, pick), rate = j => (f.c[j] >= 0.8 * f.c[0] ? f.w[j] / f.c[j] : -1);
    let b = 1; for (let j = 2; j < opts.length; j++) if (rate(j) > rate(b)) b = j;
    const row = { g, turn: s.turns || 0, vp: E.publicVP(vw, d.p), own: tagOf([mine]), acts: opts, fast: f, best: b };
    if (rate(b) > rate(0)) row.slow = rounds(vw, d.p, B, [opts[0], opts[b]], N, pick, JUDGE);
    decs.push(row);
  }
  return { g, count, decs };
}
const gain = d => (d.slow ? d.slow.w[1] / d.slow.c[1] - d.slow.w[0] / d.slow.c[0] : 0);
function stat(l) { const n = l.length, m = l.reduce((a, b) => a + b, 0) / n, sd = n > 1 ? Math.sqrt(l.reduce((a, b) => a + (b - m) ** 2, 0) / (n - 1)) : 0, h = 1.96 * sd / Math.sqrt(n); return `${(100 * m).toFixed(2)} (${(100 * (m - h)).toFixed(2)} to ${(100 * (m + h)).toFixed(2)})`; }
function report(games) {
  const D = games.flatMap(g => g.decs.filter(d => !d.slow || (d.slow.c[0] && d.slow.c[1]))), S = D.filter(d => d.slow);
  if (!D.length) return console.log('no decisions');
  console.log(`${games.length} games, ${D.length} build decisions, ${S.length} where an outsider looked better on the fast playouts\n`);
  console.log('| Win points gained by the best outsider (95%) | Decisions |\n|---|---|');
  console.log(`| **all decisions** (0 where Expert's move looked best) | ${stat(D.map(gain))} | ${D.length} |`);
  if (S.length) console.log(`| only where an outsider looked better | ${stat(S.map(gain))} | ${S.length} |`);
  const by = {}; S.forEach(d => { const k = tagOf(d.acts[d.best]); (by[k] = by[k] || []).push(gain(d)); });
  console.log('\n| Kind of outsider | Win points against Expert\'s move | Decisions |\n|---|---|---|');
  Object.keys(by).sort((a, b) => by[b].length - by[a].length).forEach(k => console.log(`| ${k} | ${stat(by[k])} | ${by[k].length} |`));
  console.log('\nBiggest: ' + S.slice().sort((a, b) => gain(b) - gain(a)).slice(0, 8).map(d => `game ${d.g} turn ${d.turn}: ${tagOf(d.acts[d.best])} instead of ${d.own} ${(100 * gain(d)).toFixed(0)}`).join('; '));
}

if (process.send && process.argv[2] === 'child') process.on('message', m => process.send(mapGame(m.g, m.n, m.seed, m.own)));
else if (arg('merge')) report(fs.readdirSync(arg('merge')).filter(f => f.endsWith('.json')).flatMap(f => JSON.parse(fs.readFileSync(path.join(arg('merge'), f), 'utf8'))));
else if (require.main === module) {
  const [a, b] = arg('games', '0-0').split('-').map(Number), n = +arg('n', 120), seed = +arg('seed', 1000), own = arg('own', ''), out = [], q = []; for (let g = a; g <= b; g++) q.push(g);
  const P = Math.min(+arg('procs', 1), q.length), t0 = Date.now(); let live = P;
  for (let i = 0; i < P; i++) {
    const c = fork(__filename, ['child']), next = () => { if (q.length) c.send({ g: q.shift(), n, seed, own }); else { c.kill(); if (!--live) { if (arg('json')) { fs.mkdirSync(path.dirname(arg('json')), { recursive: true }); fs.writeFileSync(arg('json'), JSON.stringify(out)); } report(out); console.log(`${((Date.now() - t0) / 1000).toFixed(0)} s`); } } };
    c.on('message', r => { out.push(r); next(); }); c.on('exit', code => { if (code) { console.error('child failed', code); process.exit(1); } }); next();
  }
}
module.exports = { plans, outsiders, mapGame, gain };
