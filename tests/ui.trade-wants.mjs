// Trade preferences ("want" button): a computer offers you 1 wheat + 1 ore for 2 wood.
//   node tests/ui.trade-wants.mjs <baseUrl> <outDir>      (run from the project root)
// A) no wants: the offer shows Accept.  B) want brick only: the offer is declined for you (your answer = no).
// C) want ore: the offer stays, Accept shown.  Phone 393 + laptop 1440; star on wanted cards; hand fits.
import { createRequire } from 'node:module';
import path from 'node:path';
import os from 'node:os';
const require = createRequire(import.meta.url);
const pw = require(path.join(os.homedir(), '.claude/tools/node_modules/playwright'));
const [base, outDir] = process.argv.slice(2);
const E = require(path.resolve('js/engine.js')), AI = require(path.resolve('js/ai.js'));
function mulberry(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
let st = E.newGame(['You', 'Bartholomew', 'Maxi', 'Chris'].map(n => ({ name: n, kind: 'cpu', level: 'hard' })), { board: 'random' }, 5);
const r = mulberry(9); let g = 0;
while (!(st.turns >= 12 && st.turn === 1 && st.phase === 'main')) { const p = E.actors(st)[0]; st = E.apply(st, p, AI.choose(st, p, r)); if (++g > 200000) throw new Error('no turn'); }
st.players[0].kind = 'human'; st.players[0].res = [3, 1, 1, 0, 0]; st.players[1].res = [0, 0, 1, 2, 2];
st = E.apply(st, 1, { t: 'offer', give: [0, 0, 0, 1, 1], get: [2, 0, 0, 0, 0] });
const b = await pw.webkit.launch({ headless: true });
let bad = 0;
const check = (name, ok, info) => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${info ? ' ' + JSON.stringify(info) : ''}`); };
for (const [vp, opts] of [['phone', { ...pw.devices['iPhone 15'], viewport: { width: 393, height: 659 } }], ['laptop', { viewport: { width: 1440, height: 900 } }]]) {
  for (const [label, want] of [['none', null], ['brick', 1], ['ore', 4]]) {
    const ctx = await b.newContext(opts);
    // normal speed: computers wait, so the offer stays open while we look
    await ctx.addInitScript(s => { if (!sessionStorage.getItem('s')) { localStorage.setItem('catan.game', s); localStorage.setItem('catan.settings', JSON.stringify({ speed: 'normal' })); sessionStorage.setItem('s', '1'); } }, JSON.stringify(st));
    const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(String(e)));
    await page.goto(base + '#play'); await page.waitForSelector('[data-ans="1"]', { timeout: 10000 });
    if (want != null) { await page.click('[data-want]'); await page.click(`[data-wantr="${want}"]`); await page.click('[data-want]'); }
    await page.waitForTimeout(300);
    const m = await page.evaluate(() => { const c = window.__catan.current(), o = c.g.offer; return { accept: !!document.querySelector('[data-ans="1"]'), myResp: o ? o.resp[0] : 'no offer', stars: document.querySelectorAll('#mine .wt-star').length,
      fits: [...document.querySelectorAll('.hand > *')].every(x => { const q = x.getBoundingClientRect(); return q.left >= 0 && q.right <= innerWidth + 0.5; }) }; });
    await page.screenshot({ path: `${outDir}/wants-${vp}-${label}.png` });
    const expectDecline = label === 'brick';
    const ok = m.fits && !errs.length && (expectDecline ? !m.accept && m.myResp !== null && m.myResp !== true : m.accept && m.myResp === null) && m.stars === (want != null ? 1 : 0);
    check(`${vp} want=${label}: ${expectDecline ? 'declined for you' : 'offer shown'}`, ok, { ...m, errs });
    await ctx.close();
  }
}
// Auto-preference (Settings): hand 3 wood 1 brick 1 sheep 0 wheat 0 ore → wants wheat + ore → the offer shows.
// Hand 3/1/1/2/3 (every build covered) → wants nothing → the offer is declined.
for (const [label, hand, decline] of [['auto-needs', [3, 1, 1, 0, 0], false], ['auto-covered', [3, 1, 1, 2, 3], true]]) {
  const s2 = JSON.parse(JSON.stringify(st)); s2.players[0].res = hand;
  const ctx = await b.newContext({ ...pw.devices['iPhone 15'], viewport: { width: 393, height: 659 } });
  await ctx.addInitScript(s => { if (!sessionStorage.getItem('s')) { localStorage.setItem('catan.game', s); localStorage.setItem('catan.settings', JSON.stringify({ speed: 'normal' })); sessionStorage.setItem('s', '1'); } }, JSON.stringify(s2));
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(String(e)));
  // switched on with the "auto" button beside the cards (not Settings)
  await page.goto(base + '#play'); await page.waitForSelector('[data-ans="1"]', { timeout: 10000 }); await page.click('[data-autowant]'); await page.waitForTimeout(500);
  const m = await page.evaluate(() => { const o = window.__catan.current().g.offer; return { accept: !!document.querySelector('[data-ans="1"]'), myResp: o ? o.resp[0] : 'no offer', hollow: document.querySelectorAll('#mine .wt-star.auto').length }; });
  await page.screenshot({ path: `${outDir}/wants-${label}.png` });
  const ok = !errs.length && (decline ? !m.accept && m.myResp !== null && m.myResp !== true && m.hollow === 0 : m.accept && m.myResp === null && m.hollow === 2);
  check(`phone ${label}: ${decline ? 'declined' : 'shown'}`, ok, { ...m, errs });
  await ctx.close();
}
// Block: tap ⊘ on Bartholomew's card → his offer is declined, whatever it gives; ⊘ shows as on; others unaffected.
for (const [vp, opts] of [['phone', { ...pw.devices['iPhone 15'], viewport: { width: 393, height: 659 } }], ['laptop', { viewport: { width: 1440, height: 900 } }]]) {
  const ctx = await b.newContext(opts);
  await ctx.addInitScript(s => { if (!sessionStorage.getItem('s')) { localStorage.setItem('catan.game', s); localStorage.setItem('catan.settings', JSON.stringify({ speed: 'normal' })); sessionStorage.setItem('s', '1'); } }, JSON.stringify(st));
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(String(e)));
  await page.goto(base + '#play'); await page.waitForSelector('[data-ans="1"]', { timeout: 10000 });
  const fitsBefore = await page.evaluate(() => [...document.querySelectorAll('.opp .blk')].every(x => { const q = x.getBoundingClientRect(), o = x.closest('.opp').getBoundingClientRect(); return q.width > 0 && q.right <= o.right + 1; }));
  await page.click('[data-block="1"]'); await page.waitForTimeout(300);
  const m = await page.evaluate(() => { const o = window.__catan.current().g.offer; return { accept: !!document.querySelector('[data-ans="1"]'), myResp: o ? o.resp[0] : 'no offer', on: document.querySelectorAll('.opp .blk.on').length }; });
  await page.screenshot({ path: `${outDir}/block-${vp}.png` });
  check(`${vp} block: offer from blocked player declined`, fitsBefore && !m.accept && m.myResp !== null && m.myResp !== true && m.on === 1 && !errs.length, { fitsBefore, ...m, errs });
  await ctx.close();
}
await b.close();
process.exit(bad ? 1 : 0);
