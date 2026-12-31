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
const Own = require('../js/own/own-expert.js'), ROOT = path.join(__dirname, '..');
const LEVELS = ['easy', 'medium', 'hard'].concat(Object.keys(B.KEPT).map(B.expertId), Own.VERSIONS.map(B.expertId));
const SEED = 20261227;

function mulberry(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// Kept per game, for the level's seat (measure(), watch()).
const COLS = ['win', 'deal', 'offer', 'bank', 'port', 'ports', 'dev', 'kn', 'lr', 'la', 'dots', 'kinds', 'ows', 'wb', 'town', 'city', 'road', 'got', 'spent', 'robbed', 'turns',
  'recv', 'gave', 'ahead', 'hit', 'moved', 'cityR', 'cityN', 'devR', 'devN', 'hand', 'ends', 'effg'];
// What the file holds: the average of a column, or [a, b] = all of a / all of b over the level's games.
const RATIO = { eff: ['spent', 'got'], swap: ['recv', 'gave'], ahead: ['ahead', 'deal'], lead: ['hit', 'moved'], city1: ['cityR', 'cityN'], dev1: ['devR', 'devN'], hand: ['hand', 'ends'] };
const KEYS = ['win', 'eff', 'effg', 'deal', 'swap', 'ahead', 'offer', 'bank', 'port', 'ports', 'dev', 'dev1', 'kn', 'la', 'lr', 'road', 'town', 'city', 'city1', 'dots', 'ows', 'wb', 'kinds', 'got', 'hand', 'robbed', 'lead', 'turns'];
const SHARE = ['win', 'lr', 'la'];                                   // a yes/no per game
const PCT = SHARE.concat('eff', 'effg', 'ahead', 'lead');           // shown as %

/** The two starting towns, once setup is done: dots (pips) of every tile they touch, how many different resources, and the
 *  dots on ore + wheat + sheep (cities and cards) and on wood + brick (roads and towns). */
function opening(st, seat) {
  const kinds = new Set(); let dots = 0, ows = 0, wb = 0;
  E.geo(st).hexVerts.forEach((vs, h) => {
    for (const v of vs) if (st.vOwner[v] === seat && st.hexRes[h] >= 0) {
      const d = E.pips(st.hexNum[h]), r = st.hexRes[h]; dots += d; kinds.add(r);
      if (r === 0 || r === 1) wb += d; else ows += d; // wood + brick; ore + wheat + sheep
    }
  });
  return { dots, kinds: kinds.size, ows, wb };
}
/** What only shows while the game goes on: call after every move with the state before and after it. */
const watching = () => ({ recv: 0, gave: 0, ahead: 0, hit: 0, moved: 0, cityR: 0, cityN: 0, devR: 0, devN: 0, hand: 0, ends: 0 });
function watch(w, was, st, seat) {
  const round = Math.floor(was.turns / was.n) + 1, pts = i => E.publicVP(was, i), most = Math.max(...was.players.map((_, i) => (i === seat ? -1 : pts(i))));
  for (const e of st.log) {
    if (e.n <= (was.logN || 0)) continue;
    if (e.k === 'deal' && (e.p === seat || e.with === seat)) { // cards both ways, and was the other one ahead (points everyone sees)?
      const mine = e.p === seat; w.recv += E.sum(mine ? e.get : e.give); w.gave += E.sum(mine ? e.give : e.get);
      if (pts(mine ? e.with : e.p) > pts(seat)) w.ahead++;
    }
    if (e.k === 'robber' && e.p === seat) { w.moved++; if (e.from >= 0 && pts(e.from) === most) w.hit++; } // it robbed the opponent with most points (or level with it)
    if (e.k === 'city' && e.p === seat && !w.cityN) { w.cityN = 1; w.cityR = round; }
    if (e.k === 'buy' && e.p === seat && !w.devN) { w.devN = 1; w.devR = round; }
    if (e.k === 'end' && e.p === seat) { w.ends++; w.hand += E.sum(st.players[seat].res); }
  }
  return w;
}
/** One finished game, for one seat. */
function measure(st, seat, open, w) {
  const s = st.stats[seat], ed = E.geo(st).E, own = l => st.vOwner.filter((o, v) => o === seat && st.vLevel[v] === l).length;
  const got = E.sum(s.got);
  return Object.assign({
    win: st.winner === seat ? 1 : 0,
    deal: s.deal,       // trades with players, whoever offered
    offer: s.offer,     // its own offers, taken or not
    bank: s.bank,       // trades (not cards) with the bank at 4:1
    port: s.port,       // trades (not cards) at a 3:1 or 2:1 harbour
    ports: st.ports.filter(p => ed[p.e].v.some(v => st.vOwner[v] === seat)).length, // harbours with its town or city at the end
    dev: s.buy, kn: st.players[seat].knights,
    lr: st.longest.p === seat ? 1 : 0, la: st.army.p === seat ? 1 : 0,
    town: own(1), city: own(2), road: st.roadLen[seat], // towns still towns; longest connected road, not pieces
    got,                // cards from dice rolls and the second town's starting cards
    spent: s.spent,     // cards paid for roads, towns, cities and dev cards
    effg: got ? s.spent / got : 0, // card efficiency of this game alone
    robbed: s.robbed,   // cards lost to the robber
    turns: st.turns,    // turns of the whole table
  }, open, w);
}

/** The computer of a level: { choose, observe }, an older Expert with its own weights and switches (as js/expert-worker.js). */
const made = {};
function computer(id) {
  if (made[id]) return made[id];
  const ver = B.version(id);
  if (!ver) return (made[id] = { level: id, choose: AI.choose, observe: null });
  if (Own.has(ver)) { const S = require('../tests/site-expert.js'); return (made[id] = Object.assign({ level: 'expert' }, S, { choose: (st, p, rng, ctx) => S.choose(st, p, rng, Object.assign({}, ctx, { knobs: { ver } })) })); } // our own network, through the site's worker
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
  for (const id of levels.filter(id => B.version(id) && B.kept(B.version(id)))) {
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
  const rngs = Array.from({ length: n }, (_, i) => mulberry(seed * 31 + i * 7919 + 5)), ctx = { memory: new Map(), key: 'g' }, w = watching();
  let open = null, moves = 0;
  while (st.phase !== 'over') {
    const p = E.actors(st)[0];
    const a = p === seat ? C.choose(st, p, rngs[p], ctx) : AI.choose(st, p, rngs[p]), was = { n, turns: st.turns, logN: st.logN, players: st.players, vOwner: st.vOwner.slice(), vLevel: st.vLevel.slice(), longest: Object.assign({}, st.longest), army: Object.assign({}, st.army) };
    st = E.apply(st, p, a); // (changes st itself: was = what watch() needs of the position before)
    watch(w, was, st, seat);
    if (C.observe) C.observe(st, seat, ctx);
    if (!open && st.phase !== 'setup') open = opening(st, seat);
    if (++moves > 60000) throw new Error('stuck: ' + id + ' game ' + g);
  }
  return measure(st, seat, open, w);
}

// ---- averages. A level's games = rows of COLS
const toRow = x => COLS.map(k => { if (!Number.isFinite(x[k])) throw new Error('no ' + k); return Math.round(x[k] * 1e6) / 1e6; });
const Z = 1.96, BOOT = 1000, r4 = v => Math.round(v * 1e4) / 1e4;
/** [average, 95% margin]. A yes/no: the longer arm of the Wilson interval (never 0 at 0%). A ratio: all of a / all of b,
 *  its margin by drawing whole games again (bootstrap, BOOT times, seeded). */
function average(games, k) {
  const n = games.length, tot = i => games.reduce((a, g) => a + g[i], 0);
  if (RATIO[k]) {
    const [a, b] = RATIO[k].map(c => COLS.indexOf(c)), r = mulberry(SEED + n), v = [];
    if (!tot(b)) throw new Error('nothing to divide by: ' + k);
    for (let t = 0; t < BOOT; t++) { let x = 0, y = 0; for (let i = 0; i < n; i++) { const g = games[Math.floor(r() * n)]; x += g[a]; y += g[b]; } if (y) v.push(x / y); }
    const m = v.reduce((p, q) => p + q, 0) / v.length;
    return [tot(a) / tot(b), Z * Math.sqrt(v.reduce((p, q) => p + (q - m) * (q - m), 0) / (v.length - 1))];
  }
  const i = COLS.indexOf(k), m = tot(i) / n;
  if (SHARE.includes(k)) { const d = 1 + Z * Z / n, c = (m + Z * Z / (2 * n)) / d, h = Z * Math.sqrt(m * (1 - m) / n + Z * Z / (4 * n * n)) / d; return [m, Math.max(c + h - m, m - (c - h))]; }
  return [m, n > 1 ? Z * Math.sqrt(games.reduce((a, g) => a + (g[i] - m) * (g[i] - m), 0) / (n - 1) / n) : 0];
}
const row = games => { const o = { n: games.length }; KEYS.forEach(k => { o[k] = average(games, k).map(r4); }); return o; };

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
  const todo = [], games = {}, t0 = Date.now(); o.levels.forEach(id => { games[id] = []; for (let a = o.range[0]; a < o.range[1]; a += 10) todo.push([id, a, Math.min(o.range[1], a + 10)]); });
  const all = todo.length; let done = 0;
  await Promise.all(Array.from({ length: o.procs }, () => new Promise((res, rej) => {
    const ch = fork(__filename, ['--child']);
    const next = () => { if (todo.length) ch.send(todo.shift()); else { ch.disconnect(); res(); } };
    ch.on('message', m => { games[m.id].push(...m.r); if (++done % 50 === 0) console.log(`${done}/${all} (${((Date.now() - t0) / 60000).toFixed(1)} min)`); next(); });
    ch.on('error', rej); ch.on('exit', c => { if (c) rej(new Error('worker exit ' + c)); });
    next();
  })));
  return games;
}

function merge(o) {
  const all = {}, seen = new Set(); let made = '';
  for (const f of fs.readdirSync(o.merge).filter(x => x.endsWith('.json')).sort()) {
    const p = JSON.parse(fs.readFileSync(path.join(o.merge, f), 'utf8'));
    if (p.seed !== SEED || p.cols.join() !== COLS.join()) throw new Error(f + ': another seed or other columns'); made = p.made;
    for (const id of Object.keys(p.games)) { const k = id + ':' + p.range[0]; if (seen.has(k)) throw new Error('twice: ' + k); seen.add(k); (all[id] = all[id] || []).push(...p.games[id]); }
  }
  const old = o.into ? require(path.resolve(ROOT, o.into)) : null;
  if (old && old.seed !== SEED) throw new Error(o.into + ': another seed');
  const levels = {};
  LEVELS.forEach(id => { if (all[id]) levels[id] = row(all[id]); else if (old && old.levels[id]) levels[id] = old.levels[id]; });
  if (new Set(Object.values(levels).map(l => l.n)).size > 1) throw new Error('levels with different numbers of games');
  fs.mkdirSync(path.dirname(path.resolve(ROOT, o.out)), { recursive: true });
  fs.writeFileSync(path.resolve(ROOT, o.out), fileText({ seed: SEED, made, levels }));
  console.log('| level | games | ' + KEYS.join(' | ') + ' |\n|' + '---|'.repeat(KEYS.length + 2));
  for (const id in levels) console.log(`| ${B.label(id)} | ${levels[id].n} | ` + KEYS.map(k => { const [m, e] = levels[id][k], s = PCT.includes(k); return s ? `${(m * 100).toFixed(1)}% ±${(e * 100).toFixed(1)}` : `${m.toFixed(2)} ±${e.toFixed(2)}`; }).join(' | ') + ' |');
}

module.exports = { KEYS, COLS, RATIO, PCT, LEVELS, SEED, opening, watching, watch, measure, computer, prove, playGame, toRow, average, row, fileText };
if (require.main === module) {
  const o = parse(process.argv.slice(2));
  if (o.child) process.on('message', ([id, a, b]) => { const r = []; for (let g = a; g < b; g++) r.push(toRow(playGame(id, g))); process.send({ id, r }); });
  else if (o.prove) console.log(prove(o.levels).join('\n'));
  else if (o.merge) merge(o);
  else run(o).then(games => {
    const p = { seed: SEED, made: new Date().toISOString().slice(0, 10), range: o.range, cols: COLS, games };
    if (o.json) { fs.mkdirSync(path.dirname(path.resolve(o.json)), { recursive: true }); fs.writeFileSync(o.json, JSON.stringify(p)); console.log('wrote ' + o.json); }
    else console.log(JSON.stringify(Object.fromEntries(Object.keys(games).map(id => [id, row(games[id])])), null, 1));
  }).catch(e => { console.error(e); process.exit(1); });
}
