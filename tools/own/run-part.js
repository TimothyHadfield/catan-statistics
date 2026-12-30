// Glue for .github/workflows/own.yml. .github/own-run.json = { name, work: [parts], train: {...}, dataFrom: [run ids], netFrom: run id,
// work2: [parts], again: {...} (the correction round, after train), check: [parts] }; a part = { id, kind: data|games|skill|ask|terms|speed|keep, jobs, ... }, split over its jobs here.
//   node tools/own/run-part.js --plan            writes work, check and train jobs as outputs for the workflow
//   node tools/own/run-part.js                   does the part in $PART
//   node tools/own/run-part.js --merge parts     adds up and writes the summary
'use strict';
const fs = require('fs'), path = require('path'), { spawn, execFileSync } = require('child_process');
const CORES = require('os').cpus().length;

function split(list) {
  return (list || []).flatMap(p => { const J = p.jobs || 1; return Array.from({ length: J }, (_, j) => { const id = J > 1 ? `${p.id}-${j}` : p.id, q = { ...p, id, of: p.id, job: j, jobs: J }; if (p.games && p.kind !== 'data') { const P = p.n || 4, per = Math.ceil(p.games / P / J) * P; q.range = [Math.min(p.games, j * per), Math.min(p.games, (j + 1) * per)]; } return q; }); });
}
function plan() {
  const c = JSON.parse(fs.readFileSync('.github/own-run.json', 'utf8')), work = split(c.work), work2 = split(c.work2), check = split(c.check); if (Math.max(work.length, work2.length, check.length) > 10) throw new Error('at most 10 jobs at once');
  const jobs = t => String(t ? t.jobs || 1 : 0), out = { work: JSON.stringify(work), work2: JSON.stringify(work2), check: JSON.stringify(check), train: jobs(c.train), again: jobs(c.again) };
  for (const k in out) { console.log(k + '=' + out[k]); if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, k + '=' + out[k] + '\n'); }
}
const say = s => { console.log(s); if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, s + '\n'); };
const newest = () => { const l = fs.existsSync('nets') ? fs.readdirSync('nets').filter(d => fs.existsSync(`nets/${d}/net.bin`)).sort() : []; if (!l.length) throw new Error('no net'); return path.resolve('nets', l[l.length - 1], 'net.bin'); };
const twin = id => { // a net of a twins run ("twinFrom" in own-run.json), named own@<id>
  const f = path.resolve('nets', 'part-' + id, id + '.bin'), b = fs.readFileSync(f), a = require('../../js/own/own-net.js').load(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)).aids; say(`${id}: ${b.length} bytes, sha256 ${require('crypto').createHash('sha256').update(b).digest('hex').slice(0, 12)}, extra inputs ${a ? JSON.stringify(a.groups || a.on || a.seat.length) : 'none'}`); return f;
};
const node = (args, out) => new Promise((ok, no) => { const p = spawn(process.execPath, args, { stdio: ['ignore', 'pipe', 'inherit'] }); let s = ''; p.stdout.on('data', d => { s += d; }); p.on('exit', c => (c ? no(new Error(args[0] + ' exit ' + c)) : ok(s))); });

