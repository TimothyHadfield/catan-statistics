// Sends the release bars of pair-gate.json to GitHub in runs of at most 4 jobs, one after the other, each when there is room under 18 unfinished jobs.
//   node tools/x/pair-gate.cjs <net p2.json> <folder for the settings> [first run, 1 to 5]      prints nothing of the results: read them with ck-run.cjs get pair-r1 ...
'use strict';
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process'), at = f => path.join(__dirname, f), [net, dir, from = '1'] = process.argv.slice(2), C = JSON.parse(fs.readFileSync(at('pair-gate.json'), 'utf8'));
const RUNS = [['n4', 'n5'], ['n6', 'spam'], ['hater', 'hoard'], ['pirate', 'gold'], ['n3']], run = (f, ...a) => execFileSync(process.execPath, [at(f), ...a], { encoding: 'utf8' });
if (RUNS.flat().sort().join() !== C.arena.map(x => x.name).sort().join()) throw new Error('a bar is missing');
(async () => {
  for (let i = +from; i <= RUNS.length; i++) {
    const L = C.arena.filter(x => RUNS[i - 1].includes(x.name)), jobs = L.reduce((a, x) => a + x.jobs, 0), f = path.join(dir, `pair-r${i}.json`); fs.writeFileSync(f, JSON.stringify(Object.assign({}, C, { arena: L })));
    for (;;) { let k = 99; try { k = +/(\d+) unfinished/.exec(run('jobs.cjs'))[1]; } catch (e) { /* no network for a moment */ } if (k + jobs <= 18) break; await new Promise(r => setTimeout(r, 120000)); }
    for (;;) { try { run('ck-run.cjs', 'push', 'pair-r' + i, f, 'nets/p2.json=' + net); break; } catch (e) { await new Promise(r => setTimeout(r, 60000)); } }
    console.log(new Date().toISOString(), 'pair-r' + i, 'started'); await new Promise(r => setTimeout(r, 90000));
    for (;;) { let s = ''; try { s = execFileSync('gh', ['run', 'list', '-R', 'TimothyHadfield/catan-statistics', '--branch', 'ck-run/pair-r' + i, '--limit', '1', '--json', 'status,conclusion,databaseId', '--jq', '.[0]|[.status,.conclusion,.databaseId]|@tsv'], { encoding: 'utf8' }).trim(); } catch (e) { /* again */ } if (s.startsWith('completed')) { console.log(new Date().toISOString(), 'pair-r' + i, s); break; } await new Promise(r => setTimeout(r, 90000)); }
  }
})();
