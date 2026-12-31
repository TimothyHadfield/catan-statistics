// Glue for .github/workflows/copy.yml (docs/copy-lookahead-plan.md). .github/copy-run.json = { name, netFrom: run id, net: artifact name,
//   parts: [ ... ], then: [ ... ] }   "then" starts when all parts are done well.   A part is one of
//   { id, kind: 'keep', run, artifact, least }                         old training files: looked at and kept 90 days more
//   { id, kind: 'label', from, games, jobs, minutes, openings, hard }  games with the look-ahead's comments (label.js)
//   { id, kind: 'train', arm: 'look'|'own', half, oldFrom: run id, labelsFrom: [run ids], args, minutes }     -> artifact net-<id>
//   { id, kind: 'exam', nets: ['A', ...], netsFrom, mapFrom: [run ids] }
//   { id, kind: 'games', a: 'A', b: 'old'|'gs'|'v42'|'hard', netsFrom, seed, games, jobs, minutes }           nets play with v5.1's limits on offers
//        train also takes quarter: 1, other: 1, T: 0.04, sure: 2 (label.js, make), arm 'value' (then --values 1 in args), mirrors: 1 (mirror.js) and
//        init: { run, artifact } = another net to start from; games also takes from: the first game's number
//   { id, kind: 'judge', nets: { R1: 0, 'A-half': run id }, labelsFrom: [run ids] }     points a look on boards A-half never saw (judge.js); 0 = this run.
//        also views: ['A'], boards: 'half'; a net's place can also be { run, artifact }
//   { id, kind: 'peek', seed, games, minutes }                        does the player that makes the comments see hidden things? (peek.js)
//   netsFrom: the run whose net-<id> artifacts are used; left out = this run.
//   node tools/own/copy-part.js --plan | --fetch | (nothing: does the part in $PART) | --merge parts
'use strict';
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process'), CORES = require('os').cpus().length, CFG = '.github/copy-run.json', L51 = [2, 99];
const say = s => { console.log(s); if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, s + '\n'); }, run = (c, a) => execFileSync(c, a, { stdio: 'inherit' });
const KINDS = ['keep', 'label', 'train', 'exam', 'games', 'peek', 'judge'];
function split(l) {
  return (l || []).flatMap(p => { const J = p.jobs || 1; if (!p.games) return [{ ...p, of: p.id }]; const per = Math.ceil(p.games / 8 / J) * 8; return Array.from({ length: J }, (_, j) => ({ ...p, id: J > 1 ? `${p.id}-${j}` : p.id, of: p.id, range: [Math.min(p.games, j * per), Math.min(p.games, (j + 1) * per)] })).filter(q => q.range[1] > q.range[0]).map(q => (p.kind === 'games' && p.from ? { ...q, range: q.range.map(x => x + p.from) } : q)); });
}
function plan() {
  const c = JSON.parse(fs.readFileSync(CFG, 'utf8')), a = split(c.parts), b = split(c.then);
  for (const p of [...a, ...b]) { if (!KINDS.includes(p.kind)) throw new Error('kind ' + p.kind); if (!['keep', 'exam', 'judge'].includes(p.kind) &&!(p.minutes > 0 && p.minutes <= 325)) throw new Error(p.id + ': minutes 1 to 325'); if (p.kind === 'label' && !(p.from >= 20000000)) throw new Error('boards from 20,000,000'); }
  if (a.length > 6 || b.length > 6) throw new Error('at most 6 jobs at once');
  const out = `parts=${JSON.stringify(a)}\nthen=${JSON.stringify(b)}\nnet=${c.net}\nfrom=${c.netFrom}`; console.log(out); if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, out + '\n');
}
const get = (id, name, to) => run('gh', ['run', 'download', String(id), '-R', process.env.GITHUB_REPOSITORY, ...(name.includes('*') ? ['-p', name] : ['-n', name]), '-D', to]);
function fetch() {
  const p = JSON.parse(process.env.PART), me = process.env.GITHUB_RUN_ID, nets = p.kind === 'exam' ? p.nets : p.kind === 'games' ? [p.a, p.b].filter(x => !['old', 'gs', 'v42', 'hard'].includes(x)) : [];
  if (p.kind === 'judge') { for (const [n, r] of Object.entries(p.nets)) get(r.run || r || me, r.artifact || 'net-' + n, 'nets/' + n); for (const r of p.labelsFrom) get(r, 'part-*', 'raw/' + r); }
  if (p.kind === 'keep') get(p.run, p.artifact, 'old'); if (p.kind === 'train') { if (p.init) get(p.init.run, p.init.artifact, 'init'); get(p.oldFrom, 'data-keep-standard', 'old'); for (const r of p.labelsFrom) get(r, 'part-*', 'raw/' + r); }
  for (const n of nets) get(p.netsFrom || me, 'net-' + n, 'nets/' + n); for (const r of p.mapFrom || []) get(r, 'part-*', 'map/' + r);
}
async function part() {
  const p = JSON.parse(process.env.PART), old = path.resolve('net/net.bin'); fs.mkdirSync('out', { recursive: true });
  if (p.kind === 'keep') { fs.writeFileSync('info.json', JSON.stringify(require('./data.js').info())); run('python3', ['tools/own/keep.py', 'old', '--info', 'info.json', '--least', String(p.least || 0), '--out', 'out/keep.json']); return; }
  if (p.kind === 'label') return require('./label.js').main({ net: old, from: p.from, range: p.range, minutes: p.minutes, openings: p.openings, tables: p.tables, procs: CORES, out: `out/${p.id}` });
  if (p.kind === 'train') {
    const J = require('./label.js'), sum = J.make(['raw'], 'arm', { arm: p.arm, half: p.half, quarter: p.quarter, other: p.other, T: p.T, sure: p.sure }); console.log('to learn from', sum); const j = p.arm === 'look' && !p.half && !p.quarter && !p.other && !p.T && !p.sure ? 'arm' : 'judge'; if (j === 'judge') console.log('judged on', J.make(['raw'], 'judge', { arm: 'look' }));
    if (p.mirrors) fs.writeFileSync('mirrors.json', JSON.stringify(require('./mirror.js').forTraining()));
    run('python3', ['tools/own/train.py', '--data', 'old', '--new', 'arm', '--judge', j, '--init', p.init ? 'init/net.pt' : 'net/net.pt', ...(p.mirrors ? ['--mirrors', 'mirrors.json'] : []), '--minutes', String(p.minutes), '--out', 'out/net', ...p.args.split(' ')]); return;
  }
  if (p.kind === 'judge') { const J = require('./judge.js'); say(J.text(J.main({ labels: 'raw', nets: Object.keys(p.nets).map(n => `${n}=nets/${n}/net.bin`).join(), views: (p.views || []).join(), boards: p.boards, out: `out/judge-${p.id}.json` }))); return; }
  if (p.kind === 'exam') { run(process.execPath, ['tools/own/exam.js', '--positions', 'map', '--net', old, '--procs', String(CORES), '--out', 'exam']); run(process.execPath, ['--max-old-space-size=6000', 'tools/own/exam.js', '--exam', 'exam', '--map', 'map', '--net', old, '--nets', p.nets.map(n => `${n}=nets/${n}/net.bin`).join()]); return; }
  fs.writeFileSync('players.json', JSON.stringify({ v51: { limits: L51 }, plain: { limits: L51 }, label: { limits: L51, everyone: L51, looks: 12, plans: { all: require('./label.js').PLAN } } })); process.env.OWN_PLAYERS = path.resolve('players.json');
  if (p.kind === 'peek') return require('./peek.js').main({ id: p.of, name: 'own@label:' + old, seed: p.seed, games: p.games, procs: CORES, json: `out/peek-${p.id}.json` });
  const name = x => (['gs', 'v42', 'hard'].includes(x) ? x : 'own@v51:' + (x === 'old' ? old : path.resolve('nets', x, 'net.bin')));
  const r = await require('./games.js').main({ id: p.of, a: name(p.a), b: name(p.b), ports: 'ours', seed: p.seed, range: p.range, minutes: p.minutes, step: 8, procs: CORES, json: `out/games-${p.id}.json` }); r.names = [p.a, p.b]; fs.writeFileSync(`out/games-${p.id}.json`, JSON.stringify(r));
}
function merge(dir) {
  const G = require('./games.js'), J = require('./label.js'), dirs = fs.readdirSync(dir).map(d => path.join(dir, d)), by = {}; if (J.under(dir).length) say(J.report([dir]));
  for (const d of dirs) for (const f of fs.readdirSync(d)) if (/^games-.*\.json$/.test(f)) { const x = JSON.parse(fs.readFileSync(path.join(d, f), 'utf8')); (by[x.id] = by[x.id] || []).push(x); }
  const all = Object.values(by).map(l => ({ id: l[0].id, names: l[0].names, seed: l[0].seed, rows: l.flatMap(x => x.rows) }));
  for (const x of all) { if (new Set(x.rows.map(r => r[0])).size !== x.rows.length) throw new Error('games twice'); const r = G.sum(x.rows); say(`**${x.id}: one ${x.names[0]} against three ${x.names[1]}, seed ${x.seed}: ${r.winRate}% (by board ${(r.winRate - r.marginByBoard).toFixed(2)} to ${(r.winRate + r.marginByBoard).toFixed(2)}), ${r.games} games**\n\n\`${JSON.stringify(r)}\`\n`); }
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) if (all[i].names[1] === all[j].names[1] && all[i].seed === all[j].seed) { const r = G.paired(all[i].rows, all[j].rows); say(`${all[i].names[0]} minus ${all[j].names[0]} against three ${all[i].names[1]}, same boards and seats: ${r.difference} (${r.low} to ${r.high}), ${r.games} games\n`); }
}
module.exports = { split, merge };
if (require.main === module) { const a = process.argv[2]; if (a === '--plan') plan(); else if (a === '--fetch') fetch(); else if (a === '--merge') merge(process.argv[3]); else part().catch(e => { console.error(e); process.exit(1); }); }
