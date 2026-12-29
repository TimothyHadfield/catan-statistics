// How many jobs of the repo's GitHub Actions runs are unfinished (queued, waiting or running), and whose.
//   node tools/x/jobs.cjs              prints them
//   node tools/x/jobs.cjs room 6 [18]  waits until 6 more fit under the cap (18)
// Jobs that a run will still make (a matrix that waits for an earlier step) can't be counted: they show as one waiting job at most.
'use strict';
const { execFileSync } = require('child_process'), REPO = 'TimothyHadfield/catan-statistics', gh = args => JSON.parse(execFileSync('gh', args, { encoding: 'utf8' }) || '[]');
function count() {
  const runs = [].concat(...['in_progress', 'queued', 'waiting', 'pending', 'requested'].map(s => gh(['run', 'list', '-R', REPO, '--status', s, '--limit', '50', '--json', 'databaseId,headBranch']))), seen = new Set(), out = [];
  for (const r of runs) { if (seen.has(r.databaseId)) continue; seen.add(r.databaseId); const L = gh(['api', `repos/${REPO}/actions/runs/${r.databaseId}/jobs?per_page=100`, '--jq', '[.jobs[] | {name, status}]']).filter(j => j.status !== 'completed'); out.push({ run: r.databaseId, branch: r.headBranch, jobs: L.length, running: L.filter(j => j.status === 'in_progress').length }); }
  return { n: out.reduce((a, x) => a + x.jobs, 0), out };
}
(async () => {
  const [cmd, need, cap] = process.argv.slice(2);
  for (;;) {
    let c = null; try { c = count(); } catch (e) { if (cmd !== 'room') throw e; }
    if (cmd !== 'room' || (c && c.n + +need <= +(cap || 18))) { c.out.forEach(x => console.log(x.branch, x.run, x.running + ' running of ' + x.jobs)); console.log(new Date().toISOString(), c.n, 'unfinished jobs'); return; }
    await new Promise(k => setTimeout(k, 60000));
  }
})();