async function part() {
  const p = JSON.parse(process.env.PART), json = `out/part-${p.id}.json`, net = x => (['own', 'own-raw', 'own-sure', 'cheat-own'].includes(x) ? x + ':' + newest() : /^own@/.test(x || '') ? 'own:' + twin(x.slice(4)) : x); fs.mkdirSync('out', { recursive: true });
  if (p.kind === 'games') { await require('./games.js').main({ ...p, id: p.of, a: net(p.a), b: net(p.b), procs: CORES, json }); return; }
  if (p.kind === 'wins') { await require('./wins.js').main({ ...p, id: p.of, a: net(p.a), b: net(p.b), procs: CORES, json }); return; }
  if (p.kind === 'replay') { execFileSync('bash', ['tools/own/fetch.sh', 'data'], { stdio: 'inherit' }); await require('./replay.js').main({ ...p, id: p.of, data: 'data', out: 'out', boards: p.boards || 0, procs: CORES, json: `part/part-${p.id}.json` }); return; }
  if (p.kind === 'twin' || p.kind === 'probe') { // a net that goes on from the newest one with other input, or a look inside it
    execFileSync('bash', ['tools/own/fetch.sh', 'data'], { stdio: 'inherit' }); const pt = newest().replace(/bin$/, 'pt'), py = (f, a) => execFileSync('python3', ['tools/own/' + f, ...a], { stdio: 'inherit' });
    if (p.kind === 'probe') { py('probe.py', ['--net', pt, '--data', 'data', '--rows', String(p.rows || 150000)]); return; }
    py('train.py', ['--data', 'data', '--init', pt, '--pairs', '1', '--out', 'out/' + p.id, ...p.args.split(' ')]); fs.writeFileSync(json, JSON.stringify({ kind: 'twin', id: p.of, side: p.side, pair: p.pair, file: p.id + '-pairs.npz' })); return;
  }
  if (p.kind === 'skill') { await require('./skill.js').main({ ...p, id: p.of, who: net(p.who || 'gs'), procs: CORES, json }); return; }
  if (p.kind === 'ask') { await require('./ask.js').main({ ...p, id: p.of, procs: CORES, json }); return; }
  if (p.kind === 'terms') { await require('./terms.js').main({ ...p, id: p.of, procs: CORES, json }); return; }
  if (p.kind === 'keep') { // teacher games of earlier runs, kept longer (they are thrown away after 3 days otherwise)
    execFileSync('bash', ['tools/own/fetch.sh', 'data'], { stdio: 'inherit' }); for (const r of fs.readdirSync('data')) for (const d of fs.readdirSync('data/' + r)) for (const f of fs.readdirSync(`data/${r}/${d}`)) fs.renameSync(`data/${r}/${d}/${f}`, `out/${r}-${d}-${f}`);
    say(`kept: ${fs.readdirSync('out').filter(f => f.endsWith('.json')).length} files`); return;
  }
  if (p.kind === 'speed') {
    fs.writeFileSync('info.json', await node(['tools/own/data.js', '--info'])); await node(['tools/own/agree.js', '--make', '5000', '--x', 'p.x']);
    execFileSync('python3', ['tools/own/train.py', '--speed', String(p.minutes), '--size', p.size, '--x', 'p.x', '--info', 'info.json', '--out', `out/speed-${p.size}`], { stdio: 'inherit' }); return;
  }
  if (p.kind === 'data') { // one process a core, each its own row of boards; 5000 boards a process, started so that 1 in 25 blocks of 40 is held out on average
    const l = await Promise.all(Array.from({ length: CORES }, (_, k) => { const w = p.job * 4 + k, from = p.from + w * 5000 + (w * 160) % 1000; return node(['tools/own/data.js', '--out', `out/w${w}`, '--from', String(from), '--choices', String(Math.ceil(p.choices / p.jobs / CORES)), '--minutes', String(p.minutes || 320)].concat(p.student ? ['--student', newest()] : [], p.tables ? ['--tables', p.tables] : [], p.exam ? ['--exam', '1'] : [])).then(s => JSON.parse(s.trim().split('\n').pop())); }));
    const s = k => l.reduce((a, x) => a + x[k], 0), raw = fs.readdirSync('out').reduce((a, f) => a + fs.statSync('out/' + f).size, 0); execFileSync('sh', ['-c', 'tar cf - out | gzip -6 > /tmp/try.gz']); const packed = fs.statSync('/tmp/try.gz').size;
    say(`${p.id}: ${s('games')} games, ${s('questions')} questions, ${s('choices')} with a choice, ${s('bad')} broken; ${s('choicesPerSecond').toFixed(0)} choices a second for the job; raw ${(raw / s('questions')).toFixed(0)}, packed ${(packed / s('questions')).toFixed(1)} bytes a question (${(packed / s('choices')).toFixed(1)} a choice), ${(packed / 1e6).toFixed(0)} MB; boards from ${p.from + p.job * 20000}, furthest ${Math.max(...l.map(x => x.next))}`); return;
  }
  throw new Error('kind ' + p.kind);
}

