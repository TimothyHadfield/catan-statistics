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
  if (m.player) return playerGame(m); // C1: the decisions of a named player instead of the plain network's
  const net = T.own(m.net), ai = D.make(net), plain = P.make(P.brain(net), { quick: true }), pick = mulberry((m.seed * 7919 + m.g * 104729) >>> 0), t0 = Date.now();
  let st = E.newGame([0, 1, 2, 3].map(i => ({ name: 'P' + i, kind: 'cpu', level: 'expert' })), {}, (m.seed * 100003 + m.g) >>> 0);
  const ctx = [0, 1, 2, 3].map(() => ({ memory: new Map(), key: 'g' })), all = [], count = {};
  while (st.phase !== 'over') {
    const p = T.actor(st), S = D.start(st, p, ctx[p]), picks = [];
    const a = plain.choose(st, p, null, { memory: ctx[p].memory, trace: t => {
      const kind = D.kindOf(t), A = N.idsOf(t.vw), C = m.tries ? D.candidates(t, m.tries.top, m.tries.min) : D.candidates(t, kind === 'town1' || kind === 'town2' ? 10 : 6, 0.005, true), d = { kind, sure: C[0].p >= SURE, S, picks: picks.slice(), C, cls: C.map(c => D.classOf(c.a, A)), seat: p, turn: t.vw.turns, vp: E.vp(t.vw, p), value: t.value, kept: m.keep && m.keep(t) }; // m.keep, m.positions: tools/own/exam.js plays the map again
      picks.push(t.pick); if (C.length < 2) return; const s = strata(d); count[s] = (count[s] || 0) + 1; all.push(d);
    } });
    st = E.apply(st, p, a); for (let q = 0; q < 4; q++) ai.observe(st, q, ctx[q]);
  }
  const out = [], play = Date.now() - t0;
  const want = m.want || WANT; for (const s in want) {
    const l = all.filter(d => strata(d) === s); let k = Math.floor(want[s] * m.scale) + (pick() < (want[s] * m.scale) % 1 ? 1 : 0);
    while (k-- > 0 && l.length) {
      const d = l.splice(Math.floor(pick() * l.length), 1)[0], n = Math.round((WORLDS[d.kind] || PER) * m.worlds), rows = d.C.map(() => ({ w: '', v: MARKS.map(() => []) })), t1 = Date.now(), c0 = ai.counter.calls, upTo = MARKS.map(() => 0);
      for (let i = 0; i < n; i++) { const w = D.world(d.S, pick); if (!m.positions) d.C.forEach((c, j) => { const r = ai.playout(w, d.S, d.picks.concat([c.a]), MARKS, true); rows[j].w += r.win; r.at.forEach((x, h) => { upTo[h] += x; }); r.v.forEach((x, h) => { rows[j].v[h].push(Math.round(x * 200)); }); }); }
      if (m.positions) { out.push({ kind: d.kind, turn: d.turn, seat: d.seat, a: d.C.map(c => c.a), p: d.C.map(c => +c.p.toFixed(4)), kept: d.kept }); continue; }
      out.push({ s, kind: d.kind, turn: d.turn, vp: d.vp, seat: d.seat, value: +d.value.toFixed(3), a: d.C.map(c => c.a), p: d.C.map(c => +c.p.toFixed(4)), cls: d.cls, n, rows: rows.map(r => ({ w: r.w, v: r.v.map(l => Buffer.from(l).toString('base64')) })), ms: Date.now() - t1, calls: ai.counter.calls - c0, upTo });
    }
  }
  return { g: m.g, turns: st.turns, count, ms: play, decs: out };
}

