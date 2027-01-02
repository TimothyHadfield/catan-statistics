// Games of the Expert that plays 5 and 6 today (v4.2 with its network br2b), written down as questions to our own network (docs/big-seats-plan.md, way A).
//   node tools/own/big-data.js --players 6 --out DIR/a [--from 40000000] [--step 1] [--games 10] [--minutes 60]
// v4.2 sits in every seat; our player looks along with its own notes and is led along v4.2's move, question by question (ask.js). The target is
// the move v4.2 chose; where the order of cards is free, every card that still belongs to it counts the same. In 10% of the moves in a turn or
// building phase Hard's move is played instead, so that tables come up v4.2 wouldn't get into; what is written down is v4.2's choice there too.
// A move our player can't make (an offer past its limits) is left out. Same files as data.js, so train.py reads them (schema v 2).
'use strict';
const fs = require('fs'), B = require('./big-load.js'), { info, seats } = require('./big-net.js'), D = require('./data.js'), E = require('../../js/engine.js'), { fits } = require('./ask.js'), { mulberry, spec } = require('../../tests/arena.js');
const N = B.N, OTHER = 0.1, FULL = { give: N.none(), want: N.none(), n: 0 };
let base = null; const mind = { everyOffer: false, ask: vw => ({ logits: new Float32Array(N.idsOf(vw).count), value: 0 }) };

// the input as the network gets it at that question: own-player.js notes "no more offers this turn" before the trace is called (label.js asked)
function input(t) { const m = t.notes, shut = m.closed; if (shut === t.vw.turns && t.vw.phase === 'main' && !t.sit.offer && t.ok.includes(N.idsOf(t.vw).cancel)) m.closed = -1; const x = N.encode(t.vw, t.me, t.sit, m); m.closed = shut; return x; }
const phaseOf = t => (t.vw.phase === 'build' ? 'build' : D.phaseOf(t));

// one game; b = the board's number. rows a seat as data.js pack() wants them
function play(b, n, knobs) {
  base = base || { x: spec('js/expert.js:expert:' + (knobs || 'b180')).ai, hard: spec('js/ai.js:hard').ai, own: B.Player.make(mind, { limits: [2, 99] }) };
  const seed = (3000000000 + b) >>> 0, r = mulberry(seed ^ 0x2545f491), rng = Array.from({ length: n }, (_, q) => mulberry(seed + 31 * q + 7)), rows = rng.map(() => []), ctx = rng.map(() => ({ memory: new Map(), key: 'g' })), eye = rng.map(() => ({ memory: new Map() })), skipped = {}; let led_ = 0;
  let st = E.newGame(seats(n).map(s => ({ ...s, level: 'expert' })), {}, seed);
  for (let i = 0; st.phase !== 'over'; i++) {
    if (i > 30000) throw new Error('stuck: board ' + b);
    const p = B.Deep.actor(st), other = (st.phase === 'main' || st.phase === 'build') && r() < OTHER, a = base.x.choose(st, p, rng[p], ctx[p]), c = eye[p], have = { back: N.none() }, got = [];
    c.trace = t => {
      const want = [...new Set(fits(a, t, N.idsOf(t.vw), have))].filter(x => t.ok.includes(x)); if (!want.length) throw 'no way';
      const pick = want[Math.floor(r() * want.length)]; got.push([input(t), pick, t.vw.turns, N.SCHEMA.phases.indexOf(phaseOf(t)), t.ok.length > 1 ? 1 : 0, 0, t.ok.slice(), t.ok.map(x => (want.includes(x) ? 1 / want.length : 1e-6))]); if (a.t === 'discard') have.back[pick - N.idsOf(t.vw).discard]++; return pick;
    };
    try { const led = base.own.choose(st, p, null, c); if (moveOf(led) !== moveOf(a)) throw new Error(`led to another move: ${moveOf(led)} for ${moveOf(a)}`); rows[p].push(...got); led_++; } catch (e) { if (e !== 'no way') throw e; skipped[a.t] = (skipped[a.t] || 0) + 1; c.memory.get('own:' + p).draft = JSON.parse(JSON.stringify(FULL)); }
    c.trace = null; let m = a; if (other && a.t !== 'offer') { const h = base.hard.choose(JSON.parse(JSON.stringify(st)), p, rng[p]); if (h && h.t !== 'offer') m = h; }
    st = E.apply(st, p, m); for (let q = 0; q < n; q++) { if (base.x.observe) base.x.observe(st, q, ctx[q]); base.own.observe(st, q, eye[q]); }
  }
  return { rows, st, skipped, led: led_ };
}
// a move as text, whatever else the player notes in it; two year-of-plenty cards have no order
const moveOf = a => JSON.stringify([a.t, a.v, a.e, a.h, a.t === 'robber' && a.from < 0 ? -1 : a.from, a.cards, a.yes === undefined ? null : !!a.yes, a.with, a.give, a.get, a.card, ...(a.card === 'P' ? [a.r1, a.r2].sort() : [a.r1])]);
function main() {
  const o = { players: 6, from: 40000000, step: 1, games: 1e9, minutes: 330, out: 'out/big' }, v = process.argv.slice(2); for (let i = 0; i < v.length; i++) { const k = v[i].slice(2); o[k] = /^[\d.]+$/.test(v[i + 1]) ? +v[++i] : v[++i]; }
  const w = new D.Writer(o.out), t0 = Date.now(), skipped = {}; let b = o.from, moves = 0, led = 0;
  for (; w.games < o.games && Date.now() - t0 < o.minutes * 60000; b += o.step) { const g = play(b, o.players); w.game(b, g); for (const k in g.skipped) skipped[k] = (skipped[k] || 0) + g.skipped[k]; moves += g.st.turns; led += g.led; }
  const s = (Date.now() - t0) / 1000; w.close({ from: o.from, step: o.step, next: b, seconds: s, players: o.players, skipped });
  const head = JSON.parse(fs.readFileSync(o.out + '.json', 'utf8')); head.info = { ...info(o.players), meta: head.info.meta }; fs.writeFileSync(o.out + '.json', JSON.stringify(head)); // the writer puts in the 4-player board's
  console.log(JSON.stringify({ players: o.players, games: w.games, turns: +(moves / w.games).toFixed(1), questions: w.n, choices: w.choices, choicesAGame: Math.round(w.choices / w.games), seconds: Math.round(s), secondsAGame: +(s / w.games).toFixed(1), led, leftOut: skipped, next: b }));
}
module.exports = { play, input, moveOf };
if (require.main === module) main();
