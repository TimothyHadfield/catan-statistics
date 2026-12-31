// What would the look-ahead do? Positions from games of our own network, with the look-ahead's scores (docs/copy-lookahead-plan.md, section 1).
//   node tools/own/label.js --net net.bin --from 20000000 --range 0 100 --minutes 300 --procs 4 --out out/look-0 [--openings 0.5]    plays and looks
//   node tools/own/label.js --make DIR [DIR ...] --to DIR --arm look|own [--T 0.01] [--half 1 | --other 1]     files for tools/own/train.py (half: half of the boards)
//   node tools/own/label.js --report DIR [DIR ...]
// Our network plays; at drawn questions the look-ahead is asked, in every seat our network holds, through the very player that was tested
// (js/own/own-deep.js: choose, seat view, card counting). In half of the cases its move is also played. Openings have boards of their own.
// For every look one question of the same seat and game is kept where the look-ahead would NOT look ("stay as you are": one move has 90% or
// more, or only one has 2%). Questions where it would look, but wasn't drawn, are never kept: they would teach the old move there.
// Files: x, m, i, q as in tools/own/data.js, only the questions kept, q = the network's own shares, flags + 16 = a look was made here;
// .look = a line of JSON a game: { b, table, opening, seats, winner, vp, turns, n: rows in the files, seen: { kind: questions where a look was possible },
//   looks: [{ row: which of this game's rows, kind, seat, turn, a: answers tried (the network's first), p: its shares, q: per answer the score in
//   each world, 16 bits, in the worlds' order (the first 4, 8 or 16 = the same look with fewer worlds), best, played, calls, ms }] }
'use strict';
const fs = require('fs'), path = require('path'), pool = require('./pool.js'), { mulberry } = require('../../tests/arena.js');
const PLAN = { top: 4, min: 0.02, sure: 0.9, worlds: 32, rounds: 2, c: 0.01, halve: true }, LIMITS = [2, 99];
// How often a look is made where one is possible. OPEN: on the boards for openings, and only there. LATER: on the others; looks wanted a seat
// and game (4.4 in all, by the points the leak map found, runs 52773404450 + 52773439149) divided by how often one is possible (39% test).
const OPEN = { town1: 1, town2: 0.9, openroad1: 0.33, openroad2: 0.25 };
const WANTED = { 'offer cards': 1.04, build: 1.1, bank: 0.52, offer: 0.52, end: 0.33, tile: 0.26, dev: 0.26, victim: 0.13, 'before roll': 0.13, freeroad: 0.065, discard: 0.03, answer: 0.03 };
const COMES = { 'offer cards': 7.9, build: 4.9, bank: 2.9, offer: 5, end: 6.7, tile: 4.1, dev: 3.2, victim: 1.5, 'before roll': 1.3, freeroad: 0.5, discard: 2.1, answer: 2.6 };
const LATER = Object.fromEntries(Object.keys(WANTED).map(k => [k, Math.min(1, WANTED[k] / COMES[k])])), MOST = 10; // never more looks a seat and game
// by the board's number. No Hard tables until the look-ahead is known to win more there (deep-run/vhard)
const TABLES = ['own', 'own', 'own', 'own', 'own', 'v42', 'v42', 'gs'];
const draw = (b, k) => mulberry((Math.imul(b, 2654435761) ^ Math.imul(k + 1, 0x5f356495)) >>> 0); // a board's own numbers, for separate purposes
const inHalf = b => draw(b, 2)() < 0.5, inQuarter = b => inHalf(b) && draw(b, 4)() < 0.5; // the quarter lies inside the half

