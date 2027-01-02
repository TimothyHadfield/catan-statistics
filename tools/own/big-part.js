// Glue for .github/workflows/big.yml (docs/big-seats-plan.md, step 1). .github/big-run.json = { start: { run, artifact, sha256 }: the 4-player network to
// widen, nets: { C: { run, artifact } }: trained ones, players: {...} as in big-player.js, data: [run ids whose data-* a training fetches], parts: [...] }
//   part = { id, kind: 'data', who: 'v42' | 'hard' | 'own', from, minutes, jobs }          every process has 5000 boards of its own ('hard': 20000), 4 a job
//     or { id, kind: 'train', moves: 'v42' | 'own', total, minutes }                       -> artifact net-<id>
//     or { id, kind: 'games', a: 'big:wide' | 'big:C' | 'big@NAME:C', players: 5 | 6, seed, games, jobs, minutes }      against v4.2 in all other seats
//     or { id, kind: 'peek', a, players, seed, games }
//   node tools/own/big-part.js --plan | --fetch | (nothing: does the part in $PART) | --merge parts
'use strict';
const fs = require('fs'), path = require('path'), { execFileSync, spawn } = require('child_process'), CFG = '.github/big-run.json', CORES = require('os').cpus().length, REPO = process.env.GITHUB_REPOSITORY;
const say = s => { console.log(s); if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, s + '\n'); }, cfg = () => JSON.parse(fs.readFileSync(CFG, 'utf8'));
function split(parts) {
  return parts.flatMap(p => { const J = p.jobs || 1, n = p.players || 1, per = Math.ceil((p.games || 0) / n / J) * n; return Array.from({ length: J }, (_, j) => ({ ...p, id: J > 1 ? `${p.id}-${j}` : p.id, of: p.id, job: j, ...(p.kind === 'games' ? { range: [Math.min(p.games, j * per), Math.min(p.games, (j + 1) * per)] } : {}) })); }).filter(p => !p.range || p.range[1] > p.range[0]);
}
const first = (p, k, cores) => p.from + (p.job * 4 + k) * (p.who === 'hard' ? 20000 : 5000) + ((p.job * cores + k) * 160) % 1000; // the board a process begins with; without the last part every one would begin with 40 held-out boards
function plan() {
  const c = cfg(), l = split(c.parts); if (l.length > 32) throw new Error('at most 32 jobs'); if (new Set(l.map(p => p.id)).size !== l.length) throw new Error('two parts with one name');
  for (const p of c.parts) { if (!(p.minutes > 0 && p.minutes <= 320)) throw new Error(p.id + ': minutes 1 to 320'); if (!(p.cut > p.minutes && p.cut <= 340)) throw new Error(p.id + ': cut = the minutes after which GitHub stops the job'); if (p.kind === 'games' && p.games % p.players) throw new Error(p.id + ': whole boards, please'); const m = p.a && p.a.match(/^big(?:@([\w-]+))?:(\w+)$/); if (p.a && (!m || (m[1] && !c.players[m[1]]) || (m[2] !== 'wide' && !(c.nets || {})[m[2]]))) throw new Error('no such player: ' + p.a); }
  const out = `parts=${JSON.stringify(l)}\nmost=${Math.min(10, c.most || 10)}\n`; console.log(out); if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, out);
}
const sh = (f, a, o) => execFileSync(f, a, { stdio: 'inherit', ...o }), get = (run, name, to) => sh('gh', ['run', 'download', String(run), '-R', REPO, '-n', name, '-D', to]);
const sum = f => require('crypto').createHash('sha256').update(fs.readFileSync(f)).digest('hex');
function fetch() { // nets/wide.pt and .bin are made here, every time the same; trained nets and games come from our own runs
  const c = cfg(), p = process.env.PART ? JSON.parse(process.env.PART) : {}; get(c.start.run, c.start.artifact, 'dl/start'); if (sum('dl/start/net.bin') !== c.start.sha256) throw new Error('another starting network');
  fs.mkdirSync('nets', { recursive: true }); fs.writeFileSync('dl/base.json', execFileSync('node', ['tools/own/data.js', '--info'])); fs.writeFileSync('dl/big6.json', execFileSync('node', ['tools/own/big-net.js', '--info', '6']));
  sh('python3', ['tools/own/big-widen.py', '--net', 'dl/start/net.pt', '--base', 'dl/base.json', '--big', 'dl/big6.json', '--out', 'nets/wide']); sh('node', ['tools/own/big-net.js', '--same', 'dl/start/net.bin', 'nets/wide.bin', '300']);
  for (const [k, n] of Object.entries(c.nets || {})) { get(n.run, n.artifact, 'dl/' + k); fs.copyFileSync(`dl/${k}/net.bin`, `nets/${k}.bin`); console.log('network', k, sum(`nets/${k}.bin`)); }
  if (p.kind === 'train') for (const r of c.data) sh('gh', ['run', 'download', String(r), '-R', REPO, '-p', 'data-*', '-D', 'got/' + r]);
}
const node = (args, env) => new Promise((ok, no) => { const p = spawn(process.execPath, args, { stdio: ['ignore', 'pipe', 'inherit'], env: { ...process.env, ...env } }); let s = ''; p.stdout.on('data', d => { s += d; }); p.on('exit', k => (k ? no(new Error(args[0] + ' exit ' + k)) : ok(JSON.parse(s.trim().split('\n').pop())))); });
async function part() {
  const p = JSON.parse(process.env.PART), c = cfg(); fs.mkdirSync('out', { recursive: true }); fs.writeFileSync('players.json', JSON.stringify(c.players || {})); process.env.OWN_PLAYERS = path.resolve('players.json'); const name = x => x.replace(/:(\w+)$/, (_, k) => ':' + path.resolve(`nets/${k}.bin`));
  if (p.kind === 'data') { // v42: a process plays one size, two of three 6 players; the others mix them by board
    const t0 = Date.now(), l = await Promise.all(Array.from({ length: CORES }, (_, k) => { const w = p.job * CORES + k, from = first(p, k, CORES), six = w % 3 !== 2; return p.who === 'v42' ? node(['tools/own/big-data.js', '--players', six ? '6' : '5', '--from', String(from), '--minutes', String(p.minutes), '--out', `out/w${w}`]) : node(['tools/own/big-games.js', '--who', p.who, ...(p.who === 'own' ? ['--net', 'nets/wide.bin'] : []), '--from', String(from), '--minutes', String(p.minutes), '--out', `out/w${w}`]); }));
    fs.writeFileSync('out/say.json', JSON.stringify({ kind: 'data', id: p.id, of: p.of, who: p.who, minutes: +((Date.now() - t0) / 60000).toFixed(1), l })); return;
  }
  if (p.kind === 'train') {
    fs.mkdirSync('sets'); for (const r of fs.readdirSync('got')) for (const d of fs.readdirSync('got/' + r)) { const who = d.match(/^data-(?:try-)?(v42|hard|own)/)[1]; fs.mkdirSync('sets/' + who, { recursive: true }); fs.renameSync(`got/${r}/${d}`, `sets/${who}/${r}-${d}`); }
    const all = ['hard', 'own', 'v42'].map(w => 'sets/' + w); sh('python3', ['tools/own/big-train.py', '--init', 'nets/wide.pt', '--moves', 'sets/' + p.moves, '--results', 'sets/hard', 'sets/own', '--judge', ...all, '--total', String(p.total), '--minutes', String(p.minutes), '--out', 'out/net', ...(p.least !== undefined ? ['--least', String(p.least)] : [])]); // least: a rehearsal on few rows
    const big = path.resolve('big6.x'); sh('node', ['tools/own/big-net.js', '--make', '6', '200', big]); sh('python3', ['tools/own/model.py', '--answers', 'out/net', '--info', 'dl/big6.json', '--x', big, '--out', 'big6.y']); sh('node', ['tools/own/big-net.js', '--agree', '6', 'out/net.bin', big, 'big6.y']); return;
  }
  if (p.kind === 'games') return require('./games.js').main({ ...p, id: p.of, a: name(p.a), b: 'v42', ports: 'ours', table: { players: p.players }, procs: CORES, step: p.players, sealed: c.sealed, json: `out/part-${p.id}.json` });
  if (p.kind === 'peek') return require('./peek.js').main({ ...p, id: p.of, name: name(p.a), table: { players: p.players }, procs: CORES, json: `out/part-${p.id}.json` });
  throw new Error('kind ' + p.kind);
}
function merge(dir) { // what was made and how long it took; the games' results are read by big-read.js, once, when complete
  const c = cfg(), L = fs.readdirSync(dir).flatMap(d => fs.readdirSync(path.join(dir, d)).filter(f => f.endsWith('.json')).map(f => JSON.parse(fs.readFileSync(path.join(dir, d, f), 'utf8'))));
  const by = {}; for (const x of L.filter(y => y.kind === 'data')) (by[x.of] = by[x.of] || []).push(x);
  for (const [k, l] of Object.entries(by)) { const e = l.flatMap(x => x.l), add = f => e.reduce((a, x) => a + f(x), 0); say(l[0].who === 'v42' ? `**${k}**: ${add(x => x.games)} games, ${add(x => x.choices)} choices, moves led to ${add(x => x.led)}, left out ${add(x => Object.values(x.leftOut).reduce((a, b) => a + b, 0))}` : `**${k}**: ${add(x => x.games)} games, bad ${add(x => x.bad)}; 5 / 6 players: results ${add(x => x[5][1])} / ${add(x => x[6][1])}, moves ${add(x => x[5][2])} / ${add(x => x[6][2])}`); }
  for (const x of L.filter(y => y.kind === 'peek')) say(require('./peek.js').text(x));
  const g = {}; for (const x of L.filter(y => y.kind === 'games')) { const o = g[x.id] = g[x.id] || { games: 0, minutes: 0, seconds: 0, looks: 0 }; o.games += x.rows.length; o.minutes += x.minutes; } for (const [k, o] of Object.entries(g)) say(`**${k}**: ${o.games} games in ${o.minutes.toFixed(0)} job-minutes${c.sealed ? ' (result not shown)' : ''}`);
}
module.exports = { split, from: first };
if (require.main !== module) { /* a test */ } else if (process.argv[2] === '--plan') plan(); else if (process.argv[2] === '--fetch') fetch(); else if (process.argv[2] === '--merge') merge(process.argv[3]); else part().catch(e => { console.error(e); process.exit(1); });
