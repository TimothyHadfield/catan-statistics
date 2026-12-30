// The phone's Back (profile kit 2.4.2): closes My stats and the quit box, never the site. Headless iPhone WebKit + laptop Chrome.
//   node tests/ui.back.mjs [shotDir]     SITE_ROOT=<other checkout> tests that one
import { mkdirSync } from 'node:fs';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { check } from '../tools/back-check.mjs';
const dir = resolve(process.env.SITE_ROOT || join(dirname(fileURLToPath(import.meta.url)), '..')), shots = process.argv[2];
if (shots) mkdirSync(shots, { recursive: true });
const state = (p) => p.evaluate(() => { if (!window.__catan) return { left: location.pathname }; const c = window.__catan && __catan.current(); return { game: !!(c && c.g.phase !== 'over'), n: c ? __catan.app.st.vOwner.filter((x) => x != null && x >= 0).length : 0, seed: c ? __catan.app.st.seed : null, tab: window.__catan && __catan.app.tab, sheet: !document.querySelector('#sheet').hidden, stats: !!document.querySelector('.pf-panel') }; });
await check({
  dir, shots,
  layers: { 'My stats': { open: (p) => p.click('#meBtn'), shown: '.pf-panel', close: '.pf-x' } },
  more: async (p, ok, name, { back, see }) => {
    await p.evaluate(() => { localStorage['catan.settings'] = JSON.stringify({ speed: 'test', n: 4 }); });
    await p.reload(); await p.waitForTimeout(600);
    await p.evaluate(() => __catan.goTab('play')); await p.waitForTimeout(300); await p.click('#startBtn'); await p.waitForTimeout(500);
    for (let i = 0; i < 80 && !(await p.$('#rollBtn')); i++) { await p.evaluate(() => { const C = __catan.current(); if (C.toAct.includes(C.seat)) __catan.act(CatanAI.choose(__catan.app.st, C.seat, Math.random)); }); await p.waitForTimeout(120); }
    const at = await state(p); ok('a game with towns placed', at.game && at.n >= 8 && !!(await p.$('#rollBtn')), at);
    const same = (s) => s.game && s.tab === 'play' && s.seed === at.seed && s.n === at.n && !s.sheet && !s.stats;
    await p.click('#quitBtn'); await p.waitForTimeout(350); let s = await state(p); ok('the quit box opens', s.sheet, s);
    if (shots) await p.screenshot({ path: `${shots}/quit-${name}.png` });
    await back(); s = await state(p); ok('Back on the quit box: the game goes on', (await see('body')).in && same(s), s);
    if (shots) await p.screenshot({ path: `${shots}/after-back-${name}.png` });
    await p.click('#meBtn'); await p.waitForTimeout(350); s = await state(p); ok('My stats over the game', s.stats, s);
    await back(); s = await state(p); ok('Back closes My stats: still in the game', (await see('body')).in && same(s), s);
    // the kit's own leave box (an online room asks with it), over the same game
    await p.evaluate(() => { window.said = 'waiting'; Profile.confirmQuit('g', { always: true }).then((v) => { window.said = v; }); }); await p.waitForTimeout(350); ok('the kit\'s leave box opens', await p.locator('.pf-ask').isVisible());
    await back(); s = await state(p); ok('Back on it means Keep playing', (await see('body')).in && same(s) && (await p.evaluate(() => window.said === false && !document.querySelector('.pf-ask'))), s);
    await p.click('#rollBtn'); await p.waitForTimeout(500); ok('and it plays on', await p.evaluate(() => __catan.app.st.phase !== 'roll'));
  },
});
