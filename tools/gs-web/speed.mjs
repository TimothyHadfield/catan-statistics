// Times the browser version in headless WebKit at 393 px (docs/gs-web-plan.md, bar 2). Two parts:
//   node tools/gs-web/speed.mjs serve 8123 <folder with the weights>       the site and /weights/, outside the slowdown
//   node tools/gs-web/speed.mjs time http://127.0.0.1:8123 <gs-int8.bin> <games> <on|off> <label> <out.json> [shot.png]
// The slowdown is put around the second part by the workflow (a processor quota of 25% of one core for the whole browser).
// PLAYWRIGHT = folder of the playwright package.
import fs from 'node:fs'; import path from 'node:path'; import http from 'node:http'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), [mode, ...rest] = process.argv.slice(2);
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
if (mode === 'serve') {
  http.createServer((q, r) => {
    const u = decodeURIComponent(new URL(q.url, 'http://x').pathname), base = u.startsWith('/weights/') ? path.resolve(rest[1]) : root, f = path.join(base, u.replace(/^\/weights\//, '/'));
    if (!f.startsWith(base) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { r.writeHead(404); r.end(); return; }
    r.writeHead(200, { 'content-type': TYPE[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
  }).listen(+rest[0], '127.0.0.1');
} else {
  const [url, file, games, simd, label, out, shot] = rest, pw = createRequire(import.meta.url)(process.env.PLAYWRIGHT);
  // memory of the browser's own processes (shared pages counted once), Linux only
  const mem = () => { let kb = 0; if (process.platform !== 'linux') return null; for (const p of fs.readdirSync('/proc')) if (/^\d+$/.test(p)) try { if (/WebKit|MiniBrowser|WPE/i.test(fs.readFileSync(`/proc/${p}/comm`, 'utf8'))) kb += +(/^Pss:\s+(\d+)/m.exec(fs.readFileSync(`/proc/${p}/smaps_rollup`, 'utf8')) || [0, 0])[1]; } catch (e) { /* gone or not ours */ } return Math.round(kb / 1024); };
  const b = await pw.webkit.launch(), c = await b.newContext({ ...pw.devices['iPhone 15'], viewport: { width: 393, height: 852 } }), p = await c.newPage(), errors = [];
  p.on('pageerror', e => errors.push(String(e))); p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); }); p.setDefaultTimeout(0);
  await p.goto(`${url}/gs-speed.html?weights=${encodeURIComponent('weights/' + file)}&simd=${simd}${process.env.TURNS ? '&turns=' + process.env.TURNS : ''}${process.env.SEARCH ? '&search=' + process.env.SEARCH : ''}`);
  const before = mem(), loaded = await p.evaluate(() => window.__load()), after = mem(), t0 = Date.now(), r = await p.evaluate(n => window.__play(n), +games), end = mem();
  const wide = await p.evaluate(() => document.documentElement.scrollWidth > innerWidth);
  if (shot) await p.screenshot({ path: shot });
  let quota = null; try { const g = '/sys/fs/cgroup' + fs.readFileSync('/proc/self/cgroup', 'utf8').trim().split('::')[1]; quota = { max: fs.readFileSync(g + '/cpu.max', 'utf8').trim(), used: fs.readFileSync(g + '/cpu.stat', 'utf8').trim().split('\n').filter(l => /^(usage|nr_|throttled)/.test(l)).join(' ') }; } catch (e) { /* not in a quota */ }
  const res = { label, search: process.env.SEARCH || null, quota, file, engine: 'WebKit ' + b.version(), loaded, memoryMB: { before, loaded: after, afterGames: end }, seconds: (Date.now() - t0) / 1000, ...r, sidewaysScroll: wide, errors };
  fs.writeFileSync(out, JSON.stringify(res, null, 1)); console.log(JSON.stringify(res, (k, v) => (typeof v === 'number' ? +v.toFixed(1) : v))); await b.close(); if (errors.length) process.exit(1);
}
