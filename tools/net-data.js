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
// Phase 3 (self-play league, Expert Iteration):
//   --league "spec@weight,spec@weight,..."  every seat of every game is drawn from this list (spec = arena table entry,
//       e.g. js/expert.js:expert:b8, tests/expert-v1.js:expert, tests/hard-2026-12.js:hard, tests/bots/robber-hater.js:hard);
//       the robber-hater's target is a random other seat. No --xfrac Expert seat then.
//   --vps 0.25  share of games played to 8-13 points instead of 10 (v4 phase 3)
//   --open 0.15  chance that a seat's opening town is one of the 10 best-looking spots at random, so the net also sees openings the players avoid
//   --setup 0.3  training data for an OPENING net instead: every setup town and road is kept with this chance, right after
//                it was placed, seen by the player who placed it (stage 2 = town, 3 = road); no other positions. --open
//                then also picks random roads, half as often.
//   --rival "spec@w,..."  every table has ONE seat (random) from --league and the rest from this list, and only that one seat's
//                positions are kept: how a move does against another kind of player. With --setup 1 = all 4 of its setup picks.
//   --one 0.6  share of games in which exactly ONE setup town (3 in 4) or road is a random good-looking one and everything else is
//                played normally; the position right after it is kept too (stage 2 / 3). For teaching openings with real play after them.
//   --oddtown 1  that one random placement is always a town.   --xonly 1  keep only the positions of Expert seats (Hard may sit at the table).
//   --qturn 6  setup picks also get a search value: the picker's own, from its first searched turn from its 6th turn on (NaN if there is none).
//   --big 1  5-6 player tables on the big board instead (docs/big-net-plan.md); --p5 0.5 = share of them with 5 players. Their records
//                are longer (the .json beside the data says nt, nv, ne, seats, nf) and never mix with base-board ones.
//   --pme 0.5  chance that a position is seen by the seat about to roll (as the search uses the net) instead of a random seat
//   Search value target (q): when the viewer is about to roll and plays js/expert.js with the net, the chances the
//   net gave at the end of the line its first search of that turn chose (mean over worlds), relative seats; NaN if none.
// Record version 2 = version 1 + 4 floats q at the end (tools/net-train.py pads version 1 records with NaN).
'use strict';
const fs = require('fs');
const path = require('path');
const E = require('../js/engine.js');
const AI = require('../js/ai.js');
const AD = require('../js/adapter.js');
const XP = require('../js/expert.js');
const NET = require('../js/expert-net.js');
const WO = require('../js/winodds.js');
const { mulberry, spec } = require('../tests/arena.js');

// Points to win (NET.GLOB 'goal', v4 phase 3) sit in header byte 11, 0 = 10 points, so records keep their size and older data still loads.
const NF = NET.NF, NG = NET.NG - 1; // NG = table numbers stored as floats
// record layout, from the net's layout of the table (js/expert-net.js: sizes of the board, seats, numbers per player)
const HEAD = 12;
function recLayout(Y) {
  const { nt, nv, ne, seats, nf } = Y, BOARD = 2 * nt + 1 + 3 * nv + ne, PADB = (HEAD + BOARD + 3) & ~3;
  const NFL1 = NG + seats * nf + seats; // version 1: G, F (all seats, unused zero), winodds chance per relative seat
  const NFL = NFL1 + seats;             // version 2: + search value q per relative seat (NaN = none)
  return { Y, BOARD, PADB, NFL1, NFL, REC: PADB + NFL * 2, REC1: PADB + NFL1 * 2 }; // floats stored as float16
}
const { BOARD, PADB, NFL1, NFL, REC, REC1 } = recLayout(NET.BASE);
const BIG = recLayout(NET.tableLayout({ rules: { big: true }, players: new Array(6), hexRes: [] })); // --big games

