// Yardstick for the benchmark (js/bench.js): "<Level> in your seat". For each deal, plays N games with a computer of
// the level in your seat against the same 3 computers of that level, same board, deck and dice (the dice have their
// own stream, so every game of a deal sees the same rolls); only the computers' choices vary (their own random numbers).
// Writes the level's yardstick: per deal win share, average points, average place, and the averages of the stats
// js/gamelog.js records for you.
//   hard        -> js/bench-data.js          (window.CatanBenchData, the first yardstick; format unchanged)
//   easy/medium -> js/bench-data-<level>.js  (window.CatanBenchYard[<level>])
//   expert-vX   -> js/bench-data-expert-vX.js (Expert at the version in js/expert.js; refused if it doesn't match)
// Every new Expert version needs its own yardstick (CLAUDE.md). Expert is slow: run it on GitHub Actions
// (.github/workflows/bench.yml, branch bench-run/<name>), each job writing --json parts, then --merge them here.
//   node tools/bench-baseline.js [N=300] [--level hard] [--deals 1-20] [--procs 2] [--out file]
//   node tools/bench-baseline.js N --level expert-v3.2 --deals 1-5 --json out/part-0.json   (one Actions job)
//   node tools/bench-baseline.js --level expert-v3.2 --merge parts/                         (parts -> data file)
'use strict';
const fs = require('fs'), path = require('path');
const { fork } = require('child_process');
const E = require('../js/engine.js'), AI = require('../js/ai.js'), L = require('../js/gamelog.js'), B = require('../js/bench.js');
const root = path.join(__dirname, '..'), ownNow = id => { const O = B.version(id) && require('../js/own/own-expert.js'); return O && O.VERSION === B.version(id) ? O : null; };

