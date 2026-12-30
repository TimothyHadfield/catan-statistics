// Teacher games for our own network (docs/own-net-plan.md, step 1). Every question is written down with Good Settler's scores.
//   node tools/own/data.js --info [players]                            the input fields and the board's shape (for tools/own/model.py)
//   node tools/own/data.js --out dir/a [--from 5000000] [--step 1] [--choices 100000 | --games 10] [--minutes 60] [--student W.bin] [--tables LIST]
// Board number b: engine seed 3,000,000,000 + b; even b on Good Settler's harbours, odd b on the site's; b % 20 < 3 = two Good
// Settlers and two Expert v4.2, only the Good Settler seats written down. In 15% of moves a sampled Good Settler move is played.
// --student: the correction round. Our net plays (b % 4 < 2: all four seats; else one seat against three Good Settlers) and Good
// Settler, following along with its own memory, says what it would have done; only our net's seats are written down.
// --tables 3-10-standard*3,4-8-standard-shift,4-10-none: other kinds of table (docs/own-wide-plan.md): players - points to win - trade rule -
// how Good Settler is shown it (shift, cap, free: teacher.js), * how often; or 4-wild*2, 3-wild-held: tables of tools/own/wild.js. Which one a board gets is drawn from its number. Tables of 3 go
// to files of their own (a-n3.x ...), as their rows are shorter.
// --exam 1: games never to learn from, only to test on.
// Files: a.x = inputs, one row a question; a.m = 16 bytes a question (META); a.i, a.q = for questions with a choice: the allowed moves
// (16-bit numbers) and their scores as -16 * ln(share), one byte; a.json = counts; a.z = the numbers of js/own/own-aids.js (AIDS) for every question, used only with train.py --aids. Seat by seat, each seat's questions in order.
'use strict';
const fs = require('fs'), path = require('path');
const E = require('../../js/engine.js'), N = require('../../js/own/own-encode.js'), Player = require('../../js/own/own-player.js'), W = require('./wild.js'), A = require('../../js/own/own-aids.js'), AIDS = ['next', 'win', 'dev'];
const { mulberry } = require('../../tests/arena.js');
const SAMPLED = 0.15, META = ['game u32', 'pick u16', 'turn u16', 'seat u8', 'won u8', 'phase u8', 'flags u8 (1 choice, 2 sampled move, 4 our net played)', 'value u8 (Good Settler\'s, /255)', 'allowed moves u8', 'points u8', '0'];

// the base board's shape always, and the big one's for 5-6 players
function info(n = 4) {
  const g = E.G, B = E.BIG, m = n > 4 ? B : g, shape = b => ({ corners: b.V.length, ends: b.E.map(e => e.v), hexVerts: b.hexVerts }), c = [m.V.length, m.E.length, m.HEXES.length];
  return { schema: N.SCHEMA, seats: n, ...shape(g), big: shape(B), length: N.size(...c, n), moves: 2 * c[0] + c[1] + c[2] + 2 * n + 79, meta: META };
}
const share = (logits, ok) => { let m = -Infinity, s = 0; for (const a of ok) m = Math.max(m, logits[a]); const p = ok.map(a => Math.exp(logits[a] - m)); for (const x of p) s += x; return p.map(x => x / s); };
const draw = (ok, p, r) => { let i = 0; for (; i < ok.length - 1; i++) { r -= p[i]; if (r < 0) break; } return ok[i]; };

