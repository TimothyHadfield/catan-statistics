// What does Good Settler's value output predict? (docs/gs-web-plan.md, search on top of it.) The browser version plays whole games
// with itself in all four seats; every question's value is kept with the move picked, and at the start of every turn the
// other three seats are asked too, on a copy of their memory ("off": views it was never asked for a move from).
//   node tools/gs-web/value.js --games 1000 --seed 1890 [--from 0] [--procs 4] [--ports ours] --json out/value-x.json    play (needs $GSWEB_DIR)
//     --judge s40far   instead: the search judges its candidates at every question it would search, but the net's own move is played
//   node tools/gs-web/value.js --read file.json [--md file]                                                tables
'use strict';
const fs = require('fs'), path = require('path'), { fork } = require('child_process');
const E = require('../../js/engine.js'), AD = require('../../js/adapter.js'), N = require('../../js/gs/gs-encode.js'), M = require('../match/map.js');
const { mulberry } = require('../../tests/arena.js'), { A } = N;

const NAMES = [['settle', A.settle], ['city', A.city], ['road', A.road], ['roll', A.roll], ['end', A.end], ['discard', A.discard], ['robber', A.robber], ['steal', A.steal], ['bank', A.bank], ['buy', A.buy], ['knight', A.knight], ['roads', A.roads], ['yop', A.yop], ['mono', A.mono], ['draft', A.give], ['open', A.open], ['yes', A.yes], ['no', A.no], ['deal', A.deal], ['cancel', A.cancel]];
const nameOf = a => { let n = ''; for (const [k, at] of NAMES) if (a >= at) n = k; return n; };
// seats answer and discard clockwise, as at a table with the original
function actor(st) {
  const l = E.actors(st); if (l.length < 2) return l[0];
  const from = st.phase === 'trade' ? st.offer.from : st.turn; for (let i = 0; i < 4; i++) if (l.includes((from + i) % 4)) return (from + i) % 4;
  return l[0];
}
const none = () => [0, 0, 0, 0, 0];

// one game: { win, vp, rows: [[seat, turn, own view on its own question 1 / off turn 0, value, move, legal moves, own points]] }
function game(ai, g, o) {
  const seed = (o.seed * 100003 + g) >>> 0 || 1; // boards numbered as in tools/match
  let st = E.newGame([0, 1, 2, 3].map(i => ({ name: 'P' + i, kind: 'cpu', level: 'hard' })), {}, seed), p = 0; const rows = [], rng = mulberry(seed);
  if (o.ports !== 'ours') st.ports = st.ports.map((x, i) => ({ e: M.ports[i], type: x.type }));
  const memory = new Map(), at = (seat, on, v, a, n) => rows.push([seat, st.turns, on, +v.toFixed(5), a, n, E.vp(st, seat)]);
  const ctx = [0, 1, 2, 3].map(q => ({ memory, trace: t => { at(q, 1, t.value, t.pick, t.ok.length); } }));
  for (let i = 0; st.phase !== 'over'; i++) {
    if (i > 20000) throw new Error('stuck');
    p = actor(st); const turn = st.turns, setup = st.phase === 'setup'; st = E.apply(st, p, ai.choose(st, p, rng, ctx[p]));
    for (let q = 0; q < 4; q++) ai.observe(st, q, ctx[q]);
    if (st.phase === 'roll' && (st.turns !== turn || setup)) for (let q = 0; q < 4; q++) if (q !== st.turn) {
      const vw = AD.seatView({ ...st, hist: undefined, histVp: undefined }, q), ports = N.portNodes(vw), mem = memory.get('gs:' + q);
      at(q, 0, ai.net.run(N.input(vw, q, { draft: { give: none(), want: none(), n: 0 } }, ports), mem.h, ports).value, -1, 0);
    }
  }
  return { g, win: st.winner, vp: [0, 1, 2, 3].map(q => E.vp(st, q)), turns: st.turns, rows };
}

