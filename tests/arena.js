// Arena: how strong is one computer against another? Plays whole games with the real engine.
//   node tests/arena.js [games] [players] [--cand file:level] [--base file:level] [--seed n] [--procs n] [--rules json]
//                       [--table spec,spec,...] [--target k] [--range from to] [--json out.json]
//   node tests/arena.js 400 4                      today's Hard (js/ai.js) vs three frozen Hard (tests/baseline-ai.js)
//   node tests/arena.js 400 4 --cand tests/baseline-ai.js:hard     old vs old: must come out at the fair share
//   node tests/arena.js 300 3 --base tests/baseline-ai.js:medium   Hard vs two old Medium
//   node tests/arena.js 400 --table "tests/bots/robber-hater.js:hard,tests/hard-2026-12.js:hard*3" --target 1
//                                                  mixed table (one entry per seat, `spec*k` repeats); players = entries
//   node tests/arena.js 4000 4 --cand tests/hard-2026-12.js:hard --base tests/hard-2026-12.js:hard --range 0 1000 --json part.json
//                                                  only games 0..999 of the 4000 (an Actions job), raw sums as JSON
// Table entry 0 is the candidate. Each board + dice seed is played once per rotation of the table (entry j sits in
// seat (j + g) % players), so seats and turn order are shared out exactly; the dice come from the engine's own seed
// and each seat gets its own seeded random numbers. Prints the candidate's win rate with a 95% interval (Wilson),
// the fair share (1 / players), average points, time per decision, and every entry's win rate and interval.
// Bots get a 4th argument ctx = { target: seat of entry --target (default 0), entry, seats } (robber-hater uses it).
// --json writes a machine-readable result (commit, table, games, wins per entry and per seat, intervals, seed range,
// games/s); tests/arena-merge.js sums several of them and recomputes the intervals.
'use strict';
const path = require('path');
const os = require('os');
const fs = require('fs');
const { fork, execSync } = require('child_process');
const E = require('../js/engine.js');

function mulberry(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const root = path.join(__dirname, '..');
// "file:level[:knobs]"; knobs go to a module with withKnobs (js/expert.js: "js/expert.js:expert:b48/s0/neutral")
function spec(s, dflt) {
  const [f, l, k] = (s || dflt).split(':'); let ai = require(path.resolve(root, f));
  if (ai.withKnobs) ai = ai.withKnobs(k || '');
  return { file: f, level: l || 'hard', ai, tag: tagOf(f, l || 'hard', ai) };
}
// build tag per table entry (docs/expert-computer-plan.md, Tracking 1): which computer, which version / knobs
function tagOf(f, l, ai) {
  if (typeof ai.tag === 'function') return ai.tag();
  if (ai.bot) return ai.bot + '@2026-12';
  if (/hard-2026-12\.js$/.test(f)) return l + '@2026-12';
  if (/baseline-ai\.js$/.test(f)) return l + '@baseline';
  if (/js\/ai\.js$/.test(f)) return l + '@main';
  return l + '@' + path.basename(f, '.js');
}
const MAXPROCS = 32;

function expand(list) { // "a:hard,b:hard*3" -> ['a:hard', 'b:hard', 'b:hard', 'b:hard']
  const out = [];
  for (const x of list.split(',').map(s => s.trim()).filter(Boolean)) { const m = x.match(/^(.*)\*(\d+)$/); if (m) for (let i = 0; i < +m[2]; i++) out.push(m[1]); else out.push(x); }
  return out;
}

function parse(argv) {
  const o = { games: 200, n: 4, cand: 'js/ai.js:hard', base: 'tests/baseline-ai.js:hard', seed: 1, procs: 2, rules: {}, range: null, table: null, target: 0, json: null, child: false };
  const pos = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--cand') o.cand = argv[++i]; else if (a === '--base') o.base = argv[++i];
    else if (a === '--seed') o.seed = +argv[++i]; else if (a === '--procs') o.procs = Math.max(1, Math.min(MAXPROCS, +argv[++i] || 1));
    else if (a === '--rules') o.rules = JSON.parse(argv[++i]); else if (a === '--range') { o.range = [+argv[++i], +argv[++i]]; }
    else if (a === '--table') o.table = expand(argv[++i]); else if (a === '--target') o.target = +argv[++i];
    else if (a === '--json') o.json = argv[++i]; else if (a === '--child') o.child = true;
    else pos.push(a);
  }
  if (pos[0]) o.games = +pos[0];
  if (o.table) { o.n = o.table.length; o.cand = o.table[0]; } else { if (pos[1]) o.n = +pos[1]; o.table = [o.cand].concat(Array(o.n - 1).fill(o.base)); }
  if (o.n < 3 || o.n > 6) throw new Error('players must be 3 to 6');
  o.games = Math.ceil(o.games / o.n) * o.n; // whole rotations only
  if (!(o.target >= 0 && o.target < o.n)) throw new Error('--target must be a table entry 0..' + (o.n - 1));
  if (o.range && (o.range[0] % o.n || (o.range[1] % o.n && o.range[1] !== o.games) || o.range[0] >= o.range[1])) throw new Error('--range must start on a whole rotation (multiple of ' + o.n + ')');
  return o;
}

