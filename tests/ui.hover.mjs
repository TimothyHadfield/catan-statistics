// Every coloured button stays readable while it is pointed at (a phone keeps :hover on the last button tapped). Headless laptop Chrome, real hover.
//   node tests/ui.hover.mjs     SITE_ROOT=<other checkout> tests that one
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import { join, extname, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = resolve(process.env.SITE_ROOT || join(dirname(fileURLToPath(import.meta.url)), '..'));
const pw = createRequire(join(homedir(), '.claude/tools/package.json'))('playwright');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json' };
const server = createServer(async (q, r) => { const p = decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html'); try { const b = await readFile(join(ROOT, p)); r.writeHead(200, { 'content-type': TYPES[extname(p)] || 'application/octet-stream' }); r.end(b); } catch { r.writeHead(404); r.end(); } });
await new Promise((r) => server.listen(0, '127.0.0.1', r));
let bad = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) bad++; };
const contrast = (el) => {
  const rgb = (s) => s.match(/[\d.]+/g).map(Number), lum = (c) => { const f = c.slice(0, 3).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2]; };
  const cs = getComputedStyle(el), a = lum(rgb(cs.backgroundColor)), b = lum(rgb(cs.color)); return Math.round((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) * 10) / 10;
};
const b = await pw.chromium.launch(), c = await b.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' });
await c.route((u) => u.hostname !== '127.0.0.1', (r) => r.abort());
const p = await c.newPage(); p.setDefaultTimeout(8000); await p.goto(`http://127.0.0.1:${server.address().port}/#play`); await p.waitForTimeout(1000);
const point = async (sel, what) => { const rest = await p.$eval(sel, contrast); await p.hover(sel); await p.waitForTimeout(250); const h = await p.$eval(sel, contrast), on = await p.$eval(sel, (e) => e.matches(':hover')); ok(on && h >= 4.5, `${what}: contrast ${rest}, pointed at ${h}`); };
for (const k of ['primary', 'warm', 'primary sm', 'warm grow big-btn']) {
  await p.evaluate((k) => { document.getElementById('t-w')?.remove(); const w = document.createElement('div'); w.id = 't-w'; w.style.cssText = 'position:fixed;left:20px;top:20px;z-index:99999'; w.innerHTML = `<button class="btn ${k}" id="t-b">Start</button>`; document.body.append(w); }, k);
  await point('#t-b', `.btn ${k}`);
}
await p.evaluate(() => document.getElementById('t-w').remove());
await point('#startBtn', 'the real Start button');
await b.close(); server.close(); console.log(bad ? `FAILED ${bad}` : 'PASS'); process.exit(bad ? 1 : 0);
