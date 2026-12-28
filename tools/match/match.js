// Plays our computers against Good Settler, on a GitHub Actions runner (docs/outside-match-plan.md, .github/workflows/match.yml).
//   node tools/match/match.js --table "js/expert.js:expert:b180,gs:online*3" --games 2000 --seed 1200 [--range 0 500] [--procs 4]
//        [--target k] [--points 8..13] [--ports theirs|ours|built] [--trades on|off] [--deck fair|native] [--break card|robber|road|point|dev|legal] --json out.json
// mix:expert:<parts> = Expert with those parts (none, or open+trade+rob+main) decided by gs:online; mix:gs:<parts> the other way round.
// A table entry is `file:level[:knobs]` as in tests/arena.js, or gs:raw, gs:online, gs:random, or ctn:ab2, ctn:ab3p, ctn:f, ctn:random
// (Catanatron, always on our harbour spots; `--engine ctn` mirrors a table without it); `*k` repeats it. Entry 0 is the one
// measured. Boards, dice seeds and seat turns are numbered as in tests/arena.js, so games compare one by one.
//   node tools/match/match.js --merge dir [--md file] [--json out.json]     adds up the parts of one or more runs
'use strict';
const fs = require('fs'), path = require('path'), readline = require('readline');
const { fork, spawn } = require('child_process');
const { wilson, spec, expand, commitOf } = require('../../tests/arena.js');
const M = require('./map.js');
const { playGame } = require('./bridge.js');

function parse(argv) {
  const o = { name: 'match', table: '', games: 4, seed: 1, range: null, procs: 1, ports: 'theirs', trades: true, fair: true, break: null, breakAt: 60, json: null, child: false, merge: null, md: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i], v = () => argv[++i];
    if (a === '--table') o.table = v(); else if (a === '--games') o.games = +v(); else if (a === '--seed') o.seed = +v(); else if (a === '--range') o.range = [+v(), +v()];
    else if (a === '--procs') o.procs = +v(); else if (a === '--ports') o.ports = v(); else if (a === '--trades') o.trades = v() !== 'off'; else if (a === '--deck') o.fair = v() !== 'native';
    else if (a === '--break') o.break = v() || null; else if (a === '--json') o.json = v(); else if (a === '--child') o.child = true; else if (a === '--merge') o.merge = v(); else if (a === '--md') o.md = v(); else if (a === '--name') o.name = v(); else if (a === '--engine') o.engine = v(); else if (a === '--target') o.target = +v(); else if (a === '--points') o.rules = { vp: +v() };
    else throw new Error('unknown option ' + a);
  }
  if (o.merge) return o;
  o.entries = expand(o.table); const n = o.entries.length; if (n !== 4 && n !== 3) throw new Error('four seats, or three and an empty one');
  o.games = Math.ceil(o.games / n) * n; if (!o.range) o.range = [0, o.games];
  if (o.range[0] % n || o.range[1] % n) throw new Error('whole rotations only');
  if (o.entries.some(e => e.startsWith('ctn:'))) o.engine = 'ctn';
  if (o.engine === 'ctn') { if (n !== 4 || o.rules) throw new Error('Catanatron: four seats, 10 points'); o.ports = 'ours'; if (o.entries.some(e => e.startsWith('gs:'))) throw new Error('one outside engine at a time'); }
  if (o.ports === 'ours' && o.entries.some(e => /^(gs:(raw|online)|mix:)/.test(e))) throw new Error('Good Settler needs its own harbour spots');
  return o;
}
const PARTS = ['open', 'trade', 'rob', 'main'];
function mixOf(s) {
  const [, base, list] = s.split(':'), parts = list === 'none' ? [] : list.split('+');
  if (!['expert', 'gs'].includes(base) || parts.some(p => !PARTS.includes(p))) throw new Error('bad mix ' + s);
  return Object.assign(spec('js/expert.js:expert:b180'), { mix: { base: base === 'gs' ? 'gs' : 'ai', parts: new Set(parts) }, tag: s });
}
const seatOfTable = s => (s.startsWith('mix:') ? mixOf(s) : s.startsWith('gs:') ? { gs: s.slice(3), tag: 'good-settler/' + s.slice(3) } : s.startsWith('ctn:') ? { ctn: s.slice(4), tag: 'catanatron/' + s.slice(4) } : spec(s));

class Server { // gs_server.py or ctn_server.py as question and answer
  constructor(file) {
    this.p = spawn('python3', [path.join(__dirname, file)], { stdio: ['pipe', 'pipe', 'inherit'] });
    this.wait = [];
    readline.createInterface({ input: this.p.stdout }).on('line', l => this.wait.shift().ok(JSON.parse(l)));
    this.p.on('exit', c => { this.dead = new Error('server stopped ' + c); for (const w of this.wait) w.no(this.dead); });
  }
  ask(c) { if (this.dead) return Promise.reject(this.dead); return new Promise((ok, no) => { this.wait.push({ ok, no }); this.p.stdin.write(JSON.stringify(c) + '\n'); }); }
  stop() { this.p.stdin.end(); }
}

