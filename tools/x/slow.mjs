// How long an expansion's Hard computer thinks in headless Chromium on a processor slowed 6 times (about an old phone).
//   node tools/x/slow.mjs ep 4 [6] [moves a game, 0 = whole games] [another file for its last script, e.g. an older ck-ai.js]      one game of n Hards per scenario; prints the times of a move and of a seat's whole turn
import { createRequire } from 'node:module'; import path from 'node:path'; import os from 'node:os'; import fs from 'node:fs'; import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url), pw = require(path.join(os.homedir(), '.claude/tools/node_modules/playwright')), ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '../..');
const [key = 'ep', n = '4', rate = '6', most = '0', other = ''] = process.argv.slice(2), { kits, speed } = require('./kits.cjs');
const b = await pw.chromium.launch(), page = await b.newPage(); await page.goto('about:blank');
const files = ['js/engine.js', 'js/ai.js', 'js/adapter.js', ...(key === 'pair' ? ['sea', 'ck', 'sea-ai', 'ck-ai'].map(f => `js/x/${f}.js`) : [`js/x/${key}.js`, kits[key].ai])]; if (other) files[files.length - 1] = path.resolve(other);
for (const f of files) await page.addScriptTag({ content: fs.readFileSync(path.isAbsolute(f) ? f : path.join(ROOT, f), 'utf8') });
const cdp = await page.context().newCDPSession(page); await cdp.send('Emulation.setCPUThrottlingRate', { rate: +rate });
let worst = null; const all = [], turns = [], q = (L, x) => (L.length ? L.sort((a, c) => a - c)[Math.min(L.length - 1, Math.floor(L.length * x))].toFixed(0) : '-');
for (const { id, rules } of speed(key, +n)) {
  await page.evaluate(({ rules, n }) => {
    const E = window.CatanEngine;
    window.T = { st: E.newGame(Array.from({ length: n }, (_, i) => ({ name: 'P' + i, kind: 'cpu', level: 'hard' })), rules, 4711), k: 0, ms: [], turns: {} };
  }, { rules, n: +n });
  for (let done = false, c = 0; !done && (!+most || c < +most); c += 40) {
    done = await page.evaluate(() => {
      const E = window.CatanEngine, CG = window.CatanGame, T = window.T;
      for (let i = 0; i < 40 && T.st.phase !== 'over'; i++) { const L = E.actors(T.st), p = L[T.k++ % L.length], key = T.st.turns + '/' + p, t = performance.now(), m = CG.game.bot({ state: T.st }, p, Math.random), ms = performance.now() - t; T.ms.push([ms, T.st.phase]); { const o = T.turns[key] || (T.turns[key] = { ms: 0, moves: 0, top: 0 }); o.ms += ms; o.moves++; if (ms > o.top) o.top = ms; } T.st = E.apply(T.st, p, m); }
      return T.st.phase === 'over';
    });
  }
  const R = await page.evaluate(() => ({ ms: window.T.ms, seats: Object.values(window.T.turns), refused: (window.CatanGame).refused.n })), L = R.ms.map(x => x[0]), big = R.seats.reduce((a, x) => (x.ms > a.ms ? x : a)), top = R.ms.reduce((a, x) => (x[0] > a[0] ? x : a), [0, '']);
  R.turns = R.seats.map(x => x.ms); if (!worst || big.ms > worst.ms) worst = { ...big, id: id || key };
  console.log(`${id || key}: ${L.length} moves, half under ${q(L, 0.5)} ms, p95 ${q(L, 0.95)}, p99 ${q(L, 0.99)}, longest ${top[0].toFixed(0)} (${top[1]}); a seat's whole turn p95 ${q(R.turns, 0.95)}, longest ${q(R.turns, 1)} (${big.moves} moves, the longest of them ${big.top.toFixed(0)}), over 5 s ${R.turns.filter(x => x > 5000).length} of ${R.turns.length}; refused ${R.refused}`);
  all.push(...L); turns.push(...R.turns);
}
console.log(`all, ${n} players, ${rate} times slower: ${all.length} moves, p95 ${q(all, 0.95)} ms, p99 ${q(all, 0.99)}, longest ${q(all, 1)}; whole turn p95 ${q(turns, 0.95)}, longest ${q(turns, 1)} (${worst.id}, ${worst.moves} moves), over 5 s ${turns.filter(x => x > 5000).length} of ${turns.length} turns`);
await b.close();