function loadTable(o) { const cache = {}; return o.table.map(s => cache[s] || (cache[s] = spec(s))); }

// one game: entry j of the table in seat (j + g) % n. Returns per-entry results (entry 0 = the candidate).
function playOne(o, C, B, g) {
  const T = Array.isArray(C) ? C : [C].concat(Array(o.n - 1).fill(B)); // old call shape: playOne(o, cand, base, g)
  const n = o.n, rot = g % n, seed = (o.seed * 100003 + Math.floor(g / n)) >>> 0 || 1;
  const entryAt = Array.from({ length: n }, (_, s) => (s - rot + n) % n); // seat -> table entry
  const seatOf = j => (j + rot) % n, seat = seatOf(0);
  let st = E.newGame(Array.from({ length: n }, (_, i) => ({ name: 'P' + i, kind: 'cpu', level: T[entryAt[i]].level })), Object.assign({}, o.rules), seed);
  const rngs = Array.from({ length: n }, (_, i) => mulberry(seed * 31 + i * 7919 + 5));
  // memory = the table's own store for computers that keep notes per game (Expert's card counting), one Map a game
  const memory = new Map();
  const ctx = Array.from({ length: n }, (_, i) => ({ target: seatOf(o.target || 0), entry: entryAt[i], seats: entryAt.slice(), memory }));
  const watchers = Array.from({ length: n }, (_, i) => i).filter(i => typeof T[entryAt[i]].ai.observe === 'function');
  let moves = 0, ms = 0, dec = 0, slow = 0;
  while (st.phase !== 'over') {
    const p = E.actors(st)[0], ai = T[entryAt[p]].ai;
    let a;
    if (p === seat) { const t0 = process.hrtime.bigint(); a = ai.choose(st, p, rngs[p], ctx[p]); const d = Number(process.hrtime.bigint() - t0) / 1e6; ms += d; dec++; if (d > slow) slow = d; }
    else a = ai.choose(st, p, rngs[p], ctx[p]);
    st = E.apply(st, p, a);
    for (const i of watchers) T[entryAt[i]].ai.observe(st, i, ctx[i]); // follows the public log after every move (cheap)
    if (++moves > 60000) throw new Error('stuck in game ' + g + ' at ' + st.phase + ' ' + JSON.stringify(a));
  }
  const vps = st.players.map((_, i) => E.vp(st, i));
  return {
    win: st.winner === seat ? 1 : 0, seat, turns: st.turns, timeout: st.log.some(e => e.k === 'win' && e.timeout) ? 1 : 0, vp: vps[seat],
    other: (vps.reduce((a, b) => a + b, 0) - vps[seat]) / (n - 1), ms, dec, slow,
    winner: st.winner, winEntry: st.winner >= 0 ? entryAt[st.winner] : -1, vpEntry: Array.from({ length: n }, (_, j) => vps[seatOf(j)]),
    dealEntry: Array.from({ length: n }, (_, j) => (st.stats && st.stats[seatOf(j)] ? st.stats[seatOf(j)].deal : 0)), offerEntry: Array.from({ length: n }, (_, j) => (st.stats && st.stats[seatOf(j)] ? st.stats[seatOf(j)].offer : 0)),
  };
}

