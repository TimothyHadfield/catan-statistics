// The exam without games (docs/copy-lookahead-plan.md, section 2): a new network's pick against the old one's at the decisions of the leak
// map, whose answers were all played on in 64 made-up worlds. It informs, it doesn't stop a run.
//   node tools/own/exam.js --positions LEAKDIR --net old.bin --out exam      plays the map's games again (same boards, same draws) and writes the
//        questions down; stops if a single decision differs from the map
//   node tools/own/exam.js --exam exam --nets A=netA.bin,B=netB.bin --net old.bin
'use strict';
const fs = require('fs'), path = require('path'), pool = require('./pool.js'), L = require('./leak.js');

// how the map was drawn (deep-run/leak1a: seed 5000, games from 0; leak1b: seed 5002, games from 10,000)
const MAP = { worlds: 0.5, scale: 1, want: { town1: 0.2, town2: 0.3, openroad1: 0.1, openroad2: 0.1, offer: 1.0, 'offer cards': 1.5, build: 2.2, end: 0.6, bank: 0.2, dev: 1.3, 'before roll': 0.45, answer: 0.15, tile: 1.4, victim: 0.15, discard: 0.35, freeroad: 0.1 } };
// one game of the map again: the same decisions, now with the question itself
function again(m) {
  const { asked } = require('./label.js'), r = L.mapGame({ ...m.map, g: m.g, positions: true, keep: t => ({ x: Buffer.from(asked(t)).toString('base64'), ok: t.ok.slice() }) });
  if (r.decs.length !== m.decs.length) throw new Error('game ' + m.g + ': other decisions'); r.decs.forEach((d, i) => { const o = m.decs[i]; if (o.a.join() !== d.a.join() || o.kind !== d.kind || o.seat !== d.seat || o.turn !== d.turn || o.p.some((p, j) => Math.abs(p - d.p[j]) > 2e-3)) throw new Error('game ' + m.g + ' decision ' + i + ' differs from the map'); });
  return { g: m.g, rows: r.decs.map(d => d.kept) };
}
async function positions(o) {
  const todo = []; for (const f of L.under(o.positions)) { for (const l of fs.readFileSync(f, 'utf8').split('\n')) if (l) { const g = JSON.parse(l); todo.push({ g: g.g, map: { net: o.net, seed: g.g < 10000 ? 5000 : 5002, ...MAP }, decs: g.decs.map(d => ({ a: d.a, p: d.p, kind: d.kind, seat: d.seat, turn: d.turn })) }); } }
  const out = await pool.run(__filename, o.games ? todo.slice(0, o.games) : todo, o.procs, {}); fs.mkdirSync(path.dirname(path.resolve(o.out)), { recursive: true }); fs.writeFileSync(o.out + '.json', JSON.stringify(out)); console.log(`${out.length} games, ${out.reduce((a, g) => a + g.rows.length, 0)} questions of the leak map again, all the same as in the map`);
}
// points a seat and game of net `run` above the map's own pick. An answer the map never tried counts as the worst one it tried.
function score(games, exam, run) {
  const E = new Map(exam.map(g => [g.g, g.rows])), one = new Uint16Array(games.length).fill(1), W = L.draws(games), all = Array.from({ length: Math.max(...games.map(g => Math.max(0, ...g.decs.map(d => d.n)))) }, (_, i) => i), idx = d => (d.idx = d.idx || all.slice(0, d.n)); let unknown = 0, n = 0, moved = 0;
  const K = L.gather(games.map(g => ({ ...g, decs: g.decs.map((d, i) => ({ d, q: E.get(g.g)[i], s: d.s })) })), ({ d, q }) => {
    const r = run(Buffer.from(q.x, 'base64')); let b = q.ok[0]; for (const a of q.ok) if (r[a] > r[b]) b = a; const j = d.a.indexOf(b), v = d.a.map((_, k) => (k ? 100 * L.above(d, k, idx(d), L.MAIN.by) : 0)); n++; if (j < 0) unknown++; if (j) moved++;
    return [j < 0 ? Math.min(...v) : v[j], j > 0 ? 100 * L.above(d, j, idx(d), -1) : 0, j < 0 ? 1 : 0, j ? 1 : 0];
  }), kinds = Object.keys(K), sum = (w, k) => kinds.reduce((a, s) => a + L.freq(games, s) * L.estimate(K[s], w, k), 0), B = W.map(w => sum(w, 0)), [lo, hi] = L.lohi(B.slice());
  return { points: sum(one, 0), lo, hi, wins: sum(one, 1), changedAGame: sum(one, 3), unknown: 100 * unknown / n, moved: 100 * moved / n, B, kinds: Object.fromEntries(kinds.map(s => [s, L.freq(games, s) * L.estimate(K[s], one, 0)])) };
}
function text(games, exam, nets) {
  const f = x => x.toFixed(2), R = Object.entries(nets).map(([k, run]) => [k, score(games, exam, run)]); if (R[0][1].moved > 0) throw new Error('the old network picks another move than in the map: the questions were not written down right'); // the first one is the map's own
  const out = [`**Exam without games: ${games.length} games of the leak map, ${games.reduce((a, g) => a + g.decs.length, 0)} decisions** (win points a seat and game above v5.0's pick, by the win output at my 4th next turn)\n`, '| net | points (95%) | by real wins | other pick a game | picks the map never tried, % |', '|---|---|---|---|---|'];
  for (const [k, r] of R) out.push(`| ${k} | ${f(r.points)} (${f(r.lo)} to ${f(r.hi)}) | ${f(r.wins)} | ${r.changedAGame.toFixed(1)} | ${r.unknown.toFixed(1)} |`);
  out.push(''); for (let i = 0; i < R.length; i++) for (let j = i + 1; j < R.length; j++) { const [lo, hi] = L.lohi(R[i][1].B.map((x, k) => x - R[j][1].B[k])); out.push(`${R[i][0]} minus ${R[j][0]}: ${f(R[i][1].points - R[j][1].points)} (${f(lo)} to ${f(hi)})`); }
  out.push(`\n| kind | ${R.map(r => r[0]).join(' | ')} |\n|---|${R.map(() => '---').join('|')}|`); for (const s of Object.keys(R[0][1].kinds)) out.push(`| ${s} | ${R.map(r => f(r[1].kinds[s])).join(' | ')} |`); return out.join('\n');
}
module.exports = { again, positions, score, text };
if (require.main === module) {
  if (pool.child()) pool.serve(again);
  else {
    const o = { procs: 1 }, v = process.argv.slice(2); for (let i = 0; i < v.length; i++) o[v[i].slice(2)] = /^[\d.]+$/.test(v[i + 1]) ? +v[++i] : v[++i];
    if (o.positions) positions(o).catch(e => { console.error(e); process.exit(1); });
    else {
      const T = require('./teacher.js'), E = require('../../js/engine.js'), exam = JSON.parse(fs.readFileSync(o.exam + '.json', 'utf8')), have = new Set(exam.map(g => g.g)), games = L.read(L.under(o.map)).filter(g => have.has(g.g)), run = f => { const net = T.own(f); return x => net.run(new Uint8Array(x), E.G, 4).logits; };
      const s = text(games, exam, Object.fromEntries([['old', o.net], ...o.nets.split(',').map(x => x.split('='))].map(([k, f]) => [k, run(f)]))); console.log(s); if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, s + '\n');
    }
  }
}
