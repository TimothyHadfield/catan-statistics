// The look-ahead on the page (docs/look-live-plan.md), headless: a laptop gets the extra choice by itself after the short timing, three of them
// play at Fast with no wait over 15 s between your turns, a reload in the middle goes on, and with its worker dead v5.1 plays on.
// A phone never gets the choice and never starts the worker, also when the saved seats name it.
//   node tests/ui.look.mjs <baseUrl> [outDir] [rounds] [chromium|webkit]      (serve the folder first)
import { createRequire } from 'node:module';
import path from 'node:path';
import os from 'node:os';
const require = createRequire(import.meta.url);
const pw = require(path.join(os.homedir(), '.claude/tools/node_modules/playwright'));
const [base, out, rounds, engine] = process.argv.slice(2);
let bad = 0;
const check = (ok, msg) => { console.log((ok ? 'PASS ' : 'FAIL ') + msg); if (!ok) bad++; };
const shot = (p, name) => (out ? p.screenshot({ path: path.join(out, name) }) : null);
const overflow = p => p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
const chips = p => p.evaluate(() => [...document.querySelectorAll('.opp .lv')].map(e => e.textContent).join(','));
const has = p => p.evaluate(() => !!document.querySelector('select[data-seat="1"] option[value="ahead"]:not(:disabled)'));
// plays the person's moves at once; adds up, between two of your turns, the time in which you had nothing to do
const play = (p, turns) => p.evaluate(n => new Promise(res => {
  const C = window.__catan, t0 = performance.now(), g0 = C.current().g.turns, waits = []; let wait = 0, last = t0, was = true, first = true;
  const iv = setInterval(() => {
    const now = performance.now(), c = C.current(), dt = now - last; last = now;
    const ok = document.querySelector('#notice [data-nt="ok"]'); if (ok) ok.click(); // "Blue robbed you": the computers wait for OK (2026-12-31)
    if (!c || c.g.phase === 'over' || c.g.turns >= g0 + n || now - t0 > 560000) { clearInterval(iv); res({ phase: c && c.g.phase, turns: c && c.g.turns, waits }); return; }
    const mine = (c.g.phase === 'setup' ? c.g.order[c.g.step] : c.g.turn) === c.seat; // the placing of the first towns has turns too
    if (mine) { if (!was) { if (!first) waits.push(Math.round(wait)); first = false; } wait = 0; } was = mine;
    if (c.toAct.includes(c.seat)) { try { const s = JSON.parse(JSON.stringify(C.app.st)); s.players[c.seat].level = 'hard'; C.act(window.CatanAI.choose(s, c.seat, Math.random)); } catch (e) {} } else wait += dt;
  }, 10);
}), turns);