function seatsOf(b, tables) { // who sits where: with others, 1, 2 or 3 seats are ours
  const l0 = tables || TABLES, other = l0[b % l0.length], r = draw(b, 0); if (other === 'own') return ['own', 'own', 'own', 'own'];
  const l = [0, 1, 2, 3], ours = 1 + Math.floor(r() * 3), out = [other, other, other, other]; for (let i = 0; i < ours; i++) out[l.splice(Math.floor(r() * l.length), 1)[0]] = 'own'; return out;
}
// The input exactly as the network had it. own-player.js notes "no more offers this turn" (notes.closed) after the network has answered and before
// ctx.trace is called; seen by: a closed turn never offers the answer "drop the offer", so if that is among the answers it was still open.
function asked(t) {
  const N = require('../../js/own/own-encode.js'), m = t.notes, shut = m.closed, just = shut === t.vw.turns && t.vw.phase === 'main' && !t.sit.offer && t.ok.includes(N.idsOf(t.vw).cancel);
  if (just) m.closed = -1; const x = N.encode(t.vw, t.me, t.sit, m); m.closed = shut; return x;
}
const pack16 = l => Buffer.from(Uint16Array.from(l, x => Math.round(65535 * Math.min(1, Math.max(0, x)))).buffer).toString('base64');
const open16 = s => { const b = Buffer.from(s, 'base64'); return Array.from({ length: b.length / 2 }, (_, i) => b.readUInt16LE(2 * i) / 65535); };

function play(m) { // m.every = the planted fault of tests/own-deep.test.js: questions where it would look are kept without a look
  const T = require('./teacher.js'), D = require('../../js/own/own-deep.js'), N = require('../../js/own/own-encode.js'), E = require('../../js/engine.js'), Data = require('./data.js');
  const seed = 3000000000 + m.b, r = draw(m.b, 3), who = seatsOf(m.b, m.tables), opening = draw(m.b, 1)() < (m.openings === undefined ? 0.5 : m.openings), rate = m.rate || (opening ? OPEN : LATER), seen = {}, t0 = Date.now(), plan = { ...PLAN, ...m.plan };
  const ai = m.ai || D.make(m.brain || T.own(m.net), { plans: { all: plan }, limits: LIMITS, everyone: LIMITS, looks: 12 }), kept = who.map(() => []), rest = who.map(() => []);
  const ours = q => { let n = 0, now = null, at = 0; return {
    want: kind => { seen[kind] = (seen[kind] || 0) + 1; const x = r(); if (n >= MOST || x >= (rate[kind] || 0)) return false; at = Date.now(); return true; },
    look: x => { n++; now = { ...x, ms: Date.now() - at }; },
    trace: t => {
      const p = Data.share(t.logits, t.ok), x = now, own = x ? x.C[0].a : t.pick, play = x && r() < 0.5 ? x.best : own; now = null;
      const row = () => [asked(t), play, t.vw.turns, N.SCHEMA.phases.indexOf(Data.phaseOf(t)), 4 | (t.ok.length > 1 ? 1 : 0) | (x ? 16 : 0), t.value, t.ok.slice(), p];
      if (x) kept[q].push({ row: row(), look: { kind: x.kind, seat: q, turn: t.vw.turns, a: x.C.map(c => c.a), p: x.C.map(c => +c.p.toFixed(6)), q: x.q.map(pack16), best: x.C.findIndex(c => c.a === x.best), played: play === x.best && play !== own ? 1 : 0, calls: x.calls, ms: x.ms } });
      else if (t.ok.length > 1) { const C = D.candidates(t, plan.top, plan.min); if (m.every || C.length < 2 || C[0].p >= plan.sure) rest[q].push({ row: row() }); }
      return play;
    } }; };
  const seats = who.map(w => (w === 'own' ? { level: 'expert', choose: ai.choose, observe: ai.observe } : T.player(w))), st = T.table(seats, seed, 'ours', q => (who[q] === 'own' ? ours(q) : {}));
  const rows = [[], [], [], []], looks = []; let base = 0;
  for (let q = 0; q < 4; q++) { // the questions without a look, as many as with one, drawn after the game
    const l = kept[q].slice(); for (let k = kept[q].length; k > 0 && rest[q].length; k--) l.push(rest[q].splice(Math.floor(r() * rest[q].length), 1)[0]);
    l.forEach((x, i) => { rows[q].push(x.row); if (x.look) looks.push({ row: base + i, ...x.look }); }); base += l.length;
  }
  const f = Data.pack(m.b, rows, st), line = { b: m.b, table: who.find(w => w !== 'own') || 'own', opening, seats: who, winner: st.winner, vp: who.map((_, q) => E.vp(st, q)), turns: st.turns, n: f.n, seen, looks, ms: Date.now() - t0 };
  return { x: f.x.toString('base64'), m: f.m.toString('base64'), i: f.i.toString('base64'), q: f.q.toString('base64'), n: f.n, choices: f.choices, line };
}