function parse(argv) {
  const o = { from: 0, to: 100, seed: 7001, out: 'data/part.bin', xfrac: 0.1, p3: 0.3, ps: 0.045, rulesFrac: 0.1, budget: 16, league: '', pme: 0.5, vps: 0, open: 0, setup: 0, one: 0, rival: '', big: 0, p5: 0.5, oddtown: 0, xonly: 0, qturn: 0 };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i], v = () => argv[++i];
    if (a === '--from') o.from = +v(); else if (a === '--to') o.to = +v(); else if (a === '--seed') o.seed = +v();
    else if (a === '--out') o.out = v(); else if (a === '--xfrac') o.xfrac = +v(); else if (a === '--p3') o.p3 = +v();
    else if (a === '--ps') o.ps = +v(); else if (a === '--rules') o.rulesFrac = +v(); else if (a === '--budget') o.budget = +v();
    else if (a === '--league') o.league = v(); else if (a === '--pme') o.pme = +v();
    else if (a === '--oddtown') o.oddtown = +v(); else if (a === '--xonly') o.xonly = +v(); else if (a === '--qturn') o.qturn = +v();
    else if (a === '--big') o.big = +v(); else if (a === '--p5') o.p5 = +v();
    else if (a === '--vps') o.vps = +v(); else if (a === '--open') o.open = +v(); else if (a === '--setup') o.setup = +v(); else if (a === '--one') o.one = +v(); else if (a === '--rival') o.rival = v();
  }
  return o;
}

// "spec@w,spec@w" -> [{ spec, w }] (weights need not add up to 1)
function leagueOf(s) {
  return String(s || '').split(',').map(x => x.trim()).filter(Boolean).map(x => { const m = x.match(/^(.*)@([\d.]+)$/); return m ? { spec: m[1], w: +m[2] } : { spec: x, w: 1 }; });
}
const loaded = {};
function entry(sp) { return loaded[sp] || (loaded[sp] = spec(sp)); }