const STANDARD = [{ n: 4, vp: 10, trade: 'standard', show: '' }];
function tables(text) {
  if (!text) return STANDARD;
  return text.split(',').flatMap(s => { const w = /^([2-6])-wild(-held)?(?:-(shift|cap))?(?:\*(\d+))?$/.exec(s.trim()); if (w) return Array(+(w[4] || 1)).fill({ n: +w[1], wild: true, held: !!w[2], show: w[3] || '' }); const m = /^([34])-(\d+)-(none|standard|open)(?:-(shift|cap|free))?(?:\*(\d+))?$/.exec(s.trim()); if (!m) throw new Error('table ' + s); return Array(+(m[5] || 1)).fill({ n: +m[1], vp: +m[2], trade: m[3], show: m[4] || '' }); });
}
const tableOf = (l, b) => (l.length === 1 ? l[0] : l[Math.floor(mulberry((b ^ 0x3c6ef372) >>> 0)() * l.length)]);
// one board; returns { rows: per seat a list of [x, meta fields, ok, share], st }
function play(b, T, o) {
  const t0 = tableOf(o.tables || STANDARD, b), P = t0.n, all = Array.from({ length: P }, (_, q) => q), rules = t0.wild ? { wild: W.wild(b, { n: P, gs: true, held: t0.held }) } : { ...(t0.vp === 10 ? {} : { vp: t0.vp }), ...(t0.trade === 'standard' ? {} : { trade: t0.trade }) };
  const rows = all.map(() => []), seed = 3000000000 + b, kinds = N.SCHEMA.phases, r = mulberry(seed ^ 0x2545f491);
  const mark = (q, t, p, pick, flags, value) => rows[q].push([N.encode(t.vw, t.me, t.sit, t.notes), pick, t.vw.turns, kinds.indexOf(phaseOf(t)), flags | (t.ok.length > 1 ? 1 : 0), value, t.ok, p, A.encode(t.vw, t.me, t.sit, t.notes, AIDS)]);
  const gs = q => { const now = { sampled: false }, base = o.gsAt ? o.gsAt(t0.show) : o.gs; return { level: 'expert', observe: base.observe, choose: (st, p, rng, ctx) => { now.sampled = r() < SAMPLED; return base.choose(st, p, rng, ctx); },
    trace: t => { const p = share(t.logits, t.ok), pick = now.sampled ? draw(t.ok, p, r()) : t.pick; if (!o.student) mark(q, t, p, pick, now.sampled ? 2 : 0, t.value); return pick; } }; };
  const ours = q => ({ level: 'expert', observe: o.student.observe, choose: o.student.choose, trace: t => { const a = o.brain.ask(t.vw, t.me, t.sit, t.notes, t.ctx); mark(q, t, share(a.logits, t.ok), t.pick, 4, a.value); } });
  let seats;
  if (o.student) { const lone = Math.floor(b / 4) % P; seats = all.map(q => (b % 4 < 2 || q === lone ? ours(q) : gs(q))); }
  else { const mixed = b % 20 < 3, w = Math.floor(b / 20) % P, two = [w, (w + 1 + Math.floor(b / 80) % (P - 1)) % P]; seats = all.map(q => (mixed && two.includes(q) ? T.player('v42') : gs(q))); }
  const st =T.table(seats, seed, b % 2 ? 'ours' : 'theirs', q => { const c = { memory: new Map() }; if (seats[q].trace) c.trace = t => seats[q].trace(Object.assign(t, { ctx: c })); return c; }, null, rules);
  return { rows, st };
}
const phaseOf = t => (t.sit.answering ? 'answer' : t.sit.steal ? 'steal' : t.sit.offer ? 'partner' : t.vw.phase === 'setup' ? (t.vw.sub === 'settle' ? 'town' : 'road') + (t.vw.step < t.vw.n ? 1 : 2) : t.vw.phase === 'build' ? 'main' : t.vw.phase);

