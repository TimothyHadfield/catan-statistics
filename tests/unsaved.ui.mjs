// Online: a save that failed (online.js snap.problem on the host) is said in the toast until a save gets through;
// being offline, a lost room or a friend's own trouble is not a failed save. No network: online.js's local room.
//   node tests/unsaved.ui.mjs [shotDir]     SITE_ROOT=<folder> checks another copy
import { createRequire } from 'node:module';
import http from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
const pw = createRequire(import.meta.url)(path.join(os.homedir(), '.claude/tools/node_modules/playwright'));
const root = process.env.SITE_ROOT || path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), shots = process.argv[2];
const G = /SKGame/.test(readFileSync(path.join(root, 'js/app.js'), 'utf8')) ? { name: 'Skull_King', ready: () => window.App && document.querySelector('[data-net-name]'),
  create: async (p) => { await p.fill('[data-net-name]', 'Ann'); await p.evaluate(() => document.querySelector('[data-act="net-create"]').click()); }, playing: () => !!App.play.state }
  : existsSync(path.join(root, 'js/odds.js')) && /TTRApp/.test(readFileSync(path.join(root, 'js/app.js'), 'utf8')) ? { name: 'Ticket_to_Ride', ready: () => window.TTRApp && document.querySelector('#v-play *'),
    create: async (p) => { await p.evaluate(() => TTRApp.Play.hostSheet()); await p.fill('#n-name', 'Ann'); await p.evaluate(() => document.querySelector('.sheet [data-ok]').click()); }, playing: () => !!(TTRApp.S.play && TTRApp.S.play.online) }
    : { name: 'Catan', hash: '#online', seed: { 'catan.settings': JSON.stringify({ speed: 'test', n: 3, seats: ['human', 'online', 'medium'], netName: 'Ann' }) }, ready: () => window.CatanNet && window.__catan,
      create: (p) => p.evaluate(() => document.querySelector('#startBtn').click()), playing: () => !!(__catan.app.net && __catan.app.net.pub) };
// createOnline = the kit's own local room, with isHost and problem put on every snapshot by the test
const WRAP = `
export function createOnline(o) {
  let r = null, last = null; const fs = [], es = [];
  const send = (s) => { last = s; const t = globalThis.__t || {}; fs.forEach((f) => f({ ...s, code: '42', isHost: !t.guest, problem: t.problem || null })); };
  globalThis.__resend = () => send(last); globalThis.__err = (m) => es.forEach((f) => f(m));
  return { on: (k, f) => { if (k === 'change') fs.push(f); if (k === 'error') es.push(f); }, resume: async () => false, view: () => last, act: (a) => r.act(a), leave: async () => ({ ok: true }), watchOpen: () => () => {},
    createRoom: async (q) => { r = createLocal({ game: o.game, seats: q.seats.map((k, i) => (i ? 'computer' : 'human')), names: ['Ann'], options: q.options, botDelayMs: 600000 }); r.on('change', send); r.start(); return { ok: true, code: '42' }; } };
}`;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp' };
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  const f = path.join(root, p); if (!existsSync(f) || p === '/sw.js') { r.writeHead(404); r.end(); return; }
  let b = readFileSync(f); if (p === '/js/online.js') b = b.toString('utf8').replace('export function createOnline(', 'function online0(') + WRAP;
  r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); r.end(b);
}).listen(0, '127.0.0.1');
await new Promise((r) => srv.once('listening', r));
let bad = 0; const ok = (t, c, x) => { console.log((c ? 'ok   ' : 'FAIL ') + t + (c ? '' : ' ' + JSON.stringify(x))); if (!c) bad++; };
const b = await pw.webkit.launch(), QUOTA = 'The free online quota is used up for today. Try again tomorrow, or play the computer.';
for (const [tag, vp] of [['phone', { width: 393, height: 659 }], ['laptop', { width: 1440, height: 900 }]]) {
  const c = await b.newContext({ viewport: vp, serviceWorkers: 'block' }), p = await c.newPage(), errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await c.addInitScript((d) => { for (const k in d) localStorage[k] = d[k]; }, G.seed || {});
  await p.goto(`http://127.0.0.1:${srv.address().port}/${G.hash || ''}`); await p.waitForFunction(G.ready); await p.waitForTimeout(600);
  await p.evaluate(() => { if (window.COACH) COACH.closeOffer(); });
  await G.create(p); await p.waitForFunction(G.playing); await p.waitForTimeout(3500); // any opening toast has gone
  const said = () => p.evaluate(() => { const t = document.querySelector('#toast, .toast'); return t && !t.hidden && getComputedStyle(t).opacity > 0.5 ? t.textContent.trim() : ''; });
  const say = async (t, ms = 500) => { await p.evaluate((q) => { window.__t = q; __resend(); }, t); await p.waitForTimeout(ms); return said(); };
  let s = await say({ problem: 'No internet connection.' }); ok(`${tag}: just offline: nothing said`, !s, s);
  s = await say({ problem: QUOTA, guest: true }); ok(`${tag}: a friend's own trouble: nothing said`, !s, s);
  s = await say({ problem: QUOTA }); ok(`${tag}: a failed save is said`, s === QUOTA, s);
  if (shots) await p.screenshot({ path: `${shots}/unsaved-${G.name}-${tag}.png` });
  ok(`${tag}: taps go through it`, await p.evaluate(() => { const t = document.querySelector('#toast, .toast'); return !!t && getComputedStyle(t).pointerEvents === 'none'; }));
  // online.js b68202f2 also sends the same words as an "error" once per outage
  const again = await p.evaluate(async (q) => { let n = 0; const o = new MutationObserver((l) => { n += l.length; }); o.observe(document.querySelector('#toast, .toast'), { childList: true, characterData: true, subtree: true, attributes: true }); __err(q); await new Promise((r) => setTimeout(r, 300)); o.disconnect(); return n; }, QUOTA);
  ok(`${tag}: the "error" with the same words doesn't say it a second time`, again === 0, again);
  await p.waitForTimeout(5000); s = await said(); ok(`${tag}: still said while it still fails`, s === QUOTA, s);
  await p.evaluate(() => __err('Another message')); await p.waitForTimeout(400); s = await said(); ok(`${tag}: any other "error" is still said`, s === 'Another message', s);
  s = await say({ problem: QUOTA }); ok(`${tag}: and the failed save comes back after it`, s === QUOTA, s);
  s = await say({ problem: null }, 700); ok(`${tag}: gone once a save gets through`, !s, s);
  ok(`${tag}: no page errors`, !errs.length, errs);
  await c.close();
}
await b.close(); srv.close(); console.log(bad ? bad + ' FAILED' : 'PASS'); process.exit(bad ? 1 : 0);
