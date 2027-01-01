// The official expansion names (Tim 2026-12-30) wherever a player reads them, headless WebKit at 393, 375, 360, 320 and 1280 px:
// first screen, each game's menu, rules and setup, an unfinished game, the online lobby, My stats with records saved
// under the first names, In-person. Every name is whole (nothing cut off or on top of it) and no old one is left.
//   node tests/ui.names.mjs <baseUrl> [outDir]      (serve the folder first)
import { createRequire } from 'node:module';
import path from 'node:path';
import os from 'node:os';
const require = createRequire(import.meta.url);
const pw = require(path.join(os.homedir(), '.claude/tools/node_modules/playwright'));
const [base, out] = process.argv.slice(2);
let bad = 0;
const check = (ok, msg) => { console.log((ok ? 'PASS ' : 'FAIL ') + msg); if (!ok) bad++; };
const NAMES = { sea: 'Seafarers', ck: 'Cities & Knights', tb: 'Traders & Barbarians', ep: 'Explorers & Pirates' }, BOTH = 'Seafarers + Cities & Knights';
const day = 1798000000, rec = (i, v) => ({ i: 'r' + i, s: day + i * 100, e: day + i * 100 + 90, u: 80, r: i % 2 ? 'w' : 'l', m: 'computer', n: 4, sc: 9, v });
const LOG = JSON.stringify({ v: 1, g: ['Islands', 'Islands + Cities and Knights, To 14', 'Cities and Knights', 'Variants, Friendly robber', 'Explorers', 'Standard'].map((v, i) => rec(i, v)), old: { g: 0, w: 0, l: 0, d: 0 } });
const old = t => (t.match(/Cities and Knights|\bVariants\b|\bExplorers\b(?! & Pirates)|\bIslands\b|&amp;/g) || []).join();
const b = await pw.webkit.launch({ headless: true });
for (const [n, opts] of [['393', { ...pw.devices['iPhone 15'], viewport: { width: 393, height: 659 } }], ['360', { ...pw.devices['iPhone 15'], viewport: { width: 360, height: 640 } }], ['320', { ...pw.devices['iPhone 15'], viewport: { width: 320, height: 568 } }], ['375', { ...pw.devices['iPhone 15'], viewport: { width: 375, height: 553 } }],['1280', { viewport: { width: 1280, height: 800 } }]]) {
  const ctx = await b.newContext(opts);
  await ctx.addInitScript(l => { if (!sessionStorage.s) { sessionStorage.s = '1'; localStorage.setItem('catan.settings', JSON.stringify({ speed: 'test' })); localStorage.setItem('gamelog:catan', l); } }, LOG);
  const p = await ctx.newPage(); p.setDefaultTimeout(30000); const errs = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  const shot = name => (out ? p.screenshot({ path: path.join(out, `names-${name}-${n}.png`) }) : null), wait = ms => p.waitForTimeout(ms);
  const wide = () => p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  // the words of each element lie inside it, its card and the screen, and under no button beside them
  const cut = sel => p.evaluate(s => [...document.querySelectorAll(s)].filter(e => e.offsetWidth).flatMap(e => {
    const R = document.createRange(); R.selectNodeContents(e); const r = R.getBoundingClientRect(), box = (e.closest('.ed, .mn-t, .mn-go, .pf-ov, .sheet') || document.body).getBoundingClientRect(), t = e.textContent, o = [];
    if (r.left < box.left - 0.5 || r.right > box.right + 0.5 || r.top < box.top - 0.5 || r.bottom > box.bottom + 0.5 || r.right > innerWidth + 0.5) o.push(t + ' leaves its box');
    if (e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline') o.push(t + ' is cut off');
    const card = e.closest('.ed'); if (card) card.querySelectorAll('.q span, .ed-on').forEach(q => { const a = q.getBoundingClientRect(); [...R.getClientRects()].forEach(l => { if (Math.min(a.right, l.right) - Math.max(a.left, l.left) > 0.5 && Math.min(a.bottom, l.bottom) - Math.max(a.top, l.top) > 0.5) o.push(t + ' under ' + q.textContent); }); });
    return o;
  }), sel);
  const home = async tag => {
    const got = await p.evaluate(() => Object.fromEntries([...document.querySelectorAll('[data-xgame]')].map(e => [e.dataset.xgame, e.querySelector('b').textContent]))), aria = await p.$$eval('[data-why^="ed:"]', q => q.map(e => e.getAttribute('aria-label')).join('|'));
    check(Object.entries(NAMES).every(([k, v]) => got[k] === v && aria.split('|').includes('Rules: ' + v)), `${n} ${tag}: the cards say ${Object.values(got).join(', ')}`);
    const c = await cut('.ed-tx b, .ed-tx small, .ed-cont .mn-gs'); check(!c.length && !(await wide()) && await p.evaluate(() => { const v = document.querySelector('#pageView'); return v.scrollHeight <= v.clientHeight + 1; }), `${n} ${tag}: nothing cut off, no scrolling ${c.join('; ')}`);
  };
  await p.goto(base + '#home'); await p.waitForSelector('[data-xgame="ep"]'); await wait(300); await home('first screen'); await shot('home');
  for (const [k, name] of Object.entries(NAMES)) {
    await p.goto(base + '#home'); await p.waitForSelector('[data-xgame="' + k + '"]'); await wait(150);
    await p.click(`[data-why="ed:${k}"]`); await p.waitForFunction(() => { const q = document.querySelector('#sheet'); return !q.hidden && q.innerText.trim(); }); /* the game's files load first */ await wait(400); const t = await p.innerText('#sheet'); check(t.startsWith(name) && !old(t), `${n} ${k}: rules sheet ${old(t)}`); if (k === 'tb') await shot('rules-tb'); await p.click('#sheet [data-close]'); await wait(400);
    await p.click(`[data-xgame="${k}"]`); if (k.includes('sea')) { await p.waitForSelector('.mp'); check((await p.innerText('.mp-h')) === name && !(await wide()), `${n} ${k}: its maps`); await shot('maps-' + k); await p.click('.mp'); } await wait(500); const c = await cut('.mn-t b, .mn-gs'); check((await p.innerText('.mn-t b')) === name && !c.length && !(await wide()), `${n} ${k}: its menu ${c.join('; ')}`); await shot('menu-' + k);
    await p.click('[data-menu="setup"]'); await p.waitForSelector('#xBox'); await wait(500); const s = await p.innerText('body'); check(!old(s) && !(await wide()), `${n} ${k}: setup ${old(s)}`); await shot('setup-' + k);
  }
  // a game with the longest name: its record keeps the first name, the page shows today's
  await p.goto(base + '#home'); await p.waitForSelector('[data-xgame="tb"]'); await p.click('[data-xgame="tb"]'); await p.click('[data-menu="setup"]'); await p.waitForSelector('[data-xopt="tb:events"]', { state: 'attached' });
  await p.click('#startBtn'); await p.waitForFunction(() => window.__catan.app.st && window.__catan.app.st.x); await wait(400);
  const open = await p.evaluate(() => Object.values(JSON.parse(localStorage.getItem('gamelog:catan:open'))).map(q => q && q.v).filter(Boolean).join()); check(/^Variants\b/.test(open), `${n}: the record on this device: ${open}`);
  check((await p.textContent('#panel')).includes(NAMES.tb) && !(await wide()), `${n}: the table names it`); await shot('table');
  await p.evaluate(() => __catan.goTab('home')); await wait(400); check((await p.innerText('.ed-cont .mn-gs')).startsWith(NAMES.tb + ' · turn'), `${n}: Continue: ${await p.innerText('.ed-cont .mn-gs')}`); await home('with a game going'); await shot('home-going');
  // the lobby of an online room (a made-up room: nothing is sent)
  const lobby = await p.evaluate(() => { const a = __catan.app, was = a.net; a.net = { status: 'lobby', code: '42', isHost: true, mySeat: 0, seats: [{ kind: 'human', name: 'Ann' }, { kind: 'empty' }, { kind: 'empty' }], options: { rules: { x: { sea: {}, ck: {} } } } }; __catan.goTab('online'); const t = document.body.innerText; return [t, (a.net = was, 0)][0]; });
  check(lobby.includes('Expansions: ' + BOTH) && !old(lobby), `${n}: online lobby`);
  // My stats: records saved under the first names
  await p.goto(base + '#home'); await p.reload(); await wait(500); const raw = await p.evaluate(() => localStorage.getItem('gamelog:catan'));
  await p.click('#meBtn'); await p.waitForSelector('.pf-ov [data-pf-filter="variant"]'); await wait(300); await p.evaluate(() => document.querySelectorAll('.pf-g').forEach(d => { d.open = true; }));
  const st = await p.$eval('.pf-ov', e => e.textContent); check(!old(st) && ['Seafarers + Cities & Knights, To 14', 'Traders & Barbarians, Friendly robber', NAMES.ep, NAMES.sea].every(q => st.split(q).length >= 4), `${n}: My stats: filter, table and each game show the new names ${old(st)}`); await shot('stats');
  await p.selectOption('.pf-ov [data-pf-filter="variant"]', { label: 'Seafarers + Cities & Knights, To 14' }); await wait(200); const one = await p.$$eval('.pf-g', q => q.map(e => e.textContent)); check(one.length === 1 && one[0].includes('Seafarers + Cities & Knights, To 14') && !(await wide()) && !old(await p.$eval('.pf-ov', e => e.textContent)), `${n}: the filter still finds the old game`);
  check(raw === await p.evaluate(() => localStorage.getItem('gamelog:catan')), `${n}: the saved records are untouched`);
  // In-person
  await p.goto(base + 'tracker.html'); await p.waitForSelector('[data-act=ck]', { timeout: 60000 }); await wait(500); const sw = await p.innerText('[data-act=ck]'); check(sw.trim() === NAMES.ck && !(await wide()) && !(await cut('[data-act=ck]')).length, `${n}: In-person switch: ${sw}`); await shot('inperson');
  await p.click('[data-act=ck]'); await p.click('[data-act=random]'); await wait(300); if (await p.$('[data-act=lock]')) await p.click('[data-act=lock]'); await p.waitForSelector('[data-pad]'); await p.locator('[data-act=ck-help]').locator('visible=true').first().click(); await wait(400);
  const h = await p.innerText('body'); check(h.includes('Cities & Knights here') && !old(h) && !(await wide()), `${n}: In-person help ${old(h)}`); await shot('inperson-help');
  check(!errs.length, `${n}: no page errors ${errs.slice(0, 3).join(' | ')}`); await ctx.close();
}
await b.close();
console.log(bad ? bad + ' FAILED' : 'all passed');
process.exit(bad ? 1 : 0);
