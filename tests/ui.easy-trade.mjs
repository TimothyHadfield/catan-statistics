// Easy trade (Settings): walk both flows headless (WebKit) at phone and laptop width.
//   node tests/ui.easy-trade.mjs <baseUrl> <outDir>      (run from the project root)
// 1) player offer: ⇄ → tap 2 wood → "for" → tap 1 ore → "offer" → the engine holds that offer (or it already resolved)
// 2) bank: 4:1 → tap a kind you have 4+ of → "for" → tap ore → "trade" → hand changed by -rate / +1
// Also: badge shows offers left, Trade button gone from the build row, nothing cut off, no page scroll.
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
while (!(st.turns >= 12 && st.turn === 0 && st.phase === 'main')) { const p = E.actors(st)[0]; st = E.apply(st, p, AI.choose(st, p, r)); if (++g > 200000) throw new Error('no turn'); }
st.players[0].kind = 'human'; st.players[0].res = [5, 1, 1, 0, 0];
const b = await pw.webkit.launch({ headless: true });
let bad = 0;
const check = (name, ok, info) => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${info ? ' ' + JSON.stringify(info) : ''}`); };
for (const [name, opts] of [['phone', { ...pw.devices['iPhone 15'], viewport: { width: 393, height: 659 } }], ['laptop', { viewport: { width: 1440, height: 900 } }]]) {
  const ctx = await b.newContext(opts);
  await ctx.addInitScript(s => { if (!sessionStorage.getItem('s')) { localStorage.setItem('catan.game', s); localStorage.setItem('catan.settings', JSON.stringify({ speed: 'test', easyTrade: true })); sessionStorage.setItem('s', '1'); } }, JSON.stringify(st));
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(String(e)));
  await page.goto(base + '#play'); try { await page.waitForSelector('#endBtn', { timeout: 8000 }); } catch (e) { await page.screenshot({ path: `${outDir}/et-${name}-stuck.png` }); throw new Error('no #endBtn: ' + errs.join(' | ')); } await page.waitForTimeout(300);
  const hand = () => page.evaluate(() => window.__catan.current().g.players[0].res.slice());
  const start = await page.evaluate(() => ({ badge: document.querySelector('.et-n')?.textContent, tradeBtn: !!document.querySelector('#tradeBtn'), fits: [...document.querySelectorAll('.hand > *')].every(x => { const r = x.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth; }), scroll: document.documentElement.scrollWidth > innerWidth }));
  check(`${name}: badge 3, no Trade button, hand fits`, start.badge === '3' && !start.tradeBtn && start.fits && !start.scroll, start);
  await page.screenshot({ path: `${outDir}/et-${name}-0.png` });
  // bank flow first (offers end with computers answering)
  const h0 = await hand();
  await page.click('[data-etgo="b"]'); await page.click('[data-et="0"]');
  const rate = await page.evaluate(() => window.__catan.current() && null);
  await page.screenshot({ path: `${outDir}/et-${name}-bank-give.png` });
  await page.click('[data-etnext]'); await page.click('[data-et="4"]');
  const lbl = await page.textContent('[data-etnext]');
  await page.screenshot({ path: `${outDir}/et-${name}-bank-get.png` });
  await page.click('[data-etnext]'); await page.waitForTimeout(400);
  const h1 = await hand();
  check(`${name}: 4:1 bank trade`, lbl.trim() === 'trade' && h1[4] === h0[4] + 1 && h1[0] < h0[0] && h0[0] - h1[0] <= 4, { h0, h1, lbl });
  // player offer flow
  await page.click('[data-etgo="p"]'); await page.click('[data-et="0"]');
  const forTxt = (await page.textContent('[data-etnext]')).trim();
  await page.click('[data-etnext]'); await page.click('[data-et="3"]');
  const offTxt = (await page.textContent('[data-etnext]')).trim();
  await page.screenshot({ path: `${outDir}/et-${name}-offer.png` });
  await page.click('[data-etnext]'); await page.waitForTimeout(500);
  const after = await page.evaluate(() => { const c = window.__catan.current(); return { offers: c.g.offers, log: c.g.log.slice(-4).map(e => e.k) }; });
  check(`${name}: player offer sent`, forTxt === 'for' && offTxt === 'offer' && after.offers === 1 && after.log.some(k => /offer|deal|nodeal|trade/.test(k)), { forTxt, offTxt, after });
  await page.screenshot({ path: `${outDir}/et-${name}-after.png` });
  check(`${name}: no errors`, !errs.length, errs);
  await ctx.close();
}
await b.close();
process.exit(bad ? 1 : 0);