class Writer {
  constructor(base, n) { this.players = n || 4; fs.mkdirSync(path.dirname(path.resolve(base)), { recursive: true }); this.base = base; this.f = {}; for (const k of ['x', 'm', 'i', 'q', 'z']) this.f[k] = fs.openSync(base + '.' + k, 'w'); this.n = 0; this.choices = 0; this.games = 0; this.bytes = 0; }
  game(b, { rows, st }) {
    const X = [], MM = [], I = [], Q = [], Z = [];
    rows.forEach((l, seat) => { const won = st.winner === seat ? 1 : 0, vp = E.vp(st, seat); for (const [x, pick, turn, kind, flags, value, ok, p, z] of l) {
      const m = Buffer.alloc(16); m.writeUInt32LE(b, 0); m.writeUInt16LE(pick, 4); m.writeUInt16LE(turn, 6); m[8] = seat; m[9] = won; m[10] = kind; m[11] = flags; m[12] = Math.round(255 * Math.min(1, Math.max(0, value))); m[13] = ok.length; m[14] = vp;
      X.push(x); Z.push(z); MM.push(m); this.n++;
      if (flags & 1) { this.choices++; I.push(Buffer.from(Uint16Array.from(ok).buffer)); Q.push(Buffer.from(p.map(y => Math.min(255, Math.round(-16 * Math.log(y)))))); }
    } });
    for (const [k, l] of [['x', X], ['m', MM], ['i', I], ['q', Q], ['z', Z]]) { const d = Buffer.concat(l); this.bytes += d.length; fs.writeSync(this.f[k], d); }
    this.games++;
  }
  close(more) { for (const k in this.f) fs.closeSync(this.f[k]); fs.writeFileSync(this.base + '.json', JSON.stringify({ ...more, games: this.games, questions: this.n, choices: this.choices, bytes: this.bytes, aids: { ...A.schema(AIDS), fields: A.FIELDS }, info: info(this.players) })); }
}

function main() {
  const o = { from: 5000000, step: 1, choices: 1e9, games: 1e9, minutes: 330, student: null, out: null, tables: '' }, v = process.argv.slice(2);
  for (let i = 0; i < v.length; i++) { const k = v[i].replace(/^--/, ''); if (k === 'info') { process.stdout.write(JSON.stringify(info(+v[i + 1] || 4))); return; } o[k] = k !== 'tables' && /^[\d.]+$/.test(v[i + 1]) ? +v[++i] : v[++i]; }
  const T = require('./teacher.js'), brain = T.teacher(T.gs()), kinds = {}, list = tables(o.tables), run = { gs: Player.make(brain), brain, tables: list, gsAt: k => (k ? kinds[k] || (kinds[k] = Player.make(T.teacher(T.gs(), false, T.gsKinds['gs/' + k]))) : run.gs) }; if (o.student) run.student = Player.make({ ...Player.brain(T.own(o.student)), everyOffer: true });
  const ns = [...new Set(list.map(t => t.n))].sort(), W = {}, t0 = Date.now(); for (const n of ns) W[n] = new Writer(ns.length > 1 || n !== 4 ? `${o.out}-n${n}` : o.out, n);
  const w = { get games() { return this.of('games'); }, get choices() { return this.of('choices'); }, get n() { return this.of('n'); }, get bytes() { return this.of('bytes'); }, of: k => ns.reduce((a, n) => a + W[n][k], 0) }; let b = o.from, bad = 0, stalled = 0; // stalled = wild games nobody won in time: no result to learn from
  for (; w.games < o.games && w.choices < o.choices && Date.now() - t0 < o.minutes * 60000; b += o.step) { try { const g = play(b, T, run); if (g.st.rules.wild && g.st.turns >= g.st.rules.maxTurns) { stalled++; continue; } W[g.st.n].game(b, g); } catch (e) { bad++; console.error('board ' + b + ': ' + e.stack); if (bad > 5) throw e; } }
  const s = (Date.now() - t0) / 1000; for (const n of ns) W[n].close({ from: o.from, step: o.step, next: b, bad, seconds: s, student: !!o.student, tables: o.tables, exam: !!o.exam });
  console.log(JSON.stringify({ games: w.games, questions: w.n, choices: w.choices, bad, stalled, seconds: Math.round(s), choicesPerSecond: +(w.choices / s).toFixed(1), questionsPerGame: +(w.n / w.games).toFixed(1), rawBytesPerQuestion: +(w.bytes / w.n).toFixed(1), next: b }));
}
module.exports = { info, tables, tableOf, play, Writer, share, phaseOf };
if (require.main === module) main();