// the same game, played by the net alone; looks: [[seat, turn, phase, value now, [[move, share, judged win chance] ...]]]
function judged(ai, g, o) {
  const seed = (o.seed * 100003 + g) >>> 0 || 1; let st = E.newGame([0, 1, 2, 3].map(i => ({ name: 'P' + i, kind: 'cpu', level: 'hard' })), {}, seed);
  if (o.ports !== 'ours') st.ports = st.ports.map((x, i) => ({ e: M.ports[i], type: x.type }));
  const memory = new Map(), rng = mulberry(seed), looks = []; let l = null, ms = [];
  for (let i = 0; st.phase !== 'over'; i++) {
    if (i > 20000) throw new Error('stuck');
    const p = actor(st), t0 = performance.now(), a = ai.choose(st, p, rng, { memory, look: x => { l = x; looks.push([p, x.turn, x.phase, +x.value.toFixed(4), x.C.map(c => [c.a, +c.p.toFixed(4), +(c.q / x.n).toFixed(5)]), x.n, x.used]); }, trace: () => { const x = l; l = null; return x ? x.C[0].a : undefined; } });
    ms.push(Math.round(performance.now() - t0)); st = E.apply(st, p, a); for (let q = 0; q < 4; q++) ai.observe(st, q, { memory });
  }
  return { g, win: st.winner, turns: st.turns, looks, ms };
}

// ------------------------------------------------------------ tables
const mean = l => l.reduce((a, b) => a + b, 0) / Math.max(1, l.length), pc = x => (100 * x).toFixed(1);
function corr(a, b) { const ma = mean(a), mb = mean(b); let x = 0, y = 0, z = 0; for (let i = 0; i < a.length; i++) { const p = a[i] - ma, q = b[i] - mb; x += p * q; y += p * p; z += q * q; } return x / Math.sqrt(y * z || 1); }
function fit(v, y) { const mv = mean(v), my = mean(y); let a = 0, b = 0; for (let i = 0; i < v.length; i++) { a += (v[i] - mv) * (y[i] - my); b += (v[i] - mv) ** 2; } const s = a / b; return { slope: s, at0: my - s * mv }; }
function auc(v, w) { const o = v.map((x, i) => [x, w[i]]).sort((a, b) => a[0] - b[0]); let r = 0, n1 = 0; for (let i = 0; i < o.length;) { let j = i; while (j < o.length && o[j][0] === o[i][0]) j++; for (let k = i; k < j; k++) if (o[k][1]) { r += (i + j + 1) / 2; n1++; } i = j; } return (r - n1 * (n1 + 1) / 2) / (n1 * (o.length - n1) || 1); }
const table = (head, rows) => '| ' + head.join(' | ') + ' |\n|' + '---|'.repeat(head.length) + '\n' + rows.map(r => '| ' + r.join(' | ') + ' |\n').join('') + '\n';

