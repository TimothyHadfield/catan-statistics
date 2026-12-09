// End of a game (Tim, 2026-12-09): "Once a game finishes, the user wants to be able to see how everything went
// ... if any mistakes were made or just have a picture of the board". A real game (the computers, then the
// page's own play for you) is finished in the page; then checks at 393x659 and 1280x800 (WebKit):
//   - the board is not covered by anything (sampled points all hit the board)
//   - the end panel shows the result and the table log button ([data-feed]), which opens the log
//   node tests/ui.endview.mjs <baseUrl> [outDir]      (serve the folder first)
import { createRequire } from 'node:module';
import path from 'node:path';
import os from 'node:os';
const require = createRequire(import.meta.url);
const pw = require(path.join(os.homedir(), '.claude/tools/node_modules/playwright'));
const E = require('../js/engine.js'), AI = require('../js/ai.js');
const [base, out] = process.argv.slice(2);
function mulberry(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// a late game: someone on 8+ points, your turn (a finished save is not reopened, so the page plays the end)
let st = E.newGame([{ name: 'You', kind: 'human' }, { name: 'Bart', kind: 'cpu', level: 'hard' }, { name: 'Max', kind: 'cpu', level: 'medium' }, { name: 'Chris', kind: 'cpu', level: 'easy' }], { board: 'random' }, 4242);
st.players[0].kind = 'cpu'; st.players[0].level = 'hard';
const r = mulberry(5);
for (let g = 0; st.phase !== 'over' && g < 300000; g++) {
  const p = E.actors(st)[0];
  st = E.apply(st, p, AI.choose(st, p, r));
  if (st.phase === 'main' && st.turn === 0 && st.players.some((P, i) => E.publicVP(st, i) >= 8)) break;
}
if (st.phase === 'over') throw new Error('late game not built');
st.players[0].kind = 'human';

let bad = 0;
const check = (ok, msg) => { console.log((ok ? 'PASS ' : 'FAIL ') + msg); if (!ok) bad++; };
const b = await pw.webkit.launch({ headless: true });
for (const [n, opts] of [['phone', { ...pw.devices['iPhone 15'], viewport: { width: 393, height: 659 } }], ['laptop', { viewport: { width: 1280, height: 800 } }]]) {
  const ctx = await b.newContext(opts);
  await ctx.addInitScript(s => { try { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('catan.game', s); localStorage.setItem('catan.settings', JSON.stringify({ speed: 'test' })); sessionStorage.setItem('seeded', '1'); } } catch (e) {} }, JSON.stringify(st));
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await p.goto(base + '#play'); await p.waitForTimeout(1500);
  const fin = await p.evaluate(() => new Promise(res => {
    const C = window.__catan; let k = 0;
    const iv = setInterval(() => {
      const c = C.current();
      if (!c || c.g.phase === 'over' || ++k > 4000) { clearInterval(iv); res(c ? c.g.phase : 'none'); return; }
      if (C.app.coverFor >= 0) { const bt = document.querySelector('#readyBtn'); if (bt) bt.click(); return; }
      if (c.toAct.includes(c.seat)) { try { C.act(window.CatanAI.choose(c.g, c.seat, Math.random)); } catch (e) {} }
    }, 30);
  }));
  check(fin === 'over', `${n}: game played to the end in the page (${fin})`);
  await p.waitForTimeout(6500); // the finale moment, then the end panel
  const m = await p.evaluate(() => {
    const wrap = document.querySelector('.board-wrap'), br = (wrap.querySelector('svg') || wrap).getBoundingClientRect();
    let c = 0;
    for (let x = .2; x < .85; x += .1) for (let y = .2; y < .85; y += .1) { const h = document.elementFromPoint(br.left + br.width * x, br.top + br.height * y); if (!h || !wrap.contains(h)) c++; }
    return { covered: c, head: (document.querySelector('#panel .h') || {}).textContent || '', feed: !!document.querySelector('#panel [data-feed]') };
  });
  check(m.covered === 0, `${n}: board not covered (${m.covered} points covered)`);
  check(/win/.test(m.head), `${n}: end panel shows the result ("${m.head}")`);
  check(m.feed, `${n}: the table log button is on the end panel`);
  if (out) await p.screenshot({ path: path.join(out, `endview-${n}.png`) });
  if (m.feed) {
    await p.click('#panel [data-feed]'); await p.waitForTimeout(400);
    const lines = await p.evaluate(() => document.querySelectorAll('#sheet .feed li').length);
    check(lines > 5, `${n}: the log opens with the game's plays (${lines} lines)`);
    if (out) await p.screenshot({ path: path.join(out, `endview-${n}-log.png`) });
  }
  check(!errs.length, `${n}: no page errors ${errs.join(' | ')}`);
  await ctx.close();
}
await b.close();
console.log(bad ? `${bad} FAILED` : 'ALL PASS');
process.exit(bad ? 1 : 0);