function gameCfg(o, g) {
  const r = mulberry((o.seed * 7919 + g * 104729) >>> 0);
  const n = o.big ? (r() < o.p5 ? 5 : 6) : r() < o.p3 ? 3 : 4, expert = r() < o.xfrac ? Math.floor(r() * n) : -1;
  const rules = { first: Math.floor(r() * n) };
  if (r() < o.rulesFrac) { const k = Math.floor(r() * 4); if (k === 0) rules.friendly = true; else if (k === 1) rules.balanced = true; else if (k === 2) rules.spread = true; else rules.board = 'beginner'; }
  if (o.vps && r() < o.vps) rules.vp = [8, 9, 11, 12, 13][Math.floor(r() * 5)];
  let seats = null, hero = -1;
  if (o.league) {
    const draw = s => { const L = leagueOf(s); let x = r() * L.reduce((a, e) => a + e.w, 0); for (const e of L) { if (x < e.w) return e.spec; x -= e.w; } return L[L.length - 1].spec; };
    if (o.rival) hero = Math.floor(r() * n);
    seats = Array.from({ length: n }, (_, i) => draw(hero < 0 || i === hero ? o.league : o.rival));
  }
  return { n, expert: seats ? -1 : expert, rules, seats, hero, seed: ((o.seed * 100003 + g) >>> 0) || 1, rng: r };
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

// an opening town the players may not pick themselves: one of the 10 spots with the best simple value
function oddOpening(st, p, r) {
  const w = AI.weights(st, 'hard'), have = AI.prodOf(st, p), first = have.every(x => x === 0);
  const L = E.setupSpots(st).map(v => ({ v, s: AI.spotValue(st, v, w, first ? null : have, 'hard') })).sort((a, b) => b.s - a.s).slice(0, 10);
  return { t: 'settle', v: L[Math.floor(r() * L.length)].v };
}
function oddRoad(st, p, r) { const L = E.geo(st).V[st.lastV].edges.filter(e => st.eOwner[e] < 0); return { t: 'road', e: L[Math.floor(r() * L.length)] }; }

function playGame(o, g) {
  const c = gameCfg(o, g), n = c.n;
  const xp = XP.withKnobs('b' + o.budget);
  const ent = c.seats ? c.seats.map(entry) : null;
  const level = i => (ent ? ent[i].level : i === c.expert ? 'expert' : 'hard');
  let st = E.newGame(Array.from({ length: n }, (_, i) => ({ name: 'P' + i, kind: 'cpu', level: level(i) })), c.rules, c.seed);
  const rngs = Array.from({ length: n }, (_, i) => mulberry(c.seed * 31 + i * 7919 + 5));
  // every seat's card counting (for the samples) under 'game:<seat>'; league players keep their own under 'lg:<seat>'
  const memory = new Map(), ctxs = Array.from({ length: n }, () => ({ memory }));
  let pending = null; // the sample waiting for its search value
  const lctx = ent ? Array.from({ length: n }, (_, i) => {
    let t = Math.floor(c.rng() * (n - 1)); if (t >= i) t++;
    return { memory, key: 'lg', target: t, entry: i, seats: Array.from({ length: n }, (_, k) => k),
      qOut: (q, me, vw) => { if (pending && !pending.q && pending.me === me && pending.turns === vw.turns && q.length === n) pending.q = q.slice();
        if (o.qturn && q.length === n && vw.turns >= (o.qturn - 1) * n) for (const s of samples) if (s.stage >= 2 && s.me === me && !s.q) s.q = q.slice(); } };
  }) : null;
  const samples = [];
  let lastTurn = -1, wo = null, moves = 0, setupN = 0;
  // the one random setup placement of this game (-1 = none): towns are the even setup moves, roads the odd ones
  const odd = o.one && c.rng() < o.one ? 2 * Math.floor(c.rng() * 2 * n) + (c.rng() < 0.75 || o.oddtown ? 0 : 1) : -1;
  while (st.phase !== 'over') {
    if (!o.setup && st.phase === 'roll' && st.turns !== lastTurn) {
      lastTurn = st.turns; pending = null;
      const first = !wo;
      if (first) wo = winOdds(st);
      if (first || c.rng() < o.ps) {
        const me = ent && c.rng() < o.pme ? st.turn : Math.floor(c.rng() * n), vw = AD.seatView(st, me);
        const T = memory.get('game:' + me), B = XP._t.beliefs(vw, me, T);
        const est = vw.players.map((_, q) => ({ k: B.known[q], u: B.unk[q] }));
        const sm = { me, stage: first ? 0 : 1, rec: NET.encode(vw, me, est), turns: st.turns, q: null };
        if (c.hero < 0 || me === c.hero) samples.push(sm);
        if (ent && me === st.turn) pending = sm;
      }
    }
    const p = E.actors(st)[0];
    const setup = st.phase === 'setup', town = setup && st.sub === 'settle', here = setup && setupN++ === odd;
    const a = here || (o.open && setup && (town || o.setup) && c.rng() < (town ? o.open : o.open / 2)) ? (town ? oddOpening : oddRoad)(st, p, c.rng) : ent ? ent[p].ai.choose(st, p, rngs[p], lctx[p]) : p === c.expert ? xp.choose(st, p, rngs[p], ctxs[p]) : AI.choose(st, p, rngs[p]);
    st = E.apply(st, p, a);
    if ((here || (setup && o.setup && c.rng() < o.setup)) && (c.hero < 0 || p === c.hero) && (!o.xonly || level(p) === 'expert')) samples.push({ me: p, stage: town ? 2 : 3, rec: NET.encode(st, p, st.players.map(P => ({ k: P.res, u: 0 })), p), turns: 0, q: null });
    for (let i = 0; i < n; i++) { XP.observe(st, i, ctxs[i]); if (ent && ent[i].ai.observe) ent[i].ai.observe(st, i, lctx[i]); }
    if (++moves > 60000) throw new Error('stuck in game ' + g);
  }
  const timeout = st.log.some(e => e.k === 'win' && e.timeout);
  if (st.winner < 0 || timeout) return { n, recs: [], win: -1 };
  return { n, win: st.winner, expert: c.expert, seats: c.seats, goal: st.rules.vp, recs: samples.map(s => ({ ...s, winRel: (st.winner - s.me + n) % n, wo: Array.from({ length: n }, (_, k) => (wo ? wo[(s.me + k) % n] : 1 / n)) })) };
}

function write(buf, off, g, s, kind, goal, lay) { // lay = recLayout (default: the base board's)
  const { Y, PADB, NFL1, NFL, REC } = lay || recLayout(NET.BASE), { nf: NF, seats } = Y;
  const dv = new DataView(buf.buffer, buf.byteOffset + off, REC), R = s.rec;
  if (R.vRel.length !== Y.nv || R.F.length !== R.n * NF) throw new Error('record of another board');
  dv.setUint8(0, R.n); dv.setUint8(1, s.winRel); dv.setUint8(2, s.stage); dv.setUint8(3, s.me);
  dv.setUint32(4, g, true); dv.setUint16(8, Math.min(65535, s.turns), true); dv.setUint8(10, kind); dv.setUint8(11, goal && goal !== 10 ? goal : 0);
  let p = HEAD;
  for (const a of [R.tRes, R.tNum]) for (let i = 0; i < a.length; i++) dv.setUint8(p++, a[i]);
  dv.setUint8(p++, R.robber);
  for (const a of [R.port, R.vRel, R.vLvl, R.eRel]) for (let i = 0; i < a.length; i++) dv.setUint8(p++, a[i]);
  const fl = new Float16Array(buf.buffer, buf.byteOffset + off + PADB, NFL);
  fl.set(R.G.subarray(0, NG), 0); fl.set(R.F, NG); for (let k = 0; k < R.n; k++) fl[NG + seats * NF + k] = s.wo[k];
  for (let k = 0; k < seats; k++) fl[NFL1 + k] = s.q && k < R.n ? s.q[k] : NaN;
}

// one record back into encode()'s shape (tests: JS forward = PyTorch on the same bytes); rec = record size (version 1 or 2, base or big board)
function read(buf, off, rec) {
  const REC = rec || buf.length, { Y, PADB } = REC === BIG.REC ? BIG : recLayout(NET.BASE), { nt, nv, ne, nf: NF } = Y;
  const dv = new DataView(buf.buffer, buf.byteOffset + (off || 0), REC);
  const n = dv.getUint8(0);
  let p = HEAD;
  const take = k => { const a = new Uint8Array(k); for (let i = 0; i < k; i++) a[i] = dv.getUint8(p++); return a; };
  const tRes = take(nt), tNum = take(nt), robber = dv.getUint8(p++), port = take(nv), vRel = take(nv), vLvl = take(nv), eRel = take(ne);
  const fl = new Float16Array(buf.buffer.slice(buf.byteOffset + (off || 0) + PADB, buf.byteOffset + (off || 0) + REC));
  const G = Float32Array.from([...fl.subarray(0, NG), ((dv.getUint8(11) || 10) - 10) / 5]), F = Float32Array.from(fl.subarray(NG, NG + n * NF));
  return { n, win: dv.getUint8(1), stage: dv.getUint8(2), me: dv.getUint8(3), gid: dv.getUint32(4, true), tRes, tNum, robber, port, vRel, vLvl, eRel, F, G };
}

if (require.main === module) {
  const o = parse(process.argv.slice(2)), lay = o.big ? BIG : recLayout(NET.BASE), { Y, BOARD, PADB, REC } = lay;
  const t0 = Date.now(), chunks = [];
  let games = 0, kept = 0, recs = 0, xw = 0, xg = 0, n3 = 0, qn = 0;
  for (let g = o.from; g < o.to; g++) {
    const r = playGame(o, g); games++;
    if (r.win < 0) continue;
    kept++; if (r.n === 3) n3++;
    if (r.expert >= 0) { xg++; if (r.win === r.expert) xw++; }
    const kind = r.seats ? 2 : (r.expert >= 0 ? 1 : 0);
    for (const s of r.recs) if (s.q) qn++;
    const buf = Buffer.alloc(REC * r.recs.length);
    r.recs.forEach((s, i) => write(buf, i * REC, g, s, kind, r.goal, lay));
    chunks.push(buf); recs += r.recs.length;
    if (games % 500 === 0) console.log(`${games} games, ${recs} positions, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  }
  fs.mkdirSync(path.dirname(path.resolve(o.out)), { recursive: true });
  fs.writeFileSync(o.out, Buffer.concat(chunks));
  const sec = (Date.now() - t0) / 1000;
  const meta = { kind: 'catan-net-data', version: 2, qRecords: qn, league: o.league ? leagueOf(o.league) : null, from: o.from, to: o.to, seed: o.seed, games, kept, n3, records: recs, recBytes: REC, head: HEAD, boardBytes: BOARD, floatOffset: PADB,
    nt: Y.nt, nv: Y.nv, ne: Y.ne, seats: Y.seats, nf: Y.nf, ng: NG, nr: NET.NR, raw: NET.RAW, der: NET.DER, more: Y.nf > NF ? NET.MORE : [], glob: NET.GLOB, expertGames: xg, expertWins: xw, seconds: +sec.toFixed(1), gamesPerSec: +(games / sec).toFixed(3), opts: o };
  fs.writeFileSync(o.out.replace(/\.bin$/, '') + '.json', JSON.stringify(meta, null, 1));
  console.log(JSON.stringify(meta));
}
module.exports = { parse, gameCfg, playGame, write, read, leagueOf, recLayout, BIG, REC, REC1, HEAD, BOARD, PADB, NFL, NFL1 };
