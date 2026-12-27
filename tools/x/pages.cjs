// run page tests, 2 at a time: node pages.cjs <repo> <port> <outDir> test[,test...]   (serves the repo itself, hidden)
const { spawn } = require('child_process'), fs = require('fs'), path = require('path');
const [repo, port, out, list] = process.argv.slice(2), q = list.split(','), t0 = Date.now(), res = [];
fs.mkdirSync(out, { recursive: true });
const srv = spawn('python', ['-m', 'http.server', port, '--bind', '127.0.0.1'], { cwd: repo, stdio: 'ignore', windowsHide: true });
const one = name => new Promise(done => {
  const log = path.join(out, name + '.txt'), f = fs.createWriteStream(log), dir = path.join(out, name); fs.mkdirSync(dir, { recursive: true });
  const c = spawn('node', ['tests/' + name + '.mjs', `http://127.0.0.1:${port}/`, dir], { cwd: repo, windowsHide: true }), s = Date.now();
  c.stdout.pipe(f); c.stderr.pipe(f);
  c.on('exit', code => { const t = fs.readFileSync(log, 'utf8').split('\n'); res.push(`${name}: exit ${code}, ${((Date.now() - s) / 1000).toFixed(0)} s, PASS ${t.filter(x => /^\s*(PASS|ok)/.test(x)).length}\n` + t.filter(x => /FAIL|Error/.test(x)).slice(0, 6).join('\n')); done(); });
});
(async () => {
  await new Promise(r => setTimeout(r, 1500));
  await Promise.all([0, 1].map(async () => { while (q.length) await one(q.shift()); }));
  srv.kill(); console.log(res.join('\n')); console.log(((Date.now() - t0) / 1000).toFixed(0) + ' s');
  process.exit(0);
})();