for (const [n, opts, eng] of [['laptop', { viewport: { width: 1280, height: 800 } }, engine || 'chromium'], ['phone', { ...pw.devices['iPhone 15'], viewport: { width: 393, height: 659 } }, 'webkit']]) {
  const b = await pw[eng].launch({ headless: true }), ctx = await b.newContext(opts);
  await ctx.addInitScript(seats => {
    try { if (!sessionStorage.getItem('seeded')) { localStorage.clear(); localStorage.setItem('catan.settings', JSON.stringify({ speed: 'fast', n: 4, seats })); sessionStorage.setItem('seeded', '1'); } } catch (e) {}
    const W0 = window.Worker; window.__far = [];
    window.Worker = function (url, o) { const w = new W0(url, o); if (/look-lead/.test(url)) window.__far.push(w); return w; };
  }, ['human', n === 'phone' ? 'ahead' : 'expert', n === 'phone' ? 'ahead' : 'expert', n === 'phone' ? 'ahead' : 'expert', 'medium', 'medium']);
  const p = await ctx.newPage(), errs = [], warns = [];
  p.on('pageerror', e => errs.push(e.message));
  p.on('response', r => { if (r.status() >= 400) errs.push(r.status() + ' ' + r.url()); });
  p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); if (m.type() === 'warning') warns.push(m.text()); });
  await p.goto(base + '#play'); await p.waitForTimeout(800);
  if (n === 'phone') {
    await p.waitForTimeout(6000); const o = await p.evaluate(() => document.querySelector('select[data-seat="1"] option:checked').textContent);
    check(!(await has(p)) && o === 'Computer · Expert v5.2', `phone: no such choice, the seat shows ${o}`);
    await shot(p, 'look-phone-newgame.png'); check(!(await overflow(p)), 'phone: no sideways overflow');
    await p.click('#startBtn'); await p.waitForTimeout(4000);
    check(await chips(p) === 'E v5.2,E v5.2,E v5.2' && await p.evaluate(() => !window.__far.length && !__catan.app.st.players.some(P => P.ahead)), `phone: the game has plain ${await chips(p)}, its worker never started`);
  } else {
    check(!(await has(p)), 'laptop: not offered before the timing');
    const t = Date.now(); let ok = false; while (!(ok = await has(p)) && Date.now() - t < 30000) await p.waitForTimeout(100);
    check(ok, `laptop: offered by itself after ${((Date.now() - t) / 1000 + 0.8).toFixed(1)} s`);
    for (const s of [1, 2, 3]) await p.selectOption(`select[data-seat="${s}"]`, 'ahead');
    await p.evaluate(() => document.querySelector('select[data-seat="3"]').scrollIntoView({ block: 'center' })); await shot(p, 'look-laptop-newgame.png');
    check(!(await overflow(p)), 'laptop: no sideways overflow (new game)');
    const cut = await p.evaluate(() => { const s = document.querySelector('select[data-seat="1"]'), c = getComputedStyle(s), x = document.createElement('canvas').getContext('2d'); x.font = c.font; return s.clientWidth - parseFloat(c.paddingLeft) - parseFloat(c.paddingRight) - x.measureText(s.selectedOptions[0].textContent).width; });
    check(cut >= 0, `laptop: the choice fits its box (${cut.toFixed(0)} px left)`);
    const rule = t => p.evaluate(async t => { const C = window.__catan; C.goTab('settings'); await new Promise(f => setTimeout(f, 150)); const s = document.querySelector('#tradeSel'); s.value = t; s.dispatchEvent(new Event('change', { bubbles: true })); C.goTab('play'); await new Promise(f => setTimeout(f, 250)); return document.querySelector('select[data-seat="1"] option:checked').textContent; }, t);
    const open = await rule('open'); check(!(await has(p)) && open === 'Computer · Expert v5.2', `laptop: Open table: not offered, the seat shows ${open}`);
    const std = await rule('standard'); check(await has(p) && std === 'Computer · Master', `laptop: Standard again: ${std}`);
    await p.click('#startBtn'); await p.waitForTimeout(300);
    check(await chips(p) === 'Master,Master,Master', `laptop: the table shows ${await chips(p)}`);
    const r1 = await play(p, 4 * (+rounds || 4)); await p.waitForTimeout(100); await shot(p, 'look-laptop-game.png');
    check(!(await overflow(p)), 'laptop: no sideways overflow (game)');
    check(await chips(p) === 'Master,Master,Master', `laptop: after ${r1.turns} turns the table shows ${await chips(p)}`);
    check(r1.waits.length > 1 && Math.max(...r1.waits) < 15000, `laptop: waits between your turns, ms: ${r1.waits.join(' ')}`);
    const n0 = await p.evaluate(() => __catan.app.st.logN);
    await p.reload(); await p.waitForTimeout(1000); await p.evaluate(() => __catan.goTab('play')); await p.waitForTimeout(400);
    const n1 = await p.evaluate(() => [__catan.app.st.logN, __catan.app.st.players.filter(P => P.ahead).length]); check(n1[0] >= n0 && n1[1] === 3, `laptop: a reload goes on (log ${n0} -> ${n1[0]})`);
    const r2 = await play(p, 12); /* 8 turns can hold no full wait between two of yours */ check((r2.waits.length > 0 || r2.phase === 'over') && r2.waits.every(w => w < 15000) && /Master/.test(await chips(p)), `laptop: after the reload ${await chips(p)}, waits ${r2.waits.join(' ')} (${r2.phase}, turn ${r2.turns})`);
    check(!warns.length, `laptop: no fallbacks ${warns.slice(0, 2).join(' / ')}`);
    await p.evaluate(() => window.__far.forEach(w => w.terminate())); const r3 = await play(p, 12);
    check((r3.waits.length > 0 || r3.phase === 'over') && r3.waits.every(w => w < 15000) && /v5\.1/.test(await chips(p)), `laptop: with the worker dead ${await chips(p)}, waits ${r3.waits.join(' ')} (${r3.phase}, turn ${r3.turns})`);
  }
  check(!errs.length, `${n}: no console errors ${errs.slice(0, 3).join(' | ')}`);
  await b.close();
}
console.log(bad ? bad + ' FAILED' : 'ALL PASS');
process.exit(bad ? 1 : 0);
