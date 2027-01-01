// The speed bars of Seafarers + Cities & Knights together: WebKit at 393 px on the real page, and headless Chromium slowed 6 times, 4 and 6 players, all maps.
//   node tools/x/pair-speed.mjs [http://127.0.0.1:port/]      (without an address it serves the project folder itself); takes the browser slot of the laptop if its folder is there
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { spawn } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '../..'), SLOT = path.join(ROOT, '../_slots/slot1.lock'), TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
let base = process.argv[2], srv = null, mine = false, bad = 0;
if (fs.existsSync(path.dirname(SLOT))) for (;;) { try { fs.writeFileSync(SLOT, 'catan-pair speed, pid ' + process.pid, { flag: 'wx' }); mine = true; break; } catch (e) { await new Promise(r => setTimeout(r, 20000)); } }
try {
  if (!base) { srv = http.createServer((q, r) => { const f = path.join(ROOT, decodeURIComponent(new URL(q.url, 'http://x').pathname).replace(/\/$/, '/index.html')); fs.readFile(f, (e, b) => { r.writeHead(e ? 404 : 200, { 'content-type': TYPE[path.extname(f)] || 'application/octet-stream' }); r.end(e ? '' : b); }); }); await new Promise(r => srv.listen(0, '127.0.0.1', r)); base = `http://127.0.0.1:${srv.address().port}/`; }
  for (const a of [['webkit.mjs', base, 'pair', '4'], ['webkit.mjs', base, 'pair', '6'], ['slow.mjs', 'pair', '4', '6'], ['slow.mjs', 'pair', '6', '6']]) {
    let t = ''; const code = await new Promise(r => { const c = spawn(process.execPath, [path.join(ROOT, 'tools/x', a[0]), ...a.slice(1)], { stdio: ['ignore', 'pipe', 'inherit'] }); c.stdout.on('data', d => { t += d; process.stdout.write(d); }); c.on('exit', r); });
    const p95 = +(/^all.*?p95 (\d+) ms/m.exec(t) || [0, NaN])[1], refused = (t.match(/refused (\d+)/g) || []).reduce((s, x) => s + +x.slice(8), 0), ok = code === 0 && p95 < 1500 && refused === 0 && !/page errors [1-9]/.test(t); console.log(ok ? 'PASS' : 'MISS', a.filter(x => !x.startsWith('http')).join(' '), 'p95', p95, 'refused', refused); if (!ok) bad = 1;
  }
} finally { if (srv) srv.close(); if (mine) fs.unlinkSync(SLOT); }
process.exit(bad);
