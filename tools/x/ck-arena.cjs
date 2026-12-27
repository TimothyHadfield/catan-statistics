// Cities and Knights: one computer A against n-1 computers B, all Hard, the seat rotating over the same board.
//   node tools/x/ck-arena.cjs --games 400 [--n 4] [--seed 1] [--a js/x/ck-ai.js] [--b tests/ck-ai-old.js] [--ap W=4,net=nets/a.json] [--bp ...] [--stats]
//   --range 0 100 = only those game numbers (slices of one run), --out file.json, --merge file file ... = add slices up
// --ap/--bp = tuning numbers for that side only (each side is loaded as its own copy of its file). Same file twice = about 1/n.
'use strict';
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '../..');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1]; };
function wilson(w, n) { const z = 1.96, p = w / n, d = 1 + z * z / n, c = p + z * z / (2 * n), h = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)); return [(c - h) / d, (c + h) / d]; }
const pct = x => (100 * x).toFixed(1);
const line = R => { const [a, b] = wilson(R.wins, R.games); return `${pct(R.wins / R.games)}% (${pct(a)}-${pct(b)}) = ${R.wins}/${R.games}, n=${R.n}, turns ${(R.turns / R.games).toFixed(1)}, refused ${R.refused}, timeouts ${R.timeout}, A ${(R.msA / R.movesA).toFixed(1)} ms/move max ${R.maxA.toFixed(0)}, over 300 ms ${R.slow}, B ${(R.msB / R.movesB).toFixed(1)} ms/move`; };
const table = R => Object.keys(Object.assign({}, R.A, R.B)).sort().map(k => `${k.padEnd(16)} A ${((R.A[k] || 0) / R.games).toFixed(2).padStart(7)}   B ${((R.B[k] || 0) / R.games / (R.n - 1)).toFixed(2).padStart(7)}`).join('\n');
function add(a, b) { for (const k of Object.keys(b)) if (typeof b[k] === 'number') a[k] = k === 'maxA' ? Math.max(a[k] || 0, b[k]) : k === 'n' ? b[k] : (a[k] || 0) + b[k]; else if (b[k] && typeof b[k] === 'object') add(a[k] = a[k] || {}, b[k]); return a; }

if (process.argv.includes('--merge')) {
  const R = {}; process.argv.slice(process.argv.indexOf('--merge') + 1).filter(f => f.endsWith('.json')).forEach(f => add(R, JSON.parse(fs.readFileSync(f, 'utf8'))));
  console.log(line(R) + (R.from ? ' ' + JSON.stringify(R.from) : '')); console.log(table(R)); process.exit(0);
}

const E = require(path.join(ROOT, 'js/engine.js')), CG = require(path.join(ROOT, 'js/adapter.js')), T = require(path.join(ROOT, 'js/x/ck.js'));
const { mulberry } = require(path.join(ROOT, 'tests/x-base-kit.cjs'));
const settings = s => Object.fromEntries(s.split(',').map(x => { const [k, v] = x.split('='); return [k, v === 'null' ? null : isNaN(+v) ? v : +v]; }));
function load(file, params) {
  const f = require.resolve(path.resolve(ROOT, file)); delete require.cache[f]; const m = require(f); delete require.cache[f];
  if (params) { if (!m.tune) throw new Error(file + ' has no tuning numbers'); m.tune(settings(params)); }
  return m;
}
const A = load(arg('a', 'js/x/ck-ai.js'), arg('ap')), B = load(arg('b', 'tests/ck-ai-old.js'), arg('bp'));
let seatA = 0; E.X.ai('ck', { choose: (next, st, p, rng) => (p === seatA ? A : B).choose(next, st, p, rng) });

