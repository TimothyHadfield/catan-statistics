// Jobs of .github/workflows/gs-tune.yml (docs/gs-tune-plan.md), listed in .github/gs-tune-run.json:
//   { "get": { "<name>": { "run": <run id>, "artifact": "<artifact>" } }, "jobs": [ ... ] }      tuned weights of an earlier run -> nets/<name>
//   { "name", "kind": "test" } | { "name", "kind": "duel", "args": "--a nets/x --b original ..." }
//   { "name", "kind": "train", "jobs": 4, "minutes": 60, "round": 15, "args": "--temp 1 ...", "resume": "<name>" }   one job each, averaged as a team;
//        resume: nets/<name><job number>  (get then lists them by hand, one per job)
//   { "name", "kind": "match", "table", "games", "seed", "parts" }   through tools/match; gs:online@x = nets/x
//   node run.js --plan | --play | --wait <round> | --mean <round>
'use strict';
const fs = require('fs'), path = require('path'), { spawnSync, spawn } = require('child_process');
const cfg = () => JSON.parse(fs.readFileSync('.github/gs-tune-run.json', 'utf8')), cmd = process.argv[2], TUNE = 'tools/gs-tune/tune.py';
const sleep = s => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, s * 1000);
const go = (c, a, env) => { const r = spawnSync(c, a, { stdio: 'inherit', env: Object.assign({}, process.env, env || {}) }); if (r.status !== 0) process.exit(r.status || 1); };

if (cmd === '--plan') {
  const c = cfg(), out = [];
  for (const j of c.jobs) {
    if (!/^[a-z0-9-]+$/.test(j.name)) throw new Error('bad name ' + j.name);
    const rounds = j.kind === 'train' && j.jobs > 1 ? Math.round(j.minutes / j.round) : 0; if (rounds > 20) throw new Error('at most 20 rounds');
    if (j.kind === 'train') for (let k = 0; k < j.jobs; k++) out.push({ id: `${j.name}-${k}`, rounds, k, j });
    else if (j.kind === 'match') { if (j.games % 4) throw new Error('whole rotations'); const p = j.parts || 1, per = Math.ceil(j.games / 4 / p) * 4; for (let i = 0; i < p; i++) out.push({ id: `${j.name}-${i}`, rounds, from: i * per, to: Math.min(j.games, (i + 1) * per), j }); }
    else out.push({ id: j.name, rounds, j });
  }
  if (out.length > 8) throw new Error('more than 8 jobs');
  fs.appendFileSync(process.env.GITHUB_OUTPUT, 'matrix=' + JSON.stringify(out) + '\n'); console.log(out.length + ' jobs');
  process.exit(0);
}
const part = JSON.parse(process.env.PART), { j } = part, args = (j.args || '').split(' ').filter(Boolean).map(a => (a === 'original' ? process.env.GOODSETTLER_MODEL : a));
fs.mkdirSync('out', { recursive: true });
const alive = () => { try { process.kill(+fs.readFileSync('out/pid', 'utf8'), 0); return true; } catch (e) { return false; } };
const tail = () => { const t = fs.existsSync('out/train.log') ? fs.readFileSync('out/train.log', 'utf8') : ''; console.log(t.slice(-3000)); };

if (cmd === '--play') {
  if (j.kind === 'test') {
    const { OURS } = require('../match/our-ports.js');
    go('python3', ['-m', 'pytest', '-q', '-s', 'tools/gs-tune/test_tune.py'], { OUR_PORTS: JSON.stringify(OURS) });
  } else if (j.kind === 'duel') go('python3', [TUNE, 'duel', '--json', `out/${part.id}.json`].concat(args));
  else if (j.kind === 'match') {
    const env = { GOODSETTLER_MODEL_orig: process.env.GOODSETTLER_MODEL }; if (fs.existsSync('nets')) for (const n of fs.readdirSync('nets')) env['GOODSETTLER_MODEL_' + n] = path.resolve('nets', n);
    go('node', ['tools/match/match.js', '--name', j.name, '--table', j.table, '--games', String(j.games), '--seed', String(j.seed), '--range', String(part.from), String(part.to), '--procs', '4', '--ports', 'built', '--json', `out/part-${part.id}.json`], Object.assign({ OMP_NUM_THREADS: '1' }, env));
  } else if (j.kind === 'train') { // runs on by itself; the later steps of the job look after its rounds
    const a = [TUNE, 'train', '--out', 'out', '--minutes', String(j.minutes), '--round', String(j.round || 15), '--job', String(part.k), '--jobs', String(j.jobs)].concat(args);
    if (j.resume) a.push('--resume', `nets/${j.resume}${part.k}`);
    const log = fs.openSync('out/train.log', 'a'), ch = spawn('python3', a, { detached: true, stdio: ['ignore', log, log] });
    fs.writeFileSync('out/pid', String(ch.pid)); ch.unref(); sleep(20); tail(); if (!alive()) process.exit(1);
  }
} else if (cmd === '--wait') { // for the copy of round k, or for the end (round "end")
  const f = process.argv[3] === 'end' ? 'out/done' : `out/send-${process.argv[3]}.safetensors`;
  while (!fs.existsSync(f)) { if (!alive()) { tail(); console.log('the training stopped'); process.exit(1); } sleep(5); }
  tail(); fs.mkdirSync('send', { recursive: true });
  if (process.argv[3] !== 'end') fs.copyFileSync(f, path.join('send', 'w.safetensors'));
} else if (cmd === '--mean') {
  const k = process.argv[3], dir = `got-${k}`, files = fs.readdirSync(dir).map(d => path.join(dir, d, 'w.safetensors')).filter(f => fs.existsSync(f)).sort();
  if (!files.length) throw new Error('nothing to average');
  go('python3', [TUNE, 'mean', `out/avg-${k}.safetensors`].concat(files));
  for (const f of files) fs.rmSync(f);
}
