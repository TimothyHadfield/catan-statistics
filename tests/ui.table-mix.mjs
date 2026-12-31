// The table with Seafarers and Cities & Knights together: Stats, Quit, Undo, the small graph and the message line beside the
// ship and knight controls. Headless WebKit, 393x659 and 1280x800, 4 and 6 players, with a whole game played in the page.
//   node tests/ui.table-mix.mjs <baseUrl> [outDir]      (serve the folder first)
import { createRequire } from 'node:module';
import path from 'node:path';
import os from 'node:os';
const require = createRequire(import.meta.url), pw = require(path.join(os.homedir(), '.claude/tools/node_modules/playwright'));
const E = require('../js/engine.js'), CG = require('../js/adapter.js'); for (const f of ['sea', 'ck', 'sea-ai', 'ck-ai']) require(`../js/x/${f}.js`);
const [base, out] = process.argv.slice(2), NAMES = ['You', 'Bart', 'Max', 'Chris', 'Dee', 'Eve'];
const mulberry = a => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
function midGame(n) { // your turn after the roll, at least one wall on the table, cards enough to build with
  for (let seed = 40 + n; seed < 80; seed++) {
    const r = mulberry(seed); let st = E.newGame(NAMES.slice(0, n).map(name => ({ name, kind: 'cpu', level: 'medium' })), { x: { sea: { scenario: 'shores' }, ck: {} } }, seed);
    for (let i = 0; i < 20000 && st.phase !== 'over'; i++) {
      if (st.phase === 'main' && st.turn === 0 && st.turns >= 8 * n && st.x.ck.walls.some(v => st.vOwner[v] > 0) && E.legal(st, 0).some(m => m.t === 'road')) { st.players[0].kind = 'human'; st.gid = 'mix' + n; st.v = 1; return st; }
      const p = E.actors(st)[0]; st = E.apply(st, p, CG.game.bot({ state: st }, p, r));
    }
  }
  throw new Error('no fitting game with ' + n);
}
let bad = 0; const check = (ok, msg, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + msg + (ok || x === undefined ? '' : ' ' + JSON.stringify(x))); if (!ok) bad++; };
const SIZE = { phone: { ...pw.devices['iPhone 15'], viewport: { width: 393, height: 659 } }, laptop: { viewport: { width: 1280, height: 800 } } };
// everything that is wrong with the table right now, as short texts ([] = fine)
const LOOK = () => {
  const bad = [], R = e => e && e.getClientRects().length ? e.getBoundingClientRect() : null, q = s => document.querySelector(s), hit = (a, b, m = 1) => a && b && a.left < b.right - m && a.right > b.left + m && a.top < b.bottom - m && a.bottom > b.top + m;
  const stats = R(q('#statsBtn')), quit = R(q('#quitBtn')), undo = R(q('#undoBtn')), chart = R(q('#liveChart')), frame = R(q('#board .frame')) || R(q('#board')), dice = R(q('#dice')), builds = R(q('#panel .builds')), bar = R(q('.ck-bar')), last = q('#panel .last.fit');
  for (const [n, r] of Object.entries({ stats, quit, chart })) if (!r) bad.push(n + ' missing'); else if (r.left < 0 || r.right > innerWidth + 1 || r.top < 0 || r.bottom > innerHeight + 1) bad.push(n + ' off screen');
  if (stats && quit && stats.left > quit.left) bad.push('Stats is right of Quit');
  if (hit(chart, frame) && q('#board .frame')) bad.push('graph on the board'); if (hit(chart, stats) || hit(chart, quit)) bad.push('graph on a button');
  document.querySelectorAll('#seats .opp').forEach(o => { if (hit(chart, R(o))) bad.push('graph on an opponent'); const b = R(o); o.querySelectorAll('.ck-seat > *').forEach(k => { const r = R(k); if (r && r.right > b.right + .5) bad.push('sticks out of a seat card by ' + Math.round(r.right - b.right)); }); });
  if (undo) { if (undo.right > innerWidth || undo.bottom > innerHeight) bad.push('Undo off screen'); for (const [n, r] of Object.entries({ dice, builds, bar })) if (hit(undo, r, 4)) bad.push('Undo on ' + n); }
  if (last && R(last)) { const g = document.createRange(); g.selectNodeContents(last); const t = g.getBoundingClientRect(), l = R(last); if (t.right > l.right + 1 || t.top < l.top - 1 || t.bottom > l.bottom + 1 || hit(t, undo) || hit(t, dice) || hit(t, builds) || hit(t, bar)) bad.push('message not whole: ' + last.textContent); }
  if (document.documentElement.scrollWidth > innerWidth || document.documentElement.scrollHeight > innerHeight) bad.push('page scrolls'); return bad;
};
for (const n of [4, 6]) {
  const st = midGame(n);
  for (const size of ['phone', 'laptop']) {
    const tag = `${size} ${n}p`, b = await pw.webkit.launch({ headless: true }), ctx = await b.newContext(SIZE[size]), errs = [], shot = k => (out ? p.screenshot({ path: path.join(out, `mix-${size}-${n}-${k}.png`) }) : null);
    await ctx.addInitScript(s => { if (sessionStorage.s) return; sessionStorage.s = 1; localStorage.setItem('catan.game', s); localStorage.setItem('catan.settings', JSON.stringify({ speed: 'test' })); }, JSON.stringify(st));
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); await p.goto(base + '#play'); await p.waitForSelector('#endBtn', { timeout: 20000 }); await p.waitForTimeout(500);
    const at = () => p.evaluate(() => { const u = document.querySelector('#undoBtn'), r = u && u.getBoundingClientRect(), g = __catan.app.st; return { on: !!u && !u.disabled, box: r && [r.left, r.top, r.width, r.height].map(Math.round).join(), roads: g.eOwner.filter(o => o === 0).length, mode: __catan.app.mode, tab: __catan.app.tab }; });
    await shot('table'); let L = await p.evaluate(LOOK); check(!L.length, `${tag}: the table is right`, L); const a = await at(); check(a.box && !a.on, `${tag}: Undo there, grey`, a);
    await p.click('[data-build="road"]'); await p.waitForTimeout(300); let s = await at(); L = await p.evaluate(LOOK); await shot('road'); check(s.mode === 'road' && s.on && s.box === a.box && !L.length, `${tag}: Road picked: Undo on, in the same place`, [s, L]);
    await p.click('#undoBtn'); await p.waitForTimeout(200); s = await at(); check(!s.mode && !s.on, `${tag}: Undo un-picks it`, s);
    await p.evaluate(() => { const g = __catan.app.st; __catan.act(CatanEngine.legal(g, 0).find(m => m.t === 'road')); }); await p.waitForTimeout(300); s = await at(); check(s.roads === a.roads + 1 && s.on, `${tag}: a road built`, s);
    await p.click('#undoBtn'); await p.waitForTimeout(300); s = await at(); check(s.roads === a.roads, `${tag}: Undo takes it back`, s);
    await p.click('#statsBtn'); await p.waitForTimeout(400); await shot('stats'); check(await p.evaluate(() => !document.querySelector('#sheet').hidden && document.documentElement.scrollWidth <= innerWidth), `${tag}: Stats opens`); await p.click('#sheet [data-close]').catch(() => p.evaluate(() => document.querySelector('#sheetBack').click())); await p.waitForTimeout(300);
    // a whole game: the computer's choice for you, every table on the way looked at
    await p.evaluate(src => { const look = eval('(' + src + ')'); window.__seen = { looks: 0, bad: {} }; const iv = setInterval(() => { const c = __catan.current(); if (!c || c.g.phase === 'over') { clearInterval(iv); return; } if (!document.querySelector('#sheet').hidden) { document.querySelector('#sheetBack').click(); return; }
      window.__seen.looks++; look().forEach(k => { window.__seen.bad[k] = (window.__seen.bad[k] || 0) + 1; }); if (c.toAct.includes(c.seat)) { try { __catan.act(CatanGame.game.bot({ state: __catan.app.st }, c.seat, Math.random)); } catch (e) { window.__seen.bad['move: ' + e.message] = 1; } } }, 40); }, LOOK.toString());
    const over = await p.waitForFunction(() => { const c = __catan.current(); return c && c.g.phase === 'over'; }, null, { timeout: 300000 }).then(() => true, () => false); const seen = await p.evaluate(() => window.__seen);
    check(!Object.keys(seen.bad).length && seen.looks > 15, `${tag}: right in all of ${seen.looks} looks during the game`, seen.bad); check(over, `${tag}: the game ends`, await p.evaluate(() => { const g = __catan.app.st; return [g.phase, g.turns, g.logN]; })); await p.waitForTimeout(6000); await shot('end');
    if (!over) { await p.evaluate(() => document.querySelector('#quitBtn').click()); await p.waitForTimeout(300); check(await p.evaluate(() => !document.querySelector('#sheet').hidden), `${tag}: Quit asks`); }
    check(!errs.length, `${tag}: no page errors`, errs); await b.close();
  }
}
console.log(bad ? `${bad} FAILED` : 'ALL PASS'); process.exit(bad ? 1 : 0);
