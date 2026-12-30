// Leak finder (docs/own-deep-plan.md, part A): where does our own network lose the most win chance?
// Self-play games; decisions drawn at random per kind; every likely answer is played on to the END of the game by the network in all
// four seats, on the same made-up copies of the table (js/own/own-deep.js). One line of JSON a self-play game, written as it goes.
//   node tools/own/leak.js --net net.bin --seed 5000 --range 0 1000 --minutes 300 --procs 4 --out out/leak-0.jsonl
//   node tools/own/leak.js --report DIR [--json sum.json]       the leak table and the ways to choose, from all .jsonl files under DIR
// The draw, the worlds and the report are fixed in the plan before the first game.
'use strict';
const fs = require('fs'), path = require('path'), pool = require('./pool.js');
const { mulberry } = require('../../tests/arena.js');
const MARKS = [1, 2, 3, 4, 6], SURE = 0.95;
// decisions looked at per self-play game (four seats together), by kind; 'sure' = any kind where the network is 95% certain
const WANT = { town1: 0.7, town2: 0.7, openroad1: 0.25, openroad2: 0.25, offer: 1, 'offer cards': 0.7, build: 1, end: 1.2, bank: 0.6, dev: 0.8, 'before roll': 0.4, answer: 1, tile: 0.8, victim: 0.3, discard: 0.4, freeroad: 0.2, partner: 0, cancel: 0.2, sure: 0.8 };
const WORLDS = { town1: 192, town2: 192 }, PER = 128;
const strata = d => (d.kind !== 'partner' && d.sure ? 'sure' : d.kind);

function mapGame(m) {
  const T = require('./teacher.js'), E = require('../../js/engine.js'), D = require('../../js/own/own-deep.js'), P = require('../../js/own/own-player.js'), N = require('../../js/own/own-encode.js');
  const net = T.own(m.net), ai = D.make(net), plain = P.make(P.brain(net), { quick: true }), pick = mulberry((m.seed * 7919 + m.g * 104729) >>> 0), t0 = Date.now();
  let st = E.newGame([0, 1, 2, 3].map(i => ({ name: 'P' + i, kind: 'cpu', level: 'expert' })), {}, (m.seed * 100003 + m.g) >>> 0);
  const ctx = [0, 1, 2, 3].map(() => ({ memory: new Map(), key: 'g' })), all = [], count = {};
  while (st.phase !== 'over') {
    const p = T.actor(st), S = D.start(st, p, ctx[p]), picks = [];
    const a = plain.choose(st, p, null, { memory: ctx[p].memory, trace: t => {
      const kind = D.kindOf(t), A = N.idsOf(t.vw), C = D.candidates(t, kind === 'town1' || kind === 'town2' ? 10 : 6, 0.005, true), d = { kind, sure: C[0].p >= SURE, S, picks: picks.slice(), C, cls: C.map(c => D.classOf(c.a, A)), seat: p, turn: t.vw.turns, vp: E.vp(t.vw, p), value: t.value };
      picks.push(t.pick); if (C.length < 2) return; const s = strata(d); count[s] = (count[s] || 0) + 1; all.push(d);
    } });
    st = E.apply(st, p, a); for (let q = 0; q < 4; q++) ai.observe(st, q, ctx[q]);
  }
  const out = [], play = Date.now() - t0;
  for (const s in WANT) {
    const l = all.filter(d => strata(d) === s); let k = Math.floor(WANT[s] * m.scale) + (pick() < (WANT[s] * m.scale) % 1 ? 1 : 0);
    while (k-- > 0 && l.length) {
      const d = l.splice(Math.floor(pick() * l.length), 1)[0], n = Math.round((WORLDS[d.kind] || PER) * m.worlds), rows = d.C.map(() => ({ w: '', v: MARKS.map(() => []) })), t1 = Date.now(), c0 = ai.counter.calls;
      for (let i = 0; i < n; i++) { const w = D.world(d.S, pick); d.C.forEach((c, j) => { const r = ai.playout(w, d.S, d.picks.concat([c.a]), MARKS, true); rows[j].w += r.win; r.v.forEach((x, h) => { rows[j].v[h].push(Math.round(x * 200)); }); }); }
      out.push({ s, kind: d.kind, turn: d.turn, vp: d.vp, seat: d.seat, value: +d.value.toFixed(3), a: d.C.map(c => c.a), p: d.C.map(c => +c.p.toFixed(4)), cls: d.cls, n, rows: rows.map(r => ({ w: r.w, v: r.v.map(l => Buffer.from(l).toString('base64')) })), ms: Date.now() - t1, calls: ai.counter.calls - c0 });
    }
  }
  return { g: m.g, turns: st.turns, count, ms: play, decs: out };
}

