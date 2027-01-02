// Expansion games: one computer A against n-1 computers B, all Hard, the seat rotating over the same board.
//   node tools/x/ck-arena.cjs [--x ck|sea] --games 400 [--n 4] [--seed 1] [--a js/x/ck-ai.js] [--b tests/ck-ai-old.js] [--ap W=4,net=nets/a.json] [--bp ...] [--stats]
//   --x sea [--scen fog] = Islands, every map in turn (or one), with the wins per map
//   --range 0 100 = only those game numbers (slices of one run), --out file.json, --merge file file ... = add slices up
//   --slow file = keep the positions that took over 300 ms, to look at them again (--again file)
// --ap/--bp = tuning numbers for that side only (each side is loaded as its own copy of its file). Same file twice = about 1/n.
'use strict';
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '../..');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1]; };
function wilson(w, n) { const z = 1.96, p = w / n, d = 1 + z * z / n, c = p + z * z / (2 * n), h = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)); return [(c - h) / d, (c + h) / d]; }
const pct = x => (100 * x).toFixed(1);
const line = R => { const [a, b] = wilson(R.wins, R.games); return `${pct(R.wins / R.games)}% (${pct(a)}-${pct(b)}) = ${R.wins}/${R.games}, n=${R.n}, turns ${(R.turns / R.games).toFixed(1)}, refused ${R.refused}, timeouts ${R.timeout}, ${R.bad ? 'BAD GAMES ' + R.bad + ', ' : ''}A ${(R.msA / R.movesA).toFixed(1)} ms/move max ${R.maxA.toFixed(0)}, over 300 ms ${R.slow}, B ${(R.msB / R.movesB).toFixed(1)} ms/move`; };
const table = R => Object.keys(Object.assign({}, R.A, R.B)).sort().map(k => `${k.padEnd(16)} A ${((R.A[k] || 0) / R.games).toFixed(2).padStart(7)}   B ${((R.B[k] || 0) / R.games / (R.n - 1)).toFixed(2).padStart(7)}`).join('\n');
const maps = R => Object.keys(R.maps || {}).map(k => { const m = R.maps[k], [a, b] = wilson(m.wins, m.games); return `  ${k.padEnd(8)} ${pct(m.wins / m.games).padStart(5)}% (${pct(a)}-${pct(b)}) ${m.wins}/${m.games}, turns ${(m.turns / m.games).toFixed(0)}, timeouts ${m.timeout}`; }).join('\n');
function add(a, b) { for (const k of Object.keys(b)) if (typeof b[k] === 'number') a[k] = k === 'maxA' ? Math.max(a[k] || 0, b[k]) : k === 'n' ? b[k] : (a[k] || 0) + b[k]; else if (b[k] && typeof b[k] === 'object') add(a[k] = a[k] || {}, b[k]); return a; }
const looks = R => { const L = R.look; return L ? `\n  looks ${L.looks} (${(L.looks / R.ownTurns).toFixed(2)} an own turn), another move in ${L.changed}, made-up rounds ${L.playouts} of ${(L.steps / L.playouts).toFixed(1)} moves, broken moves in them ${L.broken}, left out ${L.skipped}; A ${(R.msA / R.ownTurns / 1000).toFixed(2)} s an own turn\n  ` + Object.keys(L.kinds).map(k => `${k}: ${L.kinds[k].looks} looks, ${(L.kinds[k].ms / L.kinds[k].looks / 1000).toFixed(2)} s each, ${L.kinds[k].changed} changed`).join('; ') + Object.keys(R.drawn || {}).map(k => { const d = R.drawn[k], t = d.t8 + d.t4 + d.t0; return `\n  drawn ${k}: ${t} looks, 8 tables ${pct(d.t8 / t)}%, 4 ${pct(d.t4 / t)}%, none ${pct(d.t0 / t)}%`; }).join('') : ''; };
const say = R => line(R) + (R.maps ? '\n' + maps(R) : '') + looks(R);

