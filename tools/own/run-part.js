// Glue for .github/workflows/own.yml. .github/own-run.json = { name, work: [parts], train: {...}, dataFrom: [run ids], netFrom: run id,
// work2: [parts], again: {...} (the correction round, after train), check: [parts] }; a part = { id, kind: data|games|skill|ask|speed, jobs, ... }, split over its jobs here.
//   node tools/own/run-part.js --plan            writes work, check and train jobs as outputs for the workflow
//   node tools/own/run-part.js                   does the part in $PART
//   node tools/own/run-part.js --merge parts     adds up and writes the summary
'use strict';
const fs = require('fs'), path = require('path'), { spawn, execFileSync } = require('child_process');
const CORES = require('os').cpus().length;

function split(list) {
  return (list || []).flatMap(p => { const J = p.jobs || 1; return Array.from({ length: J }, (_, j) => { const id = J > 1 ? `${p.id}-${j}` : p.id, q = { ...p, id, of: p.id, job: j, jobs: J }; if (p.games && p.kind !== 'data') { const per = Math.ceil(p.games / 4 / J) * 4; q.range = [Math.min(p.games, j * per), Math.min(p.games, (j + 1) * per)]; } return q; }); });
}
function plan() {
  const c = JSON.parse(fs.readFileSync('.github/own-run.json', 'utf8')), work = split(c.work), work2 = split(c.work2), check = split(c.check); if (Math.max(work.length, work2.length, check.length) > 10) throw new Error('at most 10 jobs at once');
  const jobs = t => String(t ? t.jobs || 1 : 0), out = { work: JSON.stringify(work), work2: JSON.stringify(work2), check: JSON.stringify(check), train: jobs(c.train), again: jobs(c.again) };
  for (const k in out) { console.log(k + '=' + out[k]); if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, k + '=' + out[k] + '\n'); }
}
const say = s => { console.log(s); if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, s + '\n'); };
const newest = () => { const l = fs.existsSync('nets') ? fs.readdirSync('nets').filter(d => fs.existsSync(`nets/${d}/net.bin`)).sort() : []; if (!l.length) throw new Error('no net'); return path.resolve('nets', l[l.length - 1], 'net.bin'); };
const node = (args, out) => new Promise((ok, no) => { const p = spawn(process.execPath, args, { stdio: ['ignore', 'pipe', 'inherit'] }); let s = ''; p.stdout.on('data', d => { s += d; }); p.on('exit', c => (c ? no(new Error(args[0] + ' exit ' + c)) : ok(s))); });

async function part() {
  const p = JSON.parse(process.env.PART), json = `out/part-${p.id}.json`, net = x => (x === 'own' ? 'own:' + newest() : x); fs.mkdirSync('out', { recursive: true });
  if (p.kind === 'games') { await require('./games.js').main({ ...p, id: p.of, a: net(p.a), b: net(p.b), procs: CORES, json }); return; }
  if (p.kind === 'skill') { await require('./skill.js').main({ ...p, id: p.of, who: net(p.who || 'gs'), procs: CORES, json }); return; }
  if (p.kind === 'ask') { await require('./ask.js').main({ ...p, id: p.of, procs: CORES, json }); return; }
  if (p.kind === 'speed') {
    fs.writeFileSync('info.json', await node(['tools/own/data.js', '--info'])); await node(['tools/own/agree.js', '--make', '5000', '--x', 'p.x']);
    execFileSync('python3', ['tools/own/train.py', '--speed', String(p.minutes), '--size', p.size, '--x', 'p.x', '--info', 'info.json', '--out', `out/speed-${p.size}`], { stdio: 'inherit' }); return;
  }
  if (p.kind === 'data') { // one process a core, each its own row of boards; 5000 boards a process, started so that 1 in 25 blocks of 40 is held out on average
    const l = await Promise.all(Array.from({ length: CORES }, (_, k) => { const w = p.job * 4 + k, from = p.from + w * 5000 + (w * 160) % 1000; return node(['tools/own/data.js', '--out', `out/w${w}`, '--from', String(from), '--choices', String(Math.ceil(p.choices / p.jobs / CORES)), '--minutes', String(p.minutes || 320)].concat(p.student ? ['--student', newest()] : [])).then(s => JSON.parse(s.trim().split('\n').pop())); }));
    const s = k => l.reduce((a, x) => a + x[k], 0), raw = fs.readdirSync('out').reduce((a, f) => a + fs.statSync('out/' + f).size, 0); execFileSync('sh', ['-c', 'tar cf - out | gzip -6 > /tmp/try.gz']); const packed = fs.statSync('/tmp/try.gz').size;
    say(`${p.id}: ${s('games')} games, ${s('questions')} questions, ${s('choices')} with a choice, ${s('bad')} broken; ${s('choicesPerSecond').toFixed(0)} choices a second for the job; raw ${(raw / s('questions')).toFixed(0)}, packed ${(packed / s('questions')).toFixed(1)} bytes a question (${(packed / s('choices')).toFixed(1)} a choice), ${(packed / 1e6).toFixed(0)} MB; boards from ${p.from + p.job * 20000}, furthest ${Math.max(...l.map(x => x.next))}`); return;
  }
  throw new Error('kind ' + p.kind);
}

function merge(dir) {
  const by = {}; for (const d of fs.readdirSync(dir)) for (const f of fs.readdirSync(path.join(dir, d))) if (/^part-.*\.json$/.test(f)) { const x = JSON.parse(fs.readFileSync(path.join(dir, d, f), 'utf8')); (by[x.kind + ' ' + x.id] = by[x.kind + ' ' + x.id] || []).push(x); }
  const G = require('./games.js'), S = require('./skill.js'), A = require('./ask.js'), short = x => x.replace(/own:.*/, 'own'); fs.mkdirSync('all', { recursive: true });
  for (const k of Object.keys(by).sort()) {
    const l = by[k], x = l[0];
    if (x.kind === 'games') { const rows = l.flatMap(y => y.rows), r = G.sum(rows); if (new Set(rows.map(y => y[0])).size !== rows.length) throw new Error('games twice'); say(`**${x.id}: one ${short(x.a)} against three ${short(x.b)}, ${x.ports} harbours, seed ${x.seed}: ${r.winRate}% (${r.low} to ${r.high}), ${r.games} games**\n\n\`${JSON.stringify(r)}\`\n`); }
    if (x.kind === 'skill') say(`**${x.id}: ${short(x.who)} against three Hard, the chart's boards**\n\n` + S.table(l.flatMap(y => y.rows), short(x.who)));
    if (x.kind === 'ask') { const r = l.reduce(A.add, A.blank()); say(`**${x.id}: Good Settler at v4.2's positions, seed ${x.seed}**\n\n` + A.table(r, l.reduce((a, y) => a + y.games, 0))); }
  }
}
if (process.argv[2] === '--plan') plan(); else if (process.argv[2] === '--merge') merge(process.argv[3]); else part().catch(e => { console.error(e); process.exit(1); });
