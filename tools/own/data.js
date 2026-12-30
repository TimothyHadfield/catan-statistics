// Teacher games for our own network (docs/own-net-plan.md, step 1). Every question is written down with Good Settler's scores.
//   node tools/own/data.js --info                                      the input fields and the board's shape (for tools/own/model.py)
//   node tools/own/data.js --out dir/a [--from 5000000] [--step 1] [--choices 100000 | --games 10] [--minutes 60] [--student W.bin]
// Board number b: engine seed 3,000,000,000 + b; even b on Good Settler's harbours, odd b on the site's; b % 20 < 3 = two Good
// Settlers and two Expert v4.2, only the Good Settler seats written down. In 15% of moves a sampled Good Settler move is played.
// --student: the correction round. Our net plays (b % 4 < 2: all four seats; else one seat against three Good Settlers) and Good
// Settler, following along with its own memory, says what it would have done; only our net's seats are written down.
// Files: a.x = inputs, one row a question; a.m = 16 bytes a question (META); a.i, a.q = for questions with a choice: the allowed moves
// (16-bit numbers) and their scores as -16 * ln(share), one byte; a.json = counts. Seat by seat, each seat's questions in order.
'use strict';
const fs = require('fs'), path = require('path');
const E = require('../../js/engine.js'), N = require('../../js/own/own-encode.js'), Player = require('../../js/own/own-player.js');
const { mulberry } = require('../../tests/arena.js');
const SAMPLED = 0.15, META = ['game u32', 'pick u16', 'turn u16', 'seat u8', 'won u8', 'phase u8', 'flags u8 (1 choice, 2 sampled move, 4 our net played)', 'value u8 (Good Settler\'s, /255)', 'allowed moves u8', 'points u8', '0'];

function info() {
  const g = E.G; return { schema: N.SCHEMA, seats: 4, corners: g.V.length, ends: g.E.map(e => e.v), hexVerts: g.hexVerts, length: N.size(54, 72, 19, 4), moves: 286, meta: META };
}
const share = (logits, ok) => { let m = -Infinity, s = 0; for (const a of ok) m = Math.max(m, logits[a]); const p = ok.map(a => Math.exp(logits[a] - m)); for (const x of p) s += x; return p.map(x => x / s); };
const draw = (ok, p, r) => { let i = 0; for (; i < ok.length - 1; i++) { r -= p[i]; if (r < 0) break; } return ok[i]; };

// one board; returns { rows: per seat a list of [x, meta fields, ok, share], st }
function play(b, T, o) {
  const rows = [[], [], [], []], seed = 3000000000 + b, kinds = N.SCHEMA.phases, r = mulberry(seed ^ 0x2545f491);
  const mark = (q, t, p, pick, flags, value) => rows[q].push([N.encode(t.vw, t.me, t.sit, t.notes), pick, t.vw.turns, kinds.indexOf(phaseOf(t)), flags | (t.ok.length > 1 ? 1 : 0), value, t.ok, p]);
  const gs = q => { const now = { sampled: false }, base = o.gs; return { level: 'expert', observe: base.observe, choose: (st, p, rng, ctx) => { now.sampled = r() < SAMPLED; return base.choose(st, p, rng, ctx); },
    trace: t => { const p = share(t.logits, t.ok), pick = now.sampled ? draw(t.ok, p, r()) : t.pick; if (!o.student) mark(q, t, p, pick, now.sampled ? 2 : 0, t.value); return pick; } }; };
  const ours = q => ({ level: 'expert', observe: o.student.observe, choose: o.student.choose, trace: t => { const a = o.brain.ask(t.vw, t.me, t.sit, t.notes, t.ctx); mark(q, t, share(a.logits, t.ok), t.pick, 4, a.value); } });
  let seats;
  if (o.student) { const lone = Math.floor(b / 4) % 4; seats = [0, 1, 2, 3].map(q => (b % 4 < 2 || q === lone ? ours(q) : gs(q))); }
  else { const mixed = b % 20 < 3, w = Math.floor(b / 20) % 4, two = [w, (w + 1 + Math.floor(b / 80) % 3) % 4]; seats = [0, 1, 2, 3].map(q => (mixed && two.includes(q) ? T.player('v42') : gs(q))); }
  const st =T.table(seats, seed, b % 2 ? 'ours' : 'theirs', q => { const c = { memory: new Map() }; if (seats[q].trace) c.trace = t => seats[q].trace(Object.assign(t, { ctx: c })); return c; });
  return { rows, st };
}
const phaseOf = t => (t.sit.answering ? 'answer' : t.sit.steal ? 'steal' : t.sit.offer ? 'partner' : t.vw.phase === 'setup' ? (t.vw.sub === 'settle' ? 'town' : 'road') + (t.vw.step < t.vw.n ? 1 : 2) : t.vw.phase);

