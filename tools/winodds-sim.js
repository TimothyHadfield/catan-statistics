// Ground truth for the win-odds estimate (docs/win-odds-plan.md): deal a random board, let computers place
// the starting towns and roads (a mix of Hard / Medium / Easy picks, plus some random corners, so weak and
// strong starts both show up), then play the rest of the game out K times with Hard computers for everyone
// (new dice and a new card deck each time). Writes one JSON line per start: features, turn order, wins.
//   node tools/winodds-sim.js <players> <starts> <playouts> <seedBase> <out.jsonl> [workers]
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
const fs = require('fs');
const E = require('../js/engine.js');
const AI = require('../js/ai.js');
const WO = require('../js/winodds.js');

function mulberry(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const LEVELS = ['hard', 'hard', 'medium', 'medium', 'easy'];

function start(n, seed) {
  const rng = mulberry(seed * 13 + 5);
  const lv = Array.from({ length: n }, () => LEVELS[Math.floor(rng() * LEVELS.length)]);
  const wild = Array.from({ length: n }, () => (rng() < 0.3 ? 0.5 : 0.1)); // chance a pick is a random open corner
  let st = E.newGame(lv.map((l, i) => ({ name: 'P' + i, kind: 'cpu', level: l })), { first: Math.floor(rng() * n) }, seed);
  while (st.phase === 'setup') {
    const p = E.actors(st)[0];
    let a = AI.choose(st, p, rng);
    if (a.t === 'settle' && rng() < wild[p]) { const sp = E.setupSpots(st); a = { t: 'settle', v: sp[Math.floor(rng() * sp.length)] }; }
    st = E.apply(st, p, a);
  }
  st.players.forEach(P => { P.level = 'hard'; });
  return st;
}

function playout(st0, seed) {
  const st = JSON.parse(JSON.stringify(st0)), rng = mulberry(seed);
  st.seed = (seed * 2654435761) >>> 0 || 1;
  for (let i = st.deck.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [st.deck[i], st.deck[j]] = [st.deck[j], st.deck[i]]; }
  let s = st, moves = 0;
  while (s.phase !== 'over') { const p = E.actors(s)[0]; s = E.apply(s, p, AI.choose(s, p, rng)); if (++moves > 30000) return -1; }
  return s.winner;
}

function one(n, seed, K) {
  const st = start(n, seed), Gm = E.geo(st);
  const order = st.order.slice(0, n); // turn order, first player first
  const fx = WO.features(Object.assign(WO.fromEngine(st, Gm, E.pips), { players: order }));
  const wins = new Array(n).fill(0); let done = 0;
  for (let k = 0; k < K; k++) { const w = playout(st, seed * 1000 + k + 1); if (w >= 0) { wins[w]++; done++; } }
  // rows in turn order: x = features, w = wins of that seat
  return { n, seed, K: done, x: order.map(p => fx[p]), w: order.map(p => wins[p]) };
}

if (isMainThread) {
  const [n, starts, K, base, out, workers = 8] = process.argv.slice(2);
  const N = +n, S = +starts, KK = +K, B = +base, Wn = +workers;
  const t0 = Date.now(); let left = Wn, lines = 0;
  const ws = fs.createWriteStream(out);
  for (let w = 0; w < Wn; w++) {
    const wk = new Worker(__filename, { workerData: { n: N, K: KK, seeds: Array.from({ length: S }, (_, i) => B + i).filter((_, i) => i % Wn === w) } });
    wk.on('message', m => { ws.write(JSON.stringify(m) + '\n'); if (++lines % 50 === 0) console.log(lines + '/' + S, Math.round((Date.now() - t0) / 1000) + 's'); });
    wk.on('exit', () => { if (--left === 0) { ws.end(); console.log('done', lines, Math.round((Date.now() - t0) / 1000) + 's'); } });
    wk.on('error', e => console.error(e));
  }
} else {
  const { n, K, seeds } = workerData;
  seeds.forEach(s => parentPort.postMessage(one(n, s, K)));
}