if (process.argv.includes('--merge')) {
  const R = {}; process.argv.slice(process.argv.indexOf('--merge') + 1).filter(f => f.endsWith('.json')).forEach(f => add(R, JSON.parse(fs.readFileSync(f, 'utf8'))));
  console.log(line(R) + (R.from ? ' ' + JSON.stringify(R.from) : '') + (R.maps ? '\n' + maps(R) : '') + looks(R)); console.log(table(R)); process.exit(0);
}

const KIT = require('./kits.cjs').kits[arg('x', 'ck')], E = require(path.join(ROOT, 'js/engine.js')), CG = require(path.join(ROOT, 'js/adapter.js')); require(path.join(ROOT, `js/x/${KIT.key}.js`));
const { mulberry } = require(path.join(ROOT, 'tests/x-base-kit.cjs'));
const settings = s => Object.fromEntries(s.split(',').map(x => { const [k, v] = x.split('='); return [k, v === 'null' ? null : isNaN(+v) ? v : +v]; }));
function load(file, params) {
  const f = require.resolve(path.resolve(ROOT, file)); delete require.cache[f]; const m = require(f); delete require.cache[f];
  if (params) { if (!m.tune) throw new Error(file + ' has no tuning numbers'); m.tune(settings(params)); }
  return m;
}
// --look worlds=16,top=4,... : A = today's computer with the look-ahead of tb-look.cjs (a test, only --x tb)
// --shares traders:221/62/78,fish:... : each look draws 8, 4 or 0 tables from its board's shares (look-tables.cjs drawn), by a generator of its own
// --trail : a checksum of every move of every game in the result, to compare runs
const LOOK = arg('look') ? require('./tb-look.cjs').make(Object.assign({ ai: arg('a', KIT.ai) }, settings(arg('look')))) : null, SHARES = LOOK && arg('shares') ? require('./look-tables.cjs').sharesOf(arg('shares')) : null, A = LOOK || load(arg('a', KIT.ai), arg('ap')), B = load(arg('b', KIT.old), arg('bp'));
let seatA = 0, ctx; E.X.ai(KIT.key, { choose: (next, st, p, rng) => (p === seatA ? A.choose(next, st, p, rng, ctx) : B.choose(next, st, p, rng)) });
const TRAIL = process.argv.includes('--trail'), timed = f => { const s = process.hrtime.bigint(), m = f(); return [m, Number(process.hrtime.bigint() - s) / 1e6]; };

if (arg('again')) { // the slow positions once more, five times each
  for (const o of JSON.parse(fs.readFileSync(arg('again'), 'utf8'))) { seatA = o.p; console.log(o.st.phase, o.scen || '', 'n=' + o.st.n, 'first time', o.ms.toFixed(0), 'ms, again', [1, 2, 3, 4, 5].map(k => timed(() => CG.game.bot({ state: JSON.parse(JSON.stringify(o.st)) }, o.p, mulberry(k)))[1].toFixed(0)).join(' ')); }
  process.exit(0);
}

