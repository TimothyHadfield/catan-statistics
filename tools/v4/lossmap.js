// Loss map (docs/expert-v4-plan.md phase 2): where does today's Expert lose the most win chance?
// Plays Expert self-play games, samples decisions of every kind, and plays each option on to the END of the game N times
// (same hidden cards, dice and random numbers for every option; every seat by the fast old search PLAY). The judge is the
// result of whole games, not Expert's own net. Split halves: the best option is picked on one half of the playouts and
// scored on the other, so noise doesn't look like a mistake.
//   node tools/v4/lossmap.js --games 0-3 [--n 120] [--seed 900] [--procs 4] --json out/part-0.json
//   node tools/v4/lossmap.js --merge parts/
'use strict';
const fs = require('fs'), path = require('path'), { fork } = require('child_process');
const E = require('../../js/engine.js'), AI = require('../../js/ai.js'), X = require('../../js/expert.js'), H = AI._x;
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1]; };
const PLAY = 'b8/v3/nocount', KINDS = ['settle', 'setuproad', 'main', 'offer', 'robber', 'discard', 'knight', 'answer'];
const PER_GAME = { settle: 2, setuproad: 1, main: 5, offer: 2, robber: 1.5, discard: 1, knight: 1, answer: 2 }; // wanted samples a game
const mulberry = a => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

function kindOf(st, p, a) {
  if (st.phase === 'setup') return a.t === 'settle' ? 'settle' : 'setuproad';
  if (st.phase === 'robber') return 'robber';
  if (st.phase === 'discard') return 'discard';
  if (st.phase === 'roll') return !st.devUsed && E.playable(st, p, 'K') > 0 ? 'knight' : null;
  if (st.phase === 'trade') return st.offer.stage === 'ask' && a.t === 'answer' ? 'answer' : null;
  if (st.phase === 'main') return a.t === 'offer' ? 'offer' : 'main';
  return null;
}
/** The options compared: [{ tag, acts }], the chosen action first. */
function options(kind, st, vw, p, a, pr, rng) {
  const out = [{ tag: a.t, acts: [a] }], add = (acts, tag) => { if (!out.some(o => same(o.acts, acts))) out.push({ tag, acts }); };
  if (kind === 'settle') {
    const w = AI.weights(vw, 'hard'), have = AI.prodOf(vw, p), first = have.every(x => x === 0);
    E.setupSpots(vw).map(v => ({ v, s: AI.spotValue(vw, v, w, first ? null : have, 'hard') })).sort((x, y) => y.s - x.s).slice(0, 8).forEach(x => add([{ t: 'settle', v: x.v }], 'settle'));
  } else if (kind === 'setuproad') E.geo(vw).V[vw.lastV].edges.filter(e => vw.eOwner[e] < 0).forEach(e => add([{ t: 'road', e }], 'road'));
  else if (kind === 'main' || kind === 'offer') {
    if (pr) pr.sc.slice().sort((x, y) => y.v - x.v).slice(0, 4).forEach(y => add((y.c.tr || []).concat([y.c.a]), y.c.a.t));
    add([{ t: 'end' }], 'end');
  } else if (kind === 'robber') {
    const c = [];
    for (const h of E.robberHexes(vw, p)) for (const o of E.victims(vw, p, h)) {
      let s = 0; for (const v of E.geo(vw).hexVerts[h]) if (vw.vOwner[v] >= 0) s += (vw.vOwner[v] === p ? -1 : 1) * vw.vLevel[v] * (vw.hexRes[h] < 0 ? 0 : E.pips(vw.hexNum[h])) * (1 + 0.15 * E.publicVP(vw, vw.vOwner[v]));
      c.push({ s, a: { t: 'robber', h, from: o } });
    }
    c.sort((x, y) => y.s - x.s).slice(0, 5).forEach(x => add([x.a], 'robber'));
  } else if (kind === 'discard') {
    add([H.hardDiscard(vw, p)], 'discard');
    const R = vw.players[p].res, k = vw.discard[p];
    for (let t = 0; t < 3; t++) { const l = R.slice(), c = [0, 0, 0, 0, 0]; for (let i = 0; i < k; i++) { let x = Math.floor(rng() * l.reduce((s, q) => s + q, 0)), r = 0; while (x >= l[r]) x -= l[r++]; l[r]--; c[r]++; } add([{ t: 'discard', cards: c }], 'discard'); }
  } else if (kind === 'knight') { add([{ t: 'roll' }], 'roll'); add([{ t: 'play', card: 'K' }], 'play'); }
  else if (kind === 'answer') { add([{ t: 'answer', yes: false }], 'no'); add([{ t: 'answer', yes: true }], 'yes'); }
  return out;
}
/** Win (1/0) for seat p after the option, played to the end; null if the option isn't legal in this world. */
function playOn(world, p, acts, ds, rs, play, hard) { // play: the knobs every seat plays on with; hard: the other seats are frozen Hard instead
  let s = JSON.parse(JSON.stringify(world)); s.dseed = ds;
  if (hard) s.players.forEach((P, i) => { if (i !== p) P.level = 'hard'; });
  const rng = mulberry(rs), mem = new Map();
  try { for (const a of acts) if (s.phase !== 'over') s = E.apply(s, p, a); } catch (e) { return null; }
  if (!s) return null;
  for (let g = 0; s.phase !== 'over' && g < 5000; g++) { const q = E.actors(s)[0]; s = E.apply(s, q, hard && q !== p ? hard.choose(s, q, rng) : X.choose(s, q, rng, { memory: mem, knobs: play || PLAY })); }
  return s.winner === p ? 1 : 0;
}
function mapGame(g, N, seed) {
  const pick = mulberry(seed * 7919 + g), rng = mulberry(seed * 104729 + g), decs = [], count = {}, all = [];
  let st = E.newGame([0, 1, 2, 3].map(i => ({ name: 'P' + i, kind: 'cpu', level: 'expert' })), {}, seed * 1000 + g), pr = null;
  const mem = new Map();
  X._t.setProbe(x => { pr = x; });
  while (st.phase !== 'over') {
    const p = E.actors(st)[0]; pr = null;
    const a = X.choose(st, p, rng, { memory: mem }), kind = kindOf(st, p, a);
    if (kind && !(kind === 'answer' && !a.yes && !E.canPay(st.players[p].res, st.offer.get))) { count[kind] = (count[kind] || 0) + 1; all.push({ kind, st: JSON.stringify(st), p, a, pr: pr ? { sc: pr.sc.map(y => ({ v: y.v, c: y.c })) } : null }); }
    st = E.apply(st, p, a); for (let i = 0; i < 4; i++) X.observe(st, i, { memory: mem });
  }
  X._t.setProbe(null);
  for (const kind of KINDS) {
    const l = all.filter(x => x.kind === kind); let k = Math.floor(PER_GAME[kind]) + (pick() < PER_GAME[kind] % 1 ? 1 : 0);
    while (k-- > 0 && l.length) {
      const d = l.splice(Math.floor(pick() * l.length), 1)[0], s = JSON.parse(d.st), vw = X.seatView(s, d.p), o = options(kind, s, vw, d.p, d.a, d.pr, pick);
      if (o.length < 2) continue;
      const B = X._t.beliefs(vw, d.p, null), w = o.map(() => [0, 0]), c = o.map(() => [0, 0]);
      for (let i = 0; i < N; i++) {
        const world = X._t.sampleWorld(vw, d.p, B, pick), ds = Math.floor(pick() * 2147483647), rs = Math.floor(pick() * 2147483647);
        const r = o.map(x => playOn(world, d.p, x.acts, ds, rs));
        if (r[0] == null) continue; // the chosen move must be playable: every option is compared on the same playouts
        r.forEach((x, j) => { if (x != null) { w[j][i % 2] += x; c[j][i % 2]++; } });
      }
      decs.push({ kind, turn: s.turnNo || s.turns || 0, vp: E.publicVP(vw, d.p), tags: o.map(x => x.tag), acts: o.map(x => x.acts), w, c });
    }
  }
  return { g, count, decs, winner: st.winner };
}
/** Split-half loss of one decision: win chance given up against the option that looked best on the other half. */
function loss(d) {
  const v = (j, h) => (d.c[j][h] >= 0.8 * d.c[0][h] && d.c[j][h] ? d.w[j][h] / d.c[j][h] : -1);
  if (!d.c[0][0] || !d.c[0][1]) return null;
  let t = 0;
  for (const h of [0, 1]) { let b = 0; for (let j = 1; j < d.w.length; j++) if (v(j, h) > v(b, h)) b = j; const q = v(b, 1 - h); t += (q < 0 ? 0 : q - v(0, 1 - h)) / 2; }
  return t;
}
function report(games) {
  const rows = KINDS.map(kind => {
    const l = games.flatMap(g => g.decs).filter(d => d.kind === kind).map(loss).filter(x => x != null), n = l.length;
    const m = n ? l.reduce((a, b) => a + b, 0) / n : 0, sd = n > 1 ? Math.sqrt(l.reduce((a, b) => a + (b - m) ** 2, 0) / (n - 1)) : 0;
    const per = games.reduce((a, g) => a + (g.count[kind] || 0), 0) / games.length / 4; // decisions per seat per game
    return { kind, n, m, se: n ? sd / Math.sqrt(n) : 0, per };
  });
  rows.sort((a, b) => b.m * b.per - a.m * a.per);
  console.log(`${games.length} games, ${games.reduce((a, g) => a + g.decs.length, 0)} decisions`);
  console.log('| Kind | Decisions checked | Win points lost per decision (95%) | Decisions per seat per game | Summed per game |\n|---|---|---|---|---|');
  for (const r of rows) console.log(`| ${r.kind} | ${r.n} | ${(100 * r.m).toFixed(2)} (${(100 * (r.m - 1.96 * r.se)).toFixed(2)} to ${(100 * (r.m + 1.96 * r.se)).toFixed(2)}) | ${r.per.toFixed(1)} | ${(100 * r.m * r.per).toFixed(1)} |`);
}

