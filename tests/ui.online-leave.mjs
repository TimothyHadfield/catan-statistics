// The host leaves a room: this screen is out at once and stays out, though online.js (f6b7aa0c on) sends no
// "left" and may still send the room while it says goodbye. No network: js/online.js is a stand-in.
//   node tests/ui.online-leave.mjs      (SITE_ROOT=<folder> checks another copy)
import { createRequire } from 'node:module';
import http from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
const pw = createRequire(import.meta.url)(path.join(os.homedir(), '.claude/tools/node_modules/playwright'));
const root = process.env.SITE_ROOT || path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const STUB = `export const FIREBASE_CONFIG = {}; export const findPlayers = () => {};
export const createOnline = () => {
  const on = { change: [], error: [] }, said = [], seat = (kind, name) => ({ kind, name, online: true });
  const room = { mode: 'online', code: '42', status: 'lobby', seats: [seat('human', 'Ann'), seat('human', 'Ben'), seat('computer', '')], mySeat: 0, isHost: true, options: { levels: ['medium', 'medium', 'medium'] }, pub: null, mine: null, toAct: [], v: 1 };
  const send = (s) => on.change.forEach((f) => f(JSON.parse(JSON.stringify(s))));
  let n = 0, late = null;
  return { on: (k, f) => on[k].push(f), resume: async () => false,
    joinRoom: async (c) => { said.push(c);
      if (c === '43') { send({ mode: 'online', code: c, status: 'joining', askingHost: false }); return new Promise((r) => { late = r; }); } // a host who doesn't answer
      if (c === '44') { const G = window.CatanGame.game, st = G.setup(3, {}, Math.random, room.seats), s = { ...room, code: c, status: 'playing', pub: G.publicView(st), toAct: G.toAct(st) }; send(s); setTimeout(() => send({ ...s, mine: G.privateView(st, 0) }), 700); return { ok: true, code: c }; } // the table, then my cards
      window.__joined = said; send(room); return { ok: true, code: c }; },
    leave: async () => { if (late) { late({ ok: false, message: '', left: true }); late = null; await new Promise((r) => setTimeout(r, 1500)); window.__gone = true; return { ok: true }; } // e980ca45: the join ends at once with nothing to say
      n = 0; for (const v of [2, 3]) { await new Promise((r) => setTimeout(r, 60)); send({ ...room, v, seats: v === 3 ? [seat('computer', 'Ann'), room.seats[1], room.seats[2]] : room.seats }); } window.__left = true; return { ok: true }; } };
};`;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  if (p === '/js/online.js') { r.writeHead(200, { 'content-type': 'text/javascript' }); r.end(STUB); return; }
  const f = path.join(root, p); if (!existsSync(f)) { r.writeHead(404); r.end(); return; }
  r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); r.end(readFileSync(f));
}).listen(0, '127.0.0.1');
await new Promise((r) => srv.once('listening', r));
let bad = 0; const ok = (t, c, x) => { console.log((c ? 'ok   ' : 'FAIL ') + t + (c ? '' : ' ' + JSON.stringify(x))); if (!c) bad++; };
const b = await pw.webkit.launch();
for (const [tag, vp] of [['phone', { width: 393, height: 852 }], ['laptop', { width: 1440, height: 900 }]]) {
  const c = await b.newContext({ viewport: vp, serviceWorkers: 'block' }), p = await c.newPage(), errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(`http://127.0.0.1:${srv.address().port}/#online`); await p.waitForFunction(() => window.CatanNet && window.__catan); await p.waitForTimeout(500);
  await p.evaluate(() => { if (window.COACH) COACH.closeOffer(); });
  await p.fill('#netName', 'Ann'); await p.fill('#netCode', '42'); await p.click('#joinBtn');
  ok(`${tag}: a 2-digit room code joins`, await p.waitForSelector('.code', { timeout: 4000 }).then(() => true, () => false), await p.evaluate(() => window.__joined || null));
  if (!(await p.evaluate(() => !!__catan.app.net))) { await p.evaluate(() => window.CatanNet.joinRoom('42')); await p.waitForTimeout(400); }
  await p.evaluate(() => document.querySelector('#leaveBtn').click()); await p.waitForTimeout(150);
  await p.evaluate(() => { const y = document.querySelector('.pf-dlg [data-a="1"]'); if (y) y.click(); });
  await p.waitForFunction(() => window.__left, null, { timeout: 5000 }); await p.waitForTimeout(400);
  const s = await p.evaluate(() => ({ net: !!__catan.app.net, code: !!document.querySelector('.code'), leave: !!document.querySelector('#leaveBtn') }));
  ok(`${tag}: after Leave the screen is out of the room`, !s.net && !s.code && !s.leave, s);
  // Cancel while the host hasn't answered yet, and into the same room again straight away
  await p.evaluate(() => { document.querySelector('#toast').hidden = true; });
  await p.fill('#netCode', '43'); await p.click('#joinBtn'); await p.waitForSelector('#leaveBtn', { timeout: 4000 });
  await p.evaluate(() => document.querySelector('#leaveBtn').click()); await p.waitForTimeout(150);
  await p.evaluate(() => { const y = document.querySelector('.pf-dlg [data-a="1"]'); if (y) y.click(); }); await p.waitForTimeout(250);
  const q = await p.evaluate(() => { const t = document.querySelector('#toast'); return { empty: !t.hidden && !t.textContent.trim(), net: !!__catan.app.net, busy: !!__catan.app.netBusy, join: !!document.querySelector('#joinBtn') }; });
  ok(`${tag}: Cancel while joining says nothing empty and is back at Join`, !q.empty && !q.net && !q.busy && q.join, q);
  await p.evaluate(() => { __catan.app.leaving = '42'; }); // the room being left is the one asked for again
  await p.fill('#netCode', '42'); await p.click('#joinBtn');
  ok(`${tag}: and into that room again at once`, await p.waitForSelector('.code', { timeout: 2500 }).then(() => true, () => false));
  await p.evaluate(() => { __catan.app.net = null; __catan.app.leaving = null; window.CatanNet.joinRoom('44', 'Ann'); }); await p.waitForTimeout(1500);
  const w = await p.evaluate(() => ({ table: document.body.classList.contains('at-table'), mine: !!(__catan.app.net && __catan.app.net.mine) }));
  ok(`${tag}: the table comes a moment before my own cards`, w.table && w.mine, w);
  ok(`${tag}: no page errors`, !errs.length, errs);
  await c.close();
}
await b.close(); srv.close(); console.log(bad ? bad + ' FAILED' : 'PASS'); process.exit(bad ? 1 : 0);
