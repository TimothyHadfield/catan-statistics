// How many made-up tables would a look get at 5 and 6 players with a network of our own there (docs/big-seats-plan.md)? No strength result.
//   node tools/own/big-clock.js WIDE.bin [GAMES] [SEED] [QUESTIONS A MS AT 4 PLAYERS, 6 WORKERS]
// Whole games of the network itself in every seat give each wait of one seat: pauses at Fast, looks that would be due (own-deep.js rules:
// at most 4 answers with 2% or more, none at 90% sure, 12 a move). Made-up tables of those games, played on for 2 rounds by the network, give the
// questions a table takes. One question's price is timed here at each size; the rate is the site's measured one at 4 players, divided by the ratio.
// 4 players with today's limit is the check on the method: the live Master looks at 22 to 25 tables on average.
'use strict';
const B = require('./big-load.js'), { seats } = require('./big-net.js'), E = require('../../js/engine.js'), { mulberry } = require('../../tests/arena.js');
const TICK = 260, ROLL = 350, WORK = 2200, FORM = { top: 4, min: 0.02, sure: 0.9, looks: 12 }; // as big-price.js; WORK = what look-clock.js leaves between its limit and the 15 s
const gamesOf = (C, n) => n / 4 * (C + (C < 3 ? C : C / 2 + 0.75) + 2 * (C < 3 ? C : 2.5)); // look-clock.js games
const at = (l, q) => { const s = l.slice().sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(q * s.length))] : NaN; }, r1 = x => +x.toFixed(1), three = (l, k = 1) => [0.5, 0.9, 1].map(q => r1(at(l, q) * k)).join(' / ');

function play(net, n, seed, count) {
  const ai = B.Player.make(B.Player.brain(net), { quick: true, limits: [2, 99] }), waits = [], spots = []; let moves = 0, turns = 0;
  for (let g = 0; g < count; g++) {
    let st = E.newGame(seats(n), {}, (seed * 100003 + g) >>> 0), w = null, tick = '', due = [], left = 0; const me = g % n;
    const ctx = seats(n).map(() => ({ memory: new Map(), trace: t => { const C = B.Deep.candidates(t, FORM.top, FORM.min); if (C.length > 1 && C[0].p < FORM.sure && left > 0) { left--; due.push(C.length); } if (t.pick === B.N.idsOf(t.vw).cancel) left = 0; } }));
    while (st.phase !== 'over') {
      const p = B.Deep.actor(st), group = st.phase === 'trade' && st.offer.stage === 'ask' ? 'ask' : st.phase === 'discard' ? 'discard' : '', phase = st.phase;
      if (phase === 'roll' && st.turn === me) { if (w) waits.push(w); w = null; } else if (st.turn !== me && phase !== 'setup') w = w || { pause: 0, looks: [], build: 0 };
      if (phase === 'main' && st.turns % 9 === 4 && p === st.turn && spots.length < 40 && (!spots.length || spots[spots.length - 1].k !== g * 1000 + st.turns)) spots.push({ k: g * 1000 + st.turns, S: JSON.stringify(B.Deep.start(st, p, ctx[p], [2, 99])) });
      due = []; left = FORM.looks; const a = ai.choose(st, p, null, ctx[p]); moves++;
      if (w && p !== me) { if (!group || group !== tick) w.pause += TICK; const e = st.log[st.log.length - 1]; if (['discard', 'robber', 'main'].includes(phase) && e && e.k === 'roll') w.pause += ROLL; w.looks.push(...due); if (phase === 'build') w.build++; }
      tick = group; st = E.apply(st, p, a); for (let q = 0; q < n; q++) B.Deep.follow(st, q, ctx[q]);
    }
    turns += st.turns;
  }
  return { waits, spots, turns: turns / count, moves: moves / count };
}
function main() {
  const [file, count, seed, rate] = [process.argv[2], +process.argv[3] || 6, +process.argv[4] || 5129, +process.argv[5] || 2], net = B.Net.load(B.buffer(file)); let base = 0;
  for (const n of [4, 5, 6]) {
    const { waits, spots, turns, moves } = play(net, n, seed, count), deep = B.Deep.make(net, {}), rng = mulberry(seed); let c0 = deep.counter.calls, tables = 0;
    for (const s of spots) { const S = JSON.parse(s.S); for (let k = 0; k < 2; k++) { deep.playout(B.Deep.world(S, rng), S, [], [2], false); tables++; } } const per = (deep.counter.calls - c0) / tables;
    const g = n > 4 ? E.BIG : E.G, x = require('./big-net.js').make(40, n, 3).X; let best = Infinity; for (let k = 0; k < 12; k++) { const t = performance.now(); for (const v of x) net.run(v, g, n); best = Math.min(best, (performance.now() - t) / x.length); } base = base || best;
    const q = rate / (best / base), pause = waits.map(w => w.pause / 1000); // questions a ms
    console.log(`**${n} players** (${count} games, ${r1(turns)} turns and ${r1(moves)} moves a game, ${waits.length} waits). One wait, middle / 90% under / longest: pauses ${three(pause)} s, looks due ${three(waits.map(w => w.looks.length))}, moves in the building phase ${three(waits.map(w => w.build))}. A table played on for 2 rounds: ${r1(per)} questions; a question ${best.toFixed(2)} ms here, ${(best / base).toFixed(2)}x the 4-player one`);
    for (const limit of n === 4 ? [15000] : [15000, 22500]) {
      const room = waits.filter(w => w.looks.length).map(w => { const time = Math.max(0, limit - WORK - w.pause) + w.looks.length * TICK, one = w.looks.reduce((a, C) => a + gamesOf(C, 1), 0) * per / q; return time / one; }); // tables every look of the wait can have
      console.log(`   limit ${limit / 1000} s: tables a look ${[0, 0.1, 0.25, 0.5].map((z, i) => ['worst wait', 'tenth', 'quarter', 'middle'][i] + ' ' + r1(Math.min(99, at(room, z)))).join(', ')}; waits with 8 or more: ${r1(100 * room.filter(v => v >= 8).length / room.length)}%, 16 or more: ${r1(100 * room.filter(v => v >= 16).length / room.length)}%, capped at 32 on average ${r1(room.reduce((a, v) => a + Math.min(32, v), 0) / room.length)}; waits whose pauses alone pass the limit: ${waits.filter(w => w.pause > limit).length}`);
    }
  }
}
main();