const n = +arg('n', 4), games = +arg('games', 40), seed = +arg('seed', 1), i0 = process.argv.indexOf('--range'), from = i0 < 0 ? 0 : +process.argv[i0 + 1], to = i0 < 0 ? games : +process.argv[i0 + 2];
const R = { n, games: 0, wins: 0, turns: 0, refused: 0, timeout: 0, msA: 0, movesA: 0, maxA: 0, slow: 0, msB: 0, movesB: 0, A: {}, B: {}, from: {} }; // from: wins by seat, counted from A's (win+1 = the seat after it)
const t0 = Date.now();
for (let i = from; i < to; i++) {
  seatA = i % n; const g = Math.floor(i / n), rng = mulberry((seed * 100003 + i) * 7919), seats = Array.from({ length: n }, (_, k) => ({ name: 'P' + k, kind: 'cpu', level: 'hard' }));
  let st = E.newGame(seats, { vp: 13, first: g % n, x: { ck: {} } }, (seed * 1000003 + g * 97) >>> 0); st.stats = null;
  const C = seats.map(() => ({})), up = (p, k, c) => { if (p >= 0) C[p][k] = (C[p][k] || 0) + (c === undefined ? 1 : c); }; let seen = 0, k = 0; const r0 = CG.refused.n;
  while (st.phase !== 'over') {
    const L = E.actors(st), p = L[k++ % L.length], s = process.hrtime.bigint(), m = CG.game.bot({ state: st }, p, rng), ms = Number(process.hrtime.bigint() - s) / 1e6;
    if (p === seatA) { R.msA += ms; R.movesA++; if (ms > R.maxA) R.maxA = ms; if (ms > 300) R.slow++; } else { R.msB += ms; R.movesB++; }
    if (m.t === 'end') { const h = E.sum(st.players[p].res); up(p, 'endCards', h); if (h > E.handLimit(st, p)) up(p, 'endOver'); up(p, 'ends'); }
    st = E.apply(st, p, m);
    for (const e of st.log) if (e.n > seen) {
      seen = e.n;
      if (e.k === 'ck.improve') { up(e.p, 'improve'); if (e.lvl === 3 || e.lvl === 4 || e.lvl === 5) { up(e.p, 'lvl' + e.lvl); } }
      else if (e.k === 'ck.play') up(e.p, 'play.' + e.card);
      else if (e.k === 'ck.attack') { e.by.forEach((x, q) => up(q, 'atkStr', x)); e.by.forEach((x, q) => up(q, e.win ? 'atkHeld' : 'atkLost')); if (e.win) up(e.hero, 'hero'); }
      else if (e.k === 'ck.metro') { up(e.p, 'metro'); up(e.from, 'metroLost'); }
      else if (e.k === 'discard') up(e.p, 'discCards', e.c);
      else if (e.k === 'robber') { up(e.from, 'robbed'); up(e.p, 'robs'); }
      else if (e.k === 'ck.displace') { up(e.p, 'displace'); up(e.q, 'pushed'); }
      else if (e.k === 'deal') { up(e.p, 'deals'); up(e.with, 'dealsFor'); }
      else if (e.k === 'roll' || e.k === 'gain') { if (e.gain) e.gain.forEach((x, q) => { up(q, 'got', E.sum(x)); up(q, 'gotComm', x[5] + x[6] + x[7]); }); }
      else if (['settle', 'city', 'road', 'ck.recruit', 'ck.promote', 'ck.activate', 'ck.chase', 'ck.move', 'ck.fall', 'ck.toss', 'ck.wall', 'ck.draw', 'bank', 'offer'].includes(e.k)) up(e.p, e.k);
    }
  }
  seats.forEach((_, p) => {
    const D = st.x.ck, c = C[p]; c.points = E.vp(st, p); c.pMetro = 2 * D.metro.filter(m => m && m.p === p).length; c.pDef = D.def[p]; c.pRoad = st.longest.p === p ? 2 : 0; c.pMerch = D.merch.p === p ? 1 : 0; c.pCards = D.pts[p].length; c.pTown = T.corners(st, p, 1).length; c.pCity = 2 * T.corners(st, p, 2).length; c.leftHand = E.sum(st.players[p].res); c.leftCards = D.hand[p].length;
    add(p === seatA ? R.A : R.B, c);
  });
  R.games++; R.turns += st.turns; if (st.winner === seatA) R.wins++; if (st.winner >= 0) { const o = 'win+' + (st.winner - seatA + n) % n; R.from[o] = (R.from[o] || 0) + 1; } R.refused += CG.refused.n - r0; if (st.turns >= st.rules.maxTurns) R.timeout++;
  if (CG.refused.n > r0) console.log('refused', JSON.stringify(CG.refused.last));
  if (process.argv.includes('--v') || R.games % 100 === 0) console.log(R.games, line(R), ((Date.now() - t0) / 1000).toFixed(0) + ' s');
}
console.log(line(R)); if (process.argv.includes('--stats')) console.log(table(R));
if (arg('out')) { fs.mkdirSync(path.dirname(arg('out')), { recursive: true }); fs.writeFileSync(arg('out'), JSON.stringify(R)); }
