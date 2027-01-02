// Cities and Knights on GitHub Actions (see ck-run.yml). On the laptop:
//   node tools/x/ck-run.cjs push <name> settings.json [file=path ...]   pushes the temporary branch ck-run/<name> (this commit + the settings + extra files, e.g. nets/a.json=C:/x/a.json)
//   node tools/x/ck-run.cjs base <name> [file=path ...]                 pushes ep-base/<name>, the base for runs that wait in ../keep-busy/queue.json
//   node tools/x/ck-run.cjs get|wait <name> [folder]                    prints the state, or (wait: as soon as it is finished) fetches and prints the report
// The other words (plan, data, train, arena, report) are the workflow's own steps.
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), { execFileSync, spawn } = require('child_process');
const [cmd, a1, a2, ...more] = process.argv.slice(2), ROOT = path.join(__dirname, '../..'), REPO = 'TimothyHadfield/catan-statistics', CPUS = os.cpus().length;
const git = (args, o) => execFileSync('git', ['-C', ROOT, ...args], Object.assign({ encoding: 'utf8' }, o)).trim(), cfg = () => JSON.parse(fs.readFileSync(path.join(ROOT, 'ck-run.json'), 'utf8'));
const go = (file, args) => new Promise((ok, no) => { const c = spawn(process.execPath, ['--max-old-space-size=7000', file, ...args], { cwd: ROOT, stdio: 'inherit' }); c.on('exit', k => (k ? no(new Error(file + ' ' + k)) : ok())); });
const words = s => (Array.isArray(s) ? s : String(s || '').split(' ').filter(Boolean));
async function main() {
  if (cmd === 'push' || cmd === 'base') { // base: no settings and no run, a2 is an extra file too
    const idx = path.join(os.tmpdir(), 'ckidx' + process.pid), env = Object.assign({}, process.env, { GIT_INDEX_FILE: idx }), g = (args, o) => git(args, Object.assign({ env }, o)); // own index: the worktree is not touched
    g(['read-tree', 'HEAD']); const put = (at, file) => g(['update-index', '--add', '--cacheinfo', '100644,' + g(['hash-object', '-w', file]) + ',' + at]);
    for (const f of g(['ls-files', '.github/workflows']).split('\n').filter(Boolean)) g(['update-index', '--force-remove', f]);
    put('.github/workflows/ck-run.yml', path.join(ROOT, 'tools/x/ck-run.yml')); if (cmd === 'push') put('ck-run.json', path.resolve(a2)); for (const m of cmd === 'base' && a2 ? [a2, ...more] : more) { const [at, file] = m.split('='); put(at, path.resolve(file)); }
    const c = g(['commit-tree', g(['write-tree']), '-p', 'HEAD', '-m', (cmd === 'base' ? 'Base for ' : 'ck run ') + a1]), to = (cmd === 'base' ? 'ep-base/' : 'ck-run/') + a1; fs.unlinkSync(idx); git(['push', '-q', '-f', 'origin', c + ':refs/heads/' + to]); console.log('pushed ' + to, c.slice(0, 8)); return;
  }
  if (cmd === 'get' || cmd === 'wait') { // wait = get, once it is finished
    if (cmd === 'wait') for (;;) { let s = ''; try { s = execFileSync('gh', ['run', 'list', '-R', REPO, '--branch', 'ck-run/' + a1, '--limit', '1', '--json', 'status', '--jq', '.[0].status'], { encoding: 'utf8' }).trim(); } catch (e) { /* no network for a moment */ } if (s === 'completed') break; await new Promise(k => setTimeout(k, 40000)); }
    const L = JSON.parse(execFileSync('gh', ['run', 'list', '-R', REPO, '--branch', 'ck-run/' + a1, '--limit', '1', '--json', 'databaseId,status,conclusion'], { encoding: 'utf8' })); if (!L.length) return console.log('no run yet');
    const { databaseId: id, status, conclusion } = L[0]; console.log(id, status, conclusion); if (status !== 'completed') return;
    const to = path.resolve(a2 || path.join(os.tmpdir(), 'claude/ck-res', a1)); fs.rmSync(to, { recursive: true, force: true }); execFileSync('gh', ['run', 'download', String(id), '-R', REPO, '-n', 'report', '-D', to]); console.log(to); process.stdout.write(fs.readFileSync(path.join(to, 'report.txt'), 'utf8')); return;
  }
  const C = cfg(), X = C.x ? ['--x', C.x] : []; // the settings say which expansion ("x": "sea"; without it ck)
  if (cmd === 'plan') { const list = n => JSON.stringify(Array.from({ length: n }, (_, i) => i)); console.log('par=' + (C.par || 8)); console.log('as=' + (C.as || 'arena')); console.log('minutes=' + (C.minutes || 290)); console.log('keep=' + (C.keep || 0)); console.log('data=' + list(C.data ? C.data.jobs : 0)); console.log('train=' + list((C.train || []).length)); console.log('arena=' + JSON.stringify([].concat(...(C.arena || []).map((x, i) => Array.from({ length: x.jobs || 1 }, (_, j) => i + '-' + j))))); return; }
  if (cmd === 'data') { const k = C.data.jobs * CPUS, per = Math.ceil(C.data.games / k), at = +a1 * CPUS; fs.mkdirSync('out', { recursive: true }); await Promise.all(Array.from({ length: CPUS }, (_, i) => go('tools/x/ck-data.cjs', ['--out', `out/d-${at + i}.bin`, '--range', String((at + i) * per), String((at + i + 1) * per), ...X, ...words(C.data.args)]))); return; }
  if (cmd === 'train') {
    fs.mkdirSync('data', { recursive: true }); fs.mkdirSync('nets', { recursive: true });
    for (const id of C.reuse || []) execFileSync('gh', ['run', 'download', String(id), '-R', REPO, '-p', 'data-*', '-D', 'data/' + id], { stdio: 'inherit' });
    const files = fs.readdirSync('data', { recursive: true }).map(f => 'data/' + f).filter(f => f.endsWith('.bin')).filter(f => !words(C.train[+a1].args).includes('--fresh') || !/^data[\\/]\d+[\\/]/.test(f)), t = C.train[+a1]; await go('tools/x/ck-train.cjs', ['--out', `nets/${t.name}.json`, ...X, ...words(t.args), ...files]); return;
  }
  if (cmd === 'arena') { const [i, j] = a1.split('-').map(Number), x = C.arena[i], k = (x.jobs || 1) * CPUS, n = +(words(x.args)[words(x.args).indexOf('--n') + 1]) || 4, per = Math.ceil(x.games / k / n) * n; await Promise.all(Array.from({ length: CPUS }, (_, c) => { const s = j * CPUS + c; return go('tools/x/ck-arena.cjs', ['--range', String(s * per), String((s + 1) * per), '--out', `out/${x.name}~${s}.json`, ...X, ...words(x.args)]); })); return; }
  if (cmd === 'report') {
    fs.mkdirSync('res', { recursive: true }); let t = ''; const F = fs.readdirSync('res').filter(f => f.includes('~')), D = fs.readdirSync('res').filter(f => f.endsWith('.bin.json')).map(f => JSON.parse(fs.readFileSync('res/' + f, 'utf8')));
    if (D.length) { const n = k => D.reduce((a, x) => a + x[k], 0), bad = [].concat(...D.map(x => x.bad)); t += `== games to learn from: ${n('games')} (${D.length} parts), ${n('rows')} positions, refused ${n('refused')}, broken and left out ${bad.length}${bad.length ? ': ' + bad.slice(0, 5).map(b => b.i + ' ' + b.why).join('; ') : ''}\n\n`; }
    for (const x of C.arena || []) { const L = F.filter(f => f.startsWith(x.name + '~')).map(f => 'res/' + f); if (L.length) t += `== ${x.name}: ${words(x.args).join(' ')}\n` + execFileSync(process.execPath, ['tools/x/ck-arena.cjs', '--merge', ...L], { encoding: 'utf8' }) + '\n'; }
    fs.writeFileSync('res/report.txt', t); fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, '```\n' + t + '\n```\n'); console.log(t);
  }
}
main().catch(e => { console.error(e); process.exit(1); });
