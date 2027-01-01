// How long an expansion's Hard computer thinks in headless WebKit at 393 px, on the real page's own scripts (not slowed; slow.mjs is the slowed one).
//   node tools/x/webkit.mjs <baseUrl> ep 4 [s1,s2]      one game of n Hards per scenario (serve the project folder first)
import { createRequire } from 'node:module'; import path from 'node:path'; import os from 'node:os';
const require = createRequire(import.meta.url), pw = require(path.join(os.homedir(), '.claude/tools/node_modules/playwright'));
const [base, key = 'ep', n = '4', only] = process.argv.slice(2), { speed } = require('./kits.cjs'), list = speed(key, +n).filter(g => !only || only.split(',').includes(g.id));
const b = await pw.webkit.launch(), page = await (await b.newContext({ ...pw.devices['iPhone 15'], viewport: { width: 393, height: 659 } })).newPage(), errs = []; page.on('pageerror', e => errs.push(e.message));
await page.goto(base.replace(/\/?$/, '/') + '?x=all#home'); await page.click(key === 'pair' ? '[data-xgame*="sea"][data-xgame*="ck"]' : `[data-xgame="${key}"]`); await page.waitForFunction(L => L.every(k => window.CatanEngine.X.ais[k] && window.CatanEngine.X.uis[k]), key === 'pair' ? ['sea', 'ck'] : [key]);
const all = [], q = (L, x) => L.slice().sort((a, c) => a - c)[Math.min(L.length - 1, Math.floor(L.length * x))].toFixed(0);
for (const { id, rules } of list) {
  const R = await page.evaluate(async ({ rules, n }) => {
    const E = window.CatanEngine, CG = window.CatanGame, r0 = CG.refused.n, ms = []; let k = 0;
    let st = E.newGame(Array.from({ length: n }, (_, i) => ({ name: 'P' + i, kind: 'cpu', level: 'hard' })), rules, 4711);
    while (st.phase !== 'over') { const L = E.actors(st), p = L[k++ % L.length], t = performance.now(), m = CG.game.bot({ state: st }, p, Math.random); ms.push(performance.now() - t); st = E.apply(st, p, m); if (k % 40 === 0) await new Promise(f => setTimeout(f, 0)); }
    return { ms, refused: CG.refused.n - r0 };
  }, { rules, n: +n });
  console.log(`${id || key}: ${R.ms.length} moves, half under ${q(R.ms, 0.5)} ms, p95 ${q(R.ms, 0.95)}, longest ${q(R.ms, 1)}, refused ${R.refused}`); all.push(...R.ms);
}
console.log(`all, WebKit 393 px, ${n} players: ${all.length} moves, p95 ${q(all, 0.95)} ms, p99 ${q(all, 0.99)}, longest ${q(all, 1)}; page errors ${errs.length} ${errs[0] || ''}`); await b.close();
