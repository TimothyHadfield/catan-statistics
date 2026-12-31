// How many jobs of the repo's GitHub Actions runs are unfinished (queued, waiting or running), and whose.
//   node tools/x/jobs.cjs              prints them
//   node tools/x/jobs.cjs room 6 [18]  waits until 6 more fit under the cap (18)
// Jobs that a run will still make (a matrix that waits for an earlier step) can't be counted: they show as one waiting job at most.
'use strict';
const { execFileSync } = require('child_process'), API = 'https://api.github.com/repos/TimothyHadfield/catan-statistics/actions/runs';
const token = execFileSync('gh', ['auth', 'token'], { encoding: 'utf8' }).trim();
async function get(url) { const r = await fetch(url, { headers: { authorization: 'Bearer ' + token, accept: 'application/vnd.github+json', 'user-agent': 'jobs' }, signal: AbortSignal.timeout(60000) }); if (!r.ok) throw new Error(r.status + ' ' + url); return r.json(); }
async function count() {
  const runs = new Map(), out = [];
  for (const L of await Promise.all(['in_progress', 'queued', 'waiting', 'pending', 'requested'].map(s => get(`${API}?status=${s}&per_page=100`)))) for (const r of L.workflow_runs) runs.set(r.id, r.head_branch);
  await Promise.all([...runs].map(async ([id, branch]) => { const L = (await get(`${API}/${id}/jobs?per_page=100`)).jobs.filter(j => j.status !== 'completed'); out.push({ id, branch, jobs: L.length, running: L.filter(j => j.status === 'in_progress').length }); }));
  return { n: out.reduce((a, x) => a + x.jobs, 0), out };
}
module.exports = { count };
if (require.main === module) (async () => {
  const [cmd, need, cap] = process.argv.slice(2);
  for (;;) {
    let c = null; try { c = await count(); } catch (e) { if (cmd !== 'room') throw e; }
    if (cmd !== 'room' || (c && c.n + +need <= +(cap || 18))) { c.out.forEach(x => console.log(x.branch, x.id, x.running + ' running of ' + x.jobs)); console.log(new Date().toISOString(), c.n, 'unfinished jobs'); return; }
    await new Promise(k => setTimeout(k, 40000));
  }
})();