// C1 (docs/master-plan.md on master-look): the same map for a named player, m.player = its settings (the look-ahead or plain, with its own
// network). It plays all four seats exactly as in tools/own/teacher.js; decisions are drawn at random per kind from all seats, before
// anybody knows who won, and each keeps who won. The answer it gave comes first, however little the network thought of it.
const WANT_C1 = { town1: 1, town2: 1, openroad1: 0.75, openroad2: 0.75, build: 4, dev: 1.5, freeroad: 0.5, offer: 2, 'offer cards': 4, answer: 1.5, bank: 1, tile: 1.5, victim: 0.5, discard: 0.75, 'before roll': 0.75, end: 1.5, cancel: 0.25, sure: 0.5 }; // 24 a game; most where the older maps were least sure
function playerGame(m) {
  const T = require('./teacher.js'), E = require('../../js/engine.js'), D = require('../../js/own/own-deep.js'), P = require('../../js/own/own-player.js'), N = require('../../js/own/own-encode.js');
  const o = m.player, everyone = o.everyone || o.limits, net = T.own(m.net), judge = D.make(net), him = o.plans ? D.make(net, o) : P.make(P.brain(net), { quick: true, limits: o.limits }), pick = mulberry((m.seed * 7919 + m.g * 104729) >>> 0), t0 = Date.now();
  const board = (m.seed * 100003 + m.g) >>> 0, rng = [0, 1, 2, 3].map(q => mulberry(T.searchSeed(board, q))), ctx = rng.map(() => ({ memory: new Map(), key: 'g' })), all = []; let st = E.newGame(rng.map((_, i) => ({ name: 'P' + i, kind: 'cpu', level: 'expert' })), {}, board);
  if (o.limits) ctx.forEach((c, q) => { P.notesOf(c, q, 4).limits = o.limits; }); // from the first move on, as the player itself would write them
  while (st.phase !== 'over') {
    const p = T.actor(st), S = D.start(st, p, ctx[p], everyone), picks = []; let seen = null;
    const a = him.choose(st, p, rng[p], Object.assign({}, ctx[p], { look: x => { seen = x; }, trace: t => {
      const kind = D.kindOf(t), A = N.idsOf(t.vw), C = D.candidates(t, kind === 'town1' || kind === 'town2' ? 10 : 6, 0.005, true), sure = Math.max(...D.shares(t)) >= SURE, looked = seen && seen.C.map(c => c.a), own = seen && seen.C[0].a; seen = null;
      if (C.length > 1) all.push({ kind, s: sure ? 'sure' : kind, S, picks: picks.slice(), C, cls: C.map(c => D.classOf(c.a, A)), seat: p, turn: t.vw.turns, vp: E.vp(t.vw, p), value: t.value, looked, own }); picks.push(t.pick);
    } }));
    st = E.apply(st, p, a); for (let q = 0; q < 4; q++) judge.observe(st, q, ctx[q]);
  }
  const count = {}, won = {}, out = [], play = Date.now() - t0, want = m.want || WANT_C1; for (const d of all) { count[d.s] = (count[d.s] || 0) + 1; if (d.seat === st.winner) won[d.s] = (won[d.s] || 0) + 1; }
  for (const s in want) {
    const l = all.filter(d => d.s === s), w = want[s] * m.scale; let k = Math.floor(w) + (pick() < w % 1 ? 1 : 0);
    while (k-- > 0 && l.length) {
      const d = l.splice(Math.floor(pick() * l.length), 1)[0], n = Math.round((WORLDS[d.kind] || PER) * m.worlds), rows = d.C.map(() => ({ w: '', v: MARKS.map(() => []) })), t1 = Date.now(), c0 = judge.counter.calls;
      for (let i = 0; i < n; i++) { const world = D.world(d.S, pick); d.C.forEach((c, j) => { const r = judge.playout(world, d.S, d.picks.concat([c.a]), MARKS, true); rows[j].w += r.win; r.v.forEach((x, h) => { rows[j].v[h].push(Math.round(x * 200)); }); }); }
      out.push({ s, kind: d.kind, turn: d.turn, vp: d.vp, seat: d.seat, won: d.seat === st.winner ? 1 : 0, value: +d.value.toFixed(3), looked: d.looked, own: d.own, a: d.C.map(c => c.a), p: d.C.map(c => +c.p.toFixed(4)), cls: d.cls, n, rows: rows.map(r => ({ w: r.w, v: r.v.map(x => Buffer.from(x).toString('base64')) })), ms: Date.now() - t1, calls: judge.counter.calls - c0 });
    }
  }
  return { who: m.who, seed: m.seed, g: m.g, turns: st.turns, winner: st.winner, points: [0, 1, 2, 3].map(q => E.vp(st, q)), count, won, ms: play, decs: out };
}