const blankEntry = () => ({ wins: 0, vp: 0, ms: 0, dec: 0, slow: 0, bite: 0, compose: 0, deal: 0, offer: 0, bank: 0, buy: 0, got: 0 });
const blank = () => ({ games: 0, errors: 0, errorText: [], turns: 0, timeouts: 0, seatWins: [0, 0, 0, 0], loneSeat: [[0, 0], [0, 0], [0, 0], [0, 0]], count: {}, entries: [0, 1, 2, 3].map(blankEntry), who: {}, seconds: 0 });
function add(r, x) {
  for (const k of ['games', 'errors', 'turns', 'timeouts', 'seconds']) r[k] += x[k];
  r.errorText = r.errorText.concat(x.errorText).slice(0, 40); Object.assign(r.who, x.who);
  x.seatWins.forEach((v, i) => { r.seatWins[i] += v; }); x.loneSeat.forEach((v, i) => { r.loneSeat[i][0] += v[0]; r.loneSeat[i][1] += v[1]; });
  for (const k in x.count) r.count[k] = (r.count[k] || 0) + x.count[k];
  x.entries.forEach((e, j) => { for (const k in e) r.entries[j][k] = k === 'slow' ? Math.max(r.entries[j][k], e[k]) : r.entries[j][k] + e[k]; });
  return r;
}

async function runRange(o, from, to) {
  const T = o.entries.map(seatOfTable), ctn = o.engine === 'ctn', srv = new Server(ctn ? 'ctn_server.py' : 'gs_server.py'), r = blank(), t0 = Date.now(); r.who[from] = '';
  const hi = await srv.ask({ c: 'hello' }); if (hi.err) throw new Error(hi.err);
  const play = ctn ? require('./ctn-bridge.js').playGame : playGame, link = ctn ? require('./ctn-bridge.js').boardMap(hi) : hi.offsets;
  if (!ctn) checkMap(hi, o.ports);
  for (let g = from; g < to; g++) {
    const x = await play(o, T, g, srv, link);
    r.who[from] += x.error ? 'x' : x.winEntry;
    for (const k in x.count) r.count[k] = (r.count[k] || 0) + x.count[k];
    if (x.error) { r.errors++; if (r.errorText.length < 10) r.errorText.push(x.error); console.error('ERROR ' + x.error); continue; }
    r.games++; r.turns += x.turns; r.timeouts += x.timeout; r.seatWins[x.seat]++; r.loneSeat[x.lone][1]++; if (x.winEntry === 0) r.loneSeat[x.lone][0]++;
    r.entries[x.winEntry].wins++;
    r.entries.forEach((e, j) => { if (!x.entry[j]) return; e.vp += x.vp[j]; for (const k of ['ms', 'dec', 'bite', 'compose']) e[k] += x.entry[j][k]; e.slow = Math.max(e.slow, x.entry[j].slow); for (const k in x.stat[j]) e[k] += x.stat[j][k]; });
  }
  r.seconds = (Date.now() - t0) / 1000; srv.stop(); return r;
}
function checkMap(hi, ports) {
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b); // our map must describe their board exactly
  if (!same(hi.edges, M.edges) || !same(hi.ports, ports === 'built' ? require('./our-ports.js').OURS : M.PORT_NODES)) throw new Error('board numbering differs from map.js');
  const { G } = require('../../js/engine.js');
  hi.hexes.forEach((h, i) => { if (!same(h.map(v => M.v[v]).sort((a, b) => a - b), G.hexVerts[M.h[i]].slice().sort((a, b) => a - b))) throw new Error('tile ' + i + ' differs from map.js'); });
}

