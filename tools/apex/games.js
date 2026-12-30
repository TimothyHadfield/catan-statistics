// One player against three of another, where either may be an agent of Longroad (docs/apex-match-plan.md).
//   node tools/apex/games.js --a own:net.bin --b apex --ports theirs --seed 2020 --games 2000 [--range 0 500] [--trades off] [--procs 4] --json out.json
// Players as in tools/own/teacher.js, and apex, race, greedy (with options, as `longroad agents` lists them). Boards, dice and seat turns are
// numbered as in tools/own/games.js: board floor(g/4) of the seed is played four times, a's seat moving on each time.
// ports: theirs = the harbour places of the usual board, the only ones Longroad accepts; ours = our site's.
'use strict';
const fs = require('fs'), path = require('path');
const E = require('../../js/engine.js'), T = require('../own/teacher.js'), M = require('../match/map.js'), B = require('./bridge.js'), Ask = require('./ask.js'), pool = require('../own/pool.js');
const { mulberry } = require('../../tests/arena.js'), sumOf = require('../own/games.js').sum;
const TYPES = ['K', 'V', 'R', 'P', 'M'], made = {};
const player = (name, ask) => (/^(apex|race|greedy|random)\b/.test(name) ? made[name] || (made[name] = B.make(ask || Ask.open([process.env.LONGROAD || 'longroad', 'bot', name]))) : T.player(name));

// one game, move for move what tools/own/teacher.js plays (tests/apex.test.js), plus: no trades, counters, a record
// o: { ports, trades, name, count: [one a seat], rec, bad }
function table(seats, seed, o) {
  let st = E.newGame(seats.map((p, i) => ({ name: 'P' + i, kind: 'cpu', level: p.level })), {}, seed); if (o.ports === 'theirs') st.ports = st.ports.map((x, i) => ({ e: M.ports[i], type: x.type }));
  const n = seats.length, off = o.trades === false, rec = o.rec, count = o.count || seats.map(() => ({})), bump = (p, k) => { count[p][k] = (count[p][k] || 0) + 1; };
  const rng = seats.map((_, i) => mulberry((seed ^ 0x5bd1e995) * 31 + i * 7919 + 5)), ctx = seats.map((_, q) => ({ memory: new Map(), key: 'g', ...(seats[q].apex ? { game: o.name || 'g' + seed, trades: !off, count: count[q], rec, bad: o.bad } : {}) }));
  if (off) st.offers = 3; // no player trades = the engine's own counter is always used up, as in tools/match/ctn-bridge.js
  if (rec) { const vw = B.cut(st, 0); rec({ start: B.question(vw, 0, B.fresh(n), { trades: !off }) }); }
  for (let i = 0; st.phase !== 'over'; i++) {
    if (i > 30000) throw new Error('stuck: board ' + seed);
    const p = T.actor(st), a = seats[p].choose(st, p, rng[p], ctx[p]), card = st.deck[st.deck.length - 1], words = rec && a.t !== 'discard' && a.t !== 'stop' ? B.words(st, a) : a.t;
    if (a.t === 'offer') { bump(p, 'offers'); if (st.players.every((P, q) => q === p || !E.canPay(P.res, a.get))) bump(p, 'noHolder'); if (E.sum(a.give) > 1 || E.sum(a.get) > 1) bump(p, 'bigOffers'); }
    if (a.t === 'answer') { bump(p, 'askedToTrade'); if (a.yes) bump(p, 'saidYes'); }
    if (a.t === 'deal') { bump(p, 'dealsOwn'); bump(a.with, 'dealsOther'); }
    st = E.apply(st, p, a); if (off) st.offers = 3;
    if (rec) {
      const last = st.log.filter(e => e.k === 'robber').pop();
      if (a.t === 'discard') { if (!seats[p].apex) a.cards.forEach((c, r) => { for (; c > 0; c--) rec({ m: 'discard ' + E.RES[r], p }); }); } // the bridge has written down its own, card by card
      else if (!(a.t === 'roll' && !st.dice)) rec({ m: words, p, c: a.t === 'roll' ? st.dice[0] + st.dice[1] : a.t === 'buy' ? TYPES.indexOf(card) : a.t === 'robber' && a.from >= 0 ? last.r : null, off: a.t === 'offer' ? !st.offer : undefined });
    }
    for (let q = 0; q < n; q++) if (seats[q].observe) seats[q].observe(st, q, ctx[q]);
  }
  if (rec) rec({ end: st.winner, vp: st.players.map((_, p) => E.vp(st, p)) });
  return st;
}

