// Good Settler asked at Expert v4.2's own positions (docs/own-net-plan.md, step 0b): how often it would do something else, by kind of
// choice, and the share it gives v4.2's move. Four v4.2 play on our harbours; a Good Settler looks along in every seat with its own
// memory and is led along v4.2's move, question by question (an offer or a discard = several questions; the order of the cards is
// free, so any card that still belongs to v4.2's move counts as the same).
//   node tools/own/ask.js --seed 2010 --range 0 200 --procs 4 --json out.json
'use strict';
const fs = require('fs'), path = require('path'), pool = require('./pool.js');
const E = require('../../js/engine.js'), N = require('../../js/own/own-encode.js');

// the answers that lead to v4.2's action a at question t; have = cards of the offer or discard already named
function fits(a, t, A, have) {
  const n = t.vw.n, rel = q => (q - t.me + n) % n, left = (from, cards, had) => cards.flatMap((c, r) => (c > had[r] ? [from + r] : []));
  switch (a.t) {
    case 'settle': return [A.settle + a.v]; case 'city': return [A.city + a.v]; case 'road': return [A.road + a.e]; case 'roll': return [A.roll]; case 'end': return [A.end]; case 'buy': return [A.buy];
    case 'robber': return t.sit.steal ? [A.steal + rel(a.from)] : [A.tile + a.h];
    case 'discard': return left(A.discard, a.cards, have.back);
    case 'answer': return [a.yes ? A.yes : A.no]; case 'cancel': return [A.cancel]; case 'deal': return [A.deal + rel(a.with)];
    case 'bank': return [A.bank + a.give * 5 + a.get];
    case 'play': return [a.card === 'K' ? A.knight : a.card === 'R' ? A.roads : a.card === 'P' ? A.yop + a.r1 * 5 + a.r2 : A.mono + a.r1].concat(a.card === 'P' ? [A.yop + a.r2 * 5 + a.r1] : []);
    case 'offer': { const l = left(A.give, a.give, t.sit.draft.give).concat(left(A.want, a.get, t.sit.draft.want)); return l.length ? l : [A.open]; }
  }
  throw new Error('move ' + a.t);
}
const kindOf = (a, vw) => (vw.phase === 'setup' ? (a.t === 'settle' ? 'opening town ' : 'opening road ') + (vw.step < vw.n ? 1 : 2) : a.t === 'play' ? { K: 'play knight', R: 'play road building', P: 'play year of plenty', M: 'play monopoly' }[a.card] : { settle: 'town', city: 'city', road: 'road', roll: 'roll', end: 'end turn', buy: 'buy card', robber: 'robber tile', discard: 'discard', answer: a.yes ? 'answer: yes' : 'answer: no', cancel: 'drop the offer', deal: 'deal with', bank: 'bank or harbour trade', offer: 'offer a trade' }[a.t]);
const theirs = (x, A) => (x < A.city ? 'town' : x < A.road ? 'city' : x < A.tile ? 'road' : x < A.roll ? 'other' : x === A.roll ? 'roll' : x === A.end ? 'end turn' : x >= A.bank && x < A.buy ? 'bank or harbour trade' : x === A.buy ? 'buy card' : x === A.knight ? 'play knight' : x >= A.roads && x < A.give ? 'play another card' : x >= A.give && x <= A.open ? 'offer a trade' : 'other');