// ------------------------------------------------------------ report
// how / by: an index into MARKS (my win output at that next turn of mine) or -1 (real wins). MAIN: chosen at my 2nd next turn on one half
// of the worlds, scored by the win output at my 4th on the other half (less noise than real wins, which stand beside it).
const MAIN = { how: 1, by: 3 };
const mean = l => l.reduce((a, b) => a + b, 0) / Math.max(1, l.length);
function read(files) {
  const games = []; for (const f of files) for (const l of fs.readFileSync(f, 'utf8').split('\n')) if (l) { const g = JSON.parse(l); g.decs.forEach(unpack); games.push(g); }
  if (new Set(games.map(g => g.g)).size !== games.length) throw new Error('a game twice'); return games;
}
const under = dir => fs.readdirSync(dir).flatMap(f => { const q = path.join(dir, f); return fs.statSync(q).isDirectory() ? under(q) : q.endsWith('.jsonl') ? [q] : []; });
function unpack(d) { d.win = d.rows.map(r => Uint8Array.from(r.w, c => +c)); d.val = d.rows.map(r => r.v.map(b => Uint8Array.from(Buffer.from(b, 'base64')))); delete d.rows; return d; }
const half = (d, s) => { const l = []; for (let i = s; i < d.n; i += 2) l.push(i); return l; };
// win chance of answer j above the pick's, over the worlds idx
function above(d, j, idx, by) { const x = by < 0 ? d.win[j] : d.val[j][by], y = by < 0 ? d.win[0] : d.val[0][by]; let m = 0; for (const i of idx) m += x[i] - y[i]; return m / idx.length / (by < 0 ? 1 : 200); }
function best(d, idx, how) { let b = 0, bs = 0; for (let j = 1; j < d.a.length; j++) { const m = above(d, j, idx, how); if (m > bs) { bs = m; b = j; } } return b; }
function gain(d, how, by) { let g = 0, moved = 0; for (const s of [0, 1]) { const b = best(d, half(d, s), how); if (b) { moved += 0.5; g += above(d, b, half(d, 1 - s), by) / 2; } } return { g, moved }; }
// a setting of the look-ahead (js/own/own-deep.js) as it would choose from one half, scored on the other; q = questions it would cost
function asPlayer(d, plans, bys) {
  const f = plans[d.kind] || plans.all, out = { g: bys.map(() => 0), moved: 0, q: 0 }; if (!f) return out; const D = require('../../js/own/own-deep.js'), plan = { ...D.PLAN, ...f }, C = d.a.map((_, j) => j).filter(j => j < plan.top && (j === 0 || d.p[j] >= plan.min));
  if (C.length < 2 || d.p[0] >= plan.sure) return out; const h = MARKS.indexOf(plan.rounds), each = plan.rounds && d.upTo ? d.upTo[h] / d.n / d.a.length : d.calls / d.n / d.a.length; if (plan.rounds && h < 0) throw new Error('no such mark');
  if (d.n / 2 < plan.worlds) throw new Error('too few worlds recorded for this setting');
  for (const s of [0, 1]) { const A = half(d, s), r = D.rank(C.map(j => d.p[j]), plan, (i, k) => { out.q += each / 2; return plan.rounds ? d.val[C[i]][h][A[k]] / 200 : d.win[C[i]][A[k]]; }), b = C[r.best]; if (b) { out.moved += 0.5; bys.forEach((by, k) => { out.g[k] += above(d, b, half(d, 1 - s), by) / 2; }); } }
  return out;
}
// f(d) -> numbers; per kind and self-play game: { n: how often the kind came up in that game, x: means over the decisions looked at }
function gather(games, f) {
  const K = {}; games.forEach((g, i) => { const by = {}; for (const d of g.decs) (by[d.s] = by[d.s] || []).push(f(d)); for (const s in by) (K[s] = K[s] || new Map()).set(i, { n: g.count[s], x: by[s][0].map((_, k) => mean(by[s].map(r => r[k]))), k: by[s].length }); });
  return K;
}
// decisions count by how often they come up in their game; w = how many times each game was drawn
const estimate = (m, w, k) => { let a = 0, b = 0; for (const [i, r] of m) { a += w[i] * r.n * r.x[k]; b += w[i] * r.n; } return b ? a / b : 0; };
const draws = games => { const rng = mulberry(11); return Array.from({ length: 1000 }, () => { const w = new Uint16Array(games.length); for (let i = 0; i < w.length; i++) w[Math.floor(rng() * w.length)]++; return w; }); };
const freq = (games, s) => mean(games.map(g => g.count[s] || 0)) / 4, sorted = l => l.sort((a, b) => a - b);
const lohi = l => { sorted(l); return [l[Math.floor(l.length * 0.025)], l[Math.floor(l.length * 0.975)]]; };
function table(games, how, by, W) {
  W = W || draws(games); const K = gather(games, d => { const r = gain(d, how, by); return [r.g, r.moved]; }), one = new Uint16Array(games.length).fill(1);
  return Object.keys(K).map(s => { const per = freq(games, s), m = 100 * estimate(K[s], one, 0), [lo, hi] = lohi(W.map(w => 100 * estimate(K[s], w, 0))); return { s, n: [...K[s].values()].reduce((a, r) => a + r.k, 0), loss: m, lo, hi, per, game: m * per, glo: lo * per, ghi: hi * per, moved: estimate(K[s], one, 1) }; }).sort((a, b) => b.game - a.game);
}
// Spread between plausible moves: p = the network's shares of the moves tried (made to add up to 1), x_j = the win chance of move j (win
// output at my 4th next turn). sq = sum p_j (x_j - m)(x'_j - m'), m = sum p_j x_j, with x and x' from two separate halves of the worlds, so
// noise adds nothing on average. rms = root of its mean over decisions = how far a move drawn from the network lies from its average, in win points.
function spreadOf(d, by) { const t = d.p.reduce((a, b) => a + b, 0), p = d.p.map(x => x / t), v = [0, 1].map(s => { const idx = half(d, s), x = p.map((_, j) => 100 * above(d, j, idx, by)), m = x.reduce((a, y, j) => a + p[j] * y, 0); return x.map(y => y - m); }); return p.reduce((a, x, j) => a + x * v[0][j] * v[1][j], 0); }
function spread(games, W) {
  W = W || draws(games); const K = gather(games, d => [spreadOf(d, MAIN.by), spreadOf(d, -1)]), one = new Uint16Array(games.length).fill(1), root = x => Math.sign(x) * Math.sqrt(Math.abs(x));
  return Object.keys(K).map(s => { const sq = estimate(K[s], one, 0), [lo, hi] = lohi(W.map(w => estimate(K[s], w, 0))), per = freq(games, s); return { s, per, sq, rms: root(sq), lo: root(lo), hi: root(hi), wins: root(estimate(K[s], one, 1)), game: root(sq * per) }; }).sort((a, b) => b.game - a.game);
}
// the settings of the look-ahead side by side: win points a seat and game, all kinds together, and the difference to the first
function settings(games, S, W) {
  W = W || draws(games); const names = Object.keys(S), bys = [MAIN.by, -1], one = new Uint16Array(games.length).fill(1), all = [];
  for (const name of names) { const K = gather(games, d => { const r = asPlayer(d, S[name], bys); return [...r.g.map(x => 100 * x), r.moved, r.q, r.q > 0 ? 1 : 0]; }), kinds = Object.keys(K), sum = (w, k) => kinds.reduce((a, s) => a + freq(games, s) * estimate(K[s], w, k), 0), B = W.map(w => sum(w, 0)), looks = sum(one, 4);
    all.push({ name, B, sum: sum(one, 0), wins: sum(one, 1), winB: W.map(w => sum(w, 1)), changes: sum(one, 2), looks, questions: sum(one, 3), each: sum(one, 3) / looks, kinds: Object.fromEntries(kinds.map(s => [s, freq(games, s) * estimate(K[s], one, 0)])) }); }
  return all.map(a => { const [lo, hi] = lohi(a.B.slice()), [wlo, whi] = lohi(a.winB), [dlo, dhi] = lohi(a.B.map((x, i) => x - all[0].B[i])); return { ...a, B: 0, winB: 0, lo, hi, wlo, whi, diff: a.sum - all[0].sum, dlo, dhi }; });
}
const f1 = x => x.toFixed(2);
function report(games, S) {
  const out = [], say = s => out.push(s), W = draws(games), D = games.flatMap(g => g.decs), N = D.reduce((x, d) => x + d.n * d.a.length, 0);
  say(`${games.length} self-play games, ${D.length} decisions, ${N} games played on; ${f1(mean(games.map(g => g.turns)))} turns a game`);
  if (S) { say('\n**Settings of the look-ahead** (win points a seat and game, all kinds added up; chosen on one half of the worlds, scored on the other by the win output at my 4th next turn; real wins beside it)\n\n| setting | gain (95%) | against the first (95%) | by real wins (95%) | looks a game | changed | questions a look | questions a game |\n|---|---|---|---|---|---|---|---|');
    const l = settings(games, S, W); for (const r of l) say(`| ${r.name} | ${f1(r.sum)} (${f1(r.lo)} to ${f1(r.hi)}) | ${f1(r.diff)} (${f1(r.dlo)} to ${f1(r.dhi)}) | ${f1(r.wins)} (${f1(r.wlo)} to ${f1(r.whi)}) | ${r.looks.toFixed(1)} | ${r.changes.toFixed(1)} | ${r.each.toFixed(0)} | ${r.questions.toFixed(0)} |`);
    say(`\n| kind | ${l.map(r => r.name).join(' | ')} |\n|---|${l.map(() => '---').join('|')}|`); for (const k of Object.keys(l[0].kinds)) say(`| ${k} | ${l.map(r => f1(r.kinds[k])).join(' | ')} |`); }
  for (const [how, by, name] of [[MAIN.how, MAIN.by, 'chosen by the win output at my 2nd next turn, scored by the win output at my 4th (THE MAIN NUMBER)'], [MAIN.how, -1, 'the same choices scored by real wins'], [-1, -1, 'chosen and scored by real wins']]) {
    say(`\n**Win points lost, ${name}**\n\n| kind | decisions | lost per decision (95%) | per seat and game | lost per game (95%) | would change |\n|---|---|---|---|---|---|`);
    for (const r of table(games, how, by, W)) say(`| ${r.s} | ${r.n} | ${f1(r.loss)} (${f1(r.lo)} to ${f1(r.hi)}) | ${r.per.toFixed(1)} | ${f1(r.game)} (${f1(r.glo)} to ${f1(r.ghi)}) | ${(100 * r.moved).toFixed(0)}% |`);
  }
  say('\n**Spread between plausible moves** (win points: how far a move drawn from the network lies from its average; minus = less than nothing, noise)\n\n| kind | a decision (95%) | by real wins | per seat and game | a game |\n|---|---|---|---|---|');
  for (const r of spread(games, W)) say(`| ${r.s} | ${f1(r.rms)} (${f1(r.lo)} to ${f1(r.hi)}) | ${f1(r.wins)} | ${r.per.toFixed(1)} | ${f1(r.game)} |`);
  say('\n**What it did -> what would have been better** (main number; win points added up over the decisions looked at)\n');
  const to = {}; for (const d of D) for (const s of [0, 1]) { const b = best(d, half(d, s), MAIN.how); if (b) { const k = `${d.s}: ${d.cls[0]} -> ${d.cls[b]}`, r = to[k] || (to[k] = [0, 0]); r[0] += 0.5; r[1] += 50 * above(d, b, half(d, 1 - s), MAIN.by); } }
  say('| change | times | win points each |\n|---|---|---|'); for (const [k, [n, g]] of Object.entries(to).sort((a, b) => b[1][1] - a[1][1]).slice(0, 25)) say(`| ${k} | ${n} | ${f1(g / n)} |`);
  say('\n**Does the win output tell the answers apart?** Slope of real wins on the output\'s difference to the network\'s own answer, other half of the worlds (1 = right size)\n\n| kind | my 1st turn | 2nd | 3rd | 4th | 6th |\n|---|---|---|---|---|---|');
  for (const s of ['all', ...new Set(D.map(d => d.s))]) say(`| ${s} | ${MARKS.map((_, h) => { let a = 0, b = 0; for (const d of D) if (s === 'all' || d.s === s) for (let j = 1; j < d.a.length; j++) { const x = above(d, j, half(d, 0), h), o = half(d, 1); a += x * above(d, j, o, -1); b += x * above(d, j, o, h); } return b > 0 ? f1(a / b) : '-'; }).join(' | ')} |`);
  const ms = D.reduce((a, d) => a + d.ms, 0), calls = D.reduce((a, d) => a + d.calls, 0); say(`\n${f1(ms / calls)} ms a question all included, ${f1(calls / N)} questions a game played on; up to my next turns ${MARKS.map((m, h) => m + ': ' + (D.reduce((a, d) => a + (d.upTo ? d.upTo[h] : 0), 0) / N).toFixed(0)).join(', ')}`);
  return out.join('\n');
}

