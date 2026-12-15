// Training data for the Expert value net (docs/expert-computer-plan.md, phase 2). Plays whole games with the real
// engine and, from each game, keeps a few positions as ONE seat sees them (js/expert-net.js encode: seat view +
// that seat's card counting), labelled only with who won.
//   node tools/net-data.js --from 0 --to 2000 [--seed 7001] [--out data/part.bin] [--xfrac 0.1] [--p3 0.3]
// Game g (deterministic from --seed and g): 4 players (or 3 with chance --p3), Hard in every seat, except with
// chance --xfrac one seat is Expert v1 (js/expert.js, budget 16). A few games get a house rule (friendly robber,
// balanced board, spread resources, beginner board); points to win stays 10. Starting seat random.
// Positions: the first roll after setup (stage 0), then each turn start (phase roll) with chance --ps (stage 1),
// each from a random seat. Games with no winner are dropped.
// Output: fixed-size records (REC bytes, little endian), layout in recBytes()/write() below; a .json beside it says
// how many and the layout. Board seeds differ from the arena's (seed * 100003 + game / n) by using --seed 7001+.
'use strict';
const fs = require('fs');
const path = require('path');
const E = require('../js/engine.js');
const AI = require('../js/ai.js');
const AD = require('../js/adapter.js');
const XP = require('../js/expert.js');
const NET = require('../js/expert-net.js');
const WO = require('../js/winodds.js');
const { mulberry } = require('../tests/arena.js');

const NF = NET.NF, NG = NET.NG;
// record layout
const HEAD = 12, BOARD = 19 + 19 + 1 + 54 + 54 + 54 + 72, PADB = (HEAD + BOARD + 3) & ~3;
const NFL = NG + 4 * NF + 4; // G, F (4 players, unused zero), winodds chance per relative seat
const REC = PADB + NFL * 2;  // floats stored as float16

function parse(argv) {
  const o = { from: 0, to: 100, seed: 7001, out: 'data/part.bin', xfrac: 0.1, p3: 0.3, ps: 0.045, rulesFrac: 0.1, budget: 16 };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i], v = () => argv[++i];
    if (a === '--from') o.from = +v(); else if (a === '--to') o.to = +v(); else if (a === '--seed') o.seed = +v();
    else if (a === '--out') o.out = v(); else if (a === '--xfrac') o.xfrac = +v(); else if (a === '--p3') o.p3 = +v();
    else if (a === '--ps') o.ps = +v(); else if (a === '--rules') o.rulesFrac = +v(); else if (a === '--budget') o.budget = +v();
  }
  return o;
}

function gameCfg(o, g) {
  const r = mulberry((o.seed * 7919 + g * 104729) >>> 0);
  const n = r() < o.p3 ? 3 : 4, expert = r() < o.xfrac ? Math.floor(r() * n) : -1;
  const rules = { first: Math.floor(r() * n) };
  if (r() < o.rulesFrac) { const k = Math.floor(r() * 4); if (k === 0) rules.friendly = true; else if (k === 1) rules.balanced = true; else if (k === 2) rules.spread = true; else rules.board = 'beginner'; }
  return { n, expert, rules, seed: ((o.seed * 100003 + g) >>> 0) || 1, rng: r };
}

// start-position chances from js/winodds.js (the site's "chance of winning"), absolute seats
function winOdds(st) {
  try {
    const G = E.geo(st), inp = WO.fromEngine(st, G, E.pips), order = [];
    for (let i = 0; i < st.players.length; i++) order.push((st.order[0] + i) % st.players.length);
    const ch = WO.chances(inp, order);
    return st.players.map((_, q) => ch[q]);
  } catch (e) { return st.players.map(() => 1 / st.players.length); }
}

function playGame(o, g) {
  const c = gameCfg(o, g), n = c.n;
  const xp = XP.withKnobs('b' + o.budget);
  let st = E.newGame(Array.from({ length: n }, (_, i) => ({ name: 'P' + i, kind: 'cpu', level: i === c.expert ? 'expert' : 'hard' })), c.rules, c.seed);
  const rngs = Array.from({ length: n }, (_, i) => mulberry(c.seed * 31 + i * 7919 + 5));
  const memory = new Map(), ctxs = Array.from({ length: n }, () => ({ memory })); // every seat's card counting (for the samples)
  const samples = [];
  let lastTurn = -1, wo = null, moves = 0;
  while (st.phase !== 'over') {
    if (st.phase === 'roll' && st.turns !== lastTurn) {
      lastTurn = st.turns;
      const first = !wo;
      if (first) wo = winOdds(st);
      if (first || c.rng() < o.ps) {
        const me = Math.floor(c.rng() * n), vw = AD.seatView(st, me);
        const T = memory.get('game:' + me), B = XP._t.beliefs(vw, me, T);
        const est = vw.players.map((_, q) => ({ k: B.known[q], u: B.unk[q] }));
        samples.push({ me, stage: first ? 0 : 1, rec: NET.encode(vw, me, est), turns: st.turns });
      }
    }
    const p = E.actors(st)[0];
    const a = p === c.expert ? xp.choose(st, p, rngs[p], ctxs[p]) : AI.choose(st, p, rngs[p]);
    st = E.apply(st, p, a);
    for (let i = 0; i < n; i++) XP.observe(st, i, ctxs[i]);
    if (++moves > 60000) throw new Error('stuck in game ' + g);
  }
  const timeout = st.log.some(e => e.k === 'win' && e.timeout);
  if (st.winner < 0 || timeout) return { n, recs: [], win: -1 };
  return { n, win: st.winner, expert: c.expert, recs: samples.map(s => ({ ...s, winRel: (st.winner - s.me + n) % n, wo: Array.from({ length: n }, (_, k) => wo[(s.me + k) % n]) })) };
}