function play(m) {
  const T = require('./teacher.js'), v42 = T.player('v42'), gs = T.player('gs'), rows = {}, wish = {}, skipped = {};
  const add = (k, same, share) => { const r = rows[k] || (rows[k] = [0, 0, 0, 0]); r[0]++; r[1] += same; r[2] += share; r[3] += Math.log(Math.max(1e-6, share)); };
  for (let g = m.from; g < m.to; g++) {
    const eye = [0, 1, 2, 3].map(() => ({ memory: new Map(), key: 'g' }));
    const seat = { level: 'expert', choose: (st, p, rng, ctx) => {
      const a = v42.choose(st, p, rng, ctx), c = eye[p], kind = kindOf(a, st), have = { back: N.none() }; let same = 1, share = 1, real = false, first = true;
      c.trace = t => {
        const A = N.idsOf(t.vw), want = fits(a, t, A, have).filter(x => t.ok.includes(x)); if (!want.length) throw 'no way';
        let lo = -Infinity, s = 0; for (const x of t.ok) lo = Math.max(lo, t.logits[x]); const e = x => Math.exp(t.logits[x] - lo); for (const x of t.ok) s += e(x);
        const top = t.ok.reduce((x, y) => (t.logits[y] > t.logits[x] ? y : x)), pick = want.reduce((x, y) => (t.logits[y] > t.logits[x] ? y : x)), p1 = want.reduce((x, y) => x + e(y), 0) / s, ok = want.includes(top) ? 1 : 0;
        if (a.t === 'discard') have.back[pick - A.discard]++;
        if (t.ok.length > 1) { if (a.t === 'robber' && t.sit.steal) add('robber victim', ok, p1); else { real = true; same &= ok; share *= p1; }
          if (first && t.vw.phase === 'main') { const w = theirs(top, A), k = wish[kind] || (wish[kind] = {}); k[w] = (k[w] || 0) + 1; } }
        first = false; return pick;
      };
      try { gs.choose(st, p, rng, c); if (real) add(kind, same, share); }
      catch (e) { if (e !== 'no way') throw e; skipped[kind] = (skipped[kind] || 0) + 1; const mem = c.memory.get('own:' + p); mem.draft = { give: N.none(), want: N.none(), n: 0 }; }
      c.trace = null; return a;
    }, observe: (st, q, ctx) => { v42.observe(st, q, ctx); gs.observe(st, q, eye[q]); } };
    T.table([seat, seat, seat, seat], (m.seed * 100003 + g) >>> 0, 'ours');
  }
  return { rows, wish, skipped };
}
const blank = () => ({ rows: {}, wish: {}, skipped: {} });
function add(a, b) { for (const k in b.rows) { a.rows[k] = (a.rows[k] || [0, 0, 0, 0]).map((x, i) => x + b.rows[k][i]); } for (const k in b.wish) { a.wish[k] = a.wish[k] || {}; for (const j in b.wish[k]) a.wish[k][j] = (a.wish[k][j] || 0) + b.wish[k][j]; } for (const k in b.skipped) a.skipped[k] = (a.skipped[k] || 0) + b.skipped[k]; return a; }
function table(x, games) {
  const l = Object.entries(x.rows).sort((a, b) => b[1][0] - a[1][0]), all = l.reduce((a, [, r]) => a.map((v, i) => v + r[i]), [0, 0, 0, 0]), pc = v => (100 * v).toFixed(1);
  return `| what v4.2 did | per game (4 seats) | choices | Good Settler would differ % | share it gives v4.2's move % | with the same kind of start, it would rather (top 3) |\n|---|---|---|---|---|---|\n` + [['all', all], ...l].map(([k, r]) => { const w = Object.entries(x.wish[k] || {}).sort((a, b) => b[1] - a[1]), t = w.reduce((s, y) => s + y[1], 0); return `| ${k} | ${(r[0] / games).toFixed(1)} | ${r[0]} | ${pc(1 - r[1] / r[0])} | ${pc(r[2] / r[0])} | ${w.slice(0, 3).map(([j, c]) => `${j} ${pc(c / t)}%`).join(', ')} |`; }).join('\n') + `\n\nmoves Good Settler isn't allowed or can't be asked: ${JSON.stringify(x.skipped)}\n`;
}
async function main(o) {
  const todo = []; for (let g = o.range[0]; g < o.range[1]; g += 4) todo.push({ seed: o.seed, from: g, to: Math.min(o.range[1], g + 4) });
  const t0 = Date.now(), x = (await pool.run(__filename, todo, o.procs)).reduce(add, blank()), out = { kind: 'ask', id: o.id, seed: o.seed, games: o.range[1] - o.range[0], minutes: +((Date.now() - t0) / 60000).toFixed(1), ...x };
  if (o.json) { fs.mkdirSync(path.dirname(path.resolve(o.json)), { recursive: true }); fs.writeFileSync(o.json, JSON.stringify(out)); } return out;
}
module.exports = { fits, table, add, blank, main };
if (require.main === module) {
  if (pool.child()) pool.serve(play);
  else { const o = { seed: 2010, range: [0, 4], procs: 2, json: null }, v = process.argv.slice(2); for (let i = 0; i < v.length; i++) { const k = v[i].slice(2); if (k === 'range') o.range = [+v[++i], +v[++i]]; else o[k] = /^\d+$/.test(v[i + 1]) ? +v[++i] : v[++i]; } main(o).then(r => console.log(table(r, r.games))).catch(e => { console.error(e); process.exit(1); }); }
}
