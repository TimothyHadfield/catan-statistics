// One matrix job of .github/workflows/match.yml.  --plan: .github/match-run.json -> the job matrix;  else: play the part in $PART.
// match-run.json = { "runs": [{ name, table, games, seed, parts, ports?, trades?, deck?, break? } | { name, native: "selfplay args" } | { name, pytest: true }] }
// "code": { dir: commit } puts js/ of another commit of this repo in ./dir first; "nets": ["v4.0"] makes that version's weights loadable as knob wv40.
// "turn": 0-11 lays their board on ours another way (map.js; the whole job), "points": 8 to 13, a table of three = an empty fourth seat.
// Small runs with the same "job" are played one after another in one job (they must want the same engine and harbours).
// A run with "engine": "ctn" is played against Catanatron instead (ctnplay = arguments for its own tool, pytest "ctn" or "ctnfair").
'use strict';
const fs = require('fs'), path = require('path');
const { spawnSync } = require('child_process');
if (process.argv[2] === '--plan') {
  const c = JSON.parse(fs.readFileSync('.github/match-run.json', 'utf8')), out = [], all = [];
  for (const r of c.runs) {
    if (!/^[a-z0-9-]+$/.test(r.name)) throw new Error('bad name ' + r.name);
    if (r.native || r.pytest || r.ctnplay) { all.push({ id: r.name, run: r }); continue; }
    const n = r.table.split(',').reduce((s, x) => s + +(/\*(\d+)$/.exec(x) || [0, 1])[1], 0), games = Math.ceil(r.games / n) * n, per = Math.ceil(games / n / (r.parts || 1)) * n; // n: players
    for (let a = 0, i = 0; a < games; a += per, i++) all.push({ id: r.name + '-' + i, run: Object.assign({}, r, { games }), from: a, to: Math.min(games, a + per) });
  }
  for (const p of all) { const j = p.run.job, x = j && out.find(q => q.id === j); if (!j) out.push(p); else if (x) x.list.push(p); else out.push({ id: j, run: { engine: p.run.engine, ports: p.run.ports, turn: p.run.turn }, list: [p] }); }
  fs.appendFileSync(process.env.GITHUB_OUTPUT, 'matrix=' + JSON.stringify(out) + '\n'); console.log(out.length + ' parts');
} else {
  const part = JSON.parse(process.env.PART); let worst = 0; for (const p of part.list || [part]) worst = Math.max(worst, one(p));
  process.exit(worst);
}
function one(p) {
  const r = p.run; fs.mkdirSync('out', { recursive: true });
  const go = (cmd, args, log) => { const x = spawnSync(cmd, args, { stdio: ['ignore', 'pipe', 'inherit'], encoding: 'utf8', maxBuffer: 1 << 28 }); const t = x.stdout || ''; if (log) fs.writeFileSync(path.join('out', log), t); console.log(t.slice(-4000)); return x.status; };
  let code;
  for (const dir in r.code || {}) { // the repo is public: no token needed
    if (!/^x-[a-z0-9]+$/.test(dir) || !/^[0-9a-f]{40}$/.test(r.code[dir])) throw new Error('bad code entry');
    for (const [c, a] of [['git', ['fetch', '-q', '--depth', '1', 'https://github.com/' + process.env.GITHUB_REPOSITORY, r.code[dir]]], ['git', ['archive', '-o', dir + '.tar', r.code[dir], 'js']], ['mkdir', ['-p', dir]], ['tar', ['-xf', dir + '.tar', '-C', dir]]]) if (spawnSync(c, a, { stdio: 'inherit' }).status !== 0) throw new Error(c + ' ' + a.join(' '));
  }
  for (const v of r.nets || []) { fs.mkdirSync('nets', { recursive: true }); fs.copyFileSync(`js/nets/expert-net-w-${v}.js`, `nets/${v.replace('.', '')}-w.js`); }
  if (r.pytest === 'ctnfair') code = go('python3', ['-m', 'pytest', '-q', '-s', 'tools/match/test_ctn_fair.py'], p.id + '.log');
  else if (r.pytest === 'ctn') code = go('python3', ['-m', 'pytest', '-q', process.env.CTN_SRC + '/tests', '-c', process.env.CTN_SRC + '/pytest.ini'].concat(['test_gym.py', 'test_machine_learning.py', 'test_web_view.py', 'machine_learning', 'web', 'integration_tests/test_play.py', 'integration_tests/test_server.py'].map(f => '--ignore=' + process.env.CTN_SRC + '/tests/' + f)), p.id + '.log');
  else if (r.ctnplay) code = go('catanatron-play', r.ctnplay.split(' '), p.id + '.log');
  else if (r.pytest === 'swap') code = go('python3', ['-m', 'pytest', '-q', '-s', 'tools/match/test_swap.py'], p.id + '.log');
  else if (r.pytest === 'fair') code = go('python3', ['-m', 'pytest', '-q', '-s', 'tools/match/test_fair.py'], p.id + '.log');
  else if (r.pytest) code = go('python3', ['-m', 'pytest', '-q', process.env.GS_SRC + '/tests', '-c', process.env.GS_SRC + '/pyproject.toml'], p.id + '.log');
  else if (r.native) code = go('good-settler-selfplay', r.native.split(' ').concat(['--threads', '1']), p.id + '.log');
  else {
    const args = ['tools/match/match.js', '--name', r.name, '--table', r.table, '--games', String(r.games), '--seed', String(r.seed || 1), '--range', String(p.from), String(p.to), '--procs', String(r.procs || 4), '--json', `out/part-${p.id}.json`];
    if (r.ports) args.push('--ports', r.ports); if (r.trades) args.push('--trades', r.trades); if (r.deck) args.push('--deck', r.deck); if (r.break) args.push('--break', r.break); if (r.engine) args.push('--engine', r.engine); if (r.target) args.push('--target', String(r.target)); if (r.points) args.push('--points', String(r.points));
    code = go('node', args);
  }
  return code === null ? 1 : code;
}