const n = +arg('n', 4), games = +arg('games', 40), seed = +arg('seed', 1), i0 = process.argv.indexOf('--range'), from = i0 < 0 ? 0 : +process.argv[i0 + 1], to = i0 < 0 ? games : +process.argv[i0 + 2];
const R = { n, games: 0, wins: 0, turns: 0, refused: 0, timeout: 0, msA: 0, movesA: 0, maxA: 0, slow: 0, msB: 0, movesB: 0, A: {}, B: {}, from: {} }, slow = []; // from: wins by seat, counted from A's (win+1 = the seat after it)
const t0 = Date.now();
for (let i = from; i < to; i++) try { play(i); } catch (e) { R.bad = (R.bad || 0) + 1; console.log('BAD GAME', i, e.stack); } // left out of the games, counted and shown
function play(i) {
  seatA = i % n; const g = Math.floor(i / n), rng = mulberry((seed * 100003 + i) * 7919), seats = Array.from({ length: n }, (_, k) => ({ name: 'P' + k, kind: 'cpu', level: 'hard' })), G = KIT.game({ g, n, seed, scen: arg('scen') });
  if (SHARES) { const S = SHARES[G.name] || SHARES['*']; if (!S) { console.error('no shares for ' + G.name); process.exit(1); } ctx = require('./look-tables.cjs').drawn(S, (Math.imul(seed, 73856093) ^ Math.imul(i + 1, 19349663)) >>> 0); } let trail = 0;
  let st = E.newGame(seats, Object.assign({ first: G.first }, G.rules), (seed * 1000003 + g * 97) >>> 0); st.stats = null;
  const C = seats.map(() => ({})), up = (p, k, c) => { if (C[p]) C[p][k] = (C[p][k] || 0) + (c === undefined ? 1 : c); }; let seen = 0, k = 0; const r0 = CG.refused.n;
  while (st.phase !== 'over') {
    const L = E.actors(st), p = L[k++ % L.length], [m, ms] = timed(() => CG.game.bot({ state: st }, p, rng));
    if (p === seatA) { R.msA += ms; R.movesA++; if (ms > R.maxA) R.maxA = ms; if (ms > 300) { R.slow++; if (arg('slow') && slow.length < 40) slow.push({ st: JSON.parse(JSON.stringify(Object.assign({}, st, { log: [], hist: undefined, histVp: undefined }))), p, ms, scen: G.name }); } } else { R.msB += ms; R.movesB++; }
    if (m.t === 'end') { const h = E.sum(st.players[p].res); up(p, 'endCards', h); if (h > E.handLimit(st, p)) up(p, 'endOver'); up(p, 'ends'); }
    if (TRAIL) for (const c of p + JSON.stringify(m)) trail = (Math.imul(trail, 31) + c.charCodeAt(0)) >>> 0;
    st = E.apply(st, p, m);
    for (const e of st.log) if (e.n > seen) {
      seen = e.n; KIT.note(e, up);
      if (e.k === 'discard') up(e.p, 'discCards', e.c);
      else if (e.k === 'robber') { up(e.from, 'robbed'); up(e.p, 'robs'); }
      else if (e.k === 'deal') { up(e.p, 'deals'); up(e.with, 'dealsFor'); }
    }
  }
  seats.forEach((_, p) => { KIT.final(st, p, C[p]); add(p === seatA ? R.A : R.B, C[p]); });
  const late = st.turns >= st.rules.maxTurns ? 1 : 0, won = st.winner === seatA ? 1 : 0;
  R.games++; R.turns += st.turns; R.wins += won; if (st.winner >= 0) { const o = 'win+' + (st.winner - seatA + n) % n; R.from[o] = (R.from[o] || 0) + 1; } R.refused += CG.refused.n - r0; R.timeout += late;
  if (G.name) add((R.maps = R.maps || {})[G.name] = R.maps[G.name] || {}, { games: 1, wins: won, turns: st.turns, timeout: late });
  if (CG.refused.n > r0) console.log('refused', G.name || '', JSON.stringify(CG.refused.last));
  if (TRAIL) (R.trail = R.trail || {})['g' + i] = trail;
  if (SHARES) add((R.drawn = R.drawn || {})[G.name || '*'] = R.drawn[G.name || '*'] || {}, ctx.counts);
  if (LOOK) { R.ownTurns = (R.ownTurns || 0) + (C[seatA].ends || 0); R.look = LOOK.stats; if (arg('out')) save(); } // a look-ahead game takes minutes: what is done is kept
  if (process.argv.includes('--v') || R.games % 100 === 0) console.log(R.games, line(R), ((Date.now() - t0) / 1000).toFixed(0) + ' s');
}
function save() { fs.mkdirSync(path.dirname(arg('out')), { recursive: true }); fs.writeFileSync(arg('out'), JSON.stringify(R)); }
if (R.bad) { console.log(`::warning::${R.bad} of ${to - from} games broke`); if (R.bad > Math.max(3, 0.02 * (to - from))) process.exitCode = 1; }
console.log(say(R)); if (process.argv.includes('--stats')) console.log(table(R));
if (arg('slow') && slow.length) fs.writeFileSync(arg('slow'), JSON.stringify(slow));
if (arg('out')) save();
