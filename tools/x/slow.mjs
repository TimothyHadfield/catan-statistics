// How long an expansion's Hard computer thinks in headless Chromium on a processor slowed 6 times (about an old phone).
//   node tools/x/slow.mjs ep 4 [6] [moves a game, 0 = whole games]      one game of n Hards per scenario; prints the times of a move and of a seat's whole turn
import { createRequire } from 'node:module'; import path from 'node:path'; import os from 'node:os'; import fs from 'node:fs'; import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url), pw = require(path.join(os.homedir(), '.claude/tools/node_modules/playwright')), ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '../..');
const [key = 'ep', n = '4', rate = '6', most = '0'] = process.argv.slice(2), { kits, scensFor, mapsFor } = require('./kits.cjs');
const names = key === 'ep' ? scensFor(+n) : key === 'sea' ? mapsFor(+n) : [''];
const b = await pw.chromium.launch(), page = await b.newPage(); await page.goto('about:blank');
for (const f of ['js/engine.js', 'js/ai.js', 'js/adapter.js', `js/x/${key}.js`, kits[key].ai]) await page.addScriptTag({ content: fs.readFileSync(path.join(ROOT, f), 'utf8') });
const cdp = await page.context().newCDPSession(page); await cdp.send('Emulation.setCPUThrottlingRate', { rate: +rate });
const all = [], turns = [], q = (L, x) => (L.length ? L.sort((a, c) => a - c)[Math.min(L.length - 1, Math.floor(L.length * x))].toFixed(0) : '-');
for (const id of names) {
  await page.evaluate(({ key, id, n }) => {
    const E = window.CatanEngine, x = key === 'ep' ? { ep: { scenario: id } } : key === 'sea' ? { sea: { scenario: id } } : { ck: {} };
    window.T = { st: E.newGame(Array.from({ length: n }, (_, i) => ({ name: 'P' + i, kind: 'cpu', level: 'hard' })), { x }, 4711), k: 0, ms: [], turns: {} };
  }, { key, id, n: +n });
  for (let done = false, c = 0; !done && (!+most || c < +most); c += 40) {
    done = await page.evaluate(() => {
      const E = window.CatanEngine, CG = window.CatanGame, T = window.T;
      for (let i = 0; i < 40 && T.st.phase !== 'over'; i++) { const L = E.actors(T.st), p = L[T.k++ % L.length], key = T.st.turns + '/' + p, t = performance.now(), m = CG.game.bot({ state: T.st }, p, Math.random), ms = performance.now() - t; T.ms.push([ms, T.st.phase]); T.turns[key] = (T.turns[key] || 0) + ms; T.st = E.apply(T.st, p, m); }
      return T.st.phase === 'over';
    });
  }
  const R = await page.evaluate(() => ({ ms: window.T.ms, turns: Object.values(window.T.turns), refused: (window.CatanGame).refused.n })), L = R.ms.map(x => x[0]), top = R.ms.reduce((a, x) => (x[0] > a[0] ? x : a), [0, '']);
  console.log(`${id || key}: ${L.length} moves, half under ${q(L, 0.5)} ms, p95 ${q(L, 0.95)}, p99 ${q(L, 0.99)}, longest ${top[0].toFixed(0)} (${top[1]}); a seat's whole turn p95 ${q(R.turns, 0.95)}, longest ${q(R.turns, 1)}; refused ${R.refused}`);
  all.push(...L); turns.push(...R.turns);
}
console.log(`all, ${n} players, ${rate} times slower: ${all.length} moves, p95 ${q(all, 0.95)} ms, p99 ${q(all, 0.99)}, longest ${q(all, 1)}; whole turn p95 ${q(turns, 0.95)}, longest ${q(turns, 1)}`);
await b.close();
