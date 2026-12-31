// "What's new if you know Catan" on the page (js/explain.js), headless WebKit at 393, 320 and 1280 px, also with letters a
// fifth wider (GitHub's fonts): every "?" opens it, each part shows its pictures, nothing leaves its box, no picture's
// letters leave the picture, the full rules are one tap away and whole, and the base game's text is as it was.
//   node tests/ui.explain.mjs <baseUrl> [outDir]      (serve the folder first)
import { createRequire } from 'node:module';
import path from 'node:path';
import os from 'node:os';
const require = createRequire(import.meta.url), pw = require(path.join(os.homedir(), '.claude/tools/node_modules/playwright'));
const [base, out] = process.argv.slice(2); let bad = 0;
const check = (ok, msg) => { console.log((ok ? 'PASS ' : 'FAIL ') + msg); if (!ok) bad++; };
const GAMES = { sea: 'Seafarers', ck: 'Cities & Knights', tb: 'Traders & Barbarians', ep: 'Explorers & Pirates', 'sea+ck': 'Seafarers + Cities & Knights' };
const phone = { ...pw.devices['iPhone 15'] }, b = await pw.webkit.launch({ headless: true });
try {
  for (const [n, opts, wide] of [['393', { ...phone, viewport: { width: 393, height: 659 } }], ['393-wide', { ...phone, viewport: { width: 393, height: 659 } }, 1], ['320', { ...phone, viewport: { width: 320, height: 568 } }], ['1280', { viewport: { width: 1280, height: 800 } }], ['1280-wide', { viewport: { width: 1280, height: 800 } }, 1]]) {
    const ctx = await b.newContext(opts), p = await ctx.newPage(), errs = []; p.setDefaultTimeout(30000);
    await ctx.addInitScript(() => { if (!sessionStorage.s) { sessionStorage.s = '1'; localStorage.setItem('catan.settings', JSON.stringify({ speed: 'test' })); } });
    p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    const wait = ms => p.waitForTimeout(ms);
    // the whole sheet in one picture: the screen grows until the sheet has no more to scroll
    const shot = async name => { if (!out) return; const v = opts.viewport, h = await p.evaluate(() => document.querySelector('#sheet').scrollHeight); await p.setViewportSize({ width: v.width, height: Math.ceil(h / .84) + 40 }); await wait(250); await p.locator('#sheet').screenshot({ path: path.join(out, `explain-${name}-${n}.png`) }); await p.setViewportSize(v); await wait(150); };
    const look = () => p.evaluate(() => {
      const S = document.querySelector('#sheet'), bad = [], sr = S.getBoundingClientRect(); if (S.scrollWidth > S.clientWidth + 1 || document.documentElement.scrollWidth > innerWidth + 1) bad.push('sideways');
      const g = [...S.querySelectorAll('.ex-g')].filter(e => !e.hidden); if (g.length !== 1) bad.push(g.length + ' parts open'); const pics = [...g[0].querySelectorAll('.ex-p')];
      pics.forEach(s => {
        const r = s.getBoundingClientRect(), id = s.closest('[data-ex]').dataset.ex; if (r.width < 100 || r.height < 70) bad.push(id + ' is small');
        s.querySelectorAll('text').forEach(t => { const q = t.getBoundingClientRect(); if (q.width && (q.left < r.left - 1 || q.right > r.right + 1 || q.top < r.top - 3 || q.bottom > r.bottom + 3)) bad.push(`${id}: "${t.textContent}" leaves the picture`); });
        s.querySelectorAll('[fill^="url(#"]').forEach(e => { const k = /#([^")]+)/.exec(e.getAttribute('fill'))[1]; if (!S.querySelector(`.ex-defs [id="${k}"]`)) bad.push(`${id}: no print ${k}`); });
      });
      const R = document.createRange(); g[0].querySelectorAll('b, p, .ex-c, li').forEach(e => { R.selectNodeContents(e); const q = R.getBoundingClientRect(); if (q.right > sr.right + .5 || q.left < sr.left - .5) bad.push('cut: ' + e.textContent.slice(0, 30)); });
      S.querySelectorAll('.ex-t button').forEach(e => { if (e.scrollWidth > e.clientWidth + 1) bad.push('tab ' + e.textContent); });
      const first = pics[1] && pics[1].getBoundingClientRect(); return { bad, n: pics.length, first: first && first.bottom <= innerHeight, ids: document.querySelectorAll('[id="ex-pt0"]').length };
    });
    const letters = () => (wide ? p.addStyleTag({ content: '* { font-family: Verdana, sans-serif !important; }' }) : null);
    for (const [k, name] of Object.entries(GAMES)) {
      await p.goto(base + '#home'); await p.reload(); await p.waitForSelector(`[data-xgame="${k}"]`); await letters(); await wait(200);
      await p.click(`[data-why="ed:${k}"]`); await p.waitForFunction(() => { const q = document.querySelector('#sheet'); return !q.hidden && q.innerText.trim(); }); await wait(500);
      const t = await p.innerText('#sheet'); check(t.startsWith(name) && await p.locator('#sheet .ex-lead').count() === 1, `${n} ${k}: opens with its name and one sentence`);
      if (n === '393' && out) await p.screenshot({ path: path.join(out, `explain-${k.replace('+', '-')}-first-screen.png`) });
      const tabs = await p.$$eval('#sheet [data-extab]', q => q.map(e => e.dataset.extab));
      for (const id of tabs.length ? tabs : ['']) {
        if (id) { await p.click(`#sheet [data-extab="${id}"]`); await wait(80); check(await p.$eval(`#sheet [data-exg="${id}"]`, e => !e.hidden), `${n} ${k} ${id}: its button shows it`); }
        const m = await look(); check(!m.bad.length && m.n >= 4 && m.n <= 6 && m.ids === 1, `${n} ${k} ${id}: ${m.n} pictures, all whole ${m.bad.join('; ')}`); await shot(`${k.replace('+', '-')}${id ? '-' + id : ''}`);
      }
      const len = (await p.innerText('#sheet')).length; await p.click('#sheet .ex-full > summary'); await wait(100); const full = await p.innerText('#sheet .ex-full');
      check(full.length > 900 && /BASE GAME|Base game/.test(full) && /First to 10 points wins/.test(full) && (await p.innerText('#sheet')).length > len + 800, `${n} ${k}: the full rules, one tap (${full.length} letters)`);
      const s = await p.evaluate(() => document.querySelector('#sheet').scrollWidth <= document.querySelector('#sheet').clientWidth + 1); check(s, `${n} ${k}: they fit too`);
      await p.click('#sheet [data-close]'); await wait(350);
    }
    await p.click('[data-why="ed:"]'); await wait(400); const t = await p.innerText('#sheet'); check(/^How to play/.test(t) && /First to 10 points wins/.test(t) && !(await p.locator('#sheet .ex').count()), `${n}: the base game keeps its text`); await p.click('#sheet [data-close]');
    check(!errs.length, `${n}: no page errors ${errs.slice(0, 3).join(' | ')}`); await ctx.close();
  }
} finally { await b.close(); }
console.log(bad ? bad + ' FAILED' : 'all passed'); process.exit(bad ? 1 : 0);
