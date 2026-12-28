// Trade check (docs/expert-v4-plan.md, seventh audit item 2): why does the offer miner gain against v4.2's answers?
// Seat g % 4 mines, the others are v4.2. Every answer by a v4.2 seat is judged again on fresh lines: twice 36, 108, and N ("truth").
//   node tools/v4/tradecheck.js --games 0-23 [--n 400] [--seed 1400] [--procs 4] --json out/part-0.json
//   node tools/v4/tradecheck.js --merge parts/
'use strict';
const fs = require('fs'), path = require('path'), { fork } = require('child_process');
const E = require('../../js/engine.js'), X = require('../../js/expert.js');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1]; };
const mulberry = a => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

function game(g, N, seed) {
  const rng = mulberry(seed * 104729 + g), side = mulberry(seed * 7919 + g), mine = g % 4, mem = new Map(), out = [];
  let st = E.newGame([0, 1, 2, 3].map(i => ({ name: 'P' + i, kind: 'cpu', level: 'expert' })), {}, seed * 1000 + g), pr = null;
  X._t.setProbe(x => { if (x.trade) pr = x; });
  for (let i = 0; i < 6000 && st.phase !== 'over'; i++) {
    const p = E.actors(st)[0]; pr = null;
    const a = X.choose(st, p, rng, { memory: mem, knobs: p === mine ? 'b60/mine' : 'b60' });
    if (pr && p !== mine) { // [my gain, the offerer's, everybody's], relative seats
      const j = (pr.from - p + 4) % 4, cut = d => d && [d[0], d[j], d[1] + d[2] + d[3] - d[j]].map(x => +x.toFixed(5));
      out.push({ g, q: p, o: pr.from, turn: st.turns, m: pr.from === mine ? 1 : 0, lead: pr.lead ? 1 : 0, yes: a.yes ? 1 : 0, d: cut(pr.d), b: cut(pr.more(36, side)), c: cut(pr.more(108, side)), t: cut(pr.more(N, side)), x: cut(pr.more(N, side, st.players.map(P => P.res))), k: st.offers });
    }
    if (a.t === 'deal') for (let i = out.length - 1; i >= 0 && i >= out.length - 3; i--) if (out[i].q === a.with && out[i].o === p && out[i].k === st.offers && out[i].turn === st.turns) out[i].deal = 1; // answers by the miner itself aren't judged
    st = E.apply(st, p, a); for (let s = 0; s < 4; s++) X.observe(st, s, { memory: mem });
  }
  X._t.setProbe(null);
  return out;
}
const mean = l => l.reduce((a, b) => a + b, 0) / Math.max(1, l.length);
const pc = l => { const m = mean(l), e = 1.96 * Math.sqrt(mean(l.map(x => (x - m) ** 2)) / Math.max(1, l.length)); return `${(100 * m).toFixed(2)}+-${(100 * e).toFixed(2)}`; };
const says = (d, r, f, min = 0.002) => d && d[0] > min && d[0] >= r * f * d[1];
function report(A) {
  A = A.filter(x => x.d && x.b && x.c && x.t && x.x);
  const f = x => (x.lead ? 1.5 : 1), RULES = {
    'today (36 lines)': x => says(x.d, 1, f(x)),
    'yes checked on 36 fresh': x => says(x.d, 1, f(x)) && says(x.b, 1, f(x)),
    'yes checked on 108 fresh': x => says(x.d, 1, f(x)) && says(x.c, 1, f(x)),
    '108 fresh, 1.25 x theirs': x => says(x.d, 1, f(x)) && says(x.c, 1.25, f(x)),
    '108 fresh, 1.5 x theirs': x => says(x.d, 1, f(x)) && says(x.c, 1.5, f(x)),
    '108 fresh, min 0.5 points': x => says(x.d, 1, f(x)) && says(x.c, 1, f(x), 0.005),
    'the truth': x => says(x.t, 1, f(x)),
  };
  const games = new Set(A.map(x => x.g)).size;
  for (const m of [1, 0]) { // deals really closed, by the real cards; per offering seat (v4.2 has three)
    const l = A.filter(x => x.m === m && x.deal), z = m ? 1 : 3;
    console.log(`${m ? 'miner' : 'v4.2'} closed ${(l.length / games / z).toFixed(2)} deals a game and seat: offerer ${pc(l.map(x => x.x[1]))}  accepter ${pc(l.map(x => x.x[0]))}  the other two ${pc(l.map(x => x.x[2]))}; accepter gains more than offerer in ${(100 * mean(l.map(x => (x.x[0] > x.x[1] ? 1 : 0)))).toFixed(0)}%`);
  }
  for (const m of [1, 0]) {
    const l = A.filter(x => x.m === m); console.log(`${m ? "The miner's offers" : "v4.2's offers"}: ${l.length} answers, ${games} games`);
    for (const [k, r] of Object.entries(RULES)) { const y = l.filter(r); console.log(`  ${k.padEnd(26)} yes ${String(y.length).padStart(4)}  accepter ${pc(y.map(x => x.t[0]))}  offerer ${pc(y.map(x => x.t[1]))}  the other two ${pc(y.map(x => x.t[2]))}  | real cards ${pc(y.map(x => x.x[0]))} / ${pc(y.map(x => x.x[1]))} / ${pc(y.map(x => x.x[2]))}  wrong yes ${(100 * mean(y.map(x => (says(x.t, 1, f(x)) ? 0 : 1)))).toFixed(0)}%`); }
  }
}

if (process.send && process.argv[2] === 'child') process.on('message', m => process.send(game(m.g, m.n, m.seed)));
else if (arg('merge')) report(fs.readdirSync(arg('merge')).filter(f => f.endsWith('.json')).flatMap(f => JSON.parse(fs.readFileSync(path.join(arg('merge'), f), 'utf8'))));
else if (require.main === module) {
  const [a, b] = arg('games', '0-0').split('-').map(Number), n = +arg('n', 400), seed = +arg('seed', 1400), out = [], q = []; for (let g = a; g <= b; g++) q.push(g);
  const P = Math.min(+arg('procs', 1), q.length); let live = P;
  for (let i = 0; i < P; i++) {
    const c = fork(__filename, ['child']), next = () => { if (q.length) c.send({ g: q.shift(), n, seed }); else { c.kill(); if (!--live) { if (arg('json')) { fs.mkdirSync(path.dirname(arg('json')), { recursive: true }); fs.writeFileSync(arg('json'), JSON.stringify(out)); } report(out); } } };
    c.on('message', r => { out.push(...r); next(); }); c.on('exit', code => { if (code) { console.error('child failed', code); process.exit(1); } }); next();
  }
}
module.exports = { game };