async function main(o) {
  fs.mkdirSync(path.dirname(path.resolve(o.out)), { recursive: true }); fs.writeFileSync(o.out, ''); const todo = []; for (let g = o.range[0]; g < o.range[1]; g++) todo.push({ net: o.net, seed: o.seed, g, worlds: o.worlds || 1, scale: o.scale || 1, tries: o.tries, want: o.want, player: o.settings, who: o.settings && o.player });
  const done = await pool.run(__filename, todo, o.procs, { minutes: o.minutes, each: r => fs.appendFileSync(o.out, JSON.stringify(r) + '\n') }); console.log(done.filter(Boolean).length + ' games done of ' + todo.length);
}
module.exports = { mapGame, main, read, unpack, gain, best, table, spread, settings, report, MARKS, MAIN, half, above, gather, estimate, draws, freq, lohi, under };
if (require.main === module) {
  if (pool.child()) pool.serve(mapGame);
  else { const o = { seed: 5020, range: [0, 1], procs: 1, minutes: 300, out: 'out/leak.jsonl' }, v = process.argv.slice(2); for (let i = 0; i < v.length; i++) { const k = v[i].slice(2); if (k === 'range') o.range = [+v[++i], +v[++i]]; else o[k] = /^[\d.]+$/.test(v[i + 1]) ? +v[++i] : v[++i]; }
    if (o.report) console.log(report(read(under(o.report)), o.players && JSON.parse(fs.readFileSync(o.players, 'utf8')))); else main(o).catch(e => { console.error(e); process.exit(1); }); }
}