function merge(dir) {
  const by = {}; for (const d of fs.readdirSync(dir)) for (const f of fs.readdirSync(path.join(dir, d))) if (/^part-.*\.json$/.test(f)) { const x = JSON.parse(fs.readFileSync(path.join(dir, d, f), 'utf8')); (by[x.kind + ' ' + x.id] = by[x.kind + ' ' + x.id] || []).push(x); }
  const twins = Object.values(by).flat().filter(x => x.kind === 'twin'), pairs = side => twins.filter(x => x.side === side).sort((a, b) => a.pair - b.pair).map(x => path.join(dir, 'part-' + x.id, x.file));
  for (const side of new Set(twins.map(x => x.side))) if (side !== 'base') { const b = pairs(side), a = pairs('base').slice(0, b.length); execFileSync('python3', ['tools/own/twins.py', '--name', side, '--base', ...a, '--other', ...b], { stdio: 'inherit' }); }
  const G = require('./games.js'), S = require('./skill.js'), A = require('./ask.js'), Q = require('./terms.js'), short = x => x.replace(/^(own|own-raw|own-sure|cheat-own):.*/, '$1'); fs.mkdirSync('all', { recursive: true });
  for (const k of Object.keys(by).sort()) {
    const l = by[k], x = l[0];
    if (x.kind === 'games') { const rows = l.flatMap(y => y.rows), r = G.sum(rows, x.n); if (new Set(rows.map(y => y[0])).size !== rows.length) throw new Error('games twice'); say(`**${x.id}: one ${short(x.a)} against ${(x.n || 4) - 1} ${short(x.b)}, ${G.tableOf(x)}, ${x.ports} harbours, seed ${x.seed}: ${r.winRate}% (${r.low} to ${r.high}; even ${r.even}), ${r.games} games**\n\n\`${JSON.stringify(r)}\`\n`); }
    if (x.kind === 'wins') say(`**${x.id}: sure wins of ${short(x.a)}${x.a === x.b ? '' : ' against three ' + short(x.b)}, seed ${x.seed}**\n\n\`${JSON.stringify(require('./wins.js').sum(l.flatMap(y => y.rows)))}\`\n`);
    if (x.kind === 'replay') say(`**${x.id}: teacher games played again**\n\n` + require('./replay.js').table(require('./replay.js').sum(l.map(y => y.sum))));
    if (x.kind === 'skill') say(`**${x.id}: ${short(x.who)} against three Hard, the chart's boards**\n\n` + S.table(l.flatMap(y => y.rows), short(x.who)));
    if (x.kind === 'terms') say(`**${x.id}: Good Settler and prices, seed ${x.seed}**\n\n` + Q.table(l.reduce(Q.add, {})));
    if (x.kind === 'ask') { const r = l.reduce(A.add, A.blank()); say(`**${x.id}: Good Settler at v4.2's positions, seed ${x.seed}**\n\n` + A.table(r, l.reduce((a, y) => a + y.games, 0))); }
  }
  for (const ids of JSON.parse(fs.readFileSync('.github/own-run.json', 'utf8')).pool || []) { // "pool": [[ids]] = games parts (other seeds, so other boards) added up; every one must be whole
    const l = ids.map(id => by['games ' + id].flatMap(y => y.rows)), n = by['games ' + ids[0]][0].n, r = G.sum(l.flatMap((rows, k) => rows.map(y => [y[0] + k * 1e6 * n, ...y.slice(1)])), n);
    say(`**${ids.join(' + ')} together: ${r.winRate}% (${r.low} to ${r.high}; even ${r.even}), ${r.games} games (${l.map(x => x.length).join(' + ')}), margin by board ${r.marginByBoard}**\n`);
  }
}
if (process.argv[2] === '--plan') plan(); else if (process.argv[2] === '--merge') merge(process.argv[3]); else part().catch(e => { console.error(e); process.exit(1); });
