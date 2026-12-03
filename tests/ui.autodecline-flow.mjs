// Auto-decline never makes the game wait on you (Tim 2026-12-03). Real flow, local game at Fast speed:
// you want only brick (★) and block Chris; your own turns are played by tapping Roll / End turn.
// Fails if any computer offer to you that should be declined is still waiting on you after 4 s.
//   node tests/ui.autodecline-flow.mjs <baseUrl> [seconds=150]      (run from the project root)
import { createRequire } from 'node:module';
import path from 'node:path';
import os from 'node:os';
const require = createRequire(import.meta.url);
const pw = require(path.join(os.homedir(), '.claude/tools/node_modules/playwright'));
const [base, secArg] = process.argv.slice(2);
const SECS = +secArg || 150;
const E = require(path.resolve('js/engine.js')), AI = require(path.resolve('js/ai.js'));
function mulberry(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
let st = E.newGame(['You', 'Bartholomew', 'Maxi', 'Chris'].map(n => ({ name: n, kind: 'cpu', level: 'hard' })), { board: 'random' }, 31);
const r = mulberry(4); let g = 0;
while (!(st.turns >= 8 && st.turn === 0 && st.phase === 'roll')) { const p = E.actors(st)[0]; st = E.apply(st, p, AI.choose(st, p, r)); if (++g > 200000) throw new Error('setup'); }
st.players[0].kind = 'human';
const b = await pw.webkit.launch({ headless: true });
const page = await (await b.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
const errs = []; page.on('pageerror', e => errs.push(String(e)));
await page.addInitScript(s => { if (!sessionStorage.getItem('s')) { localStorage.setItem('catan.game', s); localStorage.setItem('catan.settings', JSON.stringify({ speed: 'fast' })); sessionStorage.setItem('s', '1'); } }, JSON.stringify(st));
await page.goto(base + '#play'); await page.waitForSelector('#mine .hand');
await page.click('[data-want]'); await page.click('[data-wantr="1"]'); await page.click('[data-want]'); // want brick only
await page.click('[data-block="3"]'); // block Chris
const t0 = Date.now(); let declined = 0, shown = 0, stuck = null, waitSince = 0, lastKey = '';
while (Date.now() - t0 < SECS * 1000 && !stuck) {
  const s = await page.evaluate(() => { const c = window.__catan.current(); if (!c) return null; const g = c.g, o = g.offer;
    return { phase: g.phase, turn: g.turn, mine: c.toAct.includes(c.seat), ask: !!o && o.stage === 'ask' && o.from !== c.seat, key: o ? `${g.log.length}:${o.from}:${o.give}` : '',
      from: o && o.from, gives: o && o.give, shownAccept: !!document.querySelector('[data-ans="1"]'), roll: !!document.querySelector('#rollBtn:not([disabled])'), end: !!document.querySelector('#endBtn:not([disabled])'), over: g.phase === 'over' }; });
  if (!s || s.over) break;
  if (s.phase === 'trade' && s.mine && s.ask) {
    const filt = s.from === 3 || !s.gives[1];
    if (s.key !== lastKey) { lastKey = s.key; waitSince = Date.now(); if (filt) declined++; else shown++; }
    if (filt && Date.now() - waitSince > 4000) stuck = s;
    if (!filt && s.shownAccept) await page.click('[data-ans="0"]'); // a wanted offer: we just say no ourselves
  } else if (s.turn === 0 && s.mine && s.phase === 'roll' && s.roll) await page.click('#rollBtn');
  else if (s.turn === 0 && s.mine && s.phase === 'main' && s.end) await page.click('#endBtn');
  else if (s.mine && s.phase === 'discard') { await page.evaluate(() => { const c = window.__catan.current(), P = c.g.players[c.seat], need = c.g.discard[c.seat], give = [0, 0, 0, 0, 0]; let k = need; for (let r = 0; r < 5 && k; r++) { const t = Math.min(P.res[r], k); give[r] = t; k -= t; } window.__catan.act({ t: 'discard', cards: give }); }); }
  else if (s.mine && s.phase === 'robber') { await page.evaluate(() => { const c = window.__catan.current(), g = c.g, AI = window.CatanAI; const a = AI && AI.choose ? AI.choose(g, c.seat, Math.random) : null; if (a) window.__catan.act(a); }); }
  await page.waitForTimeout(150);
}
console.log(JSON.stringify({ seconds: Math.round((Date.now() - t0) / 1000), declined, shown, stuck, errs }));
await b.close();
process.exit(stuck || errs.length || declined === 0 ? 1 : 0);
