// The small live chart cycles through starred graphs (Tim 2027-01-01: "automatically cycled between interesting graphs, or maybe if the
// user favorited specific things"): a fixed choice stays, a star turns cycling on, without stars the usual set goes round, a click opens Stats.
//   node tests/ui.cycle.mjs <baseUrl> [outDir]
import { createRequire } from 'node:module';
import path from 'node:path';
import os from 'node:os';
const require = createRequire(import.meta.url), pw = require(path.join(os.homedir(), '.claude/tools/node_modules/playwright'));
const E = require('../js/engine.js'), CG = require('../js/adapter.js'), [base, out] = process.argv.slice(2);
let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
let st = E.newGame(['You', 'Bart', 'Max', 'Chris'].map(name => ({ name, kind: 'cpu', level: 'medium' })), { board: 'random' }, 94);
for (let i = 0; i < 20000; i++) { if (st.phase === 'main' && st.turn === 0 && st.turns >= 24) break; const p = E.actors(st)[0]; st = E.apply(st, p, CG.game.bot({ state: st }, p, r)); }
st.players[0].kind = 'human'; st.gid = 'cyc'; st.v = 1;
let bad = 0; const b = await pw.webkit.launch({ headless: true });
await Promise.all([['phone', { ...pw.devices['iPhone 15'], viewport: { width: 393, height: 659 } }], ['laptop', { viewport: { width: 1280, height: 720 } }]].map(async ([n, o]) => {
  const L = [], check = (ok, m) => { if (!ok) bad++; L.push((ok ? 'PASS ' : 'FAIL ') + n + ': ' + m); }, c = await b.newContext(o), errs = [];
  await c.addInitScript(g => { if (sessionStorage.s) return; sessionStorage.s = 1; localStorage.setItem('catan.game', g); localStorage.setItem('catan.settings', JSON.stringify({ speed: 'test', liveChart: 'vp' })); }, JSON.stringify(st));
  const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); await p.goto(base + '#play'); await p.waitForSelector('#liveChart .lc-k');
  const names = async ms => { const o = []; for (let i = 0; i < ms / 200; i++) { o.push(await p.evaluate(() => document.querySelector('#liveChart .lc-k').textContent)); await p.waitForTimeout(200); } return [...new Set(o)]; };
  const saved = () => p.evaluate(() => JSON.parse(localStorage.getItem('catan.settings'))), stats = async () => { await p.click('#statsBtn'); await p.waitForSelector('.st-full'); }, close = () => p.click('#sheet [data-close]');
  let a = await names(1600); check(a.join() === 'Points', `a fixed choice stays: ${a}`);
  await stats(); const drawn = () => p.evaluate(() => document.querySelector('.st-full').dataset.k), row = await drawn(), stars = p.locator('.st-tab:not([hidden]) [data-star]');
  check(await stars.count() > 1, `${await stars.count()} stars in the group on screen`); await stars.nth(0).click(); await stars.nth(1).click();
  check(await drawn() === row, 'a star leaves the drawn row alone');
  const cut = await p.evaluate(() => { const o = []; document.querySelectorAll('.st-tab').forEach(t => { const h = t.hidden; t.hidden = false; t.querySelectorAll('td:first-child').forEach(d => { if (d.scrollWidth > d.clientWidth + 1) o.push(d.textContent); }); t.hidden = h; }); return o; });
  check(!cut.length, `labels whole ${cut.join(' | ')}`); check(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'the page is not too wide');
  if (out) await p.screenshot({ path: path.join(out, `cycle-${n}.png`) });
  await close(); a = await names(2400); let q = await saved(); check(a.length === 2 && q.liveChart === 'cycle' && q.liveFavs.length === 2, `cycles the two starred: ${a}`);
  await stats(); await stars.first().waitFor(); for (const k of q.liveFavs) await p.evaluate(k => document.querySelector(`[data-star="${k}"]`).click(), k); await close();
  q = await saved(); a = await names(4200); check(!q.liveFavs.length && a.length >= 4, `no stars, the usual set: ${a}`);
  await p.click('#liveChart'); await p.waitForTimeout(300); check(await p.evaluate(() => !document.querySelector('#sheet').hidden), 'a click opens Stats'); check(!errs.length, `no page errors ${errs}`);
  console.log(L.join('\n')); await c.close();
}));
await b.close(); console.log(bad ? `${bad} FAILED` : 'ALL PASS'); process.exit(bad ? 1 : 0);