function write(buf, off, g, s, kind) {
  const dv = new DataView(buf.buffer, buf.byteOffset + off, REC), R = s.rec;
  dv.setUint8(0, R.n); dv.setUint8(1, s.winRel); dv.setUint8(2, s.stage); dv.setUint8(3, s.me);
  dv.setUint32(4, g, true); dv.setUint16(8, Math.min(65535, s.turns), true); dv.setUint8(10, kind); dv.setUint8(11, 0);
  let p = HEAD;
  for (const a of [R.tRes, R.tNum]) for (let i = 0; i < a.length; i++) dv.setUint8(p++, a[i]);
  dv.setUint8(p++, R.robber);
  for (const a of [R.port, R.vRel, R.vLvl, R.eRel]) for (let i = 0; i < a.length; i++) dv.setUint8(p++, a[i]);
  const fl = new Float16Array(buf.buffer, buf.byteOffset + off + PADB, NFL);
  fl.set(R.G, 0); fl.set(R.F, NG); for (let k = 0; k < R.n; k++) fl[NG + 4 * NF + k] = s.wo[k];
}

// one record back into encode()'s shape (tests: JS forward = PyTorch on the same bytes)
function read(buf, off) {
  const dv = new DataView(buf.buffer, buf.byteOffset + (off || 0), REC);
  const n = dv.getUint8(0);
  let p = HEAD;
  const take = k => { const a = new Uint8Array(k); for (let i = 0; i < k; i++) a[i] = dv.getUint8(p++); return a; };
  const tRes = take(19), tNum = take(19), robber = dv.getUint8(p++), port = take(54), vRel = take(54), vLvl = take(54), eRel = take(72);
  const fl = new Float16Array(buf.buffer.slice(buf.byteOffset + (off || 0) + PADB, buf.byteOffset + (off || 0) + REC));
  const G = Float32Array.from(fl.subarray(0, NG)), F = Float32Array.from(fl.subarray(NG, NG + n * NF));
  return { n, win: dv.getUint8(1), stage: dv.getUint8(2), me: dv.getUint8(3), gid: dv.getUint32(4, true), tRes, tNum, robber, port, vRel, vLvl, eRel, F, G };
}

if (require.main === module) {
  const o = parse(process.argv.slice(2));
  const t0 = Date.now(), chunks = [];
  let games = 0, kept = 0, recs = 0, xw = 0, xg = 0, n3 = 0;
  for (let g = o.from; g < o.to; g++) {
    const r = playGame(o, g); games++;
    if (r.win < 0) continue;
    kept++; if (r.n === 3) n3++;
    if (r.expert >= 0) { xg++; if (r.win === r.expert) xw++; }
    const kind = (r.expert >= 0 ? 1 : 0);
    const buf = Buffer.alloc(REC * r.recs.length);
    r.recs.forEach((s, i) => write(buf, i * REC, g, s, kind));
    chunks.push(buf); recs += r.recs.length;
    if (games % 500 === 0) console.log(`${games} games, ${recs} positions, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  }
  fs.mkdirSync(path.dirname(path.resolve(o.out)), { recursive: true });
  fs.writeFileSync(o.out, Buffer.concat(chunks));
  const sec = (Date.now() - t0) / 1000;
  const meta = { kind: 'catan-net-data', version: 1, from: o.from, to: o.to, seed: o.seed, games, kept, n3, records: recs, recBytes: REC, head: HEAD, boardBytes: BOARD, floatOffset: PADB,
    nf: NF, ng: NG, nr: NET.NR, raw: NET.RAW, der: NET.DER, glob: NET.GLOB, expertGames: xg, expertWins: xw, seconds: +sec.toFixed(1), gamesPerSec: +(games / sec).toFixed(3), opts: o };
  fs.writeFileSync(o.out.replace(/\.bin$/, '') + '.json', JSON.stringify(meta, null, 1));
  console.log(JSON.stringify(meta));
}
module.exports = { parse, gameCfg, playGame, write, read, REC, HEAD, BOARD, PADB, NFL };