class Writer {
  constructor(base) { fs.mkdirSync(path.dirname(path.resolve(base)), { recursive: true }); this.base = base; this.f = {}; for (const k of ['x', 'm', 'i', 'q']) this.f[k] = fs.openSync(base + '.' + k, 'w'); this.n = 0; this.choices = 0; this.games = 0; this.bytes = 0; }
  game(b, { rows, st }) { this.put(pack(b, rows, st)); }
  put(p) { for (const k in this.f) { this.bytes += p[k].length; fs.writeSync(this.f[k], p[k]); } this.n += p.n; this.choices += p.choices; this.games++; }
  head(more) { fs.writeFileSync(this.base + '.json', JSON.stringify({ ...more, games: this.games, questions: this.n, choices: this.choices, bytes: this.bytes, info: info() })); }
  close(more) { for (const k in this.f) fs.closeSync(this.f[k]); this.head(more); }
}
// one game as bytes: the four files' parts, and how many questions and choices they hold
function pack(b, rows, st) {
    const X = [], MM = [], I = [], Q = []; let n = 0, choices = 0;
    rows.forEach((l, seat) => { const won = st.winner === seat ? 1 : 0, vp = E.vp(st, seat); for (const [x, pick, turn, kind, flags, value, ok, p] of l) {
      const m = Buffer.alloc(16); m.writeUInt32LE(b, 0); m.writeUInt16LE(pick, 4); m.writeUInt16LE(turn, 6); m[8] = seat; m[9] = won; m[10] = kind; m[11] = flags; m[12] = Math.round(255 * Math.min(1, Math.max(0, value))); m[13] = ok.length; m[14] = vp;
      X.push(x); MM.push(m); n++;
      if (flags & 1) { choices++; I.push(Buffer.from(Uint16Array.from(ok).buffer)); Q.push(Buffer.from(p.map(y => Math.min(255, Math.round(-16 * Math.log(y)))))); }
    } });
    return { x: Buffer.concat(X), m: Buffer.concat(MM), i: Buffer.concat(I), q: Buffer.concat(Q), n, choices };
}

function main() {
  const o = { from: 5000000, step: 1, choices: 1e9, games: 1e9, minutes: 330, student: null, out: null }, v = process.argv.slice(2);
  for (let i = 0; i < v.length; i++) { const k = v[i].replace(/^--/, ''); if (k === 'info') { process.stdout.write(JSON.stringify(info())); return; } o[k] = /^[\d.]+$/.test(v[i + 1]) ? +v[++i] : v[++i]; }
  const T = require('./teacher.js'), brain = T.teacher(T.gs()), run = { gs: Player.make(brain), brain }; if (o.student) run.student = Player.make({ ...Player.brain(T.own(o.student)), everyOffer: true });
  const w = new Writer(o.out), t0 = Date.now(); let b = o.from, bad = 0;
  for (; w.games < o.games && w.choices < o.choices && Date.now() - t0 < o.minutes * 60000; b += o.step) { try { w.game(b, play(b, T, run)); } catch (e) { bad++; console.error('board ' + b + ': ' + e.stack); if (bad > 5) throw e; } }
  const s = (Date.now() - t0) / 1000; w.close({ from: o.from, step: o.step, next: b, bad, seconds: s, student: !!o.student });
  console.log(JSON.stringify({ games: w.games, questions: w.n, choices: w.choices, bad, seconds: Math.round(s), choicesPerSecond: +(w.choices / s).toFixed(1), questionsPerGame: +(w.n / w.games).toFixed(1), rawBytesPerQuestion: +(w.bytes / w.n).toFixed(1), next: b }));
}
module.exports = { info, play, Writer, pack, share, phaseOf };
if (require.main === module) main();
