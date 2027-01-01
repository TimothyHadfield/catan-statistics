// Is a speed change to the computers' thinking code EXACT, and how much faster is it?
//   node tools/speed-check.js record out.json [--js dir] [--set full|quick]   play the seeded games, save what they did
//   node tools/speed-check.js check out.json [--js dir] [--ref dir]           play them again: everything must be the same
//   node tools/speed-check.js speed [--js dir] [--games 4]                    speed on all-Expert games, one process
// --js = the js folder to run (default: this repo's js/). To compare with an older version, copy its js/ somewhere:
//   git archive <commit> js | tar -x -C <dir>
// What record / check compare, per game, down to the last bit (no tolerance): the move list, the final state, and the
// search's own values for every turn it chose (the net's chances averaged over the sampled worlds, ctx.qOut). If both
// versions asked the net equally often, also a hash over EVERY net record and net output made while thinking and over
// evalX + its parts and the engine's helpers on every 40th of those positions (newer code skips repeated positions, so
// against older code the number differs and this part is left out).
// check --ref also runs the older code on every 40th position (--every n to change) and compares record, chances, evalX
// and helpers element by element (Object.is), so a failure says which input differs. Use it.
'use strict';
const fs = require('fs'), path = require('path');
const { mulberry } = require('../tests/arena.js');

const X = 'expert', H = 'hard';
const rep = (k, f) => Array.from({ length: k }, (_, i) => f(i));
const SETS = {
  quick: [{ lv: [X, X, X, X], seed: 901 }, { lv: [X, X, X], seed: 902 }],
  test: [ // tests/expert-same.test.js: whole games of every kind of 3-4 player table
    { lv: [X, X, X, X], seed: 911 }, { lv: [X, X, X], seed: 912, first: 1 }, { lv: [H, X, H, H], rules: { vp: 8, friendly: true }, seed: 913 }, { lv: [X, H, H], rules: { board: 'beginner' }, seed: 914 },
  ],
  full: [
    ...rep(14, i => ({ lv: [X, X, X, X], seed: 1000 + i, first: i % 4 })),
    ...rep(9, i => ({ lv: [X, X, X], seed: 1100 + i, first: i % 3 })),
    ...rep(5, i => ({ lv: [X, X, X, X].slice(i % 2), rules: { friendly: true }, seed: 1200 + i })),
    ...rep(6, i => ({ lv: i % 2 ? [X, H, H] : [H, X, H, X], seed: 1300 + i })),
    { lv: [X, 'medium', 'easy', H], seed: 1400 }, { lv: [X, X, X, X], rules: { balanced: true }, seed: 1401 }, { lv: [X, X, X], rules: { board: 'beginner' }, seed: 1402 },
    { lv: [X, X, X, X], rules: { vp: 8 }, seed: 1500 }, { lv: [X, X, X], rules: { vp: 8, friendly: true }, seed: 1501 }, // not a net table: v1's score
    { lv: [X, X, X, X, X, X], seed: 1600 }, { lv: [X, H, X, H, X], seed: 1601 },                                        // big board, extra build step
  ],
};

// 53-bit running hash (cyrb53-style mixing) over 32-bit words
function hasher() {
  let a = 0xdeadbeef | 0, b = 0x41c6ce57 | 0, n = 0;
  const f = new Float64Array(1), u = new Uint32Array(f.buffer);
  const word = x => { a = Math.imul(a ^ x, 2654435761); a ^= a >>> 15; b = Math.imul(b ^ x, 1597334677); b = (b << 13) | (b >>> 19); n++; };
  return {
    word, num(x) { f[0] = x; word(u[0]); word(u[1]); }, // the exact bits (so 0 and -0 differ)
    bytes(t) { const w = new Uint8Array(t.buffer, t.byteOffset, t.byteLength); let i = 0; for (; i + 4 <= w.length; i += 4) word(w[i] | (w[i + 1] << 8) | (w[i + 2] << 16) | (w[i + 3] << 24)); for (; i < w.length; i++) word(w[i]); },
    end: () => (a >>> 0).toString(16).padStart(8, '0') + (b >>> 0).toString(16).padStart(8, '0') + ':' + n,
  };
}
const REC = ['tRes', 'tNum', 'port', 'vRel', 'vLvl', 'eRel', 'F', 'G'];

function load(dir, hooks, weights) { // the computers in `dir`, with every net call passed through hooks (weights: another weights file than dir's)
  const r = f => require(path.join(dir, f)), E = r('engine.js'), AI = r('ai.js'), AD = r('adapter.js'), NET = r('expert-net.js'), XP = r('expert.js');
  const N = Object.assign({}, NET, hooks ? hooks(NET) : {});
  return { E, AI, AD, NET, XP: XP.make(E, AI, AD, XP.VERSION, N, () => weights || r('expert-net-w.js')), W: NET.loadW(weights || r('expert-net-w.js')) };
}