// after so many looks the job looks at itself: the look-ahead changes about 17 to 25% of the picks; far from that the drawing is wrong
const CHECK = 2000, SANE = [0.08, 0.35], changed = L => L.filter(x => x.best > 0).length / Math.max(1, L.length);
async function main(o) {
  const { Writer } = require('./data.js'), w = new Writer(o.out), fd = fs.openSync(o.out + '.look', 'w'), todo = [], t0 = Date.now(); let last = t0, n = 0, c = 0, checked = false;
  for (let g = o.range[0]; g < o.range[1]; g++) todo.push({ net: o.net, b: o.from + g, tables: o.tables, plan: o.plan, openings: o.openings });
  const facts = () => ({ label: true, from: o.from, range: o.range, openings: o.openings, plan: { ...PLAN, ...o.plan }, limits: LIMITS, looks: n, changed: c, minutes: +((Date.now() - t0) / 60000).toFixed(2) });
  const each = r => {
    w.put({ x: Buffer.from(r.x, 'base64'), m: Buffer.from(r.m, 'base64'), i: Buffer.from(r.i, 'base64'), q: Buffer.from(r.q, 'base64'), n: r.n, choices: r.choices }); fs.writeSync(fd, JSON.stringify(r.line) + '\n'); n += r.line.looks.length; c += r.line.looks.filter(x => x.best > 0).length;
    if (Date.now() - last > 60000) { last = Date.now(); w.head(facts()); }
    if (!checked && n >= CHECK) { checked = true; if (c / n < SANE[0] || c / n > SANE[1]) { w.head(facts()); console.error(`STOP: the look-ahead changes ${(100 * c / n).toFixed(1)}% of the picks`); process.exit(1); } }
  };
  await pool.run(__filename, todo, o.procs, { minutes: o.minutes, each }); w.close(facts()); fs.closeSync(fd);
  console.log(JSON.stringify({ games: w.games, looks: n, changed: +(100 * c / Math.max(1, n)).toFixed(1), rows: w.n, minutes: facts().minutes, looksAJobHour: Math.round(n / ((Date.now() - t0) / 3600000)) }));
}

const under = d => fs.readdirSync(d).flatMap(f => { const q = path.join(d, f); return fs.statSync(q).isDirectory() ? under(q) : q.endsWith('.look') ? [q.slice(0, -5)] : []; });
const lines = f => fs.readFileSync(f + '.look', 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l));

