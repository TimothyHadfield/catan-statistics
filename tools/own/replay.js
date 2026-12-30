// Teacher games played again from their written picks (docs/own-aids-plan.md), without any network, to add js/own/own-aids.js to the input,
// to measure how long development cards are held, and to check the aids against what really happened.
//   node tools/own/replay.js --data DIR --out DIR [--mode aids|rates] [--job 0 --jobs 1] [--procs 4] [--boards 0 = all] --json FILE
// Every question is encoded again and must equal the written row byte for byte, or the board counts as broken. Left out: boards with v4.2
// seats (their moves weren't written down) and files of the correction round.
// aids: DIR/<file>.x .m .i .q .json as tools/own/data.js writes them, questions with a choice only, plus .z = own-aids.js with all its groups
//       and .t = six bytes a row, the truth for the probe: points and knights the three other seats really hold (seat after me first)
// Both: life = [kind of card][own turns until played, or still held at the end]; score = how the numbers fit the truth, on boards held out
'use strict';
const fs = require('fs'), path = require('path'), pool = require('./pool.js');
const E = require('../../js/engine.js'), N = require('../../js/own/own-encode.js'), A = require('../../js/own/own-aids.js'), Player = require('../../js/own/own-player.js');
const S = N.SCHEMA, CLOSED = S.table.findIndex(f => f[0] === 'closed'), AGES = 40, held = b => Math.floor(b / 40) % 25 === 0;

function shrink(old, n) { // which bytes of a row of today a row with the older fields has; null = all
  if (JSON.stringify(old) === JSON.stringify(S)) return null; const l = [], full = N.size(54, 72, 19, n), t = S.table.length, s = S.seat.length;
  for (let i = 0; i < old.table.length; i++) l.push(i); for (let p = 0; p < n; p++) for (let i = 0; i < old.seat.length; i++) l.push(t + p * s + i); for (let i = t + n * s; i < full; i++) l.push(i); return l;
}
const blank = () => ({ boards: 0, rows: 0, broken: 0, why: [], played: Array.from({ length: 5 }, () => Array(AGES).fill(0)), kept: Array.from({ length: 5 }, () => Array(AGES).fill(0)), newest: [0, 0], oldest: [0, 0], score: {} });
const hit = (s, name, p, yes) => { const h = s.score[name] || (s.score[name] = Array.from({ length: 37 }, () => [0, 0, 0])), k = Math.max(0, Math.min(36, Math.round(36 * p))); h[k][0]++; if (yes) h[k][1]++; h[k][2] += p; };