// ------------------------------------------------------------ report
const mean = l => l.reduce((a, b) => a + b, 0) / Math.max(1, l.length);
function read(dir) {
  const games = []; const walk = d => { for (const f of fs.readdirSync(d)) { const q = path.join(d, f); if (fs.statSync(q).isDirectory()) walk(q); else if (f.endsWith('.jsonl')) for (const l of fs.readFileSync(q, 'utf8').split('\n')) if (l) { const g = JSON.parse(l); g.decs.forEach(unpack); games.push(g); } } }; walk(dir);
  if (new Set(games.map(g => g.g)).size !== games.length) throw new Error('a game twice'); return games;
}
function unpack(d) { d.win = d.rows.map(r => Uint8Array.from(r.w, c => +c)); d.val = d.rows.map(r => r.v.map(b => Uint8Array.from(Buffer.from(b, 'base64')))); delete d.rows; return d; }
// the answer chosen from the worlds in idx: how = mark (0..4) or -1 for real wins; c = win chance per e-fold; z = standard errors ahead
function chosen(d, idx, how, c, z, top) {
  const q = j => (how < 0 ? d.win[j] : d.val[j][how]), k = how < 0 ? 1 : 1 / 200, n = idx.length; let b = 0, bs = 0;
  const base = q(0);
  for (let j = 1; j < d.a.length && (!top || j < top); j++) {
    const x = q(j); let m = 0; for (const i of idx) m += x[i] - base[i]; m = m * k / n; let s = m + (c ? c * Math.log(d.p[j] / d.p[0]) : 0);
    if (z) { let v = 0; for (const i of idx) v += ((x[i] - base[i]) * k - m) ** 2; s -= z * Math.sqrt(v / Math.max(1, n - 1) / n); }
    if (s > bs) { bs = s; b = j; }
  }
  return b;
}
const gainOn = (d, j, idx) => { let m = 0; for (const i of idx) m += d.win[j][i] - d.win[0][i]; return m / idx.length; };
// chosen on K worlds of one half, scored on the whole other half, both ways round
function gain(d, how, c, z, K, top) {
  const h = [[], []]; for (let i = 0; i < d.n; i++) h[i % 2].push(i); let g = 0, moved = 0;
  for (const s of [0, 1]) { const b = chosen(d, K ? h[s].slice(0, K) : h[s], how, c, z, top); if (b) { moved += 0.5; g += gainOn(d, b, h[1 - s]) / 2; } }
  return { g, moved };
}
// a kind's loss per game and seat, decisions weighted by how often they come up in their game; interval by redrawing self-play games
function table(games, how, c, z, K, top, only, quick) {
  const kinds = {}, rng = mulberry(11), by = new Map(games.map(g => [g.g, g]));
  for (const g of games) for (const d of g.decs) { if (only && !only(d)) continue; (kinds[d.s] = kinds[d.s] || new Map()); const m = kinds[d.s]; if (!m.has(g.g)) m.set(g.g, []); m.get(g.g).push({ ...gain(d, how, c, z, K, top), cost: d.calls / d.n / d.a.length }); }
  return Object.keys(kinds).map(s => {
    // x = count in the game x mean gain of its looked-at decisions; games with the kind but none looked at are left out of the mean loss, not of the frequency
    const per = mean(games.map(g => g.count[s] || 0)) / 4, L = [...kinds[s]].map(([id, l]) => ({ n: by.get(id).count[s], g: mean(l.map(x => x.g)), k: l.length })), n = L.reduce((a, x) => a + x.k, 0);
    const est = l => { let a = 0, b = 0; for (const x of l) { a += x.n * x.g; b += x.n; } return a / b; }, m = est(L), boot = quick ? new Array(1000).fill(m) : Array.from({ length: 1000 }, () => est(L.map(() => L[Math.floor(rng() * L.length)]))).sort((a, b) => a - b);
    return { s, n, loss: 100 * m, lo: 100 * boot[25], hi: 100 * boot[974], per, game: 100 * m * per, glo: 100 * boot[25] * per, ghi: 100 * boot[974] * per, moved: mean([...kinds[s].values()].flat().map(x => x.moved)) };
  }).sort((a, b) => b.game - a.game);
}
const f1 = x => x.toFixed(2);
function report(games) {
  const out = [], say = s => out.push(s); const N0 = games.reduce((a, g) => a + g.decs.length, 0);
  say(`${games.length} self-play games, ${N0} decisions, ${games.reduce((a, g) => a + g.decs.reduce((x, d) => x + d.n * d.a.length, 0), 0)} games played on; ${f1(mean(games.map(g => g.turns)))} turns a game`);
  for (const [how, name] of [[1, 'chosen by the win output at my 2nd next turn (the main number)'], [-1, 'chosen by real wins'], [3, 'chosen by the win output at my 4th next turn']]) {
    say(`\n**Win points lost, ${name}**\n\n| kind | decisions | lost per decision (95%) | per seat and game | lost per game (95%) | would change |\n|---|---|---|---|---|---|`);
    for (const r of table(games, how, 0, 0, 0)) say(`| ${r.s} | ${r.n} | ${f1(r.loss)} (${f1(r.lo)} to ${f1(r.hi)}) | ${r.per.toFixed(1)} | ${f1(r.game)} (${f1(r.glo)} to ${f1(r.ghi)}) | ${(100 * r.moved).toFixed(0)}% |`);
  }
  say('\n**What it did -> what would have been better** (chosen at my 2nd next turn; sum of win points over the decisions looked at)\n');
  const to = {}; for (const g of games) for (const d of g.decs) { const h = [[], []]; for (let i = 0; i < d.n; i++) h[i % 2].push(i); for (const s of [0, 1]) { const b = chosen(d, h[s], 1, 0, 0); if (b) { const k = `${d.s}: ${d.cls[0]} -> ${d.cls[b]}`, r = to[k] || (to[k] = [0, 0]); r[0] += 0.5; r[1] += 50 * gainOn(d, b, h[1 - s]); } } }
  say('| change | times | win points each |\n|---|---|---|'); for (const [k, [n, g]] of Object.entries(to).sort((a, b) => b[1][1] - a[1][1]).slice(0, 25)) say(`| ${k} | ${n} | ${f1(g / n)} |`);
  // ways to choose: settings on even games, one score on odd games
  const even = games.filter(g => g.g % 2 === 0), odd = games.filter(g => g.g % 2), KS = [8, 16, 32, 64], sum = (gs, ...a) => { const t = table(gs, ...a); return t; };
  say('\n**Ways to choose** (win points per game gained, practice = even games; best per kind scored on odd games)\n\n| kind | turns ahead | worlds | c | z | practice | odd games (95%) | changes |\n|---|---|---|---|---|---|---|---|');
  const kinds = [...new Set(games.flatMap(g => g.decs.map(d => d.s)))];
  for (const s of kinds) for (const K of KS) { let best = null; for (const how of [0, 1, 2, 3, 4, -1]) for (const c of [0, 0.005, 0.015]) for (const z of [0, 1]) { const r = sum(even, how, c, z, K, 0, d => d.s === s, true)[0]; if (r && (!best || r.game > best.r.game)) best = { r, how, c, z }; }
    if (!best) continue; const o = sum(odd, best.how, best.c, best.z, K, 0, d => d.s === s)[0]; if (o) say(`| ${s} | ${best.how < 0 ? 'end' : MARKS[best.how]} | ${K} | ${best.c} | ${best.z} | ${f1(best.r.game)} | ${f1(o.game)} (${f1(o.glo)} to ${f1(o.ghi)}) | ${(100 * o.moved).toFixed(0)}% |`); }
  say('\n**Does the win output tell the answers apart?** Slope of real wins on the output\'s difference to the network\'s own answer, other half of the worlds (1 = right size)\n\n| kind | my 1st turn | 2nd | 3rd | 4th | 6th |\n|---|---|---|---|---|---|');
  for (const s of ['all', ...kinds]) say(`| ${s} | ${MARKS.map((_, h) => { let a = 0, b = 0; for (const g of games) for (const d of g.decs) { if (s !== 'all' && d.s !== s) continue; for (let j = 1; j < d.a.length; j++) { let x0 = 0, x1 = 0, y = 0, n = 0; for (let i = 0; i + 1 < d.n; i += 2) { x0 += d.val[j][h][i] - d.val[0][h][i]; x1 += d.val[j][h][i + 1] - d.val[0][h][i + 1]; y += d.win[j][i + 1] - d.win[0][i + 1]; n++; } x0 /= 200 * n; x1 /= 200 * n; y /= n; a += x0 * y; b += x0 * x1; } } return b > 0 ? f1(a / b) : '-'; }).join(' | ')} |`);
  const cost = games.flatMap(g => g.decs), ms = cost.reduce((a, d) => a + d.ms, 0), calls = cost.reduce((a, d) => a + d.calls, 0); say(`\n${f1(ms / calls)} ms a question all included, ${f1(calls / cost.reduce((a, d) => a + d.n * d.a.length, 0))} questions a game played on`);
  return out.join('\n');
}