function play(m) {
  const a = player(m.a), b = player(m.b), rows = [];
  for (let g = m.from; g < m.to; g++) {
    const seat = g % 4, count = [0, 1, 2, 3].map(() => ({})), bad = [], lines = m.rec && g < m.rec ? [] : null, t0 = Date.now();
    const st = table([0, 1, 2, 3].map(q => (q === seat ? a : b)), (m.seed * 100003 + Math.floor(g / 4)) >>> 0, { ports: m.ports, trades: m.trades !== 'off', name: `${m.seed}-${g}`, count, rec: lines && (x => lines.push(JSON.stringify(x))), bad: x => bad.push(x) }), s = st.stats[seat];
    if (lines) { fs.mkdirSync('out/rec', { recursive: true }); fs.writeFileSync(`out/rec/${m.id}-${g}.jsonl`, lines.join('\n') + '\n'); }
    if (bad.length) { fs.mkdirSync('out/bad', { recursive: true }); fs.writeFileSync(`out/bad/${m.id}-${g}.json`, JSON.stringify(bad)); }
    const side = who => { const o = {}; count.forEach((c, q) => { if ((q === seat) === who) for (const k in c) o[k] = (o[k] || 0) + c[k]; }); return o; };
    // the first nine as in tools/own/games.js
    rows.push([g, st.winner === seat ? 1 : 0, st.winner, E.vp(st, seat), st.turns, s.deal, s.offer, E.sum(s.got), s.spent, side(true), side(false), Date.now() - t0]);
  }
  return rows;
}

function report(parts) {
  const x = parts[0], rows = parts.flatMap(p => p.rows), n = rows.length, short = s => s.replace(/own:.*/, 'own'); if (new Set(rows.map(r => r[0])).size !== n) throw new Error('games twice');
  const r = sumOf(rows), low = +(r.winRate - r.marginByBoard).toFixed(1), high = +(r.winRate + r.marginByBoard).toFixed(1), keys = [...new Set(rows.flatMap(y => [...Object.keys(y[9]), ...Object.keys(y[10])]))].filter(k => k !== 'ms').sort();
  const total = (i, k) => rows.reduce((a, y) => a + (y[i][k] || 0), 0), ms = i => (total(i, 'asked') ? (total(i, 'ms') / total(i, 'asked')).toFixed(1) + ' ms an answer' : '');
  return `**${x.id}: one ${short(x.a)} against three ${short(x.b)}, ${x.ports === 'ours' ? "our site's" : 'usual'} harbours, ${x.trades === 'off' ? 'NO player trades' : 'player trades'}, seed ${x.seed}: ${r.winRate}% (by board ${low} to ${high}; Wilson ${r.low} to ${r.high}), ${n} games**\n\n`
    + `| a seat, a game | one ${short(x.a)} | three ${short(x.b)} |\n|---|---|---|\n` + keys.map(k => `| ${k} | ${(total(9, k) / n).toFixed(3)} (${total(9, k)}) | ${(total(10, k) / n / 3).toFixed(3)} (${total(10, k)}) |`).join('\n') + `\n\n${ms(9)} / ${ms(10)}; ${(rows.reduce((a, y) => a + y[11], 0) / n / 1000).toFixed(1)} s a game\n\n\`${JSON.stringify(r)}\`\n`;
}
async function main(o) {
  const todo = []; for (let g = o.range[0]; g < o.range[1]; g += 8) todo.push({ a: o.a, b: o.b, ports: o.ports, trades: o.trades, seed: o.seed, rec: o.rec, id: o.id, from: g, to: Math.min(o.range[1], g + 8) });
  const rows = (await pool.run(__filename, todo, o.procs)).flat(), out = { kind: 'games', id: o.id, a: o.a, b: o.b, ports: o.ports, trades: o.trades, seed: o.seed, rows };
  if (o.json) { fs.mkdirSync(path.dirname(path.resolve(o.json)), { recursive: true }); fs.writeFileSync(o.json, JSON.stringify(out)); } console.log(report([out])); return out;
}
module.exports = { player, table, play, report, main };
if (require.main === module) {
  if (pool.child()) pool.serve(play);
  else { const o = { id: 'try', a: '', b: '', ports: 'theirs', trades: 'on', seed: 1, games: 8, range: null, procs: 2, json: null }, v = process.argv.slice(2); for (let i = 0; i < v.length; i++) { const k = v[i].slice(2); if (k === 'range') o.range = [+v[++i], +v[++i]]; else o[k] = /^\d+$/.test(v[i + 1]) ? +v[++i] : v[++i]; } o.range = o.range || [0, o.games]; main(o).catch(e => { console.error(e); process.exit(1); }); }
}
