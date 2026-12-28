// The jobs of .github/workflows/gs-web.yml.  --plan: .github/gs-web-run.json -> the job matrix;  --merge dir: the summary;
// else: do the part in $PART.  gs-web-run.json = { "parts": [
//   { kind: "shadow", name, table, boards, from?, seed?, only? }                      parity (shadow.js)
//   { kind: "speed", name, passes: [{ label, quota (percent of one core, 0 = none), simd: "on"|"off", games, file?, search? }] }
//   { kind: "value", name, games, seed, from?, judge? }                                 what the value output predicts (value.js)
//   { kind: "games", name, table, games, seed, parts, ports? } ] }                    games (tools/match/match.js)
'use strict';
const fs = require('fs'), path = require('path'), { spawnSync, spawn } = require('child_process');
const log = s => { console.log(s); if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, s + '\n'); };
if (process.argv[2] === '--plan') {
  const out = [];
  for (const r of JSON.parse(fs.readFileSync('.github/gs-web-run.json', 'utf8')).parts) {
    if (!/^[a-z0-9-]+$/.test(r.name) || !['shadow', 'speed', 'value', 'games'].includes(r.kind)) throw new Error('bad part ' + r.name);
    if (r.kind !== 'games') { out.push(Object.assign({ id: r.name }, r)); continue; }
    const per = Math.ceil(r.games / 4 / (r.parts || 1)) * 4; for (let a = 0, i = 0; a < r.games; a += per, i++) out.push(Object.assign({ id: r.name + '-' + i }, r, { range: [a, Math.min(r.games, a + per)] }));
  }
  fs.appendFileSync(process.env.GITHUB_OUTPUT, 'matrix=' + JSON.stringify(out) + '\n'); console.log(out.length + ' parts');
} else if (process.argv[2] === '--merge') {
  const dir = process.argv[3], files = fs.readdirSync(dir, { recursive: true }).map(String), has = r => files.some(f => r.test(path.basename(f))), run = a => spawnSync('node', a, { stdio: 'inherit' }).status;
  let bad = 0; if (has(/^shadow-/)) bad += run(['tools/gs-web/shadow.js', '--merge', dir, '--md', process.env.GITHUB_STEP_SUMMARY]); if (has(/^part-/)) bad += run(['tools/match/match.js', '--merge', dir, '--md', process.env.GITHUB_STEP_SUMMARY]);
  for (const f of files.filter(x => /^value-/.test(path.basename(x)))) bad += run(['tools/gs-web/value.js', '--read', path.join(dir, f), '--md', process.env.GITHUB_STEP_SUMMARY]);
  for (const f of files.filter(x => /^speed-/.test(path.basename(x)))) { const x = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); log('```json\n' + JSON.stringify(x, (k, v) => (typeof v === 'number' ? +v.toFixed(1) : v)) + '\n```'); }
  process.exit(bad ? 1 : 0);
} else {
  const p = JSON.parse(process.env.PART); fs.mkdirSync('out', { recursive: true });
  const run = (c, a) => { const x = spawnSync(c, a, { stdio: 'inherit' }); if (x.status) process.exitCode = 1; };
  if (p.kind === 'shadow') run('node', ['tools/gs-web/shadow.js', '--table', p.table, '--boards', String(p.boards), '--from', String(p.from || 0), '--seed', String(p.seed || 1209), '--procs', '4', '--json', `out/shadow-${p.id}.json`].concat(p.only ? ['--only', p.only] : []));
  else if (p.kind === 'value') run('node', ['tools/gs-web/value.js', '--games', String(p.games), '--seed', String(p.seed), '--from', String(p.from || 0), '--procs', '4', '--json', `out/value-${p.id}.json`].concat(p.judge ? ['--judge', p.judge] : []));
  else if (p.kind === 'games') run('node', ['tools/match/match.js', '--name', p.name, '--table', p.table, '--games', String(p.games), '--seed', String(p.seed), '--range', ...p.range.map(String), '--procs', '4', '--json', `out/part-${p.id}.json`].concat(p.ports ? ['--ports', p.ports] : []));
  else {
    const srv = spawn('node', ['tools/gs-web/speed.mjs', 'serve', '8123', process.env.GSWEB_DIR], { stdio: 'inherit' }), me = [process.getuid(), process.getgid()];
    spawnSync('sleep', ['2']);
    for (const q of p.passes) {
      const cmd = [process.execPath, 'tools/gs-web/speed.mjs', 'time', 'http://127.0.0.1:8123', q.file || 'gs-int8.bin', String(q.games), q.simd || 'on', q.label, `out/speed-${q.label}.json`, `out/${q.label}.png`];
      process.env.SEARCH = q.search || '';
      if (!q.quota) run(cmd[0], cmd.slice(1));
      else run('sudo', ['systemd-run', '--quiet', '--scope', `--uid=${me[0]}`, `--gid=${me[1]}`, '-p', `CPUQuota=${q.quota}%`, '-p', 'CPUQuotaPeriodSec=10ms', 'env', `HOME=${process.env.HOME}`, `PATH=${process.env.PATH}`, `PLAYWRIGHT=${process.env.PLAYWRIGHT}`, `SEARCH=${process.env.SEARCH}`, ...cmd]);
    }
    srv.kill();
  }
}