// The files for training. arm look: the soft targets. arm own: everything the same, but the network's own shares. flags + 32 = the look-ahead
// chose another move than the network. The win output learns the real result only, in both.
// o.half, o.quarter, o.other = only the boards of inHalf, inQuarter, not inHalf. arm value: the network's own shares and beside them, in .v, what every
// tried answer scored above the old pick over as many worlds (16 bits, 1/10,000; an answer not tried has 0), for train.py --values. o.sure = 2: a changed pick less than 2 standard errors better than the old one teaches
// the network's own shares, i.e. the old move (docs/own-deep-plan.md, step 2 after the audit)
function sureness(q, best) { // how many standard errors the chosen answer is above the old one, over the worlds both were played in
  const n = Math.min(q[best].length, q[0].length), d = Array.from({ length: n }, (_, i) => q[best][i] - q[0][i]), m = d.reduce((a, x) => a + x, 0) / n; return m / (Math.sqrt(d.reduce((a, x) => a + (x - m) ** 2, 0) / (n - 1) / n) || 1e-9);
}
function make(dirs, to, o) {
  const { target } = require('./soft.js'), T = o.T || 0.01, sum = { games: 0, looks: 0, rows: 0, changed: 0, unsure: 0 }, info = require('./data.js').info(), L = info.length; fs.mkdirSync(to, { recursive: true });
  dirs.flatMap(under).forEach((f, k) => {
    const x = fs.readFileSync(f + '.x'), m = fs.readFileSync(f + '.m'), i = fs.readFileSync(f + '.i'), q = fs.readFileSync(f + '.q'), out = { x: [], m: [], i: [], q: [], ...(o.arm === 'value' ? { v: [] } : {}) }; let row = 0, at = 0, n = 0, looks = 0, games = 0;
    for (const g of lines(f)) {
      const use = (!o.half || inHalf(g.b)) && (!o.quarter || inQuarter(g.b)) && (!o.other || !inHalf(g.b)), by = new Map(g.looks.map(l => [l.row, l])); if (use) games++;
      for (let j = 0; j < g.n; j++, row++) {
        const M = Buffer.from(m.subarray(row * 16, row * 16 + 16)), c = M[13], I = i.subarray(at * 2, (at + c) * 2), Q = Buffer.from(q.subarray(at, at + c)), l = by.get(j); at += c; if (M.readUInt32LE(0) !== g.b) throw new Error('rows and games do not fit: ' + f); if (!!l !== !!(M[11] & 16)) throw new Error('a look at the wrong row: ' + f);
        if (!use) continue; n++; const V = new Int16Array(c);
        if (l) { looks++; if (l.best > 0) M[11] |= 32;
          const ok = Array.from({ length: c }, (_, z) => I.readUInt16LE(2 * z)), idx = l.a.map(a => ok.indexOf(a)); if (idx.includes(-1)) throw new Error('an answer that was not allowed: ' + f);
          const S = l.q.map(open16), unsure = l.best > 0 && !!o.sure && sureness(S, l.best) < o.sure; if (l.best > 0) sum.changed++; if (unsure) sum.unsure++;
          if (o.arm === 'value') idx.forEach((z, y) => { if (y) V[z] = Math.round(1e4 * S[y].reduce((a, s, w) => a + s - S[0][w], 0) / S[y].length); });
          else if (o.arm !== 'own' && !unsure) { const t = target(l.p, S, T), all = l.p.reduce((a, b) => a + b, 0); idx.forEach((z, y) => { Q[z] = Math.min(255, Math.round(-16 * Math.log(Math.max(1e-9, t[y] * all)))); }); }
        }
        out.x.push(x.subarray(row * L, (row + 1) * L)); out.m.push(M); out.i.push(I); out.q.push(Q); if (out.v) out.v.push(Buffer.from(V.buffer));
      }
    }
    if (row * 16 !== m.length || at !== q.length || row * L !== x.length) throw new Error('rows left over: ' + f);
    const base = path.join(to, 'l' + k); for (const e in out) fs.writeFileSync(base + '.' + e, Buffer.concat(out[e])); fs.writeFileSync(base + '.json', JSON.stringify({ label: true, arm: o.arm || 'look', T, half: !!o.half, quarter: !!o.quarter, other: !!o.other, sure: o.sure || 0, games, looks, questions: n, choices: n, info }));
    sum.games += games; sum.looks += looks; sum.rows += n;
  }); return sum;
}

