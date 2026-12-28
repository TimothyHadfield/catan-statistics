// "By skill level" data (js/skill-data.js, shown by js/skill.js on the Stats page). Tim 2026-12-27: "is there data on
// how certain metrics have changed depending on the AI's skill level as we've changed it? ... a graph that has x axis
// as skill level and y axis as all these data points".
// ONE computer of each level plays against three Hard: 4 players, random board, 10 points, no house rules. Game g is
// the same board, deck and dice for every level; the level's seat is g % 4 and seat 0 starts, so turn order is shared
// out. (Against a fixed opponent the share of longest road and largest army means something: at a table of equals it
// is always the same.) Only the level's own seat is counted.
// Every new Expert ship: add its level with .github/workflows/skill.yml (CLAUDE.md); older levels are kept as they are.
//   node tools/skill-data.js --prove                                     every kept Expert = its own recorded moves
//   node tools/skill-data.js --levels all --range 0 334 --procs 4 --json out/part-0.json      one Actions job
//   node tools/skill-data.js --merge parts/ [--into js/skill-data.js] --out js/skill-data.js  (--into keeps its levels)
'use strict';
const fs = require('fs'), path = require('path'), { fork } = require('child_process');
const E = require('../js/engine.js'), AI = require('../js/ai.js'), AD = require('../js/adapter.js'), B = require('../js/bench.js'), XP = require('../js/expert.js');
const ROOT = path.join(__dirname, '..');
const LEVELS = ['easy', 'medium', 'hard'].concat(Object.keys(B.KEPT).map(B.expertId));
const SEED = 20261227;

