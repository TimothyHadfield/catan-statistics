// Back leaves, Undo takes back (Tim 2026-12-31: "I want to make it only game-wide back button. Basically bringing you to
// the menu previously ... I think we should make a second back button that will make the decision go back").
// Headless WebKit at 393x659 and 1280x800, a real mid-game save vs computers, real taps.
//   node tests/ui.undo.mjs <baseUrl> [outDir]      (serve the folder first)
import { createRequire } from 'node:module';
import path from 'node:path';
import os from 'node:os';
const require = createRequire(import.meta.url), pw = require(path.join(os.homedir(), '.claude/tools/node_modules/playwright'));
const E = require('../js/engine.js'), AI = require('../js/ai.js'), [base, out] = process.argv.slice(2);
const mulberry = a => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
function midGame() { // your turn after the roll, with cards for exactly one road
  let st = E.newGame(['You', 'Bart', 'Max', 'Chris'].map((name, i) => ({ name, kind: 'cpu', level: i ? 'medium' : 'hard' })), { board: 'random' }, 4246);
  const r = mulberry(9);
  for (let g = 0; g < 300000 && !(st.phase === 'main' && st.turn === 0 && st.turns >= 16); g++) { const p = E.actors(st)[0]; st = E.apply(st, p, AI.choose(st, p, r)); }
  const P = st.players[0]; P.kind = 'human'; const road = E.COST.road;
  P.res.forEach((n, k) => { st.bank[k] += n - road[k]; P.res[k] = road[k]; });
  return st;
}
let bad = 0; const check = (ok, msg, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + msg + (ok || x === undefined ? '' : ' ' + JSON.stringify(x))); if (!ok) bad++; };
const b = await pw.webkit.launch({ headless: true }), save = JSON.stringify(midGame());
for (const [tag, opts] of [['phone', { ...pw.devices['iPhone 15'], viewport: { width: 393, height: 659 } }], ['laptop', { viewport: { width: 1280, height: 800 } }]]) {
  const ctx = await b.newContext(opts), errs = [];
  await ctx.addInitScript(s => { if (!sessionStorage.getItem('in')) { sessionStorage.setItem('in', '1'); localStorage.setItem('catan.game', s); localStorage.setItem('catan.settings', JSON.stringify({ speed: 'test' })); } }, save);
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
  await p.goto(base + '#menu'); await p.waitForTimeout(1200); await p.evaluate(() => { window.__used = []; const u = Profile.used; Profile.used = (...a) => { window.__used.push(a[0]); return u.apply(Profile, a); }; });
  await p.click('.mn-go'); await p.waitForTimeout(600);
  const at = () => p.evaluate(() => { const c = __catan.current(), u = document.querySelector('#undoBtn'), R = u && u.getBoundingClientRect(), P = document.querySelector('#panel'); return { tab: __catan.app.tab, mode: __catan.app.mode, roads: c && __catan.app.st.eOwner.filter(o => o === 0).length, undo: u ? !u.disabled : null, box: R && [R.left, R.top, R.width, R.height].map(Math.round).join(), seen: !!R && R.bottom <= innerHeight && R.right <= innerWidth, h: R && R.height, over: P.scrollHeight - P.clientHeight, used: window.__used.join(), odds: __catan.app.st && JSON.parse(localStorage.getItem('catan.settings')).spotOdds }; });
  const tap = async sel => { await p.click(sel); await p.waitForTimeout(300); };
  const road = async () => { await tap('[data-build="road"]'); await p.evaluate(() => { const e = document.querySelector('#live [data-e]'); e.dispatchEvent(new MouseEvent('click', { bubbles: true })); }); await p.waitForTimeout(300); if ((await at()).roads === a.roads) await p.evaluate(() => __catan.act({ t: 'road', e: +document.querySelector('#live [data-e]').dataset.e })); await p.waitForTimeout(300); };
  const a = await at();
  check(a.tab === 'play' && a.undo === false && a.seen && a.h >= 40, `${tag}: Undo is by the build buttons, grey with nothing to take back`, a);
  await tap('[data-build="road"]'); let s = await at();
  if (out) await p.screenshot({ path: path.join(out, `undo-picked-${tag}.png`) });
  check(s.mode === 'road' && s.undo && s.box === a.box && s.over <= 0, `${tag}: Road picked: Undo is on, in the same place`, s);
  await tap('#undoBtn'); s = await at(); check(!s.mode && s.undo === false && s.tab === 'play' && !s.used, `${tag}: Undo un-picks it (the profile isn't told: no move was taken back)`, s);
  await road(); s = await at();
  if (out) await p.screenshot({ path: path.join(out, `undo-built-${tag}.png`) });
  check(s.roads === a.roads + 1 && s.undo && s.box === a.box, `${tag}: a road built: Undo is on`, s);
  await tap('#undoBtn'); s = await at(); check(s.roads === a.roads && s.used === 'undo' && s.tab === 'play', `${tag}: Undo takes the road back and the profile hears of it`, s);
  if (s.mode) await tap('#undoBtn'); s = await at(); check(!s.mode && s.undo === false, `${tag}: and then the picked button; nothing left`, s);
  // Back: only leaves
  await road(); await p.evaluate(() => { __catan.app.mode = null; __catan.render(); });
  await tap('#statsBtn'); check(await p.evaluate(() => !document.querySelector('#sheet').hidden), `${tag}: Stats opens`);
  if (await p.locator('#sheet [data-lever="count"]').count()) { await p.evaluate(() => document.querySelector('#sheet [data-lever="count"]').click()); await p.waitForTimeout(200); }
  const cnt = await p.evaluate(() => JSON.parse(localStorage.getItem('catan.settings')).count);
  await p.evaluate(() => document.querySelector('#backBtn').click()); await p.waitForTimeout(300); s = await at(); check(s.tab === 'play' && s.roads === a.roads + 1 && await p.evaluate(() => document.querySelector('#sheet').hidden), `${tag}: Back closes the box on top`, s);
  await p.evaluate(() => { __catan.app.mode = 'road'; __catan.render(); }); // a build button picked: Back used to un-pick it first
  await tap('#backBtn'); s = await at();
  if (out) await p.screenshot({ path: path.join(out, `undo-left-${tag}.png`) });
  check(s.tab === 'menu' && s.roads === a.roads + 1 && await p.evaluate(() => JSON.parse(localStorage.getItem('catan.settings')).count) === cnt, `${tag}: one Back and you're in the menu; the road and the switch stay`, s);
  await tap('.mn-go'); s = await at(); check(s.tab === 'play' && s.roads === a.roads + 1, `${tag}: the game goes on where it was`, s);
  check(!errs.length, `${tag}: no page errors ${errs.join(' | ')}`); await ctx.close();
}
await b.close(); console.log(bad ? `${bad} FAILED` : 'ALL PASS'); process.exit(bad ? 1 : 0);
