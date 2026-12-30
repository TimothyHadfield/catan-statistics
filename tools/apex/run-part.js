// Glue for .github/workflows/apex.yml. .github/apex-run.json = { name, parts: [{ id, kind, jobs, ... }] }; games are split over the jobs.
//   kind games: one a against three b (tools/apex/games.js)     kind home: the same kind of match at Longroad's own table
//   kind twin:  our questions next to Longroad's own (twin.py)  kind probe: a first look at the program (probe.py)
//   node tools/apex/run-part.js --plan | (does the part in $PART) | --merge parts
'use strict';
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const CORES = require('os').cpus().length;

function split(list) {
  return list.flatMap(p => { const J = p.jobs || 1, per = p.games ? Math.ceil(p.games / 4 / J) * 4 : 0; return Array.from({ length: J }, (_, j) => ({ ...p, id: J > 1 ? `${p.id}-${j}` : p.id, of: p.id, ...(per ? { range: [Math.min(p.games, j * per), Math.min(p.games, (j + 1) * per)] } : {}) })); });
}
function plan() {
  const parts = split(JSON.parse(fs.readFileSync('.github/apex-run.json', 'utf8')).parts); if (parts.length > 8) throw new Error('at most 8 jobs');
  const s = 'parts=' + JSON.stringify(parts); console.log(s); if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, s + '\n');
}
const say = s => { console.log(s); if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, s + '\n'); };
const newest = () => { const l = fs.readdirSync('nets').filter(d => fs.existsSync(`nets/${d}/net.bin`)).sort(); if (!l.length) throw new Error('no net'); return path.resolve('nets', l[l.length - 1], 'net.bin'); };
const run = (cmd, args) => execFileSync(cmd, args, { stdio: 'inherit' }), LR = process.env.LONGROAD;

async function part() {
  const p = JSON.parse(process.env.PART), net = x => (x === 'own' ? 'own:' + newest() : x); fs.mkdirSync('out/q', { recursive: true });
  if (p.kind === 'probe') {
    for (const a of [['--help'], ['agents'], ['bot', '--help'], ['match', '--help']]) { console.log('\n$ longroad ' + a.join(' ')); try { run(LR, a); } catch (e) { console.log('exit ' + e.status); } }
    run(LR, ['match', 'bot:node tools/apex/relay.js apex out/q', 'apex', '--sets', '3', '--seed', '7']); run('python', ['tools/apex/probe.py', 'out/q']); return;
  }
  if (p.kind === 'home') { const f = fs.openSync(`out/home-${p.id}.txt`, 'w'); execFileSync(LR, ['match', p.a, p.b, '--sets', String(p.sets), '--seed', String(p.seed)].concat(p.args || []), { stdio: ['ignore', f, 'inherit'] }); console.log(fs.readFileSync(`out/home-${p.id}.txt`, 'utf8')); return; }
  await require('./games.js').main({ ...p, id: p.of, a: net(p.a), b: net(p.b), procs: CORES, json: `out/part-${p.id}.json` });
  if (p.kind === 'twin') run('python', ['tools/apex/twin.py', 'out']);
}

function merge(dir) {
  const by = {}; for (const d of fs.readdirSync(dir)) for (const f of fs.readdirSync(path.join(dir, d))) {
    if (/^part-.*\.json$/.test(f)) { const x = JSON.parse(fs.readFileSync(path.join(dir, d, f), 'utf8')); (by[x.id] = by[x.id] || []).push(x); }
    if (/^home-/.test(f)) say(`**${d} (Longroad's own table)**\n\n\`\`\`\n${fs.readFileSync(path.join(dir, d, f), 'utf8')}\n\`\`\`\n`);
  }
  for (const id of Object.keys(by).sort()) say(require('./games.js').report(by[id]));
}
if (process.argv[2] === '--plan') plan(); else if (process.argv[2] === '--merge') merge(process.argv[3]); else part().catch(e => { console.error(e); process.exit(1); });