function read(games) {
  const all = []; // one entry a question
  for (const G of games) for (const r of G.rows) all.push({ g: G.g, seat: r[0], t: r[1], on: r[2], v: r[3], a: r[4], n: r[5], now: r[6], p: (r[3] + 1) / 2, w: G.win === r[0] ? 1 : 0, vp: G.vp[r[0]], lead: G.vp[r[0]] - Math.max(...G.vp.filter((_, q) => q !== r[0])), share: r[1] / Math.max(1, G.turns), left: G.turns - r[1] });
  // gap by game: the average difference between "won" and the stated chance, with an interval from whole games
  const gap = l => { const by = new Map(); for (const x of l) { const b = by.get(x.g) || [0, 0]; b[0] += x.w - x.p; b[1]++; by.set(x.g, b); } const k = [...by.values()], m = k.reduce((a, b) => a + b[0], 0) / l.length; const se = Math.sqrt(k.reduce((a, b) => a + (b[0] - m * b[1]) ** 2, 0)) / l.length; return `${pc(m)} (${pc(m - 1.96 * se)} to ${pc(m + 1.96 * se)})`; };
  const brier = l => mean(l.map(x => (x.w - x.p) ** 2)), ref = l => { const m = mean(l.map(x => x.w)); return m * (1 - m); };
  const line = (name, l) => { const v = l.map(x => x.v), f = fit(v, l.map(x => x.w)); return [name, l.length, pc(mean(l.map(x => x.p))), pc(mean(l.map(x => x.w))), gap(l), corr(v, l.map(x => x.w)).toFixed(3), auc(v, l.map(x => x.w)).toFixed(3), brier(l).toFixed(4), ref(l).toFixed(4), f.slope.toFixed(3), f.at0.toFixed(3)]; };
  const H = ['', 'questions', 'stated %', 'won %', 'won - stated (95%, by game)', 'corr. with winning', 'AUC', 'Brier', 'Brier of a constant', 'fit: slope', 'fit: at 0'];
  let md = `${games.length} games, ${all.length} values; stated = (value + 1) / 2\n\n`;
  const on = all.filter(x => x.on), off = all.filter(x => !x.on), bin = (k, lo, hi) => l => l.filter(x => x[k] >= lo && x[k] < hi);
  const rows = [line('own question', on), line('off turn', off)];
  for (const [lo, hi] of [[0, 1], [1, 20], [20, 40], [40, 60], [60, 80], [80, 999]]) { rows.push(line(`own, turn ${lo}-${hi - 1}`, bin('t', lo, hi)(on))); if (hi > 1) rows.push(line(`off, turn ${lo}-${hi - 1}`, bin('t', lo, hi)(off))); }
  md += table(H, rows.filter(r => r[1]));
  // by stated chance
  md += table(['stated chance', 'own: questions', 'stated', 'won', 'off: questions', 'stated', 'won'], [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(i => { const f = l => { const k = l.filter(x => Math.min(9, Math.floor(x.p * 10)) === i); return [k.length, pc(mean(k.map(x => x.p))), pc(mean(k.map(x => x.w)))]; }; return [`${i * 10}-${i * 10 + 10}%`, ...f(on), ...f(off)]; }));
  // what else it could be: correlation with winning, final points, final lead, points now
  const C = l => { const v = l.map(x => x.v); return ['w', 'vp', 'lead', 'now', 'left'].map(k => corr(v, l.map(x => x[k])).toFixed(3)); };
  md += table(['correlation of the value with', 'winning', 'final points', 'final lead', 'points now', 'turns left'], [['own question', ...C(on)], ['off turn', ...C(off)]]);
  // the four seats at the start of a turn: do the chances add up to 1?
  const sums = []; for (const G of games) for (let i = 0; i < G.rows.length; i++) if (!G.rows[i][2] && (i === 0 || G.rows[i - 1][2]) && G.rows[i + 3] && G.rows[i + 3][2] && G.rows[i + 1][2] === 0) sums.push(G.rows.slice(i, i + 4).reduce((a, r) => a + (r[3] + 1) / 2, 0));
  const ms = mean(sums), sd = Math.sqrt(mean(sums.map(x => (x - ms) ** 2))); md += `Four seats at the start of a turn: chances add up to ${ms.toFixed(3)} on average, spread (sd) ${sd.toFixed(3)}, ${sums.length} turns.\n\n`;
  // does a move change the value by itself? value at this seat's next question (or off turn) minus the value when it picked
  const step = {}; for (const G of games) { const last = [null, null, null, null]; for (const r of G.rows) { const b = last[r[0]]; if (b) { const k = nameOf(b[4]) + (r[2] ? '' : ' -> off turn'), s = (step[k] = step[k] || []); s.push([G.g, (r[3] - b[3]) / 2]); } last[r[0]] = r[2] ? r : null; } if (G.rows.length) for (let q = 0; q < 4; q++) if (last[q] && G.win === q) (step[nameOf(last[q][4]) + ' -> won'] = step[nameOf(last[q][4]) + ' -> won'] || []).push([G.g, (1 - last[q][3]) / 2]); }
  md += table(['move picked', 'times', 'change of the stated chance, points', 'spread (sd)'], Object.entries(step).sort((a, b) => b[1].length - a[1].length).map(([k, l]) => { const d = l.map(x => x[1]), m = mean(d), s = Math.sqrt(mean(d.map(x => (x - m) ** 2))); return [k, l.length, `${(100 * m).toFixed(2)} (+-${(196 * s / Math.sqrt(l.length)).toFixed(2)})`, (100 * s).toFixed(1)]; }));
  return md;
}

function readJudged(games) {
  const L = games.flatMap(G => G.looks.map(l => ({ g: G.g, w: G.win === l[0] ? 1 : 0, phase: l[2], v: (l[3] + 1) / 2, C: l[4], n: l[5], used: l[6] }))), ms = games.flatMap(G => G.ms).sort((a, b) => a - b), at = p => ms[Math.floor(p * (ms.length - 1))];
  let md = `${games.length} games, ${L.length} judged questions of ${ms.length} decisions; time a decision (4 at once on a runner): mean ${mean(ms).toFixed(0)} p95 ${at(0.95)} max ${at(1)} ms\n\n`;
  const group = k => { const m = {}; for (const l of L) (m[k(l)] = m[k(l)] || []).push(l); return Object.entries(m).sort((a, b) => b[1].length - a[1].length); };
  md += table(['the net\'s move', 'questions', 'chance before', 'judged after', 'won', 'difference judged - before (sd)', 'AUC before', 'AUC judged'], [['all', L], ...group(l => l.phase + ': ' + nameOf(l.C[0][0]))].map(([k, l]) => { const d = l.map(x => x.C[0][2] - x.v), m = mean(d); return [k, l.length, pc(mean(l.map(x => x.v))), pc(mean(l.map(x => x.C[0][2]))), pc(mean(l.map(x => x.w))), `${(100 * m).toFixed(2)} (${(100 * Math.sqrt(mean(d.map(x => (x - m) ** 2)))).toFixed(1)})`, auc(l.map(x => x.v), l.map(x => x.w)).toFixed(3), auc(l.map(x => x.C[0][2]), l.map(x => x.w)).toFixed(3)]; }));
  const pairs = L.flatMap(l => l.C.slice(1).map(c => ({ k: l.phase + ': ' + nameOf(c[0]) + ' instead of ' + nameOf(l.C[0][0]), r: Math.log(l.C[0][1] / c[1]), d: 100 * (c[2] - l.C[0][2]) })));
  const row = (k, l) => { const d = l.map(x => x.d), m = mean(d); return [k, l.length, m.toFixed(2), Math.sqrt(mean(d.map(x => (x - m) ** 2))).toFixed(2), pc(l.filter(x => x.d > 0).length / l.length)]; };
  md += table(['log(share of top / share of other)', 'pairs', 'other minus top, points', 'sd', 'other judged better %'], [[0, 0.25], [0.25, 0.5], [0.5, 1], [1, 1.5], [1.5, 2], [2, 3], [3, 9]].map(([a, b]) => row(a + '-' + b, pairs.filter(x => x.r >= a && x.r < b))));
  const kinds = {}; for (const p of pairs) (kinds[p.k] = kinds[p.k] || []).push(p); md += table(['pair', 'pairs', 'other minus top, points', 'sd', 'other judged better %'], Object.entries(kinds).sort((a, b) => b[1].length - a[1].length).slice(0, 25).map(([k, l]) => row(k, l)));
  md += table(['win chance asked per e-fold', 'moves changed, % of judged', 'judged gain when changed, points'], [0, 0.005, 0.01, 0.015, 0.02, 0.03, 0.05].map(c => { const g = L.map(l => { let b = l.C[0]; const s = x => x[2] + c * Math.log(x[1]); for (const x of l.C) if (s(x) > s(b)) b = x; return b === l.C[0] ? null : 100 * (b[2] - l.C[0][2]); }).filter(x => x !== null); return [c, pc(g.length / L.length), mean(g).toFixed(2)]; }));
  return md;
}

async function main() {
  const o = { games: 4, seed: 1890, from: 0, procs: 1, ports: 'theirs', json: null, child: false }, v = process.argv.slice(2);
  for (let i = 0; i < v.length; i++) { const k = v[i].replace(/^--/, ''); if (k === 'child') o.child = true; else o[k] = /^\d+$/.test(v[i + 1]) ? +v[++i] : v[++i]; }
  if (o.read) { const x = JSON.parse(fs.readFileSync(o.read, 'utf8')), md = (x.o.judge ? readJudged : read)(x.games); if (o.md) fs.appendFileSync(o.md, md); console.log(md); return; }
  if (o.child) { const ai = require('./player.js').withKnobs('int8' + (o.judge ? '/' + o.judge : '')), out = []; for (let g = o.from; g < o.from + o.games; g++) out.push((o.judge ? judged : game)(ai, g, o)); process.send(out, () => process.exit(0)); return; }
  const per = Math.ceil(o.games / o.procs), jobs = []; for (let a = 0; a < o.games; a += per) jobs.push([o.from + a, Math.min(per, o.games - a)]);
  const parts = await Promise.all(jobs.map(([a, n]) => new Promise((ok, no) => { const c = fork(__filename, ['--child', '--from', a, '--games', n, '--seed', o.seed, '--ports', o.ports].concat(o.judge ? ['--judge', o.judge] : []).map(String)); let got; c.on('message', x => { got = x; }); c.on('exit', e => (got ? ok(got) : no(new Error('worker exit ' + e)))); })));
  const games = parts.flat(); if (o.json) { fs.mkdirSync(path.dirname(path.resolve(o.json)), { recursive: true }); fs.writeFileSync(o.json, JSON.stringify({ kind: 'gs-value', o, games })); }
  console.log((o.judge ? readJudged : read)(games));
}
module.exports = { game, judged, actor, read, readJudged, nameOf };
if (require.main === module) main().catch(e => { console.error(e); process.exit(1); });