function play(M, g, qOut) {
  const { E, XP } = M, n = g.lv.length;
  let st = E.newGame(g.lv.map((level, i) => ({ name: 'P' + i, kind: 'cpu', level })), Object.assign({ first: g.first || 0 }, g.rules), g.seed);
  const memory = new Map(), rngs = g.lv.map((_, i) => mulberry(g.seed * 31 + i * 7919 + 5)), moves = [];
  while (st.phase !== 'over') {
    const p = E.actors(st)[0], a = XP.choose(st, p, rngs[p], { memory, qOut });
    moves.push([p, a]);
    st = E.apply(st, p, a);
    for (let i = 0; i < n; i++) if (g.lv[i] === X) XP.observe(st, i, { memory });
  }
  return { moves, st };
}

// every number the engine and Hard's evaluation give for one position
function probe(M, st, out) {
  const { E, AI } = M, h = AI._x, w = AI.weights(st, 'hard'), n = st.players.length;
  const list = a => { out(a.length); for (const x of a) out(x); };
  list(w);
  const dO = h.distFrom(st, o => o !== 0); list(dO);
  for (let q = 0; q < n; q++) {
    for (const o of [{ endTurn: true }, {}, { endTurn: true, dOpp: dO }, { endTurn: true, parts: {} }]) { out(h.evalX(st, q, w, o)); if (o.parts) for (const k of ['vp', 'prod', 'grow', 'hand']) out(o.parts[k] === undefined ? -999 : o.parts[k]); }
    list(AI.prodOf(st, q)); list(h.prodX(st, q)); list(h.distFrom(st, o => o === q));
    out(E.publicVP(st, q)); out(E.vp(st, q)); out(E.settlesLeft(st, q)); out(E.citiesLeft(st, q)); out(E.roadsLeft(st, q)); out(E.longestRoad(st, q));
    list(E.legalRoads(st, q)); list(E.legalSettles(st, q)); for (let r = 0; r < 5; r++) out(E.rate(st, q, r));
    const ps = E.portsOf(st, q); for (const r of E.RES.concat('any')) out(ps.has(r) ? 1 : 0);
  }
  const have = AI.prodOf(st, 0);
  for (const v of E.setupSpots(st)) { out(v); out(AI.spotValue(st, v, w, have, 'hard')); out(AI.spotValue(st, v, w, null, 'medium')); out(h.spotProd(st, v, w)); }
}

function runGames(dir, set, refDir, every, weights) {
  let recs = 0, H1 = null, H2 = null, H3 = null, refN = 0; const diffs = [];
  const ref = refDir ? load(refDir) : null;
  const M = load(dir, NET => ({
    encode(...a) {
      const rec = NET.encode(...a);
      for (const k of REC) H1.bytes(k === 'G' ? rec.G.subarray(0, 10) : rec[k]); // G[10] (points to win) came with v4 phase 3
      H1.word(rec.n); H1.word(rec.robber);
      if (recs++ % (every || 40) === 0) {
        probe(M, a[0], x => H2.num(x));
        if (ref) {
          refN++;
          const b = ref.NET.encode(a[0], a[1], a[2], a[3]), say = (what, i, x, y) => { if (diffs.length < 10) diffs.push(`${what}[${i}]: ${x} is now ${y}`); };
          for (const k of REC) { if (b[k].length !== rec[k].length && !(k === 'G' && b.G.length === 10)) say(k, 'length', b[k].length, rec[k].length); for (let i = 0; i < b[k].length; i++) if (!Object.is(b[k][i], rec[k][i])) say(k === 'F' ? 'F.' + NET.RAW.concat(NET.DER)[i % NET.NF] : k, i, b[k][i], rec[k][i]); }
          const x = ref.NET.forward(b, ref.W), y = NET.forward(rec, M.W);
          for (let i = 0; i < x.length; i++) if (!Object.is(x[i], y[i])) say('chance', i, x[i], y[i]);
          const p = [], q = []; probe(ref, a[0], v => p.push(v)); probe(M, a[0], v => q.push(v));
          if (p.length !== q.length) say('probe', 'length', p.length, q.length); else for (let i = 0; i < p.length; i++) if (!Object.is(p[i], q[i])) { say('probe', i, p[i], q[i]); break; }
        }
      }
      return rec;
    },
    forward(...a) { const ch = NET.forward(...a); H1.bytes(ch); return ch; },
  }), weights);
  const games = set.map(g => {
    H1 = hasher(); H2 = hasher(); H3 = hasher(); const r0 = recs;
    const { moves, st } = play(M, g, q => { for (const x of q) H3.num(x); });
    if (process.env.VERBOSE) console.error(JSON.stringify(g), moves.length, recs - r0);
    probe(M, st, x => H2.num(x)); // also covers tables without the net
    const S = Object.assign({}, st); return { g, moves: JSON.stringify(moves), end: JSON.stringify(S, (k, v) => (k === 'spent' || k === 'rec' ? undefined : v)), /* spent, rec = counters newer than the recorded games */ search: H3.end(), net: H1.end(), evals: H2.end(), recs: recs - r0 };
  });
  return { games, recs, refN, diffs };
}

