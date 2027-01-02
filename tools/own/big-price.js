// What a look-ahead would cost at 5 and 6 players (docs/big-look-plan.md, step 1: the price before anything is built). Nothing here is a strength result.
//   node tools/own/big-price.js net FILE                     can Master's network take in 5 or 6 seats? (FILE = net.bin)
//   node tools/own/big-price.js clock SEED GAMES [WORKERS] [5|6]   how many made-up tables a look gets by the page's clock, 5 and 6 players apart, by how a table is played on
// clock: whole games of today's computer give every wait of one seat (pauses, thinking that stays as it is, decisions worth a look), then
// positions of those games are played on by WORKERS threads at once. ms here are this computer's, on battery or not: say so beside them.
'use strict';
const fs = require('fs'), path = require('path'), WT = require('worker_threads'), E = require('../../js/engine.js'), X = require('../../js/expert.js'), AD = require('../../js/adapter.js'), { mulberry } = require('../../tests/arena.js');
const CLOCK = { limit: 12800, tick: 260, roll: 350 }; // js/own/look-clock.js LIMIT, and the pauses at Fast in js/app.js scheduleBots
const CLOSE = 2; // a decision is worth a look if the second best plan is within 2 points of today's score (40 x log of the win chance: 5% of the chance)
const FORMS = { 'itself, 2 rounds': ['b12/r0', 2], 'itself, 1 round': ['b12/r0', 1], 'itself with one line a plan and no offers, 1 round': ['b1/r0/notrade', 1] };
const seats = n => Array.from({ length: n }, (_, i) => ({ name: 'P' + i, kind: 'cpu', level: 'expert' })), ms = () => performance.now(), copy = x => JSON.parse(JSON.stringify(x));
const at = (l, q) => { const s = l.slice().sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(q * s.length))] : NaN; }, mean = l => l.reduce((a, b) => a + b, 0) / Math.max(1, l.length), r1 = x => +x.toFixed(1);
/** Games one look plays: 4 answers, the worse half dropped at a quarter and at half of the tables (own-deep.js ranking). */
const games = (C, n) => n / 4 * C + n / 4 * Math.max(2, C / 2) + n / 2 * 2;

function net(file) {
  const N = require('../../js/own/own-encode.js'), Net = require('../../js/own/own-net.js'), P = require('../../js/own/own-player.js'), b = fs.readFileSync(path.resolve(file)), ai = P.make(P.brain(Net.load(b.buffer.slice(b.byteOffset, b.byteOffset + b.length))));
  for (const n of [4, 5, 6]) {
    const st = E.newGame(seats(n), {}, 5129), g = E.geo(st); let first; try { first = JSON.stringify(ai.choose(st, st.order[0], null, {})); } catch (e) { first = 'STOPS: ' + e.message; }
    console.log(`${n} players: ${g.V.length + g.HEXES.length + n + 1} tokens (room for 100); first move: ${first}; knows the extra build step: ${N.SCHEMA.phases.includes('build')}`);
  }
}

// whole games; waits = what one seat sits through between two of its turns
function play(n, seed, count) {
  const waits = [], spots = []; let sc = null, turns = 0; X._t.setProbe(x => { if (x.sc) sc = x; });
  for (let g = 0; g < count; g++) {
    let st = E.newGame(seats(n), {}, (seed * 100003 + g) >>> 0); const rng = seats(n).map((_, i) => mulberry(seed + g * 31 + i)), ctx = seats(n).map(() => ({ memory: new Map(), key: 'g' })), me = g % n; let w = null, tick = '';
    while (st.phase !== 'over') {
      const p = E.actors(st)[0], group = st.phase === 'trade' && st.offer.stage === 'ask' ? 'ask' : st.phase === 'discard' ? 'discard' : '';
      if (st.phase === 'roll' && st.turn === me) { if (w) waits.push(w); w = null; }
      if (st.turn !== me && st.phase !== 'setup') w = w || { pause: 0, rest: 0, looks: 0, all: 0 };
      if (st.phase === 'main' && st.turns % 9 === 4 && (!spots.length || spots[spots.length - 1].turns !== st.turns)) spots.push({ ...copy({ ...st, hist: undefined, histVp: undefined }), me: p });
      sc = null; const t0 = ms(), phase = st.phase, a = X.choose(st, p, rng[p], ctx[p]), t = ms() - t0;
      if (w && p !== me) {
        if (!group || group !== tick) w.pause += CLOCK.tick; if (phase === 'discard' || phase === 'robber' || phase === 'main') { const e = st.log[st.log.length - 1]; if (e && e.k === 'roll') w.pause += CLOCK.roll; }
        w.rest += t; if (phase === 'main' || phase === 'build') { w.all++; const l = sc && !sc.open ? sc.sc.map(x => x.v).sort((x, y) => y - x) : []; if (l.length > 1 && l[0] - l[1] < CLOSE) w.looks++; }
      }
      tick = group; st = E.apply(st, p, a); for (let q = 0; q < n; q++) X.observe(st, q, ctx[q]);
    }
    turns += st.turns;
  }
  X._t.setProbe(null); return { waits, spots, turns: turns / count };
}
// one made-up copy of a position, played on by the computer itself with few lines until the rounds-th next turn of the seat that looks
function playOn(st, kn, rounds, rng) {
  const p = st.me, vw = AD.seatView(st, p); let s = copy({ ...X._t.sampleWorld(vw, p, X._t.beliefs(vw, p, null), rng), log: [], stats: st.stats }); const ai = playOn[kn] || (playOn[kn] = X.withKnobs(kn)); s.dseed = 1 + Math.floor(rng() * 2e9);
  let seen = 0, moves = 0; while (s.phase !== 'over') { if (s.phase === 'roll' && s.turn === p && ++seen >= rounds) break; const q = E.actors(s)[0]; s = E.apply(s, q, ai.choose(s, q, rng, {})); moves++; }
  return moves;
}
function worker() { const { spots, kn, rounds, until, seed } = WT.workerData, rng = mulberry(seed); let done = 0, moves = 0, t0 = 0, i = seed; for (let k = 0; k < 2; k++) playOn(spots[k % spots.length], kn, rounds, rng); t0 = ms(); while (ms() - t0 < until) { moves += playOn(spots[i++ % spots.length], kn, rounds, rng); done++; } WT.parentPort.postMessage({ done, moves, ms: ms() - t0 }); }
const rate = (spots, [kn, rounds], W) => Promise.all(Array.from({ length: W }, (_, i) => new Promise((ok, no) => { const w = new WT.Worker(__filename, { workerData: { spots, kn, rounds, until: 8000, seed: i * 7 + 1 } }); w.on('message', ok); w.on('error', no); })))
  .then(l => ({ perSecond: l.reduce((a, x) => a + x.done / x.ms * 1000, 0), moves: l.reduce((a, x) => a + x.moves, 0) / l.reduce((a, x) => a + x.done, 0) }));

