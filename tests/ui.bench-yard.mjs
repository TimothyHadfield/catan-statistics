// The Benchmark page has the yardstick of the newest Expert (it says "Yardstick pending" while its games are still being played).
// WebKit at 393x659 and 1280x800, headless:   node tests/ui.bench-yard.mjs <baseUrl> [outDir]      (serve the folder first)
import { createRequire } from 'node:module';
import path from 'node:path';
import os from 'node:os';
const require = createRequire(import.meta.url);
const pw = require(path.join(os.homedir(), '.claude/tools/node_modules/playwright'));
const LV = require('../js/bench.js').expertId(require('../js/own/own-expert.js').VERSION);
const [base, out] = process.argv.slice(2);
let bad = 0;
const check = (ok, msg) => { console.log((ok ? 'PASS ' : 'FAIL ') + msg); if (!ok) bad++; };
const b = await pw.webkit.launch({ headless: true });
for (const [n, opts] of [['phone', { ...pw.devices['iPhone 15'], viewport: { width: 393, height: 659 } }], ['laptop', { viewport: { width: 1280, height: 800 } }]]) {
  const p = await (await b.newContext(opts)).newPage(), errs = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto(base + '#bench'); await p.waitForTimeout(1500);
  await p.click(`[data-blv="${LV}"]`); await p.waitForTimeout(300);
  const r = await p.evaluate(() => ({ text: document.body.innerText, over: document.documentElement.scrollWidth - innerWidth }));
  if (out) await p.screenshot({ path: path.join(out, `yard-${n}.png`) });
  check(/Benchmark/.test(r.text) && !/yardstick pending/i.test(r.text), `${n}: ${LV} has its yardstick`);
  check(await p.evaluate(l => window.CatanBenchYard[l].n === 300 && Object.keys(window.CatanBenchYard[l].deals).length === 20, LV), `${n}: 20 deals, 300 games each`);
  check(r.over <= 0 && !errs.length, `${n}: no sideways scroll, no errors ${errs.join(' | ')}`);
}
await b.close();
console.log(bad ? `${bad} FAILED` : 'ALL PASS');
process.exit(bad ? 1 : 0);
