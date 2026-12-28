// One matrix job of .github/workflows/match.yml.  --plan: .github/match-run.json -> the job matrix;  else: play the part in $PART.
// match-run.json = { "runs": [{ name, table, games, seed, parts, ports?, trades?, deck?, break? } | { name, native: "selfplay args" } | { name, pytest: true }] }
'use strict';
const fs = require('fs'), path = require('path');
const { spawnSync } = require('child_process');
if (process.argv[2] === '--plan') {
  const c = JSON.parse(fs.readFileSync('.github/match-run.json', 'utf8')), out = [];
  for (const r of c.runs) {
    if (!/^[a-z0-9-]+$/.test(r.name)) throw new Error('bad name ' + r.name);
    if (r.native || r.pytest) { out.push({ id: r.name, run: r }); continue; }
    const games = Math.ceil(r.games / 4) * 4, per = Math.ceil(games / 4 / (r.parts || 1)) * 4;
    for (let a = 0, i = 0; a < games; a += per, i++) out.push({ id: r.name + '-' + i, run: Object.assign({}, r, { games }), from: a, to: Math.min(games, a + per) });
  }
  fs.appendFileSync(process.env.GITHUB_OUTPUT, 'matrix=' + JSON.stringify(out) + '\n'); console.log(out.length + ' parts');
} else {
  const p = JSON.parse(process.env.PART), r = p.run; fs.mkdirSync('out', { recursive: true });
  const go = (cmd, args, log) => { const x = spawnSync(cmd, args, { stdio: ['ignore', 'pipe', 'inherit'], encoding: 'utf8', maxBuffer: 1 << 28 }); const t = x.stdout || ''; if (log) fs.writeFileSync(path.join('out', log), t); console.log(t.slice(-4000)); return x.status; };
  let code;
  if (r.pytest === 'fair') code = go('python3', ['-m', 'pytest', '-q', '-s', 'tools/match/test_fair.py'], p.id + '.log');
  else if (r.pytest) code = go('python3', ['-m', 'pytest', '-q', process.env.GS_SRC + '/tests', '-c', process.env.GS_SRC + '/pyproject.toml'], p.id + '.log');
  else if (r.native) code = go('good-settler-selfplay', r.native.split(' ').concat(['--threads', '1']), p.id + '.log');
  else {
    const args = ['tools/match/match.js', '--name', r.name, '--table', r.table, '--games', String(r.games), '--seed', String(r.seed || 1), '--range', String(p.from), String(p.to), '--procs', String(r.procs || 4), '--json', `out/part-${p.id}.json`];
    if (r.ports) args.push('--ports', r.ports); if (r.trades) args.push('--trades', r.trades); if (r.deck) args.push('--deck', r.deck); if (r.break) args.push('--break', r.break);
    code = go('node', args);
  }
  process.exit(code === null ? 1 : code);
}
