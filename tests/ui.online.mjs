// Two phones, one online room, against the real free Firebase project (th-board-games):
//   node tests/ui.online.mjs <baseUrl> [outDir]      (TRADE=ask|open|none: with that Trading house rule; RELOAD=1: the host's page reloads three times)
// Host makes a 3-player room (host, an "Online friend" seat, one computer), the friend joins by
// code, both play a whole game. Each side's moves come from the Medium computer looking only at
// that phone's own screen (public table + own hand), sent through the same act() the buttons use.
// Fails on console/page errors, a phone seeing another seat's hidden cards, or no finish.
import { createRequire } from 'node:module';
import path from 'node:path';
import os from 'node:os';
const require = createRequire(import.meta.url);
const pw = require(path.join(os.homedir(), '.claude/tools/node_modules/playwright'));
const base = process.argv[2] || 'http://127.0.0.1:18500/';
const out = process.argv[3] || '.';
const errors = [], commits = [];
const browser = await pw.webkit.launch({ headless: true });
async function open(tag, name) {
  const ctx = await browser.newContext({ ...pw.devices['iPhone 15'] });
  await ctx.addInitScript(([nm, trade]) => { try { if (!localStorage.getItem('catan.settings')) localStorage.setItem('catan.settings', JSON.stringify({ speed: 'test', n: 3, seats: ['human', 'online', 'medium'], netName: nm, ...(trade ? { trade } : {}) })); } catch (e) {} }, [name, process.env.TRADE || '']);
  // every picture this phone shows: [ms, version, log length, who must act]; and its log lines by number, to see one change or go
  await ctx.addInitScript(() => { const t0 = Date.now(), T = window.__trace = [], L = window.__lines = {}; window.__changed = []; let was = '';
    setInterval(() => { const n = window.__catan && window.__catan.app.net; if (!n || !n.pub) return; const k = [n.v, n.pub.logN || 0, (n.toAct || []).join()].join('|'); if (k === was) return; was = k;
      T.push([Date.now() - t0, n.v, n.pub.logN || 0, (n.toAct || []).join()]);
      for (const e of n.pub.log) { const s = JSON.stringify(e); if (L[e.n] && L[e.n] !== s) window.__changed.push([L[e.n], s]); L[e.n] = s; } }, 15); });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => { if (!/firestore\.googleapis\.com.*channel/.test(e.message)) errors.push(tag + ' pageerror: ' + e.message + ' ' + String(e.stack).replace(/\s+/g, ' ').slice(0, 400)); });
  // transactions (a goodbye is one): each answer is kept and judged at the end, so the browser's own line about it isn't
  page.on('response', async (r) => { if (!/documents:commit/.test(r.url()) || r.request().method() !== 'POST') return; const c = { tag, at: Date.now(), s: r.status(), why: '' }; commits.push(c); if (c.s !== 200) c.why = (await r.text().catch((e) => String(e))).replace(/\s+/g, ' ').slice(0, 300); });
  page.on('console', (m) => { if (m.type() === 'error' && !/documents:commit/.test(m.location().url)) errors.push(tag + ' console: ' + m.text() + ' @ ' + m.location().url.replace(/([?&](?:key|token|gsessionid|SID)=)[^&]*/gi, '$1..')); });
  page.on('requestfailed', (r) => { const u = r.url(); if (!/firestore\.googleapis\.com.*(Listen|Write)\/channel/.test(u)) errors.push(tag + ' failed: ' + u); });
  await page.goto(base + '#online', { waitUntil: 'load' }); // the Online section (main menu, 2026-12-16)
  await page.waitForFunction(() => !!window.CatanNet, null, { timeout: 30000 });
  return page;
}
const host = await open('host', 'Tim');
const friend = await open('friend', 'Sam');
const t0 = Date.now();
let step = 'making the room';
const state = (p) => p.evaluate(() => { const n = window.__catan && window.__catan.app.net; return { at: new Date().toISOString().slice(11, 23), net: n && { v: n.v, status: n.status, isHost: n.isHost, mySeat: n.mySeat, toAct: n.toAct, sending: !!n.sending, problem: n.problem || null, mine: !!n.mine, logN: n.pub && n.pub.logN, phase: n.pub && n.pub.phase, cur: n.pub && n.pub.cur }, drv: window.__drv, last: window.__trace.slice(-8), changed: window.__changed }; }).catch((e) => String(e));
try {
  await host.click('#startBtn');               // "Make room"
  await host.waitForSelector('.code', { timeout: 30000 });
  const code = (await host.textContent('.code')).trim();
  console.log('room', code);
  await friend.fill('#netCode', code.toLowerCase());
  await friend.click('#joinBtn');
  await friend.waitForSelector('.code', { timeout: 30000 });
  await host.waitForFunction(() => window.__catan.app.net && window.__catan.app.net.seats.filter((s) => s.kind === 'human').length === 2, null, { timeout: 30000 });
  await host.screenshot({ path: path.join(out, 'online-lobby-host.png') });
  await friend.screenshot({ path: path.join(out, 'online-lobby-friend.png') });
  await host.click('#netStart');
  // both phones play: a timer in each page moves for that phone's seat when it is its turn
  const driver = () => {
    const C = window.__catan; window.__drv = { asks: 0, prices: 0, moves: 0, leaks: [], over: false };
    setInterval(() => {
      const c = C.current(); if (!c || !c.online) return;
      const g = c.g, me = c.seat;
      g.players.forEach((P, i) => { if (i !== me && (Array.isArray(P.res) || Array.isArray(P.dev)) &&!window.__drv.leaks.includes(i)) window.__drv.leaks.push(i); });
      if (g.phase === 'over') { window.__drv.over = true; return; }
      if (!c.toAct.includes(me) || C.app.net.sending) return;
      // the computer's robber step sums every hand; a phone only knows the others' card COUNTS, so give it those
      const view = JSON.parse(JSON.stringify(g));
      view.players.forEach((P) => { if (typeof P.res === 'number') P.res = [P.res, 0, 0, 0, 0]; });
      let a; try { a = window.CatanAI.choose(view, me, Math.random); } catch (e) { window.__drv.err = String(e); return; }
      window.__drv.moves++; if (a.t === 'ask') window.__drv.asks++; if (a.want) window.__drv.prices++; C.act(a);
    }, 250);
  };
  await host.evaluate(driver); await friend.evaluate(driver);
  let shot = false;
  // RELOAD=1: the host's page reloads just after the friend moved (the host may hold that move for 20 s before the room is written).
  // No log line either phone had may change or go, the friend's table never goes back, and both go on soon (online.js before
  // e980ca45: the move lost, about 45 s of waiting). The host's first picture is the server's older table, until its own copy is read.
  if (process.env.RELOAD) for (const round of [1, 2, 3]) {
    const at = (p) => p.evaluate(() => { const n = window.__catan.app.net; return n && n.pub ? n.pub.logN || 0 : -1; });
    step = `reload ${round}: a move of the friend reaches the host`;
    const last = () => Math.max(0, ...Object.values(window.__lines).map((s) => JSON.parse(s)).filter((e) => e.p === 1).map((e) => e.n));
    await host.evaluate((f) => { window.__last = new Function('return (' + f + ')()'); window.__from = window.__last(); }, last.toString());
    await host.waitForFunction(() => window.__last() > window.__from, null, { timeout: 120000, polling: 15 });
    const [h0, f0] = [await at(host), await at(friend)], most = Math.max(h0, f0), t = Date.now();
    const had = await host.evaluate(() => window.__lines), hadF = await friend.evaluate(() => window.__lines), cut = await friend.evaluate(() => window.__trace.length);
    step = `reload ${round}: the host's page comes back`;
    await host.reload({ waitUntil: 'load' });
    await host.waitForFunction(() => { const n = window.__catan && window.__catan.app.net; return n && n.pub && n.mine; }, null, { timeout: 60000 });
    const h1 = await at(host), back = Date.now() - t; await host.evaluate(driver);
    step = `reload ${round}: the host's table is at ${most} again`;
    await host.waitForFunction((n) => window.__catan.app.net.pub.logN >= n, most, { timeout: 120000, polling: 15 });
    const full = Date.now() - t;
    step = `reload ${round}: the friend's table goes past ${most}`;
    await friend.waitForFunction((n) => window.__catan.app.net.pub.logN > n, most, { timeout: 120000 });
    const on = Date.now() - t, now = await host.evaluate(() => window.__lines), nowF = await friend.evaluate(() => window.__lines), ft = (await friend.evaluate(() => window.__trace)).slice(Math.max(0, cut - 1));
    const lost = Object.keys(had).filter((n) => now[n] && now[n] !== had[n]).concat(Object.keys(hadF).filter((n) => now[n] && now[n] !== hadF[n])), fell = ft.some((x, i) => i && x[2] < ft[i - 1][2]);
    const changed = await friend.evaluate(() => window.__changed.length), seen = Object.keys(had).filter((n) => now[n]).length;
    const line = `reload ${round}: the host saw ${h0}, the friend ${f0}; first picture after ${back} ms at ${h1}, whole again after ${full} ms; the friend goes on after ${on} ms; ${seen} of ${Object.keys(had).length} older lines compared, other now: ${lost.join() || 'none'}`;
    console.log(line); console.log('  host', JSON.stringify(await host.evaluate(() => window.__trace.slice(0, 5))), 'friend', JSON.stringify(ft.slice(0, 5)));
    if (lost.length || fell || changed || !seen) errors.push(`moves taken back (lines ${lost.length}, friend fell ${fell}, friend's lines changed ${changed}): ` + line + ' ' + JSON.stringify(lost.slice(0, 2).map((n) => [had[n] || hadF[n], now[n], nowF[n]])));
    if (full > 10000 || on > 25000) errors.push('stuck: ' + line);
  }
  step = 'the rest of the game';
  while (Date.now() - t0 < 20 * 60000) {
    await host.waitForTimeout(3000);
    const [h, f] = [await host.evaluate(() => window.__drv), await friend.evaluate(() => window.__drv)];
    if (!shot && h.moves + f.moves > 20) { shot = true; await host.screenshot({ path: path.join(out, 'online-game-host.png') }); await friend.screenshot({ path: path.join(out, 'online-game-friend.png') }); }
    if (h.over && f.over) break;
  }
  const [h, f] = [await host.evaluate(() => window.__drv), await friend.evaluate(() => window.__drv)];
  if (h.leaks.length) errors.push('host sees hidden cards of seats ' + h.leaks);
  if (f.leaks.length) errors.push('friend sees hidden cards of seats ' + f.leaks);
  if (!(h.over && f.over)) errors.push('game did not finish on both phones');
  await host.screenshot({ path: path.join(out, 'online-over-host.png') });
  await friend.screenshot({ path: path.join(out, 'online-over-friend.png') });
  console.log(JSON.stringify({ code, hostMoves: h.moves, friendMoves: f.moves, asks: [h.asks, f.asks], prices: [h.prices, f.prices], over: h.over && f.over, minutes: +((Date.now() - t0) / 60000).toFixed(1) }));
  step = 'leaving'; const bye = Date.now();
  await friend.click('#leaveBtn').catch(() => {});
  await host.click('#leaveBtn').catch(() => {});
  await host.waitForTimeout(8000);
  const gone = [await host.evaluate(() => !window.__catan.app.net), await friend.evaluate(() => !window.__catan.app.net)];
  console.log('left:', JSON.stringify(gone), 'transactions:', JSON.stringify(commits.map((c) => [c.tag, c.at - bye, c.s, c.why])));
  if (gone.includes(false)) errors.push('still in the room after Leave: host, friend ' + gone);
  // both leave at once, so one goodbye can find the room just changed by the other (FAILED_PRECONDITION or ABORTED): the library tries again, and that one must get through
  commits.forEach((c, i) => { if (c.s !== 200 && !(/FAILED_PRECONDITION|ABORTED/.test(c.why) && commits.slice(i + 1).some((d) => d.tag === c.tag && d.s === 200))) errors.push(`${c.tag}: a transaction was refused and none came after it: ${c.s} ${c.why}`); });
} catch (e) { errors.push(`run, ${step}: ` + String(e).slice(0, 300)); console.log('host', JSON.stringify(await state(host))); console.log('friend', JSON.stringify(await state(friend))); }
await browser.close();
console.log(JSON.stringify({ errors }, null, 1));
if (errors.length) process.exit(1);