// one board: rows = per seat [{ x, pick, turn, choice }]; add(q, i, x, z, t) takes the choices, seat by seat, in order
function board(b, rows, keep, s, wantAids, add) {
  const T = require('./teacher.js'), P = rows.length, at = rows.map(() => 0), fail = why => { throw new Error(why); }; let cur = null;
  const mind = { everyOffer: true, offers: 2, ask(vw, me) { // nothing is asked: only "the offer was refused by the rules" is told by the row, which was written after it was found out
    const r = rows[me][at[me]], A0 = N.idsOf(vw), logits = new Float32Array(A0.count); if (r && r.x[CLOSED]) logits[A0.open] = 1; return { logits, value: 0 };
  } }, base = Player.make(mind), seat = { level: 'expert', choose: (st, p, rng, ctx) => { cur = st; return base.choose(st, p, rng, ctx); }, observe: (st, p, ctx) => { cur = st; base.observe(st, p, ctx); } };
  const cards = rows.map(() => []), ended = rows.map(() => 0), wait = rows.map(() => []), judge = held(b); let looked = -1, asked = 0;
  const st = T.table(rows.map(() => seat), 3000000000 + b, b % 2 ? 'ours' : 'theirs', q => ({ trace: t => {
    const i = at[q]++, r = rows[q][i]; if (!r) fail('more questions than written'); if (r.turn !== t.vw.turns) fail('other turn');
    const x = N.encode(t.vw, q, t.sit, t.notes); const j = keep ? keep.findIndex((c, k) => x[c] !== r.x[k]) : x.findIndex((c, k) => c !== r.x[k]); if (j >= 0) fail(`other input at question ${i} of seat ${q}, byte ${j}: ${x[keep ? keep[j] : j]}, written ${r.x[j]}`);
    if (r.choice) { let z = null, truth = null; if (wantAids) { z = A.encode(t.vw, q, t.sit, t.notes, A.GROUPS); truth = [1, 2, 3].flatMap(k => ['V', 'K'].map(c => cur.players[(q + k) % P].dev.filter(d => d === c).length)); } add(q, i, x, z, truth); }
    if (judge && t.vw.phase !== 'setup' && ++asked % 7 === 0) guess(t, q); return r.pick;
  } }), (st, p, a) => { // before every move, with everything open
    if (st.phase === 'main' && st.turn === p && looked !== st.turns) { looked = st.turns; const l = A.plans(st, p), rate = [0, 1, 2, 3, 4].map(r => E.rate(st, p, r)), four = [l.town, l.city, l.road, l.card].map(c => !!c && A.pays(st.players[p].res, c, rate)); for (const w of wait[p]) { w.four.forEach((x, i) => hit(s, ['town', 'city', 'road', 'card'][i], x / 36, four[i])); w.turn = st.turns; } }
    if (a.t === 'end') ended[p]++;
    if (a.t === 'buy') cards[p].push([A.TYPES.indexOf(st.deck[st.deck.length - 1]), ended[p]]);
    if (a.t === 'play') { const k = A.TYPES.indexOf(a.card), can = cards[p].filter(c => c[1] < ended[p]), c = can.filter(x => x[0] === k).pop(); s.newest[can[can.length - 1] === c ? 1 : 0]++; s.oldest[can[0] === c ? 1 : 0]++; s.played[k][Math.min(AGES - 1, ended[p] - c[1])]++; cards[p].splice(cards[p].indexOf(c), 1); }
    if (a.t === 'end' && wait[p].length) { for (const w of wait[p]) if (w.turn === st.turns) hit(s, 'win', w.win / 36, false); wait[p] = wait[p].filter(w => w.turn !== st.turns); }
  });
  // what the aids say about the others now; the truth is looked up on their next turn (wait) or at once (cards)
  function guess(t, q) {
    const F = guess.F || (guess.F = Object.fromEntries(A.fieldsOf(['next', 'win']).map((f, i) => [f[0], i]))), w = Object.keys(F).length, z = A.encode(t.vw, q, t.sit, t.notes, ['next', 'win']), d = A.cards(t.vw, q, t.notes), flat = A.cards(t.vw, q, t.notes, true);
    for (let k = 1; k < P; k++) {
      const p = (q + k) % P, D = cur.players[p].dev; if (t.vw.turn !== p) wait[p].push({ four: [F.nTown, F.nCity, F.nRoad, F.nCard].map(i => z[k * w + i]), win: z[k * w + F.nWin], turn: -1 }); if (!D.length) continue;
      for (const [name, r] of [['', d[p]], [' flat', flat[p]]]) { hit(s, 'a point' + name, 1 - r.points[0], D.includes('V')); hit(s, 'two points' + name, 1 - r.points[0] - (r.points[1] || 0), D.filter(c => c === 'V').length > 1); hit(s, 'a knight' + name, r.knight1, D.includes('K')); }
    }
  }
  rows.forEach((l, q) => { if (at[q] !== l.length) fail('fewer questions than written'); });
  wait.forEach((l, p) => { for (const w of l) if (w.turn === st.turns || (st.winner === p && st.turn === p)) hit(s, 'win', w.win / 36, st.winner === p); });
  cards.forEach((l, p) => { for (const [k, t] of l) s.kept[k][Math.min(AGES - 1, Math.max(0, ended[p] - t - 1))]++; });
  s.boards++; return st;
}