function blank(n) { return { games: 0, wins: 0, turns: 0, timeouts: 0, vp: 0, other: 0, ms: 0, dec: 0, slow: 0, bySeat: Array.from({ length: n }, () => [0, 0]), entryWins: Array(n).fill(0), entryVp: Array(n).fill(0), seatWins: Array(n).fill(0), entryDeals: Array(n).fill(0), entryOffers: Array(n).fill(0), noWinner: 0, who: {} }; } // who: first game of a slice -> the winning table entry of each game, one character ('-' = none), to compare runs on the same seed game by game
function add(r, x) { // sum one raw result into another
  for (const k of ['games', 'wins', 'turns', 'timeouts', 'vp', 'other', 'ms', 'dec', 'noWinner']) r[k] += x[k] || 0;
  r.slow = Math.max(r.slow, x.slow || 0); Object.assign(r.who, x.who || {});
  x.bySeat.forEach((s, i) => { r.bySeat[i][0] += s[0]; r.bySeat[i][1] += s[1]; });
  for (const k of ['entryWins', 'entryVp', 'seatWins', 'entryDeals', 'entryOffers']) (x[k] || []).forEach((v, i) => { r[k][i] += v; });
  return r;
}

function runRange(o, from, to) {
  const T = loadTable(o), r = blank(o.n); r.who[from] = '';
  for (let g = from; g < to; g++) {
    const x = playOne(o, T, null, g);
    r.games++; r.wins += x.win; r.turns += x.turns; r.timeouts += x.timeout; r.vp += x.vp; r.other += x.other; r.ms += x.ms; r.dec += x.dec; r.slow = Math.max(r.slow, x.slow);
    r.bySeat[x.seat][0] += x.win; r.bySeat[x.seat][1]++;
    if (x.winEntry >= 0) { r.entryWins[x.winEntry]++; r.seatWins[x.winner]++; } else r.noWinner++;
    r.who[from] += x.winEntry >= 0 ? x.winEntry : '-';
    x.vpEntry.forEach((v, j) => { r.entryVp[j] += v; });
    x.dealEntry.forEach((v, j) => { r.entryDeals[j] += v; }); x.offerEntry.forEach((v, j) => { r.entryOffers[j] += v; });
  }
  return r;
}
function wilson(w, n) { // 95% interval for a share
  if (!n) return [0, 1];
  const z = 1.96, p = w / n, d = 1 + z * z / n, c = p + z * z / (2 * n), h = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n));
  return [(c - h) / d, (c + h) / d];
}
function report(o, r) {
  const [lo, hi] = wilson(r.wins, r.games), pc = x => (x * 100).toFixed(1) + '%';
  const sameBase = o.table.slice(1).every(s => s === o.table[1]);
  const out = {
    table: sameBase ? `${o.table[0]} vs ${o.n - 1} x ${o.table[1]}` : o.table.join(' | '), players: o.n, games: r.games, wins: r.wins,
    winRate: pc(r.wins / r.games), interval95: pc(lo) + ' to ' + pc(hi), fairShare: pc(1 / o.n),
    timesFair: +(r.wins / r.games * o.n).toFixed(2),
    avgPoints: +(r.vp / r.games).toFixed(2), avgPointsOthers: +(r.other / r.games).toFixed(2),
    bySeat: r.bySeat.map(s => pc(s[0] / Math.max(1, s[1]))).join(' '), avgTurns: Math.round(r.turns / r.games), timeouts: r.timeouts,
    msPerDecision: +(r.ms / Math.max(1, r.dec)).toFixed(3), slowestDecisionMs: +r.slow.toFixed(1),
  };
  if (r.entryWins) out.entries = o.table.map((s, j) => { const [a, b] = wilson(r.entryWins[j], r.games); return { entry: j, spec: s, wins: r.entryWins[j], winRate: pc(r.entryWins[j] / r.games), interval95: pc(a) + ' to ' + pc(b), avgPoints: +(r.entryVp[j] / r.games).toFixed(2), dealsPerGame: r.entryDeals ? +(r.entryDeals[j] / r.games).toFixed(2) : undefined, offersPerGame: r.entryOffers ? +(r.entryOffers[j] / r.games).toFixed(2) : undefined }; });
  if (r.seatWins) out.winsBySeatPosition = r.seatWins.map(w => pc(w / r.games)).join(' ');
  return out;
}

