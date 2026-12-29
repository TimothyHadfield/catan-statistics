// Starts a ck-run as soon as enough jobs fit under the repo's cap of 18, and makes as many data jobs as are free then.
//   node tools/x/start.cjs <name> settings.json <least free> <most> [nets/a.json=path ...]      then waits for the report and prints it
// least/most: free jobs needed to start, and the most to use. Data jobs = what is free (up to most); arenas keep their own numbers.
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), { execFileSync } = require('child_process'), { count } = require('./jobs.cjs');
const [name, file, least, most, ...extra] = process.argv.slice(2), run = path.join(__dirname, 'ck-run.cjs'), nap = s => new Promise(k => setTimeout(k, s * 1000));
(async () => {
  for (let free = 0; ;) {
    try { free = 18 - (await count()).n; } catch (e) { free = 0; }
    if (free >= +least) {
      const C = JSON.parse(fs.readFileSync(file, 'utf8')), at = path.join(os.tmpdir(), `ep-start-${name}.json`); if (C.data) C.data.jobs = Math.max(1, Math.min(free, +most)); 
      if (C.train && free < C.train.length) { const out = C.train.splice(free).map(t => `nets/${t.name}.json`); C.arena = (C.arena || []).filter(x => !out.some(f => x.args.includes(f))); } // few free: only the first nets, so later steps don't go over the cap either
      fs.writeFileSync(at, JSON.stringify(C, null, 1));
      console.log(new Date().toISOString(), free, 'free', C.data ? C.data.jobs + ' data jobs' : ''); execFileSync(process.execPath, [run, 'push', name, at, ...extra], { stdio: 'inherit' }); break;
    }
    await nap(40);
  }
  await nap(60); execFileSync(process.execPath, [run, 'wait', name], { stdio: 'inherit' });
})();
