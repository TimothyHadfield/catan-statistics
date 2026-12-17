// Late-game corner odds (Tim 2026-12-17: "if "odds" are turned on, show a good amount of odds on verticies on the
// board, no matter how many positions are left ... Something like the top 20%"). A real late game (someone on 8+
// points), Odds on, Red odds off, headless WebKit at 393x659 and 1280x800: the board shows a number on at least
// 5 open corners (all of them if fewer are open), and the old rule (7+ dots only) would have shown fewer.
//   node tests/ui.odds-late.mjs <baseUrl> [outDir]      (serve the folder first)
import { createRequire } from 'node:module';
import path from 'node:path';
import os from 'node:os';
const require = createRequire(import.meta.url);
const pw = require(path.join(os.homedir(), '.claude/tools/node_modules/playwright'));
const E = require('../js/engine.js'), AI = require('../js/ai.js');
const [base, out] = process.argv.slice(2);
function mulberry(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// a late game, your turn to roll; the seed is picked so few open corners have 7+ dots
let st, open = [], old = 0;
for (let seed = 1; seed < 60; seed++) {
  st = E.newGame([{ name: 'You', kind: 'cpu', level: 'hard' }, { name: 'Bart', kind: 'cpu', level: 'hard' }, { name: 'Max', kind: 'cpu', level: 'medium' }, { name: 'Chris', kind: 'cpu', level: 'easy' }], { board: 'random' }, seed);
  const r = mulberry(seed);
  for (let g = 0; st.phase !== 'over' && g < 300000; g++) {
    const p = E.actors(st)[0]; st = E.apply(st, p, AI.choose(st, p, r));
    if (st.phase === 'roll' && st.turn === 0 && st.players.some((P, i) => E.publicVP(st, i) >= 8)) break;
  }
  if (st.phase === 'over') continue;
  const G = E.geo(st);
  open = G.V.map((_, v) => v).filter(v => st.vOwner[v] < 0 && G.V[v].edges.every(e => G.E[e].v.every(u => st.vOwner[u] < 0)));
  old = open.filter(v => G.V[v].hexes.reduce((a, h) => a + E.pips(st.hexNum[h]), 0) >= 7).length;
  if (old < 5 && open.length >= 5) { console.log(`seed ${seed}: ${open.length} open corners, ${old} with 7+ dots`); break; }
}
st.players[0].kind = 'human';

let bad = 0;
const check = (ok, msg) => { console.log((ok ? 'PASS ' : 'FAIL ') + msg); if (!ok) bad++; };
const b = await pw.webkit.launch({ headless: true });
for (const [n, opts] of [['phone', { ...pw.devices['iPhone 15'], viewport: { width: 393, height: 659 } }], ['laptop', { viewport: { width: 1280, height: 800 } }]]) {
  const ctx = await b.newContext(opts);
  await ctx.addInitScript(s => { try { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('catan.game', s); localStorage.setItem('catan.settings', JSON.stringify({ speed: 'test', spotOdds: true, oddsAll: false })); sessionStorage.setItem('seeded', '1'); } } catch (e) {} }, JSON.stringify(st));
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await p.goto(base + '#play'); await p.waitForTimeout(1500);
  const shown = await p.evaluate(() => document.querySelectorAll('#live .odds-p').length);
  check(shown >= Math.min(5, open.length), `${n}: ${shown} open corners show a number (${open.length} open, old rule ${old})`);
  check(shown > old, `${n}: more than the old 7+ rule showed`);
  if (out) await p.screenshot({ path: path.join(out, `odds-late-${n}.png`) });
  check(!errs.length, `${n}: no page errors ${errs.join(' | ')}`);
  await ctx.close();
}
await b.close();
console.log(bad ? `${bad} FAILED` : 'ALL PASS');
process.exit(bad ? 1 : 0);
