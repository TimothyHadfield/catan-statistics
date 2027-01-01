// Glue for .github/workflows/deep.yml (docs/own-deep-plan.md). .github/deep-run.json = { name, netFrom: run id, net: artifact name,
//   players: { NAME: { limits: [3, 8], plans: { town1: {...} } } }, parts: [ part, ... ] }
//   part = { id, kind: 'leak', seed, games, jobs, minutes, worlds, scale } (with player: 'own@NAME' = the map of that player's own decisions, tools/own/c1.js) or { id, kind: 'games', a: 'own@NAME', b: 'own@plain', seed, games, jobs, minutes, step }
//     or { id, kind: 'peek', a: 'own@NAME', seed, games } (tools/own/peek.js), or { id, kind: 'leader', a, b, seed, games, jobs, minutes } (leader.js). b = 'gs' or 'v42' too: GS's weights are fetched by the workflow
//     or { id, kind: 'yard', ... } (yard.js, the Benchmark's yardstick)
//   kind 'games' may have a table of its own: table: { players: 3, rules: { friendly: true } } (games.js)
//   sealed: true = the log says which games were played, not how they went (a test with its own reader, master.js)
//   a and b may also be bots ('tests/bots/trade-spammer.js:hard'). A player may name another network than `net`: players: { lookA: { net: 'A', ... } } with
//   nets: { A: { run, artifact, sha256 } }; it is fetched by --fetch and must have exactly that sum
//   node tools/own/deep-part.js --plan | --fetch | (nothing: does the part in $PART) | --merge parts [parts of another run ...]
'use strict';
const fs = require('fs'), path = require('path'); const CORES = require('os').cpus().length, CFG = '.github/deep-run.json';
const say = s => { console.log(s); if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, s + '\n'); };
function split(parts) {
  return parts.flatMap(p => { const J = p.jobs || 1, seats = (p.table && p.table.players) || 4, per = Math.ceil(p.games / seats / J) * seats; /* whole boards */ return Array.from({ length: J }, (_, j) => ({ ...p, id: J > 1 ? `${p.id}-${j}` : p.id, of: p.id, range: [Math.min(p.games, j * per), Math.min(p.games, (j + 1) * per)] })).filter(q => q.range[1] > q.range[0]).map(q => ({ ...q, range: q.range.map(x => x + (p.from || 0)) })); }); // from = first game: one map or test in several runs
}
function plan() {
  const c = JSON.parse(fs.readFileSync(CFG, 'utf8')), l = split(c.parts); if (l.length > 16) throw new Error('at most 16 jobs');
  for (const p of c.parts) { if (!(p.minutes > 0 && p.minutes <= 325)) throw new Error('minutes: 1 to 325'); for (const x of [p.a, p.b, p.player]) if (x && x.startsWith('own@') && !(c.players || {})[x.slice(4)]) throw new Error('no settings ' + x); else playerName(x, c); }
  const out = 'parts=' + JSON.stringify(l); console.log(out); if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, out + '\nnet=' + c.net + '\nfrom=' + c.netFrom + '\ngs=' + c.parts.some(p => p.a === 'gs' || p.b === 'gs') + '\n');
}
function playerName(x, c) { // own@NAME -> own@NAME:FILE, the network its settings name
  if (!x || !x.startsWith('own')) return x; const n = ((c.players || {})[x.slice(4)] || {}).net; if (n && !(c.nets || {})[n]) throw new Error('no network ' + n);
  return `${x}:${path.resolve(n ? `nets/${n}/net.bin` : 'net/net.bin')}`;
}
function fetch() {
  for (const [n, x] of Object.entries(JSON.parse(fs.readFileSync(CFG, 'utf8')).nets || {})) {
    require('child_process').execFileSync('gh', ['run', 'download', String(x.run), '-R', process.env.GITHUB_REPOSITORY, '-n', x.artifact, '-D', 'nets/' + n], { stdio: 'inherit' });
    const s = require('crypto').createHash('sha256').update(fs.readFileSync(`nets/${n}/net.bin`)).digest('hex'); if (s !== x.sha256) throw new Error(`network ${n} is another one: ${s}`); console.log('network', n, s);
  }
}
async function part() {
  const p = JSON.parse(process.env.PART), c = JSON.parse(fs.readFileSync(CFG, 'utf8')), net = path.resolve('net/net.bin'), name = x => playerName(x, c); fs.mkdirSync('out', { recursive: true });
  fs.writeFileSync('players.json', JSON.stringify(JSON.parse(fs.readFileSync(CFG, 'utf8')).players || {})); process.env.OWN_PLAYERS = path.resolve('players.json');
  if (p.kind === 'leak' && p.player) { const settings = c.players[p.player.slice(4)], file = name(p.player).slice(p.player.length + 1); return require('./leak.js').main({ ...p, settings, net: file, procs: CORES, out: `out/${p.id}.jsonl` }); } // C1
  if (p.kind === 'leak') return require('./leak.js').main({ ...p, net, procs: CORES, out: `out/${p.id}.jsonl` });
  if (p.kind === 'games') return require('./games.js').main({ ...p, id: p.of, a: name(p.a), b: name(p.b), ports: 'ours', procs: CORES, sealed: c.sealed, json: `out/part-${p.id}.json` });
  if (p.kind === 'peek') return require('./peek.js').main({ ...p, id: p.of, name: name(p.a), procs: CORES, json: `out/part-${p.id}.json` });
  if (p.kind === 'leader') return require('./leader.js').main({ ...p, id: p.of, a: name(p.a), b: name(p.b), procs: CORES, json: `out/part-${p.id}.json` });
  if (p.kind === 'yard') return require('./yard.js').main({ ...p, id: p.of, player: name(p.player), procs: CORES, json: `out/part-${p.id}.json` });
  if (p.kind === 'same') return require('./same-engine.js').main({ ...p, players: p.players.map(name), procs: CORES, json: `out/part-${p.id}.json` }); // an older engine plays the same games
  throw new Error('kind ' + p.kind);
}
function merge(dirs) { // the parts of one run, or of several runs of the same map or test
  const L = require('./leak.js'), G = require('./games.js'), by = {}, leaks = []; for (const dir of dirs) for (const d of fs.readdirSync(dir)) for (const f of fs.readdirSync(path.join(dir, d))) { const q = path.join(dir, d, f); if (f.endsWith('.jsonl')) leaks.push(q); else { const x = JSON.parse(fs.readFileSync(q, 'utf8')); (by[x.id] = by[x.id] || []).push(x); } }
  const C1 = leaks.length && fs.existsSync(CFG) && JSON.parse(fs.readFileSync(CFG, 'utf8')).parts.some(p => p.kind === 'leak' && p.player); if (C1) say(require('./c1.js').count(leaks)); // read by tools/own/c1.js, once, when both halves are there
  else if (leaks.length) say(L.report(L.read(leaks), fs.existsSync(CFG) ? JSON.parse(fs.readFileSync(CFG, 'utf8')).practice : null));
  const short = x => x.replace(/:.*/, '');
  for (const id of Object.keys(by)) if (by[id][0].kind === 'peek') { by[id].forEach(x => say(require('./peek.js').text(x))); delete by[id]; }
  for (const id of Object.keys(by)) if (by[id][0].kind === 'same') { by[id].forEach(x => say(`**${id}**: ${x.games} of ${x.wanted} games, ${x.moves} moves; the same move for move: ${x.sameMoves}, the same final table: ${x.sameTable}`)); delete by[id]; }
  for (const id of Object.keys(by)) if (by[id][0].kind === 'yard') { const r = by[id].flatMap(x => x.rows); say(`**${id}: ${r.length} games of ${by[id][0].level}**, seat wins ${(100 * r.reduce((a, y) => a + y[1], 0) / Math.max(1, r.length)).toFixed(1)}%, read by tools/own/yard.js`); delete by[id]; }
  for (const id of Object.keys(by)) if (by[id][0].kind === 'leader') { say(require('./leader.js').text(by[id])); delete by[id]; }
  if (fs.existsSync(CFG) && JSON.parse(fs.readFileSync(CFG, 'utf8')).sealed) return say(require('./master.js').count(Object.values(by).flat())); // read by master.js, once, when all games are there
  for (const id of Object.keys(by).sort()) { const l = by[id], rows = l.flatMap(y => y.rows), x = l[0]; if (new Set(rows.map(y => y[0])).size !== rows.length) throw new Error('games twice'); const r = G.sum(rows, G.seatsOf(x)); say(`**${id}: one ${short(x.a)} against ${G.seatsOf(x) === 3 ? 'two' : 'three'} ${short(x.b)}, seed ${x.seed}: ${r.winRate}% (${r.low} to ${r.high}; by board ${(r.winRate - r.marginByBoard).toFixed(2)} to ${(r.winRate + r.marginByBoard).toFixed(2)}), ${r.games} games**\n\n\`${JSON.stringify(r)}\`\n`); }
  const all = Object.values(by); for (const l of all) if (l[0].a.startsWith('own@') && !l[0].a.startsWith('own@plain')) { const p = all.find(y => y[0].a.startsWith('own@plain') && y[0].b === l[0].b && y[0].seed === l[0].seed && y !== l); if (p) { const r = G.paired(l.flatMap(y => y.rows), p.flatMap(y => y.rows), G.seatsOf(l[0])); say(`**${short(l[0].a)} minus ${short(p[0].a)} against ${G.seatsOf(l[0]) === 3 ? 'two' : 'three'} ${short(l[0].b)}, same boards and seats, seed ${l[0].seed}: ${r.difference} win points (${r.low} to ${r.high}), ${r.games} games**\n`); } }
}
module.exports = { split, playerName };
if (require.main !== module) { /* a test */ } else if (process.argv[2] === '--plan') plan(); else if (process.argv[2] === '--fetch') fetch(); else if (process.argv[2] === '--merge') merge(process.argv.slice(3)); else part().catch(e => { console.error(e); process.exit(1); });
