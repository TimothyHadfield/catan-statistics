// Laptop checks: opponent cards all fully visible (or reachable by scrolling, never under the board),
// Bank row present, table/chart fold + unfold. Crowded 6p and 4p games, several laptop heights.
import { createRequire } from 'node:module';
import path from 'node:path';
import os from 'node:os';
const require = createRequire(import.meta.url);
const pw = require(path.join(os.homedir(), '.claude/tools/node_modules/playwright'));
// node tests/ui.side.mjs <baseUrl> <outDir>   (run from the project root)
const [base, outDir] = process.argv.slice(2); const W = path.resolve('.');
const E = require(W + '/js/engine.js'), AI = require(W + '/js/ai.js');
const NAMES = ['You', 'Bartholomew', 'Maximiliana', 'Christopher', 'Evangeline', 'Montgomery'];
function mulberry(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function crowded(N) {
  let st = E.newGame(Array.from({ length: N }, (_, i) => ({ name: NAMES[i], kind: 'cpu', level: 'hard' })), { board: 'random' }, 4242);
  const r = mulberry(5); let g = 0;
  while (!(st.turns >= 4 * N && st.turn === 0 && st.phase === 'main')) { const p = E.actors(st)[0]; st = E.apply(st, p, AI.choose(st, p, r)); if (++g > 200000) throw 0; }
  st.players[0].kind = 'human'; st.players[0].res = [4, 4, 3, 4, 5];
  st.players.forEach((P, i) => { if (i) { P.res = [3, 2, 4, 1, 3]; P.knights = i % 3; } });
  st.longest = { p: 1, len: 7 }; st.army = { p: 1, size: 3 }; // both awards on one card: worst case
  return st;
}
const sizes = [[1280, 800], [1280, 720], [1366, 657], [1440, 760], [1024, 640], [1920, 960]];
const b = await pw.webkit.launch({ headless: true });
let bad = 0;
for (const N of [6, 4]) for (const [w, h] of sizes) {
  const ctx = await b.newContext({ viewport: { width: w, height: h } });
  await ctx.addInitScript(s => { if (!sessionStorage.getItem('s')) { localStorage.setItem('catan.game', s); localStorage.setItem('catan.settings', JSON.stringify({ speed: 'test' })); localStorage.removeItem('catan.sideMin'); sessionStorage.setItem('s', '1'); } }, JSON.stringify(crowded(N)));
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(String(e)));
  await page.goto(base + '#play'); await page.waitForSelector('#endBtn'); await page.waitForTimeout(300);
  const m = await page.evaluate(() => {
    const S = document.querySelector('#seats'), sr = S.getBoundingClientRect(), br = document.querySelector('.board-col').getBoundingClientRect();
    const cards = [...S.querySelectorAll('.opp')].map(o => { const r = o.getBoundingClientRect(); const s = o.querySelector('.opp-s').getBoundingClientRect();
      const kids = [...o.querySelectorAll('.st, .aw')].filter(k => getComputedStyle(k).display !== 'none').every(k => { const q = k.getBoundingClientRect(); return q.left >= r.left - 1 && q.right <= r.right + 1 && q.bottom <= r.bottom + 1; });
      return { top: Math.round(r.top), bottom: Math.round(r.bottom), inCol: r.top >= sr.top - 10 && r.bottom <= sr.bottom + 1, underBoard: r.right > br.left + 1, kids, rows: Math.round(s.height) }; });
    const scrolls = S.scrollHeight > S.clientHeight + 1;
    return { colH: Math.round(sr.height), scrolls, cards, bank: !!document.querySelector('.dots .db'), pageScroll: document.documentElement.scrollHeight > innerHeight + 1 };
  });
  const allIn = m.cards.every(c => c.inCol || m.scrolls) && m.cards.every(c => !c.underBoard && c.kids);
  const visibleNow = m.cards.filter(c => c.inCol).length;
  // fold both boxes, then unfold
  let fold = 'n/a';
  if (await page.$('[data-min="table"]')) {
    await page.click('[data-min="table"]'); await page.click('[data-min="chart"]'); await page.waitForTimeout(150);
    const f = await page.evaluate(() => ({ t: !!document.querySelector('#dotsBox.side-min'), c: !!document.querySelector('.sc-min'), pop: !!document.querySelector('.chart-pop.open') }));
    await page.screenshot({ path: `${outDir}/side-${N}p-${w}x${h}-folded.png` });
    await page.click('[data-min="table"]'); await page.click('[data-min="chart"]'); await page.waitForTimeout(150);
    const u = await page.evaluate(() => ({ t: !!document.querySelector('#dotsBox .dots'), c: !!document.querySelector('.side-chart .chart, .side-chart svg') }));
    fold = f.t && f.c && !f.pop && u.t && u.c ? 'ok' : JSON.stringify({ f, u });
  }
  await page.screenshot({ path: `${outDir}/side-${N}p-${w}x${h}.png` });
  const ok = allIn && m.bank && !m.pageScroll && fold === 'ok' && !errs.length;
  if (!ok) bad++;
  console.log(`${N}p ${w}x${h} ${ok ? 'ok ' : 'FAIL'} cards visible ${visibleNow}/${m.cards.length} scrolls=${m.scrolls} bank=${m.bank} fold=${fold} pageScroll=${m.pageScroll} ${allIn ? '' : JSON.stringify(m.cards)} ${errs.join('|')}`);
  await ctx.close();
}
await b.close();
process.exit(bad ? 1 : 0);
