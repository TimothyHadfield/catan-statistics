// Benchmark Hard, headless WebKit (Tim 2026-12-15): start from the Benchmark section, reload mid-game (resumes), finish the
// game (your seat played by Hard's choice), check the result panel, the series save, the replay, the game log,
// then "Next" gives deal 2 at the next turn place, and "Finish later" + Resume.
//   node tests/ui.bench.mjs <baseUrl> [outDir]      (serve the folder first)
import { createRequire } from 'node:module';
import path from 'node:path';
import os from 'node:os';
const require = createRequire(import.meta.url);
const pw = require(path.join(os.homedir(), '.claude/tools/node_modules/playwright'));
const [base, out] = process.argv.slice(2);
let bad = 0;
const check = (ok, msg) => { console.log((ok ? 'PASS ' : 'FAIL ') + msg); if (!ok) bad++; };
const shot = (p, name) => (out ? p.screenshot({ path: path.join(out, name) }) : null);
const playOut = (p, untilTurns) => p.evaluate(n => new Promise(res => {
  const C = window.__catan;
  const iv = setInterval(() => {
    const c = C.current();
    if (!c || c.g.phase === 'over' || (n && c.g.turns >= n)) { clearInterval(iv); res(c ? c.g.phase : null); return; }
    if (c.toAct.includes(c.seat)) { try { const s = JSON.parse(JSON.stringify(C.app.st)); s.players[c.seat].level = 'hard'; C.act(window.CatanAI.choose(s, c.seat, Math.random)); } catch (e) {} }
  }, 10);
}), untilTurns || 0);
const visible = (p, sel) => p.evaluate(s => { const e = document.querySelector(s); if (!e) return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.top >= 0 && r.bottom <= innerHeight; }, sel);
const overflow = p => p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);

