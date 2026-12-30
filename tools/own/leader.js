// Late trades: who do they help? (docs/own-deep-plan.md, offers near the end.) One player that may offer when somebody has 8 points or more
// (own@n10) at a table with three of --b. Each time one of ITS offers is taken up while another seat has 8 or more, the game is played on
// from that very table many times, with the deal and with "no deal" instead, new dice and deck order, the same ones for both.
//   node tools/own/leader.js --a own@n10:net.bin --b own@plain:net.bin --seed 5025 --games 400 --procs 4 --json out.json
// Asked with the real hands, as a judge: nothing of it reaches the players.
'use strict';
const fs = require('fs'), path = require('path'), pool = require('./pool.js'), { mulberry } = require('../../tests/arena.js'), NEAR = 8, TIMES = 100;

function play(m) {
  const T = require('./teacher.js'), E = require('../../js/engine.js'), a = T.player(m.a), b = T.player(m.b), seat = m.g % 4, seats = [0, 1, 2, 3].map(q => (q === seat ? a : b)), rng = mulberry(m.seed * 131 + m.g), copy = x => JSON.parse(JSON.stringify(x));
  const memo = ctx => ctx.map(c => ({ key: 'g', memory: new Map([...c.memory].map(([k, v]) => [k, copy(v)])) })), out = { g: m.g, offers: 0, late: 0, deals: [], win: 0 };
  const step = (st, p, act, ctx) => { st = E.apply(st, p, act); for (let q = 0; q < 4; q++) if (seats[q].observe) seats[q].observe(st, q, ctx[q]); return st; };
  function on(st, ctx, act, seed) { // the rest of the game; act = the first move
    let s = copy(st), c = memo(ctx), r = mulberry(seed); s.seed = Math.floor(r() * 4294967296) | 0; for (let i = s.deck.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [s.deck[i], s.deck[j]] = [s.deck[j], s.deck[i]]; }
    const rs = [0, 1, 2, 3].map(q => mulberry(seed * 5 + q)); s = step(s, seat, act, c); for (let i = 0; s.phase !== 'over'; i++) { if (i > 30000) throw new Error('stuck'); const p = T.actor(s); s = step(s, p, seats[p].choose(s, p, rs[p], c[p]), c); } return s.winner;
  }
  const st = T.table(seats, (m.seed * 100003 + Math.floor(m.g / 4)) >>> 0, 'ours', null, (s, p, act, ctx) => {
    if (p !== seat) return; const high = [0, 1, 2, 3].filter(q => q !== seat && E.publicVP(s, q) >= NEAR); if (act.t === 'offer') { out.offers++; if (high.length) out.late++; }
    if (act.t !== 'deal' || !high.length) return;
    const w = { with: high.includes(act.with) ? 1 : 0, n: TIMES, deal: { me: 0, high: 0 }, none: { me: 0, high: 0 } }, before = memo(ctx);
    for (let k = 0; k < TIMES; k++) { const seed = Math.floor(rng() * 2147483647); for (const [key, x] of [['deal', act], ['none', { t: 'cancel' }]]) { const y = on(s, before, x, seed); if (y === seat) w[key].me++; else if (high.includes(y)) w[key].high++; } }
    out.deals.push(w);
  });
  out.win = st.winner === seat ? 1 : 0; return out;
}
function sum(l) {
  const part = f => { const d = l.flatMap(r => r.deals.filter(f)), of = (k, x) => d.map(w => 100 * (w.deal[k] - w.none[k]) / w.n), say = v => { const n = v.length, m = v.reduce((a, b) => a + b, 0) / Math.max(1, n), se = Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / Math.max(1, n - 1) / Math.max(1, n)); return { points: +m.toFixed(2), low: +(m - 1.96 * se).toFixed(2), high: +(m + 1.96 * se).toFixed(2) }; };
    const L = of('high'), A = of('me'); return { deals: d.length, myWinChance: say(A), leadersWinChance: say(L), leaderUpBy5OrMore: d.length ? +(100 * L.filter(x => x >= 5).length / d.length).toFixed(1) : 0, helpedLeaderMoreThanMe: d.length ? +(100 * d.filter((_, i) => L[i] > A[i]).length / d.length).toFixed(1) : 0 }; };
  return { games: l.length, offersAGame: +(l.reduce((a, r) => a + r.offers, 0) / l.length).toFixed(2), lateOffersAGame: +(l.reduce((a, r) => a + r.late, 0) / l.length).toFixed(2), withTheLeader: part(w => w.with), withSomeoneElse: part(w => !w.with) };
}
async function main(o) {
  const l = (await pool.run(__filename, Array.from({ length: o.range[1] - o.range[0] }, (_, i) => ({ a: o.a, b: o.b, seed: o.seed, g: o.range[0] + i })), o.procs, { minutes: o.minutes })).filter(Boolean), out = { kind: 'leader', id: o.id, a: o.a, b: o.b, seed: o.seed, games: l };
  if (o.json) { fs.mkdirSync(path.dirname(path.resolve(o.json)), { recursive: true }); fs.writeFileSync(o.json, JSON.stringify(out)); } console.log(text([out])); return out;
}
const text = parts => { const s = x => x.replace(/:.*/, ''); return `**Trades of one ${s(parts[0].a)} while another seat has ${NEAR}+ points, against three ${s(parts[0].b)}, seed ${parts[0].seed}** (win points with the deal minus without, ${TIMES} games each)\n\n\`${JSON.stringify(sum(parts.flatMap(p => p.games)))}\`\n`; };
module.exports = { main, text, sum, play };
if (require.main === module) {
  if (pool.child()) pool.serve(play);
  else { const o = { seed: 5025, games: 4, procs: 1 }, v = process.argv.slice(2); for (let i = 0; i < v.length; i++) { const k = v[i].slice(2); o[k] = /^\d+$/.test(v[i + 1]) ? +v[++i] : v[++i]; } o.range = [0, o.games]; main(o).catch(e => { console.error(e); process.exit(1); }); }
}