async function main(o) {
  fs.mkdirSync(path.dirname(path.resolve(o.out)), { recursive: true }); fs.writeFileSync(o.out, ''); const todo = []; for (let g = o.range[0]; g < o.range[1]; g++) todo.push({ net: o.net, seed: o.seed, g, worlds: o.worlds || 1, scale: o.scale || 1 });
  const done = await pool.run(__filename, todo, o.procs, { minutes: o.minutes, each: r => fs.appendFileSync(o.out, JSON.stringify(r) + '\n') }); console.log(done.filter(Boolean).length + ' games done of ' + todo.length);
}
module.exports = { mapGame, main, read, unpack, gain, chosen, table, report, MARKS };
if (require.main === module) {
  if (pool.child()) pool.serve(mapGame);
  else { const o = { seed: 5020, range: [0, 1], procs: 1, minutes: 300, out: 'out/leak.jsonl' }, v = process.argv.slice(2); for (let i = 0; i < v.length; i++) { const k = v[i].slice(2); if (k === 'range') o.range = [+v[++i], +v[++i]]; else o[k] = /^[\d.]+$/.test(v[i + 1]) ? +v[++i] : v[++i]; }
    if (o.report) console.log(report(read(o.report))); else main(o).catch(e => { console.error(e); process.exit(1); }); }
}