// one file of teacher games
function file({ base, out, mode, boards, name }) {
  const s = blank(), f = JSON.parse(fs.readFileSync(base + '.json', 'utf8')); if (f.student || f.tables || !f.choices) return s;
  const n = f.info.seats, L = f.info.length, keep = shrink(f.info.schema, n), X = fs.openSync(base + '.x', 'r'), M = fs.readFileSync(base + '.m'), I = fs.readFileSync(base + '.i'), Q = fs.readFileSync(base + '.q'), all = M.length / 16, W = {};
  if (mode === 'aids') { fs.mkdirSync(out, { recursive: true }); for (const k of ['x', 'm', 'i', 'q', 'z', 't']) W[k] = fs.openSync(`${out}/${name}.${k}`, 'w'); }
  let lab = 0, kept = 0;
  for (let a = 0; a < all && (!boards || s.boards < boards);) {
    const b = M.readUInt32LE(a * 16); let e = a; while (e < all && M.readUInt32LE(e * 16) === b) e++;
    const xs = Buffer.alloc((e - a) * L); fs.readSync(X, xs, 0, xs.length, a * L); const rows = Array.from({ length: n }, () => []), where = [], put = [];
    for (let j = a; j < e; j++) { const m = M.subarray(j * 16, j * 16 + 16), choice = !!(m[11] & 1); where.push(lab); rows[m[8]].push({ x: xs.subarray((j - a) * L, (j - a + 1) * L), pick: m.readUInt16LE(4), turn: m.readUInt16LE(6), choice, j }); if (choice) lab += m[13]; }
    a = e; if (b % 20 < 3) continue;
    try { board(b, rows, keep, s, mode === 'aids', (q, i, x, z, t) => { s.rows++; if (z) put.push([rows[q][i].j, x, z, t]); }); } catch (err) { s.broken++; if (s.why.length < 5) s.why.push(b + ': ' + err.message); continue; }
    if (mode !== 'aids') continue; put.sort((u, v) => u[0] - v[0]); kept += put.length; const cut = (D, w) => Buffer.concat(put.map(([j]) => D.subarray(where[j - put.base] * w, (where[j - put.base] + M[j * 16 + 13]) * w))); put.base = e - where.length;
    fs.writeSync(W.x, Buffer.concat(put.map(p => p[1]))); fs.writeSync(W.z, Buffer.concat(put.map(p => p[2]))); fs.writeSync(W.t, Buffer.from(put.flatMap(p => p[3]))); fs.writeSync(W.m, Buffer.concat(put.map(([j]) => M.subarray(j * 16, j * 16 + 16)))); fs.writeSync(W.i, cut(I, 2)); fs.writeSync(W.q, cut(Q, 1));
  }
  fs.closeSync(X); if (mode === 'aids') { for (const k in W) fs.closeSync(W[k]); fs.writeFileSync(`${out}/${name}.json`, JSON.stringify({ from: f.from, games: s.boards, questions: kept, choices: kept, student: false, tables: '', aids: { ...A.schema(A.GROUPS), fields: A.FIELDS }, kept: A.KEPT, info: require('./data.js').info(n) })); }
  return s;
}
const add = (a, b) => (typeof a === 'number' ? a + b : a.map((x, i) => add(x, b[i])));
function sum(l) {
  const r = blank(); for (const s of l) { for (const k of ['boards', 'rows', 'broken', 'played', 'kept', 'newest', 'oldest']) r[k] = add(r[k], s[k]); r.why = r.why.concat(s.why).slice(0, 5); for (const k in s.score) r.score[k] = r.score[k] ? add(r.score[k], s.score[k]) : s.score[k]; } return r;
}
// how often a card is still held after so many own turns (Kaplan-Meier: cards still held at the end count as long as they were watched)
function survival(s) {
  return Object.fromEntries(A.TYPES.map((t, k) => { let left = 0, at = 1; for (let a = 0; a < AGES; a++) left += s.played[k][a] + s.kept[k][a]; const out = [1]; let risk = left - s.kept[k][0]; for (let a = 1; a < AGES; a++) { at *= risk ? 1 - s.played[k][a] / risk : 1; out.push([+at.toFixed(3), risk]); risk -= s.played[k][a] + s.kept[k][a]; } return [t, out]; }));
}
function judge(h) { // log-loss against always the average, area under the curve, and the table said -> true in steps of a sixth
  let n = 0, y = 0, ll = 0, auc = 0, below = 0; for (const [a, b] of h) { n += a; y += b; } h.forEach(([a, b, p], k) => { if (!a) return; const q = Math.min(0.995, Math.max(0.005, p / a)); ll -= b * Math.log(q) + (a - b) * Math.log(1 - q); auc += b * (below + (a - b) / 2); below += a - b; });
  const m = y / n, c = -(m * Math.log(m) + (1 - m) * Math.log(1 - m)), steps = []; for (let k = 0; k < 37; k += 6) { const l = h.slice(k, k + 6), N1 = l.reduce((a, x) => a + x[0], 0); if (N1) steps.push(`${(100 * l.reduce((a, x) => a + x[2], 0) / N1).toFixed(0)}>${(100 * l.reduce((a, x) => a + x[1], 0) / N1).toFixed(0)}`); }
  return { n, yes: +(100 * m).toFixed(1), logloss: +(ll / n).toFixed(4), average: +c.toFixed(4), auc: +(auc / (y * (n - y))).toFixed(4), said: steps.join(' ') };
}
function table(s) {
  const v = survival(s); let o = `${s.boards} boards played again, ${s.rows} questions with a choice, ${s.broken} broken ${s.why.join('; ')}; card played was the newest it could play ${(100 * s.newest[1] / (s.newest[0] + s.newest[1])).toFixed(1)}%, the oldest ${(100 * s.oldest[1] / (s.oldest[0] + s.oldest[1])).toFixed(1)}%\n\n| still held after own turns | ${[0, 1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20].join(' | ')} |\n|---|${'---|'.repeat(12)}\n`;
  for (const t in v) o += `| ${t} | ${[0, 1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20].map(a => (a ? `${v[t][a][0]} (${v[t][a][1]})` : 1)).join(' | ')} |\n`;
  o += '\n| on boards held out | times | true % | log-loss | always the average | AUC | said > true, % |\n|---|---|---|---|---|---|---|\n'; for (const k of Object.keys(s.score).sort()) { const j = judge(s.score[k]); o += `| ${k} | ${j.n} | ${j.yes} | ${j.logloss} | ${j.average} | ${j.auc} | ${j.said} |\n`; }
  return o;
}
function bases(dir) { const l = []; const go = d => { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); if (f.isDirectory()) go(p); else if (p.endsWith('.json') && fs.existsSync(p.slice(0, -5) + '.x')) l.push(p.slice(0, -5)); } }; go(dir); return l.sort(); }
async function main(o) {
  const todo = bases(o.data).filter((_, i) => i % o.jobs === o.job).map((base, i) => ({ base, out: o.out, mode: o.mode, boards: o.boards, name: `r${o.job}-${i}` })), s = sum(await pool.run(__filename, todo, o.procs));
  if (o.json) { fs.mkdirSync(path.dirname(path.resolve(o.json)), { recursive: true }); fs.writeFileSync(o.json, JSON.stringify({ kind: 'replay', id: o.id, sum: s })); }
  console.log(table(s)); if (s.broken > s.boards / 1000) throw new Error('too many broken boards'); return s;
}
module.exports = { main, board, file, sum, table, survival, judge, shrink };
if (require.main === module) {
  if (pool.child()) pool.serve(file);
  else { const o = { data: 'data', out: 'out', mode: 'aids', job: 0, jobs: 1, procs: 1, boards: 0, json: null }, v = process.argv.slice(2); for (let i = 0; i < v.length; i += 2) o[v[i].slice(2)] = /^\d+$/.test(v[i + 1]) ? +v[i + 1] : v[i + 1]; main(o).catch(e => { console.error(e); process.exit(1); }); }
}
