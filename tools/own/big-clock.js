// How many made-up tables would a look get at 5 and 6 players with a network of our own there (docs/big-seats-plan.md)? No strength result.
//   node tools/own/big-clock.js WIDE.bin [GAMES] [SEED] [QUESTIONS A MS AT 4 PLAYERS, 6 WORKERS] [SIZES, 4,5,6]
// Whole games of the network itself in every seat give each wait of one seat: pauses at Fast, questions a look could be made at. Made-up tables
// of those games, played on for 1 or 2 rounds by the network, give the questions a table takes. One question's price is timed here at each size
// against 4 players, in turns; the rate is the site's measured one at 4 players, divided by that ratio.
// 4 players with today's limit is the check on the method: the live Master looks at 22 to 25 tables on average.
'use strict';
const B = require('./big-load.js'), { seats, make } = require('./big-net.js'), E = require('../../js/engine.js'), { mulberry } = require('../../tests/arena.js');
const TICK = 260, ROLL = 350, WORK = 2200, MIN = 0.02, LOOKS = 12; // as big-price.js; WORK = what look-clock.js leaves between its limit and the 15 s
// a form of the look-ahead: answers tried at most, no look if the network is surer, rounds played on. a = Master's own (the live one)
const FORMS = { a: { top: 4, sure: 0.9, rounds: 2 }, b: { top: 4, sure: 0.9, rounds: 1 }, c: { top: 3, sure: 0.8, rounds: 1 }, d: { top: 2, sure: 0.7, rounds: 1 } };
const gamesOf = (C, n) => n / 4 * (C + (C < 3 ? C : C / 2 + 0.75) + 2 * (C < 3 ? C : 2.5)); // look-clock.js games
const at = (l, q) => { const s = l.slice().sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(q * s.length))] : NaN; }, r1 = x => +x.toFixed(1), three = l => [0.5, 0.9, 1].map(q => r1(at(l, q))).join(' / ');

function play(net, n, seed, count) {
  const ai = B.Player.make(B.Player.brain(net), { quick: true, limits: [2, 99] }), waits = [], spots = []; let moves = 0, turns = 0;
  for (let g = 0; g < count; g++) {
    let st = E.newGame(seats(n), {}, (seed * 100003 + g) >>> 0), w = null, tick = '', due = [], open = true; const me = g % n;
    const ctx = seats(n).map(() => ({ memory: new Map(), trace: t => { const C = B.Deep.candidates(t, 4, MIN); if (C.length > 1 && open) due.push([C[0].p, C.length, moves]); if (t.pick === B.N.idsOf(t.vw).cancel) open = false; } }));
    while (st.phase !== 'over') {
      const p = B.Deep.actor(st), group = st.phase === 'trade' && st.offer.stage === 'ask' ? 'ask' : st.phase === 'discard' ? 'discard' : '', phase = st.phase;
      if (phase === 'roll' && st.turn === me) { if (w) waits.push(w); w = null; } else if (st.turn !== me && phase !== 'setup') w = w || { pause: 0, asked: [], build: 0 };
      if (phase === 'main' && st.turns % 9 === 4 && p === st.turn && spots.length < 40 && (!spots.length || spots[spots.length - 1].k !== g * 1000 + st.turns)) spots.push({ k: g * 1000 + st.turns, S: JSON.stringify(B.Deep.start(st, p, ctx[p], [2, 99])) });
      due = []; open = true; const a = ai.choose(st, p, null, ctx[p]); moves++;
      if (w && p !== me) { if (!group || group !== tick) w.pause += TICK; const e = st.log[st.log.length - 1]; if (['discard', 'robber', 'main'].includes(phase) && e && e.k === 'roll') w.pause += ROLL; w.asked.push(...due); if (phase === 'build') w.build++; }
      tick = group; st = E.apply(st, p, a); for (let q = 0; q < n; q++) B.Deep.follow(st, q, ctx[q]);
    }
    turns += st.turns;
  }
  return { waits, spots, turns: turns / count, moves: moves / count };
}
// the looks a form makes in a wait, as numbers of answers: at most LOOKS a move
function looksOf(w, f) { const by = {}; return w.asked.filter(([p, , m]) => p < f.sure && (by[m] = (by[m] || 0) + 1) <= LOOKS).map(([, c]) => Math.min(c, f.top)); }

function main() {
  const v = process.argv, net = B.Net.load(B.buffer(v[2])), count = +v[3] || 6, seed = +v[4] || 5129, rate = +v[5] || 2, x4 = make(40, 4, 3).X;
  for (const n of (v[6] || '4,5,6').split(',').map(Number)) {
    const { waits, spots, turns, moves } = play(net, n, seed, count), deep = B.Deep.make(net, {}), rng = mulberry(seed), per = {}, g = n > 4 ? E.BIG : E.G, xn = make(40, n, 3).X, best = [Infinity, Infinity];
    const starts = spots.map(s => { const S = JSON.parse(s.S); return [S, [0, 1].map(() => B.Deep.world(S, rng))]; });
    for (const r of [1, 2]) { const c0 = deep.counter.calls; let tables = 0; for (const [S, W] of starts) for (const w of W) { deep.playout(w, S, [], [r], false); tables++; } per[r] = (deep.counter.calls - c0) / tables; }
    for (let k = 0; k < 12; k++) [[x4, E.G, 4], [xn, g, n]].forEach(([X, G, m], i) => { const t = performance.now(); for (const x of X) net.run(x, G, m); best[i] = Math.min(best[i], (performance.now() - t) / X.length); });
    const ratio = n === 4 ? 1 : best[1] / best[0], q = rate / ratio; // questions a ms
    console.log(`**${n} players** (${count} games, ${r1(turns)} turns and ${r1(moves)} moves a game, ${waits.length} waits). One wait, middle / 90% under / longest: pauses ${three(waits.map(w => w.pause / 1000))} s, moves in the building phase ${three(waits.map(w => w.build))}. A table played on takes ${r1(per[1])} questions for 1 round, ${r1(per[2])} for 2; a question ${best[1].toFixed(2)} ms here, ${ratio.toFixed(2)}x the 4-player one`);
    for (const [name, f] of Object.entries(FORMS)) for (const limit of n === 4 ? [15000] : [15000, 22500]) {
      const all = waits.map(w => ({ w, l: looksOf(w, f) })).filter(y => y.l.length), room = all.map(({ w, l }) => (Math.max(0, limit - WORK - w.pause) + l.length * TICK) / (l.reduce((a, C) => a + gamesOf(C, 1), 0) * per[f.rounds] / q)); // tables every look of the wait can have
      console.log(`   form ${name} (top ${f.top}, under ${100 * f.sure}% sure, ${f.rounds} round${f.rounds > 1 ? 's' : ''}), limit ${limit / 1000} s: looks a wait ${three(all.map(y => y.l.length))}; tables a look ${[0, 0.1, 0.25, 0.5].map((z, i) => ['worst wait', 'tenth', 'quarter', 'middle'][i] + ' ' + r1(Math.min(99, at(room, z)))).join(', ')}; waits with 8 or more ${r1(100 * room.filter(y => y >= 8).length / room.length)}%, 16 or more ${r1(100 * room.filter(y => y >= 16).length / room.length)}%; of all looks ${r1(100 * all.reduce((a, y, i) => a + y.l.length * Math.min(1, room[i] / 8), 0) / all.reduce((a, y) => a + y.l.length, 0))}% can have 8, the rest 0; capped at 32 on average ${r1(room.reduce((a, y) => a + Math.min(32, y), 0) / room.length)}`);
    }
  }
}
main();