function speed(dir, k) {
  const t = { enc: 0, encN: 0, fwd: 0, fwdN: 0 }, hr = () => Number(process.hrtime.bigint()) / 1e6;
  const pos = [];
  const M = load(dir, NET => ({
    encode(...a) { const t0 = hr(), r = NET.encode(...a); t.enc += hr() - t0; if (t.encN++ % 97 === 0 && pos.length < 400) pos.push(JSON.parse(JSON.stringify(a[0]))); return r; },
    forward(...a) { const t0 = hr(), r = NET.forward(...a); t.fwd += hr() - t0; t.fwdN++; return r; },
  }));
  play(M, { lv: [X, X, X], seed: 1 }); // warm up
  Object.assign(t, { enc: 0, encN: 0, fwd: 0, fwdN: 0 });
  const t0 = hr(), c0 = process.cpuUsage(); let moves = 0;
  for (let i = 0; i < k; i++) moves += play(M, { lv: [X, X, X, X], seed: 2000 + i, first: i % 4 }).moves.length;
  const ms = hr() - t0, cpu = process.cpuUsage(c0), h = M.AI._x, w = pos.map(s => M.AI.weights(s, 'hard'));
  let best = Infinity, sink = 0;
  for (let r = 0; r < 25; r++) { const a = hr(); pos.forEach((s, i) => { for (let q = 0; q < s.players.length; q++) sink += h.evalX(s, q, w[i], { endTurn: true }); }); best = Math.min(best, hr() - a); }
  const calls = pos.reduce((a, s) => a + s.players.length, 0);
  return { games: k, moves, secPerGame: +(ms / k / 1000).toFixed(2), gamesPerMin: +(k * 60000 / ms).toFixed(2), gamesPerCpuMin: +(k * 6e7 / (cpu.user + cpu.system)).toFixed(2), msPerEncode: +(t.enc / t.encN).toFixed(4), msPerForward: +(t.fwd / t.fwdN).toFixed(4), msPerEvalX: +(best / calls).toFixed(5), encodes: t.encN, ok: Number.isFinite(sink) };
}

function main(argv) {
  const opt = (k, d) => { const i = argv.indexOf(k); return i < 0 ? d : argv[i + 1]; };
  const dir = path.resolve(opt('--js', path.join(__dirname, '..', 'js'))), ref = opt('--ref', null);
  if (argv[0] === 'speed') return console.log(JSON.stringify(speed(dir, +opt('--games', 4))));
  const t0 = Date.now();
  if (argv[0] === 'record') {
    const r = runGames(dir, SETS[opt('--set', 'full')], null);
    fs.writeFileSync(argv[1], JSON.stringify(r.games));
    return console.log(`recorded ${r.games.length} games, ${r.recs} net positions, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  }
  if (argv[0] !== 'check') { console.error('record | check | speed: see the top of this file'); process.exit(1); }
  const old = JSON.parse(fs.readFileSync(argv[1], 'utf8')), r = runGames(dir, old.map(x => x.g), ref && path.resolve(ref), +opt('--every', 40));
  let bad = 0, full = 0;
  r.games.forEach((x, i) => { const all = x.recs === old[i].recs; if (all) full++; const d = ['moves', 'end', 'search'].concat(all ? ['net', 'evals'] : []).filter(k => x[k] !== old[i][k]); if (d.length) { bad++; console.log(`game ${i} ${JSON.stringify(x.g)}: DIFFERENT ${d.join(', ')}`); } });
  r.diffs.forEach(d => console.log('  ' + d));
  console.log(`${bad || r.diffs.length ? 'NOT THE SAME' : 'IDENTICAL'}: ${r.games.length - bad} of ${r.games.length} games (${full} with every net call hashed), ${r.recs} net positions${ref ? ', ' + r.refN + ' compared element by element' : ''}, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  if (bad || r.diffs.length) process.exitCode = 1;
}
module.exports = { SETS, runGames, load, play, probe, speed, REC };
if (require.main === module) main(process.argv.slice(2));