if (require.main !== module) { /* used by opencheck.js and rejudge.js */ }
else if (process.send && process.argv[2] === 'child') process.on('message', m => process.send(mapGame(m.g, m.n, m.seed)));
else if (arg('merge')) report(fs.readdirSync(arg('merge')).filter(f => f.endsWith('.json')).flatMap(f => JSON.parse(fs.readFileSync(path.join(arg('merge'), f), 'utf8'))));
else if (require.main === module) {
  const [a, b] = arg('games', '0-0').split('-').map(Number), n = +arg('n', 120), seed = +arg('seed', 900), out = [], q = []; for (let g = a; g <= b; g++) q.push(g);
  const P = Math.min(+arg('procs', 1), q.length); let live = P;
  for (let i = 0; i < P; i++) {
    const c = fork(__filename, ['child']), next = () => { if (q.length) c.send({ g: q.shift(), n, seed }); else { c.kill(); if (!--live) { if (arg('json')) { fs.mkdirSync(path.dirname(arg('json')), { recursive: true }); fs.writeFileSync(arg('json'), JSON.stringify(out)); } report(out); } } };
    c.on('message', r => { out.push(r); next(); }); c.on('exit', code => { if (code) { console.error('child failed', code); process.exit(1); } }); next();
  }
}
module.exports = { mapGame, loss, options, kindOf, playOn };
