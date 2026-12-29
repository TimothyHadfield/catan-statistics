// Jobs of the gs-tune workflows (docs/gs-tune-plan.md). .github/gs-tune-run.json = { "<stage>": [ jobs ] }; a job is one of
//   { "name", "kind": "test" } | { "name", "kind": "duel", "args": "--a nets/x --b original ..." }
//   { "name", "kind": "train", "jobs": 4, "minutes": 60, "round": 15, "args": "--warm 20 ...", "resume": "<earlier train of this run>*<its jobs>" }   one job each, averaged as a team
//   { "name", "kind": "match", "table", "games", "seed", "parts" }   through tools/match; gs:online@x = nets/x
//   "get": { "x": "<train of this run>*<its jobs>" }   its weights -> nets/x (the jobs of a team end with the same ones: the first that finished)
//   node run.js --plan <stage> | --play | --wait <round|end> | --mean <round>      in the jobs that run Good Settler, without a token
//   node run.js --nets | --gate <name>                                             with the read-only token, none of its code runs there
'use strict';
const fs = require('fs'), path = require('path'), { spawnSync, spawn, execFileSync } = require('child_process');
const cmd = process.argv[2], what = process.argv[3], TUNE = 'tools/gs-tune/tune.py', MOST = 6;
const sleep = s => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, s * 1000);
const go = (c, a, env) => { const r = spawnSync(c, a, { stdio: 'inherit', env: Object.assign({}, process.env, env || {}) }); if (r.status !== 0) process.exit(r.status || 1); };
const netsOf = s => { const [n, k] = s.split('*'); return Array.from({ length: +k || 1 }, (_, i) => `net-${n}-${i}`); };

// ---- artifacts, with the token
const gh = (p, raw) => { for (let i = 0; ; i++) try { const b = execFileSync('gh', ['api', `repos/${process.env.GITHUB_REPOSITORY}/actions/${p}`], { maxBuffer: 1 << 30, stdio: ['ignore', 'pipe', 'inherit'] }); return raw ? b : JSON.parse(b); } catch (e) { if (i > 4) throw e; sleep(15); } };
const find = (run, name) => gh(`runs/${run}/artifacts?name=${name}`).artifacts[0];
function fetch(run, name, dir) { const a = find(run, name); if (!a) return false; fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync('a.zip', gh(`artifacts/${a.id}/zip`, true)); execFileSync('unzip', ['-qo', 'a.zip', '-d', dir]); fs.rmSync('a.zip'); return true; }

if (cmd === '--plan') {
  const c = JSON.parse(fs.readFileSync('.github/gs-tune-run.json', 'utf8')), out = []; if (!c[what]) throw new Error('no stage ' + what);
  for (const j of c[what]) {
    if (!/^[a-z0-9-]+$/.test(j.name)) throw new Error('bad name ' + j.name);
    const rounds = j.kind === 'train' && j.jobs > 1 ? Math.round(j.minutes / j.round) : 0; if (rounds > 20) throw new Error('at most 20 rounds');
    const get = {}; for (const n in j.get || {}) get[n] = netsOf(j.get[n]);
    if (j.kind === 'train') for (let k = 0; k < j.jobs; k++) { const g = Object.assign({}, get); if (j.resume) { const l = netsOf(j.resume), own = l[k % l.length]; g.resume = [own].concat(l.filter(x => x !== own)); } out.push({ id: `${j.name}-${k}`, rounds, k, get: g, j }); }
    else if (j.kind === 'match') { if (j.games % 4) throw new Error('whole rotations'); const p = j.parts || 1, per = Math.ceil(j.games / 4 / p) * 4; for (let i = 0; i < p; i++) out.push({ id: `${j.name}-${i}`, rounds, get, from: i * per, to: Math.min(j.games, (i + 1) * per), j }); }
    else out.push({ id: j.name, rounds, get, j });
  }
  if (out.length > MOST) throw new Error(`more than ${MOST} jobs`);
  fs.appendFileSync(process.env.GITHUB_OUTPUT, 'matrix=' + JSON.stringify(out) + '\n'); console.log(out.length + ' jobs');
  process.exit(0);
}

if (cmd === '--gate') { gate(what); process.exit(0); }
const part = JSON.parse(process.env.PART), { j } = part, args = (j.args || '').split(' ').filter(Boolean).map(a => (a === 'original' ? process.env.GOODSETTLER_MODEL : a));
if (cmd === '--nets') {
  for (const n in part.get || {}) { const from = part.get[n].find(a => fetch(process.env.GITHUB_RUN_ID, a, path.join('nets', n))); if (!from) throw new Error('no weights for ' + n); console.log(n, '=', from, fs.readdirSync(path.join('nets', n)).join(' ')); }
  process.exit(0);
}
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
    if (process.env.LR) a.push('--lr', process.env.LR, '--vlr', process.env.LR);
    if (j.resume) a.push('--resume', 'nets/resume');
    const log = fs.openSync('out/train.log', 'a'), ch = spawn('python3', a, { detached: true, stdio: ['ignore', log, log] });
    fs.writeFileSync('out/pid', String(ch.pid)); ch.unref(); console.log(a.join(' ')); sleep(20); tail(); if (!alive()) process.exit(1);
  }
} else if (cmd === '--wait') { // for the copy of round k, or for the end
  const f = what === 'end' ? 'out/done' : `out/send-${what}.safetensors`;
  while (!fs.existsSync(f)) { if (!alive()) { tail(); console.log('the training stopped'); process.exit(1); } sleep(5); }
  tail(); fs.mkdirSync('send', { recursive: true });
  if (what !== 'end') fs.copyFileSync(f, path.join('send', 'w.safetensors'));
} else if (cmd === '--mean') {
  const dir = `got-${what}`, files = fs.readdirSync(dir).map(d => path.join(dir, d, 'w.safetensors')).filter(f => fs.existsSync(f)).sort();
  if (!files.length) throw new Error('nothing to average');
  go('python3', [TUNE, 'mean', `out/avg-${what}.safetensors`].concat(files));
  for (const f of files) fs.rmSync(f);
}