function report(dirs) {
  const F = dirs.flatMap(under), G = F.flatMap(lines), L = G.flatMap(g => g.looks), out = [], pc = x => (100 * x).toFixed(1), heads = F.map(f => JSON.parse(fs.readFileSync(f + '.json', 'utf8'))), h = heads.reduce((a, x) => a + x.minutes / 60, 0); if (new Set(G.map(g => g.b)).size !== G.length) throw new Error('a board twice');
  const avg = f => (L.reduce((a, x) => a + f(x), 0) / Math.max(1, L.length)).toFixed(0), seats = l => l.reduce((a, g) => a + g.seats.filter(w => w === 'own').length, 0), looks = l => l.reduce((a, g) => a + g.looks.length, 0), D = require('../../js/own/own-deep.js');
  out.push(`**Look-ahead's comments: ${G.length} games, ${L.length} looks, ${pc(changed(L))}% changed; ${h.toFixed(2)} job-hours, ${Math.round(L.length / Math.max(h, 1e-9))} looks a job-hour; ${avg(x => x.calls)} questions a look, ${avg(x => x.ms)} ms**\n`);
  out.push('| kind | possible a seat and game | looks | share % | changed % | of these played % | 16 worlds choose the same % |\n|---|---|---|---|---|---|---|');
  for (const k of [...Object.keys(OPEN), ...Object.keys(LATER)]) { const l = L.filter(x => x.kind === k), ch = l.filter(x => x.best > 0), few = l.filter(x => { const s = x.q.map(open16); return D.rank(x.p, { ...PLAN, worlds: 16 }, (i, w) => s[i][w]).best === x.best; }); out.push(`| ${k} | ${(G.reduce((a, g) => a + (g.seen[k] || 0), 0) / seats(G)).toFixed(2)} | ${l.length} | ${pc(l.length / L.length)} | ${pc(changed(l))} | ${pc(ch.filter(x => x.played).length / Math.max(1, ch.length))} | ${pc(few.length / Math.max(1, l.length))} |`); }
  out.push('\n| table | games | looks | our seats | won by ours % |\n|---|---|---|---|---|'); for (const t of ['own', 'v42', 'hard', 'gs']) { const l = G.filter(g => g.table === t); if (l.length) out.push(`| ${t} | ${l.length} | ${looks(l)} | ${seats(l)} | ${pc(l.filter(g => g.seats[g.winner] === 'own').length / l.length)} |`); }
  const op = G.filter(g => g.opening); out.push(`\nBoards for openings: ${op.length}, ${(looks(op) / Math.max(1, seats(op))).toFixed(2)} looks a seat; others: ${G.length - op.length}, ${(looks(G.filter(g => !g.opening)) / Math.max(1, seats(G.filter(g => !g.opening)))).toFixed(2)}`);
  if (L.length >= CHECK && (changed(L) < SANE[0] || changed(L) > SANE[1])) out.push('\n**STOP: the share of changed picks is out of bounds (8 to 35%)**'); return out.join('\n');
}
module.exports = { asked, play, main, make, report, seatsOf, inHalf, inQuarter, sureness, draw, open16, pack16, under, lines, OPEN, LATER, WANTED, MOST, PLAN, LIMITS, TABLES };
if (require.main === module) {
  if (pool.child()) pool.serve(play);
  else {
    const o = { from: 20000000, range: [0, 4], procs: 1, minutes: 300, out: 'out/look', dirs: [] }, v = process.argv.slice(2);
    for (let i = 0; i < v.length; i++) { const k = v[i].slice(2); if (k === 'range') o.range = [+v[++i], +v[++i]]; else if (k === 'make' || k === 'report') { o.does = k; while (v[i + 1] && !v[i + 1].startsWith('--')) o.dirs.push(v[++i]); } else o[k] = /^[\d.]+$/.test(v[i + 1]) ? +v[++i] : v[++i]; }
    if (o.does === 'report') console.log(report(o.dirs)); else if (o.does === 'make') console.log(JSON.stringify(make(o.dirs, o.to, o))); else main(o).catch(e => { console.error(e); process.exit(1); });
  }
}