function mulberry(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// What is counted. share = a yes/no per game (shown as %).
const KEYS = ['win', 'deal', 'offer', 'bank', 'port', 'ports', 'dev', 'kn', 'lr', 'la', 'dots', 'kinds', 'town', 'city', 'road', 'got', 'robbed', 'turns'];
const SHARE = ['win', 'lr', 'la'];

/** The two starting towns, once setup is done: dots (pips) of every tile they touch, and how many different resources. */
function opening(st, seat) {
  const kinds = new Set(); let dots = 0;
  E.geo(st).hexVerts.forEach((vs, h) => {
    for (const v of vs) if (st.vOwner[v] === seat && st.hexRes[h] >= 0) { dots += E.pips(st.hexNum[h]); kinds.add(st.hexRes[h]); }
  });
  return { dots, kinds: kinds.size };
}
/** One finished game, for one seat. */
function measure(st, seat, open) {
  const s = st.stats[seat], ed = E.geo(st).E, own = l => st.vOwner.filter((o, v) => o === seat && st.vLevel[v] === l).length;
  return {
    win: st.winner === seat ? 1 : 0,
    deal: s.deal,       // trades with players, whoever offered
    offer: s.offer,     // its own offers, taken or not
    bank: s.bank,       // trades (not cards) with the bank at 4:1
    port: s.port,       // trades (not cards) at a 3:1 or 2:1 harbour
    ports: st.ports.filter(p => ed[p.e].v.some(v => st.vOwner[v] === seat)).length, // harbours with its town or city at the end
    dev: s.buy, kn: st.players[seat].knights,
    lr: st.longest.p === seat ? 1 : 0, la: st.army.p === seat ? 1 : 0,
    dots: open.dots, kinds: open.kinds,
    town: own(1), city: own(2), road: st.roadLen[seat], // towns still towns; longest connected road, not pieces
    got: s.got.reduce((a, b) => a + b, 0), // cards from dice rolls
    robbed: s.robbed,   // cards lost to the robber
    turns: st.turns,    // turns of the whole table
  };
}

/** The computer of a level: { choose, observe }, an older Expert with its own weights and switches (as js/expert-worker.js). */
const made = {};
function computer(id) {
  if (made[id]) return made[id];
  const ver = B.version(id);
  if (!ver) return (made[id] = { level: id, choose: AI.choose, observe: null });
  if (!B.kept(ver)) throw new Error(id + ' is not kept (js/bench.js KEPT)');
  let X = XP;
  if (ver !== XP.VERSION) { const W = require(`../js/nets/expert-net-w-${ver}.js`); X = XP.make(E, AI, AD, ver, require('../js/expert-net.js'), () => W); }
  const k = B.expertKnobs(id), knobs = k.exp ? { exp: k.exp } : undefined;
  return (made[id] = { level: 'expert', observe: X.observe, choose: (st, p, rng, ctx) => X.choose(st, p, rng, Object.assign({}, ctx, { knobs })) });
}

/** Every kept Expert must make the moves its own shipped code made (tests/expert-versions-fixture.json). Throws if not. */
function prove(levels) {
  const FX = require('../tests/expert-versions-fixture.json'), out = [];
  const at = FX.positions.map(q => { const g = FX.games[q.g]; let st = B.newGame(E, g.deal, 'expert-v3.2'); for (let i = 0; i < q.at; i++) st = E.apply(st, g.actions[i][0], g.actions[i][1]); return st; });
  for (const id of levels.filter(B.version)) {
    const C = computer(id), want = FX.moves[B.version(id)];
    if (!want) throw new Error('no recorded moves for ' + id);
    FX.positions.forEach((q, i) => {
      const st = at[i], seats = st.players.map(P => Object.assign({}, P, { level: 'expert' }));
      const a = JSON.stringify(C.choose(Object.assign({}, st, { players: seats }), q.seat, mulberry(q.seed), { memory: new Map(), key: 'g' }));
      if (a !== JSON.stringify(want[i])) throw new Error(`${id} position ${i}: ${a}, recorded ${JSON.stringify(want[i])}`);
    });
    out.push(`${id}: ${want.length} moves the same`);
  }
  return out;
}

function playGame(id, g) {
  const n = 4, seat = g % n, C = computer(id), r = mulberry(SEED + g * 7919), seed = Math.floor(r() * 4294967296) || 1, dice = Math.floor(r() * 4294967296) || 1;
  let st = E.newGame(Array.from({ length: n }, (_, i) => ({ name: 'P' + i, kind: 'cpu', level: i === seat ? C.level : 'hard' })), { board: 'random', vp: 10, diceSeed: dice }, seed);
  const rngs = Array.from({ length: n }, (_, i) => mulberry(seed * 31 + i * 7919 + 5)), ctx = { memory: new Map(), key: 'g' };
  let open = null, moves = 0;
  while (st.phase !== 'over') {
    const p = E.actors(st)[0];
    st = E.apply(st, p, p === seat ? C.choose(st, p, rngs[p], ctx) : AI.choose(st, p, rngs[p]));
    if (C.observe) C.observe(st, seat, ctx);
    if (!open && st.phase !== 'setup') open = opening(st, seat);
    if (++moves > 60000) throw new Error('stuck: ' + id + ' game ' + g);
  }
  return measure(st, seat, open);
}

// ---- sums: per level { n, s: [sum per key], q: [sum of squares per key] }
const blank = () => ({ n: 0, s: KEYS.map(() => 0), q: KEYS.map(() => 0) });
function count(r, x) { r.n++; KEYS.forEach((k, i) => { if (!Number.isFinite(x[k])) throw new Error('no ' + k); r.s[i] += x[k]; r.q[i] += x[k] * x[k]; }); return r; }
function add(r, x) { r.n += x.n; KEYS.forEach((_, i) => { r.s[i] += x.s[i]; r.q[i] += x.q[i]; }); return r; }
/** [average, 95% margin] of key i. A share's margin is the longer arm of the Wilson interval (never 0 at 0%). */
function average(r, i) {
  const n = r.n, m = r.s[i] / n, z = 1.96;
  if (SHARE.includes(KEYS[i])) { const d = 1 + z * z / n, c = (m + z * z / (2 * n)) / d, h = z * Math.sqrt(m * (1 - m) / n + z * z / (4 * n * n)) / d; return [m, Math.max(c + h - m, m - (c - h))]; }
  return [m, n > 1 ? z * Math.sqrt(Math.max(0, r.q[i] - n * m * m) / (n - 1) / n) : 0];
}
const r4 = v => Math.round(v * 1e4) / 1e4;
const row = r => { const o = { n: r.n }; KEYS.forEach((k, i) => { o[k] = average(r, i).map(r4); }); return o; };

function fileText(data) {
  const lv = Object.keys(data.levels).map(id => `  ${JSON.stringify(id)}: ${JSON.stringify(data.levels[id])}`).join(',\n');
  return '// GENERATED by tools/skill-data.js (.github/workflows/skill.yml). Never hand-edit.\n' +
    '// One computer of the level against three Hard, base game to 10 points, the same boards and dice for every level:\n' +
    '// level -> { n games, measure: [average, 95% margin] } for its seat. The measures are explained in tools/skill-data.js.\n' +
    `(function (root) { const d = { seed: ${data.seed}, made: ${JSON.stringify(data.made)}, levels: {\n${lv}\n} };\n` +
    "  if (typeof module !== 'undefined' && module.exports) module.exports = d; else root.CatanSkillData = d; })(typeof window !== 'undefined' ? window : globalThis);\n";
}

function parse(argv) {
  const o = { levels: LEVELS, range: [0, 40], procs: 2, json: null, merge: null, into: null, out: 'js/skill-data.js', prove: false, child: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--levels') { const v = argv[++i]; o.levels = v === 'all' ? LEVELS : v.split(','); }
    else if (a === '--range') o.range = [+argv[++i], +argv[++i]];
    else if (a === '--procs') o.procs = Math.max(1, Math.min(8, +argv[++i]));
    else if (a === '--json') o.json = argv[++i]; else if (a === '--merge') o.merge = argv[++i];
    else if (a === '--into') o.into = argv[++i]; else if (a === '--out') o.out = argv[++i];
    else if (a === '--prove') o.prove = true; else if (a === '--child') o.child = true;
    else throw new Error('unknown ' + a);
  }
  o.levels.forEach(id => { if (!LEVELS.includes(id)) throw new Error('unknown level ' + id); });
  return o;
}

async function run(o) { // small pieces handed out as workers get free
  const todo = [], sums = {}, t0 = Date.now(); o.levels.forEach(id => { sums[id] = blank(); for (let a = o.range[0]; a < o.range[1]; a += 10) todo.push([id, a, Math.min(o.range[1], a + 10)]); });
  const all = todo.length; let done = 0;
  await Promise.all(Array.from({ length: o.procs }, () => new Promise((res, rej) => {
    const ch = fork(__filename, ['--child']);
    const next = () => { if (todo.length) ch.send(todo.shift()); else { ch.disconnect(); res(); } };
    ch.on('message', m => { add(sums[m.id], m.r); if (++done % 50 === 0) console.log(`${done}/${all} (${((Date.now() - t0) / 60000).toFixed(1)} min)`); next(); });
    ch.on('error', rej); ch.on('exit', c => { if (c) rej(new Error('worker exit ' + c)); });
    next();
  })));
  return sums;
}

function merge(o) {
  const sums = {}, seen = new Set(); let made = '';
  for (const f of fs.readdirSync(o.merge).filter(x => x.endsWith('.json')).sort()) {
    const p = JSON.parse(fs.readFileSync(path.join(o.merge, f), 'utf8'));
    if (p.seed !== SEED) throw new Error(f + ': another seed'); made = p.made;
    for (const id of Object.keys(p.sums)) { const k = id + ':' + p.range[0]; if (seen.has(k)) throw new Error('twice: ' + k); seen.add(k); add(sums[id] = sums[id] || blank(), p.sums[id]); }
  }
  const old = o.into ? require(path.resolve(ROOT, o.into)) : null;
  if (old && old.seed !== SEED) throw new Error(o.into + ': another seed');
  const levels = {};
  LEVELS.forEach(id => { if (sums[id]) levels[id] = row(sums[id]); else if (old && old.levels[id]) levels[id] = old.levels[id]; });
  if (new Set(Object.values(levels).map(l => l.n)).size > 1) throw new Error('levels with different numbers of games');
  fs.mkdirSync(path.dirname(path.resolve(ROOT, o.out)), { recursive: true });
  fs.writeFileSync(path.resolve(ROOT, o.out), fileText({ seed: SEED, made, levels }));
  console.log('| level | games | ' + KEYS.join(' | ') + ' |\n|' + '---|'.repeat(KEYS.length + 2));
  for (const id in levels) console.log(`| ${B.label(id)} | ${levels[id].n} | ` + KEYS.map(k => { const [m, e] = levels[id][k], s = SHARE.includes(k); return s ? `${(m * 100).toFixed(1)}% ±${(e * 100).toFixed(1)}` : `${m.toFixed(2)} ±${e.toFixed(2)}`; }).join(' | ') + ' |');
}

module.exports = { KEYS, SHARE, LEVELS, SEED, opening, measure, computer, prove, playGame, blank, count, add, average, row, fileText };
if (require.main === module) {
  const o = parse(process.argv.slice(2));
  if (o.child) process.on('message', ([id, a, b]) => { const r = blank(); for (let g = a; g < b; g++) count(r, playGame(id, g)); process.send({ id, r }); });
  else if (o.prove) console.log(prove(o.levels).join('\n'));
  else if (o.merge) merge(o);
  else run(o).then(sums => {
    const p = { seed: SEED, made: new Date().toISOString().slice(0, 10), range: o.range, sums };
    if (o.json) { fs.mkdirSync(path.dirname(path.resolve(o.json)), { recursive: true }); fs.writeFileSync(o.json, JSON.stringify(p)); console.log('wrote ' + o.json); }
    else console.log(JSON.stringify(Object.fromEntries(Object.keys(sums).map(id => [id, row(sums[id])])), null, 1));
  }).catch(e => { console.error(e); process.exit(1); });
}
