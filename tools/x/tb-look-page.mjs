// A TEST, not on the site: one whole game of the clocked form in headless Chromium, on an empty page (docs/expansions/tb-look-log.md, step 10).
//   node tools/x/tb-look-page.mjs --scen traders --seed 926 --me 0 --workers 6 --out file.json      the same file as tb-look-wait.cjs makes
// Played for the record only through tb-look-clock-run.cjs --page, which watches load, mains and processor speed.
import { createRequire } from 'node:module'; import path from 'node:path'; import os from 'node:os'; import fs from 'node:fs'; import { spawnSync } from 'node:child_process';
const require = createRequire(import.meta.url), pw = require(path.join(os.homedir(), '.claude/tools/node_modules/playwright')), { bundle } = require('./tb-look-page-kit.cjs');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1]; }, nap = ms => new Promise(f => setTimeout(f, ms));
const cpu = () => os.cpus().reduce((a, c) => { const t = c.times; a.all += t.user + t.nice + t.sys + t.idle + t.irq; a.idle += t.idle; return a; }, { all: 0, idle: 0 }), load = (a, b) => 1 - (b.idle - a.idle) / (b.all - a.all);

/** An empty page with the test on it, in its own headless browser. */
export async function open() {
  const S = await pw.chromium.launchServer({ headless: true }), b = await pw.chromium.connect(S.wsEndpoint()), page = await (await b.newContext({ viewport: { width: 1280, height: 800 } })).newPage(), errs = [], js = bundle();
  page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await page.route('**/*', r => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>test</title>' })); await page.goto('http://localhost/test'); await page.addScriptTag({ content: js });
  await page.evaluate(js => { window.TBURL = URL.createObjectURL(new Blob(['self.TBWORKER = true;\n' + js], { type: 'text/javascript' })); }, js);
  const own = () => { // processor ms used so far by this browser's processes
    const r = spawnSync('powershell', ['-NoProfile', '-Command', `$p = Get-CimInstance Win32_Process; $i = @(${S.process().pid}); do { $n = $i.Count; $i = @($i) + @($p | Where-Object { $i -contains $_.ParentProcessId -and $i -notcontains $_.ProcessId } | ForEach-Object { $_.ProcessId }) } while ($i.Count -gt $n); ($p | Where-Object { $i -contains $_.ProcessId } | ForEach-Object { $_.KernelModeTime + $_.UserModeTime } | Measure-Object -Sum).Sum / 10000`], { windowsHide: true, encoding: 'utf8' }); return +r.stdout.trim().replace(',', '.'); };
  return { page, errs, own, close: () => S.close() };
}
async function main() {
  const o = { scen: arg('scen'), seed: +arg('seed'), me: +arg('me', 0), workers: +arg('workers', 6) }, P = await open();
  try {
    await nap(1500); const q0 = cpu(); await nap(4000); const before = load(q0, cpu()); // no warm-up: the first looks of a fresh browser count
    const u0 = P.own(), c0 = cpu(), t0 = performance.now(); await P.page.evaluate(o => { window.DONE = null; window.TBTEST.game({ ...o, url: window.TBURL }).then(r => { window.DONE = r; }, e => { window.DONE = { error: String(e.stack || e) }; }); }, o);
    let u = u0, c = c0, t = t0, R = null; for (let i = 1; !R; i++) { await nap(500); R = await P.page.evaluate(() => window.DONE); if (R || i % 60 === 0) { c = cpu(); t = performance.now(); u = P.own(); } } // the workers end with the game: their time is read every 30 s as well
    if (R.error) throw new Error(R.error); R.before = before; R.load = load(c0, c); R.cores = os.cpus().length; R.own = OWN(R, u - u0, t - t0); R.others = R.load - R.own; R.errors = P.errs; R.browser = await P.page.evaluate(() => navigator.userAgent.match(/Chrome\/[\d.]+/)[0]);
    if (arg('out')) fs.writeFileSync(arg('out'), JSON.stringify(R)); const s = x => (x / 1000).toFixed(1), pc = x => (100 * x).toFixed(0) + '%', n = R.seen.length, of = k => R.seen.filter(x => x[2] === k).length;
    console.log(`${o.scen} ${o.seed} seat ${o.me} workers ${o.workers}, ${R.browser}: load before ${pc(R.before)}, during ${pc(R.load)} of which others ${pc(R.others)}; ${R.waits.length} waits, turns ${R.turns}, refused ${R.refused}, broken ${R.look.broken}, page errors ${R.errors.length}; LONGEST ${s(Math.max(...R.waits.map(w => w.over)))} s; the page stood still ${R.block.toFixed(0)} ms at most\n  looks ${n}: 8 tables ${pc(of(8) / n)}, 4 ${pc(of(4) / n)}, none ${pc(of(0) / n)}, cut short ${R.seen.filter(x => x[4]).length}; ms a made-up game ${JSON.stringify(R.per)}`);
  } finally { await P.close(); }
}
const OWN = (R, ms, wall) => ms / wall / R.cores;
if (process.argv[1] && path.basename(process.argv[1]) === 'tb-look-page.mjs') main().catch(e => { console.error(e); process.exit(1); });
