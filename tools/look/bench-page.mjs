// One whole Benchmark game against three Masters on the real page, headless, timed on this machine (docs/master-plan.md, C2).
//   node tools/look/bench-page.mjs [--turns 999] [--json out.json]
// Your own moves are Hard's, made at once, at Fast, with the notices not waiting for an OK. A round = the time between two of your turns in which
// you had nothing to do. Prints the longest and the middle round, how many went over 15 s, the tables per look, and the moves Master didn't make itself.
import { createServer } from 'node:http'; import { readFileSync, writeFileSync } from 'node:fs'; import { join, extname, dirname } from 'node:path'; import { fileURLToPath, pathToFileURL } from 'node:url'; import os from 'node:os'; import { createRequire } from 'node:module';
const top = join(dirname(fileURLToPath(import.meta.url)), '../..'), v = process.argv, opt = (k, d) => (v.includes('--' + k) ? v[v.indexOf('--' + k) + 1] : d);
const pw = createRequire(pathToFileURL(join(os.homedir(), '.claude/tools/x.js')))('playwright'), type = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
const srv = createServer((q, r) => { try { let p = new URL(q.url, 'http://x').pathname; if (p === '/') p = '/index.html'; const b = readFileSync(join(top, p)); r.writeHead(200, { 'content-type': type[extname(p)] || 'application/octet-stream' }); r.end(b); } catch { r.writeHead(404); r.end(); } }); await new Promise(ok => srv.listen(0, '127.0.0.1', ok));
const br = await pw.chromium.launch({ channel: 'chrome', headless: true }), ctx = await br.newContext({ viewport: { width: 1280, height: 800 } }), page = await ctx.newPage(), wrong = []; page.on('pageerror', e => wrong.push(e.message)); page.on('console', m => { if (m.type() === 'warning') wrong.push(m.text()); });
await ctx.addInitScript(() => {
  localStorage.clear(); localStorage.setItem('catan.settings', JSON.stringify({ speed: 'fast', wait: 'never' })); window.__looks = []; const W0 = window.Worker;
  window.Worker = function (url, o) { const w = new W0(url, o); if (/look-lead/.test(url)) w.addEventListener('message', ev => { const d = ev.data || {}; if (d.looks) d.looks.forEach(l => window.__looks.push(l)); }); return w; };
});
await page.goto(`http://127.0.0.1:${srv.address().port}/#bench`); await page.waitForFunction(() => [...document.querySelectorAll('[data-blv]')].some(b => b.textContent === 'Master'), null, { timeout: 40000 });
await page.evaluate(() => [...document.querySelectorAll('[data-blv]')].find(b => b.textContent === 'Master').click()); await page.waitForTimeout(300); await page.click('#benchBtn'); await page.waitForTimeout(300);
const r = await page.evaluate(n => new Promise(res => {
  const C = window.__catan, t0 = performance.now(), rounds = []; let wait = 0, last = t0, was = true, first = true, bench = C.app.bench;
  const iv = setInterval(() => {
    const now = performance.now(), c = C.current(), dt = now - last; last = now; if (C.app.bench) bench = C.app.bench;
    if (!c || c.g.phase === 'over' || c.g.turns >= n || now - t0 > 3000000) { clearInterval(iv); res({ end: c && c.g.phase, turns: c && c.g.turns, seconds: Math.round((now - t0) / 1000), fell: (bench && bench.fell) || 0, rounds, looks: window.__looks, points: c && c.g.players.map((_, i) => window.CatanEngine.vp(C.app.st || c.g, i)) }); return; }
    const mine = (c.g.phase === 'setup' ? c.g.order[c.g.step] : c.g.turn) === c.seat; if (mine) { if (!was) { if (!first) rounds.push(Math.round(wait)); first = false; } wait = 0; } was = mine;
    if (c.toAct.includes(c.seat)) { try { const s = JSON.parse(JSON.stringify(C.app.st)); s.players[c.seat].level = 'hard'; C.act(window.CatanAI.choose(s, c.seat, Math.random)); } catch (e) { /* asked again in 10 ms */ } } else wait += dt;
  }, 10);
}), +opt('turns', 999));
await br.close(); srv.close(); const s = r.rounds.slice().sort((a, b) => a - b), w = r.looks.map(l => l[1]), count = {}; w.forEach(x => { count[x] = (count[x] || 0) + 1; });
console.log(JSON.stringify({ end: r.end, turns: r.turns, seconds: r.seconds, rounds: s.length, longest: s[s.length - 1], middle: s[Math.floor(s.length / 2)], p90: s[Math.floor(0.9 * (s.length - 1))], over15: s.filter(x => x > 15000).length, fell: r.fell, looks: w.length, worlds: count, cutShort: r.looks.filter(l => l[5]).length, points: r.points, wrong: wrong.slice(0, 5) })); if (opt('json')) writeFileSync(opt('json'), JSON.stringify(r));