function commitOf() {
  if (process.env.GITHUB_SHA) return process.env.GITHUB_SHA.slice(0, 7);
  try { return execSync('git rev-parse --short HEAD', { cwd: root, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch (e) { return 'unknown'; }
}
// machine-readable result: raw sums (for arena-merge.js) + the readable report
function toJson(o, r, seconds, procs) {
  const from = o.range ? o.range[0] : 0, to = o.range ? o.range[1] : o.games;
  return {
    kind: 'catan-arena', version: 1, commit: commitOf(), date: new Date().toISOString(),
    table: o.table, tags: loadTable(o).map(x => x.tag), players: o.n, rules: o.rules, seed: o.seed, target: o.target, totalGames: o.games, gameRange: [from, to],
    boardSeeds: [(o.seed * 100003 + Math.floor(from / o.n)) >>> 0, (o.seed * 100003 + Math.floor((to - 1) / o.n)) >>> 0],
    procs, seconds: +seconds.toFixed(1), gamesPerSec: +(r.games / seconds).toFixed(3), gamesPerSecPerProc: +(r.games / seconds / procs).toFixed(3),
    host: { platform: process.platform, cpus: os.cpus().length, cpu: (os.cpus()[0] || {}).model, node: process.version, runner: !!process.env.GITHUB_ACTIONS },
    raw: r, report: report(o, r),
  };
}

async function run(o) {
  const from = o.range ? o.range[0] : 0, to = o.range ? o.range[1] : o.games;
  const rot = Math.ceil((to - from) / o.n), k = Math.max(1, Math.min(o.procs, rot));
  if (k < 2) return runRange(o, from, to);
  const per = Math.ceil(rot / k) * o.n, parts = [];
  for (let a = from; a < to; a += per) parts.push([a, Math.min(to, a + per)]);
  const skip = new Set(['--range', '--json', '--procs']);
  const argv = process.argv.slice(2), args = [];
  for (let i = 0; i < argv.length; i++) { if (argv[i] === '--range') { i += 2; continue; } if (skip.has(argv[i])) { i++; continue; } if (argv[i] === '--child') continue; args.push(argv[i]); }
  const rs = await Promise.all(parts.map(([a, b]) => new Promise((res, rej) => {
    const ch = fork(__filename, args.concat(['--range', String(a), String(b), '--procs', '1', '--child']));
    ch.on('message', res); ch.on('error', rej); ch.on('exit', c => { if (c) rej(new Error('worker exit ' + c)); });
  })));
  return rs.reduce((acc, x) => add(acc, x), blank(o.n));
}

module.exports = { parse, playOne, runRange, run, wilson, report, spec, mulberry, add, blank, toJson, expand, commitOf };
if (require.main === module) {
  const o = parse(process.argv.slice(2));
  if (o.child && process.send) { process.send(runRange(o, o.range[0], o.range[1])); }
  else {
    const t0 = Date.now();
    run(o).then(r => {
      const sec = (Date.now() - t0) / 1000, procs = Math.max(1, Math.min(o.procs, Math.ceil(((o.range ? o.range[1] - o.range[0] : o.games)) / o.n)));
      if (o.json) { fs.mkdirSync(path.dirname(path.resolve(o.json)), { recursive: true }); fs.writeFileSync(o.json, JSON.stringify(toJson(o, r, sec, procs), null, 1)); }
      console.log(JSON.stringify(report(o, r), null, 1));
      console.log('took ' + sec.toFixed(1) + ' s' + (o.range ? ' (games ' + o.range[0] + ' to ' + o.range[1] + ')' : '') + (o.json ? ', wrote ' + o.json : ''));
    }).catch(e => { console.error(e); process.exit(1); });
  }
}
