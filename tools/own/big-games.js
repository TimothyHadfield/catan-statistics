// Games of 5 and 6 to learn from, by the ten thousand (docs/big-seats-plan.md, step 1, P1b and P1c). Written in the files of data.js.
//   node tools/own/big-games.js --who hard --from 41000000 --minutes 17 --out DIR/a [--step 4] [--games 100]      Hard in every seat, in 10% of
//        the opening towns one of the ten best-looking places: as round 1 of docs/big-net-plan.md, without its v4.2 seats (since br2b they cost 6 times the rest)
//   node tools/own/big-games.js --who own --net WIDE.bin --from 42000000 --minutes 12 --out DIR/a                 our network in every seat
// Two kinds of rows: a RESULT row (flags 0) is the table at the start of a turn as one seat sees it, and whether that seat won; a MOVE row (flags 1,
// only --who own) is a question with the network's own shares, so that a training can keep its moves. Two boards of three have 6 players.
'use strict';
const fs = require('fs'), B = require('./big-load.js'), { info, seats } = require('./big-net.js'), D = require('./data.js'), E = require('../../js/engine.js'), AD = require('../../js/adapter.js'), AI = require('../../js/ai.js'), { input } = require('./big-data.js'), { mulberry } = require('../../tests/arena.js');
const N = B.N, EMPTY = { give: N.none(), want: N.none(), n: 0 }, sizeOf = b => (b % 3 === 2 ? 5 : 6), phaseOf = t => (t.vw.phase === 'build' ? 'build' : D.phaseOf(t)), ROLL = N.SCHEMA.phases.indexOf('roll');

function result(st, me, notes) { const vw = AD.seatView({ ...st, hist: undefined, histVp: undefined }, me); return [N.encode(vw, me, { draft: EMPTY }, notes), 0, st.turns, ROLL, 0, 0, [0], [1]]; }
function odd(st, p, r) { const w = AI.weights(st, 'hard'), have = AI.prodOf(st, p), first = have.every(x => x === 0), L = E.setupSpots(st).map(v => ({ v, s: AI.spotValue(st, v, w, first ? null : have, 'hard') })).sort((a, b) => b.s - a.s).slice(0, 10); return { t: 'settle', v: L[Math.floor(r() * L.length)].v }; }

function hard(b, n) {
  const seed = (3000000000 + b) >>> 0, r = mulberry(seed ^ 0x51ed270b), rows = Array.from({ length: n }, () => []), notes = rows.map(() => N.freshNotes(n)), rng = rows.map((_, q) => mulberry(seed + 31 * q + 7));
  let st = E.newGame(seats(n).map(s => ({ ...s, level: 'hard' })), {}, seed), last = -1, first = true;
  for (let i = 0; st.phase !== 'over'; i++) {
    if (i > 30000) throw new Error('stuck: board ' + b);
    if (st.phase === 'roll' && st.turns !== last) { last = st.turns; if (first || r() < 0.06) { const me = r() < 0.5 ? st.turn : Math.floor(r() * n); rows[me].push(result(st, me, notes[me])); } first = false; }
    const p = E.actors(st)[0], a = st.phase === 'setup' && st.sub === 'settle' && r() < 0.1 ? odd(st, p, r) : AI.choose(st, p, rng[p]);
    st = E.apply(st, p, a); for (let q = 0; q < n; q++) N.follow(st, q, notes[q]);
  }
  return { rows, st };
}
function own(b, n, net) {
  const seed = (3000000000 + b) >>> 0, r = mulberry(seed ^ 0x51ed270b), rows = Array.from({ length: n }, () => []), ai = B.Player.make(B.Player.brain(net), { quick: true, limits: [2, 99] });
  const ctx = rows.map((_, q) => ({ memory: new Map(), trace: t => {
    const p = D.share(t.logits, t.ok), pick = r() < 0.05 && t.pick !== N.idsOf(t.vw).open ? t.ok[Math.floor(r() * t.ok.length)] : t.pick; // 5% any allowed answer, so that the tables spread
    if (r() < 0.06 && t.ok.length > 1) rows[q].push([input(t), pick, t.vw.turns, N.SCHEMA.phases.indexOf(phaseOf(t)), 5, t.value, t.ok.slice(), p]); return pick; } }));
  let st = E.newGame(seats(n), {}, seed), last = -1;
  for (let i = 0; st.phase !== 'over'; i++) {
    if (i > 30000) throw new Error('stuck: board ' + b);
    if (st.phase === 'roll' && st.turns !== last) { last = st.turns; const me = r() < 0.2 ? st.turn : r() < 0.05 ? Math.floor(r() * n) : -1; if (me >= 0) rows[me].push(result(st, me, B.Player.notesOf(ctx[me], me, n))); }
    const p = B.Deep.actor(st), a = ai.choose(st, p, null, ctx[p]); st = E.apply(st, p, a); for (let q = 0; q < n; q++) ai.observe(st, q, ctx[q]);
  }
  return { rows, st };
}
// one file holds one size: two writers
function main() {
  const o = { who: 'hard', from: 41000000, step: 1, games: 1e9, minutes: 300, out: 'out/big', net: null }, v = process.argv.slice(2); for (let i = 0; i < v.length; i++) { const k = v[i].slice(2); o[k] = /^[\d.]+$/.test(v[i + 1]) ? +v[++i] : v[++i]; }
  const W = { 5: new D.Writer(o.out + '-5'), 6: new D.Writer(o.out + '-6') }, t0 = Date.now(), net = o.who === 'own' ? netOf(o.net) : null; let b = o.from, g = 0, bad = 0;
  for (; g < o.games && Date.now() - t0 < o.minutes * 60000; b += o.step, g++) { const n = sizeOf(b); try { W[n].game(b, net ? own(b, n, net) : hard(b, n)); } catch (e) { console.error('board ' + b + ': ' + e.stack); if (++bad > 5) throw e; } }
  const s = (Date.now() - t0) / 1000, out = { who: o.who, games: g, bad, seconds: Math.round(s), gamesASecond: +(g / s).toFixed(2), next: b }; for (const n of [5, 6]) { close(W[n], n, { who: o.who, from: o.from, step: o.step, next: b, bad, seconds: s }); out[n] = [W[n].games, W[n].n - W[n].choices, W[n].choices]; } console.log(JSON.stringify(out)); // [games, result rows, move rows]
}
function close(w, n, more) { w.close(more); const f = w.base + '.json', h = JSON.parse(fs.readFileSync(f, 'utf8')); h.info = { ...info(n), meta: h.info.meta }; fs.writeFileSync(f, JSON.stringify(h)); } // the writer puts in the 4-player board's
function netOf(file) { const buf = B.buffer(file); return process.env.OWN_NATIVE ? require('./native/native.js').load(buf, false, B) : B.Net.load(buf); }
module.exports = { hard, own, sizeOf, close, netOf };
if (require.main === module) main();
