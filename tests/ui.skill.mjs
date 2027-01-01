// "By skill level" on the Stats page and "Card efficiency" in a game (Tim, 2026-12-27/28): "a graph that has x axis as
// skill level and y axis as all these data points", "a new metric that basically is just card efficiency".
// At 393x659 and 1280x800 (WebKit):
//   - a chart per number, every level a point, inside the screen, names not cut, data only asked for on the Stats page
//   - tap (phone) or hover (laptop) on a chart shows the level, the value, its margin and the number of games
//   - the stats sheet and the end panel show Card efficiency; a game saved before the counter has no such number
//   node tests/ui.skill.mjs <baseUrl> [outDir] [data.js to use in place of js/skill-data.js]      (serve the folder first)
import { createRequire } from 'node:module';
import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs';
const require = createRequire(import.meta.url);
const pw = require(path.join(os.homedir(), '.claude/tools/node_modules/playwright'));
const E = require('../js/engine.js'), AI = require('../js/ai.js'), SK = require('../js/skill.js'), B = require('../js/bench.js');
const [base, out, data] = process.argv.slice(2);
globalThis.window = {}; new Function('window', 'module', fs.readFileSync(data || new URL('../js/skill-data.js', import.meta.url), 'utf8'))(globalThis.window, undefined);
const D = globalThis.window.CatanSkillData, ids = Object.keys(D.levels);
function mulberry(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// a late game, your turn, played by the computers (as tests/ui.endview.mjs)
let st = E.newGame([{ name: 'You', kind: 'human' }, { name: 'Bart', kind: 'cpu', level: 'hard' }, { name: 'Max', kind: 'cpu', level: 'medium' }, { name: 'Chris', kind: 'cpu', level: 'easy' }], { board: 'random' }, 4242);
st.players[0].kind = 'cpu'; st.players[0].level = 'hard';
const r = mulberry(5);
for (let g = 0; st.phase !== 'over' && g < 300000; g++) {
  const p = E.actors(st)[0]; st = E.apply(st, p, AI.choose(st, p, r));
  if (st.phase === 'main' && st.turn === 0 && st.players.some((P, i) => E.publicVP(st, i) >= 8)) break;
}
if (st.phase === 'over') throw new Error('late game not built');
st.players[0].kind = 'human';
const want = st.players.map((_, i) => Math.round(E.efficiency(st, i) * 100) + '%').sort();
const old = JSON.parse(JSON.stringify(st)); delete old.rec; old.stats.forEach(s => { delete s.spent; });

let bad = 0;
const check = (ok, msg) => { console.log((ok ? 'PASS ' : 'FAIL ') + msg); if (!ok) bad++; };
const b = await pw.webkit.launch({ headless: true });
for (const [n, opts] of [['phone', { ...pw.devices['iPhone 15'], viewport: { width: 393, height: 659 } }], ['laptop', { viewport: { width: 1280, height: 800 } }]]) {
  const shot = (p, name, o) => out && p.screenshot({ path: path.join(out, `skill-${n}-${name}.png`), ...o });
  const open = async (save, hash) => {
    const ctx = await b.newContext(opts);
    await ctx.addInitScript(s => { try { if (!sessionStorage.getItem('seeded')) { if (s) localStorage.setItem('catan.game', s); localStorage.setItem('catan.settings', JSON.stringify({ speed: 'test' })); sessionStorage.setItem('seeded', '1'); } } catch (e) {} }, save ? JSON.stringify(save) : '');
    if (data) await ctx.route('**/js/skill-data.js*', q => q.fulfill({ path: data, contentType: 'text/javascript' }));
    const p = await ctx.newPage(); p.errs = []; p.asked = [];
    p.on('pageerror', e => p.errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') p.errs.push(m.text()); }); p.on('request', q => { if (/skill-data/.test(q.url())) p.asked.push(q.url()); });
    await p.goto(base + hash); await p.waitForTimeout(1200);
    return p;
  };
  // ---- the Stats page
  let p = await open(null, '#menu');
  check(!p.asked.length, `${n}: the menu does not load the data`);
  await p.click('[data-menu="stats"]'); await p.waitForSelector('.sk-c .st-svg'); await p.waitForTimeout(500);
  await shot(p, 'page');
  const m = await p.evaluate(() => {
    const q = document.querySelector('#skillBox').closest('.phase').getBoundingClientRect(), H = [...document.querySelectorAll('.sk-h')];
    return { top: q.top, charts: document.querySelectorAll('.sk-c .st-svg').length, pts: [...document.querySelectorAll('.sk-c .st-svg')].map(s => s.querySelectorAll('.sk-pt').length), cut: H.filter(h => h.scrollWidth > h.clientWidth).map(h => h.textContent),
      nan: /NaN|undefined|Infinity/.test(document.querySelector('#skillBox').innerHTML), over: document.documentElement.scrollWidth - innerWidth, note: document.querySelector('.sk-note').textContent, bad: /[ÃÂâ]/.test(document.querySelector('#skillBox').textContent) };
  });
  check(m.charts === SK.CHARTS.length && m.pts.every(k => k === ids.length), `${n}: ${m.charts} charts, ${ids.length} levels on each`);
  check(!m.cut.length, `${n}: no chart name is cut ${m.cut.join(', ')}`); check(!m.nan && !m.bad, `${n}: no broken numbers or letters`); check(m.over <= 0, `${n}: no sideways scroll (${m.over})`);
  check(m.top < opts.viewport.height - 100, `${n}: the panel shows without scrolling (top ${Math.round(m.top)})`);
  check(m.note.includes(D.levels[ids[0]].n.toLocaleString('en-US')), `${n}: ${m.note.trim()}`);
  // first, middle and last level on the first, a side and the last chart
  for (const [j, i] of [[0, 0], [0, ids.length - 1], [1, 2], [n === 'phone' ? 3 : 4, ids.length - 1], [SK.CHARTS.length - 1, 5]]) {
    const [k, name, share] = SK.CHARTS[j], c = p.locator(`.sk-c[data-k="${k}"]`); await c.scrollIntoViewIfNeeded();
    const at = await c.locator('.sk-pt').nth(i).boundingBox(), xy = [at.x + at.width / 2, at.y + 14];
    if (n === 'phone') await p.touchscreen.tap(...xy); else await p.mouse.move(...xy);
    await p.waitForTimeout(100);
    const tip = c.locator('.sk-tip'), txt = await tip.innerText(), box = await tip.boundingBox(), [v, e] = SK.text(D.levels[ids[i]][k], share);
    check(txt.includes(B.label(ids[i])) && txt.includes(v) && txt.includes(e) && txt.includes(D.levels[ids[i]].n.toLocaleString('en-US') + ' games'), `${n}: ${name}: ${txt.replace(/\s+/g, ' ')}`);
    check(box.x >= 0 && box.x + box.width <= opts.viewport.width && box.y >= 0, `${n}: the tip is on the screen`);
    check(await p.locator('.sk-tip:visible').count() === 1, `${n}: one tip at a time`);
    if (j === 1) await shot(p, 'tip');
  }
  if (n === 'phone') await p.touchscreen.tap(200, 5); else await p.mouse.move(640, 5);
  await p.waitForTimeout(100); check(await p.locator('.sk-tip:visible').count() === 0, `${n}: the tip goes away`);
  for (let i = 1, H = 0; i < 4; i++) { await p.evaluate(k => document.querySelectorAll('.sk-c')[k].scrollIntoView(), Math.min(26, i * (n === 'phone' ? 8 : 10))); await p.waitForTimeout(150); await shot(p, 'more' + i); }
  await p.click('[data-why="skill"]'); await p.waitForTimeout(400); await shot(p, 'why');
  check(/Card efficiency: cards spent/.test(await p.locator('#sheet').innerText()), `${n}: the ? explains the numbers`);
  check(p.asked.length === 1, `${n}: the data was asked for once`); check(!p.errs.length, `${n}: no errors on the Stats page ${p.errs.join(' | ')}`);
  await p.context().close();

  // ---- in a game: the stats sheet, then the end panel
  p = await open(st, '#play'); await p.click('#statsBtn'); await p.waitForTimeout(500);
  const rowOf = () => p.evaluate(() => { const tr = [...document.querySelectorAll('#sheet tr')].find(x => /Card efficiency/.test(x.textContent)); if (tr) tr.scrollIntoView({ block: 'center' }); return tr ? [...tr.children].slice(1).map(t => t.textContent.trim()) : null; });
  const got = await rowOf(); await shot(p, 'sheet');
  check(got && JSON.stringify(got.slice().sort()) === JSON.stringify(want), `${n}: the stats sheet shows Card efficiency ${got}`);
  await p.evaluate(() => { const x = document.querySelector('#sheet [data-close]'); if (x) x.click(); });
  await p.evaluate(() => new Promise(res => {
    const C = window.__catan; let k = 0;
    const iv = setInterval(() => {
      const c = C.current(); if (!c || c.g.phase === 'over' || ++k > 4000) { clearInterval(iv); res(); return; }
      if (C.app.coverFor >= 0) { const bt = document.querySelector('#readyBtn'); if (bt) bt.click(); return; }
      if (c.toAct.includes(c.seat)) { try { C.act(window.CatanAI.choose(c.g, c.seat, Math.random)); } catch (e) {} }
    }, 30);
  }));
  await p.waitForTimeout(6500); await shot(p, 'end');
  const end = await p.evaluate(() => ({ txt: document.querySelector('#panel').innerText, want: window.__catan.current().g.players.map((_, i) => Math.round(window.CatanEngine.efficiency(window.__catan.current().g, i) * 100) + '%'), over: document.documentElement.scrollWidth - innerWidth }));
  check((end.txt.match(/Card efficiency/g) || []).length === 4 && end.want.every(w => end.txt.includes('Card efficiency ' + w)), `${n}: the end panel shows Card efficiency ${end.want}`);
  check(end.over <= 0 && !p.errs.length, `${n}: no errors in the game ${p.errs.join(' | ')}`);
  await p.context().close();

  p = await open(old, '#play'); await p.click('#statsBtn'); await p.waitForTimeout(500);
  check(await p.locator('#sheet tr').count() > 5 && await rowOf() === null, `${n}: a game saved before the counter opens and shows no such row`); check(!p.errs.length, `${n}: no errors with the old save ${p.errs.join(' | ')}`);
  await p.context().close();
}
await b.close();
console.log(bad ? `${bad} FAILED` : 'ALL PASS');
process.exit(bad ? 1 : 0);
