// Runs tools/look/bench.html in one headless Chrome on this machine and prints what a round of the look-ahead takes.
//   node tools/look/bench.mjs '--runs' "slow/1/2,fast/1/4,fast/4/all" --seed 7001 --json out.json
// A run = form/workers/rounds (all = the whole game). Needs Playwright (~/.claude/tools). Says how busy the machine was before and after.
import { createServer } from 'node:http'; import { readFileSync, writeFileSync } from 'node:fs'; import { join, extname, dirname } from 'node:path'; import { fileURLToPath, pathToFileURL } from 'node:url'; import os from 'node:os'; import { createRequire } from 'node:module';
const here = dirname(fileURLToPath(import.meta.url)), top = join(here, '../..'), v = process.argv, opt = (k, d) => (v.includes('--' + k) ? v[v.indexOf('--' + k) + 1] : d);
const pw = createRequire(pathToFileURL(join(os.homedir(), '.claude/tools/x.js')))('playwright');
const type = { '.html': 'text/html', '.js': 'text/javascript' };
const srv = createServer((q, r) => { try { const p = new URL(q.url, 'http://x').pathname; const b = readFileSync(join(top, p)); r.writeHead(200, { 'content-type': type[extname(p)] || 'application/octet-stream' }); r.end(b); } catch { r.writeHead(404); r.end(); } }); await new Promise(ok => srv.listen(0, '127.0.0.1', ok));
const busy = async () => { const a = os.cpus(); await new Promise(ok => setTimeout(ok, 1500)); const b = os.cpus(); let i = 0, t = 0; b.forEach((c, k) => { for (const x in c.times) { const d = c.times[x] - a[k].times[x]; t += d; if (x === 'idle') i += d; } }); return Math.round(100 - 100 * i / t); };
const before = await busy(), br = await pw.chromium.launch({ channel: 'chrome', headless: true }), page = await br.newPage(), wrong = []; page.on('pageerror', e => wrong.push(String(e))); page.on('console', m => { if (m.type() === 'error') wrong.push(m.text()); });
await page.goto(`http://127.0.0.1:${srv.address().port}/tools/look/bench.html`); const out = { busyBefore: before, chrome: br.version(), runs: [] };
out.question = { slow: await page.evaluate(() => question(true, 30)), fast: await page.evaluate(() => question(false, 30)) };
const mid = l => { const s = l.slice().sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };
for (const r of opt('runs', 'fast/4/all').split(',')) {
  const [form, workers, rounds] = r.split('/'), x = await page.evaluate(o => bench(o), { slow: form === 'slow', workers: +workers, rounds: rounds === 'all' ? 1e9 : +rounds, seed: +opt('seed', 7001), from: +opt('from', 0), worlds: +opt('worlds', 32) }); out.runs.push(x);
  const l = x.rounds, s = k => l.reduce((a, y) => a + y[k], 0); console.log(JSON.stringify({ run: r, form: x.form, rounds: l.length, msAverage: Math.round(s('ms') / l.length), msMiddle: mid(l.map(y => y.ms)), msLongest: Math.max(...l.map(y => y.ms)), looks: +(s('looks') / l.length).toFixed(1), questions: Math.round(s('questions') / l.length), msQuestion: +(s('ms') / s('questions')).toFixed(3), pause: Math.round(s('pause') / l.length), withPauses: Math.round(s('over') / l.length) }));
}
await br.close(); srv.close(); out.busyAfter = await busy(); out.errors = wrong; console.log(JSON.stringify({ busyBefore: before, busyAfter: out.busyAfter, question: out.question, errors: wrong })); if (opt('json')) writeFileSync(opt('json'), JSON.stringify(out));