async function clock(seed, count, W, sizes) {
  for (const n of sizes) {
    const { waits, spots, turns } = play(n, seed, count), g = k => waits.map(w => w[k]);
    console.log(`**${n} players** (${count} games, ${r1(turns)} turns a game, ${waits.length} waits). In one wait, middle / 90% under / longest: pauses ${[0.5, 0.9, 1].map(q => r1(at(g('pause'), q) / 1000)).join(' / ')} s; today's thinking, one core ${[0.5, 0.9, 1].map(q => r1(at(g('rest'), q) / 1000)).join(' / ')} s; build and end decisions ${[0.5, 0.9, 1].map(q => at(g('all'), q)).join(' / ')}, of them close ones ${[0.5, 0.9, 1].map(q => at(g('looks'), q)).join(' / ')}`);
    const left = waits.map(w => Math.max(0, CLOCK.limit - w.pause - w.rest) / Math.max(1, w.looks)); console.log(`   left for a look: ${[0.25, 0.5].map(q => r1(at(left, q))).join(' ms in a quarter of the waits or less, middle ')} ms; waits already over ${CLOCK.limit} ms without any look: ${waits.filter(w => w.pause + w.rest > CLOCK.limit).length}`);
    // kinder reckoning: a look also runs during its own pause (js/app.js starts it then), and all thinking k times as fast as measured here
    const eight = (per, k) => { const ms8 = games(4, 8) / per * 1000 / k, all = waits.map(w => w.pause + w.rest / k + w.looks * Math.max(0, ms8 - CLOCK.tick)); return `${waits.filter((w, i) => w.looks && all[i] <= CLOCK.limit).length} of ${waits.filter(w => w.looks).length} waits have time for 8 tables at every close decision, middle wait ${r1(at(all, 0.5) / 1000)} s, 90% under ${r1(at(all, 0.9) / 1000)} s`; };
    for (const f in FORMS) {
      const one = await rate(spots, FORMS[f], 1), six = await rate(spots, FORMS[f], W), worlds = q => at(left, q) / 1000 * six.perSecond / (games(4, 32) / 32);
      console.log(`   ${f}: ${r1(1000 / one.perSecond)} ms a table on one core, ${r1(six.moves)} moves; ${W} workers ${r1(six.perSecond)} tables a second (${r1(six.perSecond / one.perSecond)}x one); made-up tables a look: a quarter of the waits ${r1(worlds(0.25))} or less, middle ${r1(worlds(0.5))}, best tenth ${r1(worlds(0.9))}. 8 tables at every close decision of a middle wait: ${r1(at(waits.map(w => w.pause + w.rest + w.looks * games(4, 8) / six.perSecond * 1000), 0.5) / 1000)} s, the longest wait ${r1(Math.max(...waits.map(w => w.pause + w.rest + w.looks * games(4, 8) / six.perSecond * 1000)) / 1000)} s`);
      for (const k of [1, 2]) console.log(`      looking during its own pause${k > 1 ? ', everything ' + k + ' times as fast' : ''}: ${eight(six.perSecond, k)}`);
    }
  }
}
if (!WT.isMainThread) worker();
else { const [what, a, b, c, d] = process.argv.slice(2); if (what === 'net') net(a); else if (what === 'clock') clock(+a, +b || 2, +c || 6, d ? [+d] : [5, 6]).catch(e => { console.error(e); process.exit(1); }); else throw new Error('see the top of this file'); }
