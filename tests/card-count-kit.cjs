// Whole computer games with the card counter (js/card-count.js) watching from every seat after every move, checked against
// the true hands. Used by card-count.test.js; bigger runs from the command line:
//   node tests/card-count-kit.cjs <games> [players 3|4|6] [levels easy,medium,hard,expert] [first seed] [trade none|ask|open]
'use strict';
const path = require('node:path'), fs = require('node:fs'), Module = require('node:module');
const E = require('../js/engine.js'), AI = require('../js/ai.js'), AD = require('../js/adapter.js'), CC = require('../js/card-count.js');
const FILE = path.join(__dirname, '../js/card-count.js');
const mulberry = a => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const sum = a => a.reduce((x, y) => x + y, 0);

/** The counter with a mistake planted in it: [[text, instead], ...], every text must be there. */
function broken(swaps) {
  let src = fs.readFileSync(FILE, 'utf8');
  for (const [a, b] of swaps) { if (!src.includes(a)) throw new Error('not in card-count.js: ' + a); src = src.replace(a, () => b); }
  const m = new Module(FILE, null); m.filename = FILE; m.paths = Module._nodeModulePaths(path.dirname(FILE)); m._compile(src, FILE);
  return m.exports;
}

let XP = null;
function move(st, p, rng, mem) {
  if (st.players[p].level !== 'expert') return AI.choose(st, p, rng);
  XP = XP || require('../js/expert.js');
  return XP.choose(st, p, rng, { knobs: 'b2', memory: mem, key: 'k' });
}

/** What is wrong with a report, given the true state. */
function faults(st, seat, rep, T, lib) {
  const bad = [];
  if (!rep) return ['no report'];
  st.players.forEach((P, q) => {
    if (q === seat) return;
    const R = rep.players[q];
    R.known.forEach((k, r) => { if (k > P.res[r]) bad.push(`false confirmed: seat ${q} ${E.RES[r]} ${k} > ${P.res[r]}`); });
    if (sum(R.known) + R.mystery !== sum(P.res) || R.mystery < 0) bad.push(`total: seat ${q} ${sum(R.known)}+${R.mystery} is not ${sum(P.res)}`);
    P.res.forEach((n, r) => { if (n > R.known[r] && !R.kinds.some(k => k.r === r && k.p > 0)) bad.push(`kind missing: seat ${q} ${E.RES[r]}`); });
    if (R.kinds.some(k => !(k.p > 0 && k.p <= 1 + 1e-9))) bad.push('chance out of range');
    if (!!R.mystery !== !!R.kinds.length) bad.push('mystery cards without kinds, or kinds without mystery cards');
  });
  if (!lib.allows(T, st.players.map(P => P.res))) bad.push('the true hands are not among the possible ones');
  const D = {}; for (const k in E.DEV) D[k] = 0; (st.deck || []).forEach(k => D[k]++); st.players.forEach((P, q) => { if (q !== seat) P.dev.forEach(k => D[k]++); });
  if (JSON.stringify(D) !== JSON.stringify(rep.dev)) bad.push('development cards: ' + JSON.stringify([D, rep.dev]));
  return bad;
}

/** One game. o: { n, levels, seed, lib, rules, each(st, trackers), look: every k-th move (default 1), ms: [] , stats: {} } */
function game(o) {
  const lib = o.lib || CC, rng = mulberry(o.seed * 7919 + 1), bad = [], mem = new Map(), S = o.stats || {};
  let st = E.newGame(Array.from({ length: o.n }, (_, i) => ({ name: 'P' + i, kind: 'cpu', level: o.levels[(i + o.seed) % o.levels.length] })), Object.assign({ board: 'random' }, o.rules), o.seed);
  const Ts = st.players.map(() => lib.create());
  let k = 0;
  const look = () => st.players.forEach((_, q) => {
    const vw = AD.seatView(st, q), t0 = process.hrtime.bigint(), rep = lib.observe(Ts[q], vw, q), ms = Number(process.hrtime.bigint() - t0) / 1e6;
    S.looks = (S.looks || 0) + 1; S.ms = (S.ms || 0) + ms; S.top = Math.max(S.top || 0, ms); if (ms > 5) S.slow = (S.slow || 0) + 1;
    S.off = (S.off || 0) + (Ts[q].off ? 1 : 0); S.about = (S.about || 0) + (rep && rep.about ? 1 : 0);
    if (rep) { S.maxWorlds = Math.max(S.maxWorlds || 0, rep.worlds); rep.players.forEach(R => { if (R) { S.cards = (S.cards || 0) + R.size; S.known = (S.known || 0) + sum(R.known); } }); if (rep.players.every(R => !R || !R.mystery)) S.clear = (S.clear || 0) + 1; const b = Math.min(6, Math.ceil(Math.log10(Math.max(1, rep.worlds)) * 2)); (S.hist = S.hist || [0, 0, 0, 0, 0, 0, 0, 0, 0])[rep.about ? 8 : b]++; }
    if (Ts[q].off) bad.push(`move ${k} seat ${q}: did not fit the table`);
    for (const f of faults(st, q, rep, Ts[q], lib)) bad.push(`move ${k} seat ${q}: ${f}`);
  });
  while (st.phase !== 'over' && !(o.stop && bad.length)) {
    const A = E.actors(st), p = A[Math.floor(rng() * A.length)];
    st = E.apply(st, p, move(st, p, rng, mem));
    if (++k % (o.look || 1) === 0) look();
    if (o.each) o.each(st, Ts, k);
  }
  S.games = (S.games || 0) + 1; S.moves = (S.moves || 0) + k;
  return { st, Ts, bad };
}

module.exports = { E, AI, AD, CC, broken, faults, game, mulberry, sum };

if (require.main === module) {
  const [N = 20, n = 4, lv = 'easy,medium,hard', seed = 1, trade] = process.argv.slice(2), S = {}; let bad = 0;
  const t0 = Date.now();
  for (let i = 0; i < +N; i++) { const r = game({ n: +n, levels: lv.split(','), seed: +seed + i, stats: S, rules: trade ? { trade } : {} }); bad += r.bad.length; if (r.bad.length && bad < 40) console.log('seed', +seed + i, r.bad.slice(0, 5)); }
  console.log(JSON.stringify({ players: +n, levels: lv, games: S.games, moves: S.moves, looks: S.looks, violations: bad, confirmed: +(100 * S.known / S.cards).toFixed(1) + '%', everythingKnown: +(100 * S.clear / S.looks).toFixed(1) + '%', boundsOnly: +(100 * S.about / S.looks).toFixed(2) + '%', maxWorlds: S.maxWorlds, msMean: +(S.ms / S.looks).toFixed(3), msTop: +S.top.toFixed(1), over5ms: +(100 * S.slow / S.looks || 0).toFixed(2) + '%', worlds_1_3_10_30_100_300_1000plus__bounds: S.hist, seconds: (Date.now() - t0) / 1000 | 0 }));
}