const pc = x => (x * 100).toFixed(1) + '%';
function report(o, r) {
  const G = Math.max(1, r.games), W = r.entries[0].wins, [lo, hi] = wilson(W, r.games), per = (e, k) => +(e[k] / G).toFixed(2);
  const worst = [wilson(W, r.games + r.errors), wilson(W + r.errors, r.games + r.errors)];
  const groups = {}; o.entries.forEach((s, j) => { (groups[s] = groups[s] || []).push(r.entries[j]); });
  return {
    name: o.name, table: o.entries, points: (o.rules && o.rules.vp) || 10, turn: o.turn === undefined ? M.pick : o.turn, games: r.games, errors: r.errors, ports: o.ports, trades: o.trades, deck: o.fair ? 'fair' : 'native', seed: o.seed,
    winRate: pc(W / G), interval95: `${pc(lo)} to ${pc(hi)}`, ifErrorsAllLost: `${pc(worst[0][0])} to ${pc(worst[0][1])}`, ifErrorsAllWon: `${pc(worst[1][0])} to ${pc(worst[1][1])}`,
    loneBySeat: r.loneSeat.map(s => pc(s[0] / Math.max(1, s[1]))).join(' '), winsBySeat: r.seatWins.map(w => pc(w / G)).join(' '), turns: +(r.turns / G).toFixed(1), timeouts: r.timeouts,
    offersPerGame: +(r.entries.reduce((a, e) => a + e.offer, 0) / G).toFixed(1), dealsPerGame: +(r.entries.reduce((a, e) => a + e.deal, 0) / 2 / G).toFixed(1),
    seats: Object.entries(groups).map(([s, l]) => { const e = l.reduce((a, x) => { for (const k in x) a[k] = k === 'slow' ? Math.max(a[k], x[k]) : a[k] + x[k]; return a; }, blankEntry()), c = l.length; return { who: s, seats: c, winRateEach: pc(e.wins / G / c), points: +(e.vp / G / c).toFixed(2), msPerMove: +(e.ms / Math.max(1, e.dec)).toFixed(2), slowestMs: Math.round(e.slow), offers: +(e.offer / G / c).toFixed(2), deals: +(e.deal / G / c).toFixed(2), bankTrades: +(e.bank / G / c).toFixed(2), devBought: +(e.buy / G / c).toFixed(2), cardsFromDice: +(e.got / G / c).toFixed(1), movesPerGame: +(e.dec / G / c).toFixed(1), barredChoicesPerGame: per(e, 'bite') / c }; }),
    bridgeCounts: r.count, errorText: r.errorText.slice(0, 10), secondsPerGame: +(r.seconds / G).toFixed(2),
  };
}

function merge(o) {
  const seen = new Set(), once = x => { const k = JSON.stringify([x.o.name, x.o.seed, x.o.range]); return !seen.has(k) && !!seen.add(k); }; // the same part downloaded twice counts once
  const by = {}, walk = d => fs.readdirSync(d, { withFileTypes: true }).forEach(f => { const p = path.join(d, f.name); if (f.isDirectory()) walk(p); else if (/^part-.*\.json$/.test(f.name)) { const x = JSON.parse(fs.readFileSync(p, 'utf8')); if (x.kind === 'catan-match' && once(x)) (by[x.o.name] = by[x.o.name] || []).push(x); } });
  walk(o.merge);
  const out = Object.keys(by).sort().map(k => { const r = by[k].reduce((a, x) => add(a, x.raw), blank()), cfg = by[k][0].o; return { report: report(cfg, r), o: cfg, commit: by[k][0].commit, raw: r }; });
  let md = '| run | table | games | errors | first seat entry wins | 95% | offers / deals |\n|---|---|---|---|---|---|---|\n';
  for (const x of out) { const q = x.report; md += `| ${q.name} | ${q.table.join(', ')} | ${q.games} | ${q.errors} | ${q.winRate} | ${q.interval95} | ${q.offersPerGame} / ${q.dealsPerGame} |\n`; }
  md += '\n```json\n' + JSON.stringify(out.map(x => x.report), null, 1) + '\n```\n';
  if (o.md) fs.appendFileSync(o.md, md); if (o.json) fs.writeFileSync(o.json, JSON.stringify(out, null, 1)); console.log(md);
}

async function main() {
  const o = parse(process.argv.slice(2));
  if (o.merge) return merge(o);
  o.turn = M.pick; // the merge job doesn't know it otherwise
  if (o.child) { const r = await runRange(o, o.range[0], o.range[1]); process.send(r, () => process.exit(0)); return; }
  const [from, to] = o.range, n = o.entries.length, k = Math.max(1, Math.min(o.procs, (to - from) / n)), per = Math.ceil((to - from) / n / k) * n, argv = process.argv.slice(2), args = [];
  for (let i = 0; i < argv.length; i++) { if (argv[i] === '--range') i += 2; else if (['--procs', '--json'].includes(argv[i])) i++; else args.push(argv[i]); }
  const jobs = []; for (let a = from; a < to; a += per) jobs.push([a, Math.min(to, a + per)]);
  const parts = await Promise.all(jobs.map(([a, b]) => new Promise((ok, no) => {
    const ch = fork(__filename, args.concat(['--range', String(a), String(b), '--child'])); let got = null;
    ch.on('message', x => { got = x; }); ch.on('error', no); ch.on('exit', c => (got ? ok(got) : no(new Error('worker exit ' + c))));
  })));
  const raw = parts.reduce((a, x) => add(a, x), blank());
  if (o.json) { fs.mkdirSync(path.dirname(path.resolve(o.json)), { recursive: true }); fs.writeFileSync(o.json, JSON.stringify({ kind: 'catan-match', commit: commitOf(), o, tags: o.entries.map(s => { const t = seatOfTable(s); return t.tag; }), raw })); }
  console.log(JSON.stringify(report(o, raw), null, 1));
}
module.exports = { parse, report, blank, add, merge };
if (require.main === module) main().catch(e => { console.error(e); process.exit(1); });
