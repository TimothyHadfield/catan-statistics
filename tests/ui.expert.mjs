// Expert computer on the page, headless WebKit at 393 px and 1280 px: "Computer · Expert" in the seat menu, a game
// vs 3 Experts played to the end (your seat played by Hard's choice), every Expert move timed in its Web Worker
// (round trip, ms), no fallbacks to Hard, the game log records the Expert build tag, and the speed-test page runs.
// With the friendly robber on, so Expert v4.2 plays (v5.0: tests/ui.own-expert.mjs).
//   node tests/ui.expert.mjs <baseUrl> [outDir]      (serve the folder first)
import { createRequire } from 'node:module';
import path from 'node:path';
import os from 'node:os';
const require = createRequire(import.meta.url);
const pw = require(path.join(os.homedir(), '.claude/tools/node_modules/playwright'));
const [base, out] = process.argv.slice(2);
let bad = 0;
const check = (ok, msg) => { console.log((ok ? 'PASS ' : 'FAIL ') + msg); if (!ok) bad++; };
const shot = (p, name) => (out ? p.screenshot({ path: path.join(out, name) }) : null);
const q = (a, f) => a[Math.min(a.length - 1, Math.floor(f * a.length))];
const visible = (p, sel) => p.evaluate(s => { const e = document.querySelector(s); if (!e) return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.top >= 0 && r.bottom <= innerHeight; }, sel);
const overflow = p => p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);

const b = await pw.webkit.launch({ headless: true });
for (const [n, opts] of [['phone', { ...pw.devices['iPhone 15'], viewport: { width: 393, height: 659 } }], ['laptop', { viewport: { width: 1280, height: 800 } }]]) {
  const ctx = await b.newContext(opts);
  await ctx.addInitScript(() => {
    try { if (!sessionStorage.getItem('seeded')) { localStorage.clear(); localStorage.setItem('catan.settings', JSON.stringify({ speed: 'test', n: 4, friendly: true, seats: ['human', 'expert', 'expert', 'expert', 'medium', 'medium'] })); sessionStorage.setItem('seeded', '1'); } } catch (e) {}
    // time every question to the Expert worker (round trip as the page sees it, and thinking time inside it)
    const W0 = window.Worker; window.__xt = [];
    if (W0) window.Worker = function (url, o) {
      const w = new W0(url, o), t = new Map(), post = w.postMessage.bind(w);
      w.postMessage = d => { if (d && d.id) t.set(d.id, performance.now()); post(d); };
      w.addEventListener('message', ev => { const s = t.get(ev.data && ev.data.id); if (s != null) window.__xt.push({ rt: performance.now() - s, think: ev.data.ms, err: ev.data.error || null }); });
      return w;
    };
  });
  const p = await ctx.newPage(); const errs = [], warns = [];
  p.on('pageerror', e => errs.push(e.message));
  p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); if (m.type() === 'warning' && /Expert/.test(m.text())) warns.push(m.text()); });
  await p.goto(base + '#play'); await p.waitForTimeout(1200);
  const opt = await p.evaluate(() => [...document.querySelectorAll('select[data-seat="1"] option')].map(o => o.textContent + (o.selected ? '*' : '')));
  check(opt.includes('Computer · Expert v4.2*'), `${n}: seat menu has "Computer · Expert v4.2" (picked): ${opt.join(' | ')}`);
  // the phone's New game panel already scrolled to reach the seat rows before Expert (board on top): checked on laptop only
  if (n === 'laptop') check(await visible(p, 'select[data-seat="3"]') && await visible(p, '#startBtn'), `${n}: seats and Start on screen without scrolling`);
  else { await p.evaluate(() => document.querySelector('select[data-seat="3"]').scrollIntoView({ block: 'center' })); await shot(p, `expert-${n}-seats.png`); }
  check(!(await overflow(p)), `${n}: no sideways overflow`);
  await shot(p, `expert-${n}-newgame.png`);
  await p.click('#startBtn'); await p.waitForTimeout(300);
  const lv = await p.evaluate(() => __catan.app.st.players.map(P => P.kind + ':' + P.level).join(','));
  check(lv === 'human:medium,cpu:expert,cpu:expert,cpu:expert', `${n}: table ${lv}`);
  let shotMid = false;
  const t0 = Date.now();
  const phase = await p.evaluate(() => new Promise(res => {
    const C = window.__catan;
    const iv = setInterval(() => {
      const c = C.current();
      if (!c || c.g.phase === 'over') { clearInterval(iv); res(c ? c.g.phase : null); return; }
      if (c.toAct.includes(c.seat)) { try { const s = JSON.parse(JSON.stringify(C.app.st)); s.players[c.seat].level = 'hard'; C.act(window.CatanAI.choose(s, c.seat, Math.random)); } catch (e) {} }
    }, 10);
  }));
  check(phase === 'over', `${n}: game played to the end (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
  await p.waitForTimeout(500);
  await shot(p, `expert-${n}-end.png`);
  const xt = await p.evaluate(() => window.__xt);
  const rt = xt.map(x => x.rt).sort((a, c) => a - c), th = xt.map(x => x.think || 0).sort((a, c) => a - c);
  console.log(`${n}: ${xt.length} Expert moves in the worker; round trip ms p50 ${q(rt, 0.5).toFixed(1)} p95 ${q(rt, 0.95).toFixed(1)} max ${rt[rt.length - 1].toFixed(1)}; thinking p95 ${q(th, 0.95).toFixed(1)}`);
  check(xt.length > 100 && xt.every(x => !x.err), `${n}: ${xt.length} worker moves, no worker errors`);
  check(q(rt, 0.95) <= 1500, `${n}: 95% of Expert moves within 1.5 s (${q(rt, 0.95).toFixed(0)} ms)`);
  check(!warns.length, `${n}: no fallbacks to Hard ${warns.slice(0, 2).join(' / ')}`);
  const g = await p.evaluate(() => Object.keys(localStorage).map(k => localStorage.getItem(k)).join('\n').match(/expert@v[\d.]+\/b\d+\/s[\d.]+\/\w+/));
  check(!!g, `${n}: game log has the build tag ${g && g[0]}`);
  check(!errs.length, `${n}: no console errors ${errs.slice(0, 3).join(' | ')}`);
  if (n === 'phone') { // the speed-test page Tim opens on his iPhone
    await p.goto(base + 'speed.html'); await p.waitForTimeout(500);
    check(await visible(p, '#go'), 'speed page: Start on screen');
    await p.click('#go');
    await p.waitForFunction(() => window.__speed, null, { timeout: 300000 });
    const sp = await p.evaluate(() => window.__speed);
    console.log('speed page (WebKit 393 px, this laptop):', JSON.stringify(sp));
    check(sp.n > 50 && sp.p95 <= 1500, `speed page: ${sp.n} moves, p95 ${Math.round(sp.p95)} ms`);
    await shot(p, 'expert-speed-phone.png');
  }
  await ctx.close();
}
await b.close();
console.log(bad ? bad + ' FAILED' : 'ALL PASS');
process.exit(bad ? 1 : 0);