// ---- the written conditions between the stages of .github/workflows/gs-tune-chain.yml (docs/gs-tune-plan.md, "Order"); exit 1 stops the chain
function gate(name) {
  const say = t => { console.log(t); fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, t + '\n\n'); }, run = process.env.GITHUB_RUN_ID, stop = t => { say('**Stopped:** ' + t); process.exit(1); };
  const count = team => netsOf(team).filter(a => find(run, a)).length;
  if (name === 'smoke') { // the second smoke run: wait for it, then the speed bar and the rate rule
    const id = process.env.SMOKE_RUN; let r;
    for (let i = 0; ; i++) { r = gh(`runs/${id}`); if (r.status === 'completed') break; if (i > 300) stop('the smoke run never ended'); sleep(60); }
    const jobs = gh(`runs/${id}/jobs`).jobs.filter(x => /^smoke2-/.test(x.name)); // its checks job had a fault of its own; the checks run again in this chain
    if (jobs.length !== 2 || jobs.some(x => x.conclusion !== 'success')) stop('the smoke run ' + id + ' failed');
    const kl = [], speed = [];
    for (const k of [0, 1]) {
      if (!fetch(id, `out-smoke2-${k}`, `s${k}`)) stop('no log of job ' + k);
      const rows = fs.readFileSync(`s${k}/log.jsonl`, 'utf8').trim().split('\n').map(x => JSON.parse(x)), learn = rows.filter(x => x.learned), fit = rows.find(x => x.passes !== undefined);
      if (!learn.length || !fit) stop('job ' + k + ' never learned'); for (const x of learn) kl.push(x.kl);
      speed.push(learn.reduce((a, x) => a + x.learned, 0) / learn.reduce((a, x) => a + x.play_s + x.learn_s, 0)); say(`job ${k}: win estimate on held-out games explains ${fit.held_before} -> ${fit.held_after}, ${speed[k].toFixed(0)} choices learned a second`);
    }
    if (Math.min(...speed) < 20) stop('under 20 choices a second');
    const m = kl.reduce((a, x) => a + x, 0) / kl.length, lr = m < 0.00025 ? 3e-5 : m < 0.0005 ? 2e-5 : m > 0.01 ? 5e-6 : 1e-5;
    say(`policy moves ${m.toFixed(5)} (KL) a round: rate ${lr}`); fs.appendFileSync(process.env.GITHUB_OUTPUT, `lr=${lr}\n`);
  } else if (name === 'compare') { const a = count('avg4*4'), b = count('one*1'); say(`finished: ${a} of 4 averaged jobs, ${b} of 1 single`); if (a < 3 || !b) stop('not enough of them'); }
  else if (name === 'judge') {
    let w = 0, n = 0; const line = r => `${(100 * r.a_wins).toFixed(1)}% (${(100 * r.lo).toFixed(1)} to ${(100 * r.hi).toFixed(1)}), ${r.games} games`;
    for (const k of [1, 2, 3, 4]) { if (!fetch(run, `out-four-one-${k}`, `d${k}`)) stop('duel ' + k + ' is missing'); const r = JSON.parse(fs.readFileSync(`d${k}/four-one-${k}.json`, 'utf8')); w += Math.round(r.a_wins * r.games); n += r.games; }
    for (const x of ['four-original', 'one-original']) say(`${x}: ` + (fetch(run, 'out-' + x, x) ? line(JSON.parse(fs.readFileSync(`${x}/${x}.json`, 'utf8'))) : 'missing'));
    const p = w / n, e = 1.96 * Math.sqrt(p * (1 - p) / n); say(`4 averaged against 1, two seats each, even = 50%: ${line({ a_wins: p, lo: p - e, hi: p + e, games: n })}: ${p - e > 0.5 ? 'shown' : p >= 0.5 ? 'not shown, the one try goes on all the same' : 'averaging is not better'}`);
    if (p < 0.5) stop('4 averaged jobs under 50% against 1');
  } else if (name === 'try1' || name === 'try2') { const a = count(name + '*6'); say(`${name}: ${a} of 6 jobs finished`); if (a < 4) stop('fewer than 4'); }
  else if (name === 'test') {
    for (let k = 0; k < 6; k++) if (!fetch(run, `out-test-${k}`, `t/${k}`)) stop('part ' + k + ' is missing');
    go('node', ['tools/match/match.js', '--merge', 't', '--json', 'match-report.json', '--md', process.env.GITHUB_STEP_SUMMARY]);
    const r = JSON.parse(fs.readFileSync('match-report.json', 'utf8'))[0].report, [lo, hi] = r.interval95.split(' to ').map(parseFloat);
    say(`1 tuned against 3 originals: ${r.winRate} (${r.interval95}), ${r.games} games, ${r.errors} errors: ${r.errors > 0.01 * (r.games + r.errors) ? 'void, too many errors' : lo > 25 ? 'tuned Good Settler becomes the teacher' : hi < 26 ? 'step 3 is redesigned' : 'in between: Good Settler stays the teacher, audit'}`);
  } else throw new Error('no gate ' + name);
}