const b = await pw.webkit.launch({ headless: true });
for (const [n, opts] of [['phone', { ...pw.devices['iPhone 15'], viewport: { width: 393, height: 659 } }], ['laptop', { viewport: { width: 1280, height: 800 } }]]) {
  const ctx = await b.newContext(opts);
  await ctx.addInitScript(() => { try { if (!sessionStorage.getItem('seeded')) { localStorage.clear(); localStorage.setItem('catan.settings', JSON.stringify({ speed: 'test' })); sessionStorage.setItem('seeded', '1'); } } catch (e) {} });
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto(base + '#bench'); await p.waitForTimeout(1200); // the Benchmark section (main menu, 2026-12-16)
  check(await visible(p, '#benchBtn'), `${n}: "Benchmark Hard" Start is on screen without scrolling`);
  await shot(p, `bench-${n}-panel.png`);
  await p.click('#benchBtn'); await p.waitForTimeout(400);
  let s = await p.evaluate(() => { const a = __catan.app; return { deal: a.bench && a.bench.deal, pos: a.st.order.indexOf(0) + 1, n: a.st.n, levels: a.st.players.map(P => P.kind + ':' + P.level).join(','), levers: !!document.querySelector('[data-lever="advisor"], [data-lever="weighted"]'), bar: (document.querySelector('.netbar .grow') || {}).textContent, mark: (document.querySelector('[data-pf-mark]') || {}).textContent }; });
  check(s.deal === 1 && s.pos === 1 && s.n === 4 && s.levels === 'human:medium,cpu:hard,cpu:hard,cpu:hard', `${n}: deal 1, you 1st of 4, three Hard: ${JSON.stringify(s)}`);
  check(!s.levers, `${n}: no Weighted / Advisor switches`);
  check(/Benchmark 1\/10/.test(s.bar || '') && /Challenge/.test(s.mark || ''), `${n}: bar "${s.bar}", header "${s.mark}"`);
  await playOut(p, 12);
  const before = await p.evaluate(() => ({ logN: __catan.app.st.logN, rec: __catan.app.rec.length }));
  await p.reload(); await p.waitForTimeout(1200);
  const after = await p.evaluate(() => ({ deal: __catan.app.bench && __catan.app.bench.deal, logN: __catan.app.st && __catan.app.st.logN, rec: __catan.app.rec.length }));
  check(after.deal === 1 && after.logN >= before.logN && after.rec >= before.rec && after.rec > 50, `${n}: reload resumes deal 1 (${JSON.stringify(before)} -> ${JSON.stringify(after)})`);
  const ph = await playOut(p, 0);
  check(ph === 'over', `${n}: game finished`);
  await p.waitForTimeout(500);
  const res = await p.evaluate(() => { const r = document.querySelector('.bench-res'); return r ? r.innerText : ''; });
  check(/Benchmark 1 of 10/.test(res) && /So far/.test(res) && /Hard in your seat: (\d+% wins|coming soon)/.test(res) && (/coming soon/.test(res) || /expected/.test(res)), `${n}: result panel: ${res.replace(/\s+/g, ' ').slice(0, 160)}`);
  await p.waitForTimeout(2500); // let the last dice fade
  check(await visible(p, '.bench-res b') && await visible(p, '#benchNext'), `${n}: result and Next visible without scrolling`);
  check(!(await overflow(p)), `${n}: no horizontal overflow`);
  await shot(p, `bench-${n}-result.png`);
  const store = await p.evaluate(() => {
    const S = JSON.parse(localStorage.getItem('catan.bench.hard')), R = JSON.parse(localStorage.getItem('catan.bench.hard.r1'));
    const back = CatanBench.replay(CatanEngine, R), strip = s => { const o = JSON.parse(JSON.stringify(s)); delete o.lk; delete o.gid; return JSON.stringify(o); };
    let log = null; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i), v = localStorage.getItem(k); if (v && v.includes('"m":"benchmark"')) log = v; }
    return { games: S.series[0].games.length, g: S.series[0].games[0], size: localStorage.getItem('catan.bench.hard.r1').length, same: strip(back) === strip(__catan.app.st), gameGone: !localStorage.getItem('catan.bench.hard.game'), log: log && /"c":1/.test(log) && /"bench":1/.test(log) && /"build":"hard@\d+"/.test(log) };
  });
  check(store.games === 1 && store.g.build && store.g.x, `${n}: series saved: ${JSON.stringify(store.g).slice(0, 120)}`);
  check(store.same, `${n}: replay rebuilds the final state (${store.size} bytes)`);
  check(store.gameGone, `${n}: game save cleared after it is written`);
  check(store.log, `${n}: game log has a benchmark challenge record with deal + build`);
  await p.click('#benchNext'); await p.waitForTimeout(400);
  s = await p.evaluate(() => ({ deal: __catan.app.bench && __catan.app.bench.deal, pos: __catan.app.st.order.indexOf(0) + 1 }));
  check(s.deal === 2 && s.pos === 2, `${n}: Next = deal 2, you 2nd: ${JSON.stringify(s)}`);
  await playOut(p, 3);
  await p.click('#quitBtn'); await p.waitForTimeout(300);
  check(await p.locator('#benchLater').isVisible(), `${n}: quit sheet offers Finish later`);
  await shot(p, `bench-${n}-quit.png`);
  await p.click('#benchLater'); await p.waitForTimeout(400);
  const lbl = await p.evaluate(() => [(document.querySelector('#benchBtn') || {}).textContent, (document.querySelector('#benchProg') || {}).textContent]);
  check(lbl[0] === 'Resume' && lbl[1] === '1/10', `${n}: back on the panel: ${lbl}`);
  await p.reload(); await p.waitForTimeout(1000);
  check(!(await p.evaluate(() => !!__catan.app.bench)), `${n}: set aside game does not reopen by itself`);
  await p.click('#benchBtn'); await p.waitForTimeout(400);
  s = await p.evaluate(() => ({ deal: __catan.app.bench && __catan.app.bench.deal, turns: __catan.app.st.turns }));
  check(s.deal === 2 && s.turns >= 3, `${n}: Resume = deal 2 where it was: ${JSON.stringify(s)}`);
  check(!errs.length, `${n}: no page errors ${errs.slice(0, 3).join(' | ')}`);
  await ctx.close();
}
// game 10 of a series: "Final", then "Start new benchmark" = series 2 on deal 11 (Tim: no optional games 11-20)
{
  const ctx = await b.newContext({ ...pw.devices['iPhone 15'], viewport: { width: 393, height: 659 } });
  await ctx.addInitScript(() => { try { if (!sessionStorage.getItem('seeded')) { localStorage.clear(); localStorage.setItem('catan.settings', JSON.stringify({ speed: 'test' }));
    const games = []; for (let d = 1; d <= 9; d++) games.push({ deal: d, build: 'hard@5', won: d === 3, place: d === 3 ? 1 : 3, vp: 7, t: 1, x: { got: 50, town: 3 } });
    localStorage.setItem('catan.bench.hard', JSON.stringify({ v: 1, level: 'hard', series: [{ n: 1, games }] })); sessionStorage.setItem('seeded', '1'); } } catch (e) {} });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(base + '#bench'); await p.waitForTimeout(1200);
  check((await p.textContent('#benchProg')) === '9/10', 'series of 9: panel shows 9/10');
  await p.click('#benchBtn'); await p.waitForTimeout(300);
  check(await p.evaluate(() => __catan.app.bench.deal === 10 && __catan.app.st.order.indexOf(0) === 1), 'deal 10, you 2nd');
  await playOut(p, 0); await p.waitForTimeout(2500);
  const res = await p.evaluate(() => document.querySelector('.bench-res').innerText);
  // 2026-12-16 (Tim: "It was unclear when I was done"): "Benchmark complete", final numbers, See full review
  check(/Benchmark complete/.test(res) && /wins/.test(res) && /even/.test(res) && /See full review/.test(res) && /Start new/.test(res), 'game 10: ' + res.replace(/\s+/g, ' ').slice(0, 160));
  check(await visible(p, '.bench-done .bd-h') && await visible(p, '#benchReview'), 'game 10: "Benchmark complete" and See full review on screen without scrolling');
  await shot(p, 'bench-phone-final.png');
  await p.click('#benchNext'); await p.waitForTimeout(300);
  const s = await p.evaluate(() => ({ deal: __catan.app.bench.deal, series: JSON.parse(localStorage.getItem('catan.bench.hard')).series.map(x => x.games.length) }));
  check(s.deal === 11 && JSON.stringify(s.series) === '[10,0]', 'new benchmark = series 2 on deal 11: ' + JSON.stringify(s));
  check(!errs.length, 'no page errors ' + errs.join(' | '));
  await ctx.close();
}
await b.close();
console.log(bad ? bad + ' FAILED' : 'all passed');
process.exit(bad ? 1 : 0);
