// Arena: how strong is one computer against another? Plays whole games with the real engine.
//   node tests/arena.js [games] [players] [--cand file:level] [--base file:level] [--seed n] [--procs 1|2] [--rules json]
//   node tests/arena.js 400 4                      today's Hard (js/ai.js) vs three frozen Hard (tests/baseline-ai.js)
//   node tests/arena.js 400 4 --cand tests/baseline-ai.js:hard     old vs old: must come out at the fair share
//   node tests/arena.js 300 3 --base tests/baseline-ai.js:medium   Hard vs two old Medium
// One candidate sits at a table of `players`; every other seat is the baseline. Each board + dice seed is
// played once with the candidate in every seat (so seat and turn order are shared out exactly), the dice come
// from the engine's own seed and each computer gets its own seeded random numbers. Prints the win rate with a
// 95% interval (Wilson), the fair share (1 / players), average points, and the candidate's time per decision.
'use strict';
const path = require('path');
const { fork } = require('child_process');
const E = require('../js/engine.js');

function mulberry(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const root = path.join(__dirname, '..');
function spec(s, dflt) { const [f, l] = (s || dflt).split(':'); return { file: f, level: l || 'hard', ai: require(path.resolve(root, f)) }; }

function parse(argv) {
  const o = { games: 200, n: 4, cand: 'js/ai.js:hard', base: 'tests/baseline-ai.js:hard', seed: 1, procs: 2, rules: {}, range: null };
  const pos = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--cand') o.cand = argv[++i]; else if (a === '--base') o.base = argv[++i];
    else if (a === '--seed') o.seed = +argv[++i]; else if (a === '--procs') o.procs = Math.max(1, Math.min(2, +argv[++i]));
    else if (a === '--rules') o.rules = JSON.parse(argv[++i]); else if (a === '--range') { o.range = [+argv[++i], +argv[++i]]; }
    else pos.push(a);
  }
  if (pos[0]) o.games = +pos[0]; if (pos[1]) o.n = +pos[1];
  o.games = Math.ceil(o.games / o.n) * o.n; // whole rotations only
  return o;
}

// one game: the candidate in seat `seat`, the baseline everywhere else
function playOne(o, C, B, g) {
  const n = o.n, seat = g % n, seed = (o.seed * 100003 + Math.floor(g / n)) >>> 0 || 1;
  let st = E.newGame(Array.from({ length: n }, (_, i) => ({ name: 'P' + i, kind: 'cpu', level: i === seat ? C.level : B.level })), Object.assign({}, o.rules), seed);
  const rngs = Array.from({ length: n }, (_, i) => mulberry(seed * 31 + i * 7919 + 5));
  let moves = 0, ms = 0, dec = 0, slow = 0;
  while (st.phase !== 'over') {
    const p = E.actors(st)[0];
    let a;
    if (p === seat) { const t0 = process.hrtime.bigint(); a = C.ai.choose(st, p, rngs[p]); const d = Number(process.hrtime.bigint() - t0) / 1e6; ms += d; dec++; if (d > slow) slow = d; }
    else a = B.ai.choose(st, p, rngs[p]);
    st = E.apply(st, p, a);
    if (++moves > 60000) throw new Error('stuck in game ' + g + ' at ' + st.phase + ' ' + JSON.stringify(a));
  }
  const vps = st.players.map((_, i) => E.vp(st, i));
  return { win: st.winner === seat ? 1 : 0, seat, turns: st.turns, timeout: st.log.some(e => e.k === 'win' && e.timeout) ? 1 : 0, vp: vps[seat], other: (vps.reduce((a, b) => a + b, 0) - vps[seat]) / (n - 1), ms, dec, slow };
}

function runRange(o, from, to) {
  const C = spec(o.cand), B = spec(o.base);
  const r = { games: 0, wins: 0, turns: 0, timeouts: 0, vp: 0, other: 0, ms: 0, dec: 0, slow: 0, bySeat: Array.from({ length: o.n }, () => [0, 0]) };
  for (let g = from; g < to; g++) {
    const x = playOne(o, C, B, g);
    r.games++; r.wins += x.win; r.turns += x.turns; r.timeouts += x.timeout; r.vp += x.vp; r.other += x.other; r.ms += x.ms; r.dec += x.dec; r.slow = Math.max(r.slow, x.slow);
    r.bySeat[x.seat][0] += x.win; r.bySeat[x.seat][1]++;
  }
  return r;
}
function wilson(w, n) { // 95% interval for a share
  const z = 1.96, p = w / n, d = 1 + z * z / n, c = p + z * z / (2 * n), h = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n));
  return [(c - h) / d, (c + h) / d];
}
function report(o, r) {
  const [lo, hi] = wilson(r.wins, r.games), pc = x => (x * 100).toFixed(1) + '%';
  return {
    table: `${o.cand} vs ${o.n - 1} x ${o.base}`, players: o.n, games: r.games, wins: r.wins,
    winRate: pc(r.wins / r.games), interval95: pc(lo) + ' to ' + pc(hi), fairShare: pc(1 / o.n),
    timesFair: +(r.wins / r.games * o.n).toFixed(2),
    avgPoints: +(r.vp / r.games).toFixed(2), avgPointsOthers: +(r.other / r.games).toFixed(2),
    bySeat: r.bySeat.map(s => pc(s[0] / Math.max(1, s[1]))).join(' '), avgTurns: Math.round(r.turns / r.games), timeouts: r.timeouts,
    msPerDecision: +(r.ms / Math.max(1, r.dec)).toFixed(3), slowestDecisionMs: +r.slow.toFixed(1),
  };
}

async function run(o) {
  if (o.procs < 2 || o.games < 2 * o.n) return runRange(o, 0, o.games);
  const half = Math.ceil(o.games / 2 / o.n) * o.n, parts = [[0, half], [half, o.games]];
  const args = process.argv.slice(2).filter((a, i, arr) => a !== '--range' && arr[i - 1] !== '--range' && arr[i - 2] !== '--range');
  const rs = await Promise.all(parts.map(([a, b]) => new Promise((res, rej) => {
    const ch = fork(__filename, args.concat(['--range', String(a), String(b)]));
    ch.on('message', res); ch.on('error', rej); ch.on('exit', c => { if (c) rej(new Error('worker exit ' + c)); });
  })));
  const r = rs[0];
  for (const x of rs.slice(1)) { for (const k of ['games', 'wins', 'turns', 'timeouts', 'vp', 'other', 'ms', 'dec']) r[k] += x[k]; r.slow = Math.max(r.slow, x.slow); x.bySeat.forEach((s, i) => { r.bySeat[i][0] += s[0]; r.bySeat[i][1] += s[1]; }); }
  return r;
}

module.exports = { parse, playOne, runRange, run, wilson, report, spec, mulberry };
if (require.main === module) {
  const o = parse(process.argv.slice(2));
  if (o.range) { process.send(runRange(o, o.range[0], o.range[1])); }
  else { const t0 = Date.now(); run(o).then(r => { console.log(JSON.stringify(report(o, r), null, 1)); console.log('took ' + ((Date.now() - t0) / 1000).toFixed(1) + ' s'); }); }
}
