// Challenge games + game log, headless: node tests/ui.challenge.mjs <url> [shotDir]
import { check } from '../../_profile/tools/challenge-check.mjs';
const playing = (p) => p.evaluate(() => !!window.__catan.current());
await check({
  game: 'catan', url: process.argv[2], out: process.argv[3],
  init: () => { try { if (!localStorage.getItem('catan.settings')) localStorage.setItem('catan.settings', JSON.stringify({ speed: 'test', n: 4, advisor: true, weighted: true, seats: ['human', 'hard', 'medium', 'easy', 'medium', 'easy'] })); } catch (e) {} },
  setup: async (p) => { if (await playing(p)) { await p.evaluate(() => (document.querySelector('#againBtn') || document.querySelector('#quitBtn')).click()); const y = p.locator('#quitYes'); if (await y.isVisible().catch(() => false)) await y.click(); await p.waitForTimeout(300); } },
  ready: async (p) => { await p.evaluate(() => { location.hash = '#play'; }); await p.waitForTimeout(300); },   // the site opens on Home
  start: (p) => p.click('#startBtn'),
  off: (p) => p.evaluate(() => !document.querySelector('[data-lever="advisor"], [data-lever="weighted"]')),
  move: async (p) => { await p.waitForFunction(() => { const c = __catan.current(); return c.toAct.includes(c.seat); }); await p.evaluate(() => { const c = __catan.current(); __catan.act(CatanAI.choose(__catan.app.st, c.seat, Math.random)); }); await p.waitForTimeout(200); },
  resume: () => {},   // the game comes straight back
  // Catan asks in its own Quit sheet (it can also save the game): the shared check finds its box and two buttons by these names
  leave: async (p) => { await p.waitForTimeout(400); await p.evaluate(() => { document.querySelector('#quitBtn').click(); const s = document.querySelector('#sheet'); s.classList.add('pf-dlg'); s.querySelector('[data-close]').dataset.a = '0'; s.querySelector('#quitYes').dataset.a = '1'; }); },
  lost: () => localStorage.removeItem('catan.game'),
  finishMs: 170000,
  finish: (p) => p.evaluate(() => { const iv = setInterval(() => { const C = window.__catan, c = C.current(); if (!c || c.g.phase === 'over') { clearInterval(iv); return; } if (c.toAct.includes(c.seat)) { try { C.act(window.CatanAI.choose(C.app.st, c.seat, Math.random)); } catch (e) {} } }, 15); }),
  verify: (g, p) => p.evaluate((g) => { const c = __catan.current(); return g.x.town + 2 * g.x.city <= g.sc && g.n === 4 && g.r === (c.g.winner === 0 ? 'w' : 'l') && Math.max(g.sc, ...g.os) >= 10 ? true : JSON.stringify(g); }, g),
  need: ['sc', 'os', 'k', 'f', 'n', 'v', 'o', 's', 'h'], x: ['luck', 'got', 'blk', 'robbed', 'town', 'city', 'road', 'dev', 'kn', 'deal'],
});
