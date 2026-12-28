// Whole games with trade knobs (docs/expert-v4-plan.md, eighth audit): offers and deals per seat, and how long the offer search takes
// apart from the rest of the thinking. Prints a hash of all moves, to compare two versions of the code.
//   node tools/v4/offercheck.js --table b180/ofr,b180,b180,b180 [--games 0-7] [--seed 1601] [--js dir] [--json out.json]
//   node tools/v4/offercheck.js --merge a.json,b.json
// Entry j of the table sits in seat (j + game) % seats.
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const { mulberry } = require('../../tests/arena.js');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1]; };
// --cpu 1: processor time, for a laptop that is busy with other work (steps of about 16 ms on Windows, so only for the long moves)
const ms = () => { if (!+arg('cpu', 0)) return Number(process.hrtime.bigint()) / 1e6; const c = process.cpuUsage(); return (c.user + c.system) / 1000; };

function run(dir, table, from, to, seed) {
  const E = require(path.join(dir, 'engine.js')), X = require(path.join(dir, 'expert.js')), n = table.length;
  const S = table.map(knobs => ({ knobs, games: 0, wins: 0, offers: 0, twoWays: {}, deals: 0, yes: 0, answers: 0, repeats: 0, most: 0, t: {} })), hashes = [];
  const note = (s, k, v) => (s.t[k] || (s.t[k] = [])).push(+v.toFixed(2));
  let search = null; const probe = () => {}; probe.offers = (o, t) => { search = t; }; X._t.setProbe(probe);
  for (let g = from; g <= to; g++) {
    const at = i => S[(i - (g % n) + n) % n], mem = new Map(), moves = [];
    let st = E.newGame(table.map((_, i) => ({ name: 'P' + i, kind: 'cpu', level: 'expert' })), {}, seed * 1000 + g), turn = -1, seen = [];
    const rngs = table.map((_, i) => mulberry((seed * 1000 + g) * 31 + i * 7919 + 5));
    for (let i = 0; i < 6000 && st.phase !== 'over'; i++) {
      const p = E.actors(st)[0], s = at(p), ph = st.phase; search = null;
      const t0 = ms(), a = X.choose(st, p, rngs[p], { memory: mem, knobs: s.knobs }), t = ms() - t0;
      if (ph === 'trade') note(s, a.t === 'answer' ? 'answer' : 'pick', t);
      else if (search !== null) { note(s, 'offer search', search); note(s, 'whole move with an offer search', t); } else note(s, 'other moves', t);
      if (st.turns !== turn) { turn = st.turns; seen = []; }
      if (a.t === 'offer') { const k = E.offerKey(a.give, a.get), kind = E.sum(a.give) + ':' + E.sum(a.get); if (seen.includes(k)) s.repeats++; seen.push(k); s.offers++; s.most = Math.max(s.most, seen.length); s.twoWays[kind] = (s.twoWays[kind] || 0) + 1; }
      if (a.t === 'answer') { s.answers++; if (a.yes) s.yes++; }
      if (a.t === 'deal') s.deals++;
      moves.push([p, a]); st = E.apply(st, p, a);
      for (let q = 0; q < n; q++) X.observe(st, q, { memory: mem });
    }
    S.forEach(s => s.games++); if (st.winner >= 0) at(st.winner).wins++;
    hashes.push(crypto.createHash('sha1').update(JSON.stringify(moves)).digest('hex').slice(0, 10));
  }
  X._t.setProbe(null);
  return { S, hashes };
}
function report(R) {
  const S = R[0].S; for (const r of R.slice(1)) r.S.forEach((s, j) => { for (const k of ['games', 'wins', 'offers', 'deals', 'yes', 'answers', 'repeats']) S[j][k] += s[k]; S[j].most = Math.max(S[j].most, s.most); for (const [k, v] of Object.entries(s.twoWays)) S[j].twoWays[k] = (S[j].twoWays[k] || 0) + v; for (const k in s.t) S[j].t[k] = (S[j].t[k] || []).concat(s.t[k]); });
  S.forEach((s, j) => {
    console.log(`${j} ${s.knobs}: games ${s.games} wins ${s.wins} | a game: offers ${(s.offers / s.games).toFixed(2)} deals ${(s.deals / s.games).toFixed(2)} | most a turn ${s.most}, repeats ${s.repeats}, kinds ${JSON.stringify(s.twoWays)} | yes ${s.yes} of ${s.answers}`);
    for (const [k, l] of Object.entries(s.t)) { l.sort((a, b) => a - b); console.log(`    ${k.padEnd(32)} n ${String(l.length).padStart(5)}  mean ${(l.reduce((a, b) => a + b, 0) / l.length).toFixed(1)} ms  p95 ${l[Math.floor(l.length * 0.95)].toFixed(1)}  max ${l[l.length - 1].toFixed(1)}`); }
  });
  console.log('moves ' + R.flatMap(r => r.hashes).join(' '));
}
if (arg('merge')) report(arg('merge').split(',').map(f => JSON.parse(fs.readFileSync(f, 'utf8'))));
else {
  const [a, b] = arg('games', '0-7').split('-').map(Number), r = run(path.resolve(arg('js', path.join(__dirname, '../../js'))), arg('table', 'b180/ofr,b180,b180,b180').split(','), a, b, +arg('seed', 1601));
  if (arg('json')) fs.writeFileSync(arg('json'), JSON.stringify(r));
  report([r]);
}