function mulberry(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
// the build tag the page writes (js/app.js benchBuild): <level>@<ai.js ?v= in index.html>; Expert: its own tag
function build(id) {
  if (ownNow(id)) return ownNow(id).tag();
  if (B.version(id)) return require('../js/expert.js').tag({});
  return id + '@' + ((fs.readFileSync(path.join(root, 'index.html'), 'utf8').match(/js\/ai\.js\?v=(\d+)/) || [])[1] || '?');
}
function computer(id) {
  const ver = B.version(id); if (B.master(id)) throw new Error('Master\'s yardstick is made by tools/own/yard.js on branch master-next (the network in C++)');
  if (!ver) return { choose: AI.choose, observe: null };
  if (ownNow(id)) return require('../tests/site-expert.js'); // our own network, through the site's worker
  const XP = require('../js/expert.js');
  if (XP.VERSION !== ver) throw new Error(`${id}: js/expert.js is ${XP.VERSION}; a yardstick is made only for the Expert on the site`);
  return { choose: XP.choose, observe: XP.observe };
}

/** Game k of deal id with four computers C ({ choose, observe }) of the level -> { win, vp, place, turns, x, moves }. */
function playOne(id, k, level, C) {
  const s = B.setup(id, level), actions = [];
  const seats = s.seats.map(q => ({ name: q.name, kind: 'cpu', level: B.cpuLevel(level) }));
  let st = E.newGame(seats, s.rules, s.seed); L.track(st);
  // Hard never uses its random numbers (measured 12-15: 10 games of one deal came out identical), so with the
  // board, deck and dice fixed every game would be the same. The one luck left is which card a steal takes
  // (st.seed after the deal is made): game 0 keeps the deal's own, the others draw their own, so the share is
  // "<Level> in your seat over the steal luck". Board, deck and dice are untouched.
  if (k > 0) st.seed = (mulberry(id * 7777 + k)() * 4294967296) | 0 || 1;
  const rngs = [0, 1, 2, 3].map(i => mulberry(id * 1000003 + k * 7919 + i * 104729 + 17));
  const memory = new Map(), ctx = { memory, key: 'g' }; // Expert's card counting, one store a game (as the page)
  while (st.phase !== 'over') {
    const p = E.actors(st)[0], a = C.choose(st, p, rngs[p], ctx);
    st = E.apply(st, p, a); L.track(st); actions.push([p, a]);
    if (C.observe) for (let i = 0; i < 4; i++) C.observe(st, i, ctx);
    if (actions.length > 60000) throw new Error('stuck: deal ' + id + ' game ' + k);
  }
  return { win: st.winner === 0 ? 1 : 0, vp: E.vp(st, 0), place: B.place(E, st, 0), turns: st.turns, x: L.details(st, 0, st.lk).x, actions };
}
/** The games of one deal -> its line in the yardstick. */
function average(games) {
  const acc = { g: 0, win: 0, vp: 0, place: 0, turns: 0, x: {}, xn: {} };
  for (const r of games) {
    acc.g++; acc.win += r.win; acc.vp += r.vp; acc.place += r.place; acc.turns += r.turns;
    Object.keys(r.x).forEach(key => { acc.x[key] = (acc.x[key] || 0) + r.x[key]; acc.xn[key] = (acc.xn[key] || 0) + 1; });
  }
  const r3 = v => Math.round(v * 1000) / 1000;
  const x = {}; Object.keys(acc.x).forEach(key => { x[key] = r3(acc.x[key] / acc.xn[key]); });
  return { g: acc.g, win: r3(acc.win / acc.g), vp: r3(acc.vp / acc.g), place: r3(acc.place / acc.g), turns: r3(acc.turns / acc.g), x };
}
const playDeal = (id, games, level) => { const C = computer(level); return average(Array.from({ length: games }, (_, k) => playOne(id, k, level, C))); };

function parse(argv) {
  const o = { n: 300, from: 1, to: 20, procs: 2, out: null, part: null, level: 'hard', json: null, merge: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--deals') { const [f, t] = argv[++i].split('-').map(Number); o.from = f; o.to = t || f; }
    else if (a === '--procs') o.procs = Math.max(1, Math.min(8, +argv[++i]));
    else if (a === '--out') o.out = argv[++i];
    else if (a === '--part') o.part = argv[++i].split(',').map(Number);
    else if (a === '--level') o.level = argv[++i];
    else if (a === '--json') o.json = argv[++i];
    else if (a === '--merge') o.merge = argv[++i];
    else o.n = +a;
  }
  if (!B.valid(o.level)) throw new Error('unknown level ' + o.level);
  o.out = o.out || B.dataFile(o.level);
  return o;
}

/** The data file's text. Hard keeps its first format (window.CatanBenchData); the others register by level. */
function fileText(level, data, cmd, note) {
  const who = B.label(level);
  const head = '// GENERATED by `' + cmd + '` (' + note + '). Never hand-edit.\n' +
    `// Benchmark yardstick: ${who} in your seat vs 3 ${who}, same deal and dice, ${data.n} games per deal (js/bench.js).\n`;
  if (level === 'hard') return head + '(function (root) { const d = ' + JSON.stringify(data) + ';\n' +
    "  if (typeof module !== 'undefined' && module.exports) module.exports = d; else root.CatanBenchData = d; })(typeof window !== 'undefined' ? window : globalThis);\n";
  return head + '(function (root) { const d = ' + JSON.stringify(Object.assign({ level }, data)) + ';\n' +
    "  if (typeof module !== 'undefined' && module.exports) module.exports = d; else (root.CatanBenchYard = root.CatanBenchYard || {})[d.level] = d; })(typeof window !== 'undefined' ? window : globalThis);\n";
}

if (require.main === module) {
  const o = parse(process.argv.slice(2));
  if (o.part) { for (const id of o.part) process.send({ id, r: playDeal(id, o.n, o.level) }); process.exit(0); }
  if (o.merge) { // Actions parts (--json) -> one data file
    const deals = {}; let n = null, made = null, bt = null, min = 0;
    for (const f of fs.readdirSync(o.merge).filter(f => f.endsWith('.json')).sort()) {
      const p = JSON.parse(fs.readFileSync(path.join(o.merge, f), 'utf8'));
      if (p.level !== o.level) throw new Error(f + ' is ' + p.level);
      Object.assign(deals, p.deals); n = n == null ? p.n : Math.min(n, p.n); made = p.made; bt = p.build; min += p.min || 0;
    }
    const sorted = {}; Object.keys(deals).map(Number).sort((a, b) => a - b).forEach(id => { sorted[id] = deals[id]; });
    const data = { build: bt, n, made, deals: sorted };
    fs.mkdirSync(path.dirname(path.resolve(root, o.out)), { recursive: true });
    fs.writeFileSync(path.resolve(root, o.out), fileText(o.level, data, `node tools/bench-baseline.js ${n} --level ${o.level}`, `GitHub Actions, ${min.toFixed(0)} job-min`));
    console.log('wrote ' + o.out + ': ' + Object.keys(sorted).length + ' deals, ' + n + ' games each');
    process.exit(0);
  }
  const ids = []; for (let id = o.from; id <= o.to; id++) ids.push(id);
  const parts = Array.from({ length: o.procs }, (_, k) => ids.filter((_, i) => i % o.procs === k)).filter(p => p.length);
  const t0 = Date.now(), deals = {};
  Promise.all(parts.map(p => new Promise((res, rej) => {
    const ch = fork(__filename, [String(o.n), '--level', o.level, '--part', p.join(',')]);
    ch.on('message', m => { deals[m.id] = m.r; console.log(`deal ${m.id}: win ${(m.r.win * 100).toFixed(1)}%  vp ${m.r.vp}  place ${m.r.place}  (${((Date.now() - t0) / 1000).toFixed(0)} s)`); });
    ch.on('error', rej); ch.on('exit', c => (c ? rej(new Error('worker exit ' + c)) : res()));
  }))).then(() => {
    const sorted = {}; ids.forEach(id => { sorted[id] = deals[id]; });
    const data = { build: build(o.level), n: o.n, made: new Date().toISOString().slice(0, 10), deals: sorted };
    const min = (Date.now() - t0) / 60000;
    if (o.json) { // one Actions job's part
      fs.mkdirSync(path.dirname(path.resolve(root, o.json)), { recursive: true });
      fs.writeFileSync(path.resolve(root, o.json), JSON.stringify(Object.assign({ level: o.level, min }, data)));
      console.log('wrote ' + o.json); return;
    }
    fs.writeFileSync(path.resolve(root, o.out), fileText(o.level, data, `node tools/bench-baseline.js ${o.n} --level ${o.level}`, min.toFixed(1) + ' min'));
    console.log('wrote ' + o.out + ' in ' + ((Date.now() - t0) / 1000).toFixed(0) + ' s');
  }).catch(e => { console.error(e); process.exit(1); });
}
module.exports = { playDeal, playOne, average, fileText };
