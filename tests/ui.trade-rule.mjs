// House rule "Trading" on screen, phone and laptop, headless WebKit:
//   node tests/ui.trade-rule.mjs <baseUrl> <outDir>      (run from the project root)
// settings row -> the rule of a new game; asking from the trade sheet and from Easy trade; computers' prices shown and one
// picked; a computer's ask answered with a price; No trades; Standard unchanged. No page scroll, no errors.
import { createRequire } from 'node:module';
import path from 'node:path';
import os from 'node:os';
const require = createRequire(import.meta.url);
const pw = require(path.join(os.homedir(), '.claude/tools/node_modules/playwright'));
const [base, outDir] = process.argv.slice(2);
const E = require(path.resolve('js/engine.js')), AI = require(path.resolve('js/ai.js'));
function mulberry(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function game(trade, hands, turn) { // turn 8 of a real game, seat 0 = you, hands as given
  let st = E.newGame(['You', 'Bartholomew', 'Maxi', 'Chris'].map(n => ({ name: n, kind: 'cpu', level: 'hard' })), Object.assign({ board: 'random' }, trade ? { trade } : {}), 5);
  const r = mulberry(9); while (!(st.turns >= 8 && st.turn === turn && st.phase === 'main')) { const p = E.actors(st)[0]; st = E.apply(st, p, AI.choose(st, p, r)); }
  st.players[0].kind = 'human'; st.offers = 0; st.offered = [];
  hands.forEach((h, p) => { h.forEach((c, i) => { st.bank[i] += st.players[p].res[i] - c; }); st.players[p].res = h; });
  return st;
}
const MINE = [[3, 2, 3, 1, 0], [0, 2, 0, 0, 3], [1, 0, 0, 0, 4], [0, 1, 1, 0, 0]];
const browser = await pw.webkit.launch({ headless: true });
let bad = 0;
const check = (name, ok, info) => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${info !== undefined ? ' ' + JSON.stringify(info) : ''}`); };
for (const [w, opts] of [['phone', { ...pw.devices['iPhone 15'], viewport: { width: 393, height: 659 } }], ['laptop', { viewport: { width: 1440, height: 900 } }]]) {
  const open = async (st, set, hash) => {
    const ctx = await browser.newContext(opts);
    await ctx.addInitScript(([s, q]) => { if (sessionStorage.getItem('s')) return; if (s) localStorage.setItem('catan.game', s); localStorage.setItem('catan.settings', JSON.stringify(Object.assign({ speed: 'test' }, q))); sessionStorage.setItem('s', '1'); }, [st && JSON.stringify(st), set || {}]);
    const page = await ctx.newPage(); page.errs = []; page.on('pageerror', e => page.errs.push(String(e))); page.on('console', m => { if (m.type() === 'error') page.errs.push(m.text()); });
    await page.goto(base + (hash || '#play')); await page.waitForTimeout(900); return page;
  };
  const shot = (p, n) => p.screenshot({ path: `${outDir}/tr-${w}-${n}.png` });
  const g = p => p.evaluate(() => { const c = window.__catan.current(); return { phase: c.g.phase, stage: c.g.offer && c.g.offer.stage, want: c.g.offer && c.g.offer.want, offers: c.g.offers, res: c.g.players[0].res, log: c.g.log.slice(-6).map(e => e.k), trade: c.g.rules.trade }; });
  const calm = async (p, n) => { const o = await p.evaluate(() => ({ x: document.documentElement.scrollWidth > innerWidth, y: document.documentElement.scrollHeight > innerHeight + 1 })); check(`${w}: ${n}: no page scroll, no errors`, !o.x && (n === 'settings' || !o.y) && !p.errs.length, { ...o, errs: p.errs }); };

  // settings
  let p = await open(null, {}, '#settings'); const box = async () => (await p.locator('#tradeSel').boundingBox()).y;
  const y0 = (await p.locator('.set-row:has(#tradeSel)').boundingBox()).height, hs = [];
  for (const v of ['none', 'ask', 'open', 'standard', 'ask']) { await p.selectOption('#tradeSel', v); hs.push((await p.locator('.set-row:has(#tradeSel)').boundingBox()).height); }
  check(`${w}: the row keeps its height`, hs.every(h => h === y0), { y0, hs });
  await p.locator('#tradeSel').scrollIntoViewIfNeeded(); await box(); await shot(p, 'settings'); await calm(p, 'settings');
  await p.goto(base + '#menu'); await p.waitForTimeout(400); await p.click('[data-menu="setup"]'); await p.waitForTimeout(300); await shot(p, 'new-game'); if (await p.locator('#startBtn').count()) { await p.locator('#startBtn').click(); await p.waitForTimeout(600); check(`${w}: a new game carries the rule`, (await g(p)).trade === 'ask', (await g(p)).trade); } else check(`${w}: found the Start button`, false);
  await p.context().close();

  // asking from the trade sheet
  p = await open(game('ask', MINE, 0)); await p.click('#tradeBtn'); const s0 = (await p.locator('#sheet').boundingBox()).height;
  await p.click('[data-st="get"][data-r="4"][data-d="1"]'); check(`${w}: the button says Ask`, (await p.textContent('#offerBtn')).trim() === 'Ask'); check(`${w}: the sheet doesn't jump`, (await p.locator('#sheet').boundingBox()).height === s0);
  await shot(p, 'ask-sheet'); await p.click('#offerBtn'); await p.waitForTimeout(600);
  let s = await g(p); check(`${w}: the computers named prices`, s.stage === 'pick' && s.want.filter(Boolean).length >= 1, s); await shot(p, 'pick'); await calm(p, 'pick');
  const res0 = s.res; await p.locator('[data-deal]:not([disabled])').first().click(); await p.waitForTimeout(400); s = await g(p);
  check(`${w}: picked: one ore more, the price paid`, s.phase === 'main' && s.res[4] === res0[4] + 1 && s.log.includes('deal') && s.offers === 1, s); await shot(p, 'after'); await p.context().close();

  // an answer you can't pay is grey
  { const st = game('ask', MINE, 0); E.apply(st, 0, { t: 'ask', get: [0, 0, 0, 0, 1] }); E.apply(st, 1, { t: 'answer', want: [0, 3, 0, 0, 0] }); E.apply(st, 2, { t: 'answer', want: [2, 0, 1, 0, 0] });
    p = await open(st); check(`${w}: the price you can't pay can't be picked`, (await p.locator('[data-deal="1"][disabled]').count()) === 1 && (await p.locator('[data-deal="2"]:not([disabled])').count()) === 1); await shot(p, 'pick-grey'); await calm(p, 'pick-grey');
    await p.click('#cancelDeal'); await p.waitForTimeout(300); check(`${w}: none picked`, (await g(p)).phase === 'main'); await p.context().close(); }

  // Easy trade: ⇄, "for" straight away, a card, "ask"
  p = await open(game('open', MINE, 0), { easyTrade: true }); check(`${w}: open table has no counter`, (await p.locator('.et-n').count()) === 0);
  await p.click('[data-etgo="p"]'); await shot(p, 'easy-1'); await p.click('[data-etnext]'); await p.click('[data-et="4"]'); check(`${w}: Easy trade says ask`, (await p.textContent('[data-etnext]')).trim() === 'ask'); await shot(p, 'easy-2');
  await p.click('[data-etnext]'); await p.waitForTimeout(500); s = await g(p); check(`${w}: Easy trade asked`, s.offers === 1 && s.log.includes('ask'), s); await calm(p, 'easy'); await p.context().close();

  // a computer asks you
  { const st = game('ask', MINE, 1); st.players[0].res = [4, 1, 1, 1, 2]; E.apply(st, 1, { t: 'ask', get: [2, 0, 0, 0, 0] });
    p = await open(st, { autoWant: true }); await shot(p, 'asked'); await calm(p, 'asked'); await p.click('#priceBtn'); await p.click('[data-st="price"][data-r="3"][data-d="1"]'); await p.click('[data-st="price"][data-r="4"][data-d="1"]'); await shot(p, 'price'); await calm(p, 'price');
    check(`${w}: can't want what they ask for`, await p.locator('[data-st="price"][data-r="0"][data-d="1"]').isDisabled());
    await p.click('#priceGo'); await p.waitForTimeout(600); s = await p.evaluate(() => window.__catan.current().g.log.filter(e => e.k === 'answer')); check(`${w}: your price was sent`, s.some(e => e.p === 0 && e.get.join() === '0,0,0,1,1'), s); check(`${w}: the sheet is closed`, await p.locator('#sheet').isHidden()); await p.context().close(); }

  // No trades: only the bank
  p = await open(game('none', [[4, 1, 1, 1, 0]].concat(MINE.slice(1)), 0)); await shot(p, 'none-table'); await p.click('#tradeBtn'); check(`${w}: No trades: bank only`, (await p.locator('#offerBtn').count()) === 0 && (await p.locator('[data-bg]').count()) === 5);
  await shot(p, 'none-sheet'); await p.click('[data-bg="0"]'); await p.click('[data-bget="4"]'); await p.waitForTimeout(200); check(`${w}: the bank trades`, (await g(p)).res[4] === 1); await calm(p, 'none'); await p.context().close();
  p = await open(game('none', MINE, 0), { easyTrade: true }); check(`${w}: No trades: no player buttons`, (await p.locator('[data-etgo="p"], [data-want], .blk').count()) === 0 && (await p.locator('[data-etgo="b"]').count()) === 1); await shot(p, 'none-easy'); await p.context().close();

  // Standard: nothing new
  p = await open(game(null, MINE, 0)); await p.click('#tradeBtn'); await p.click('[data-st="get"][data-r="4"][data-d="1"]'); check(`${w}: Standard has no Ask`, (await p.textContent('#offerBtn')).trim() === 'Offer' && await p.locator('#offerBtn').isDisabled()); await p.context().close();
}
await browser.close();
console.log(bad ? bad + ' FAILED' : 'all ok'); process.exit(bad ? 1 : 0);
