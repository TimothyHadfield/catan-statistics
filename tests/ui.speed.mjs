// speed.html in headless WebKit at 393 px and 1280 px: every line filled in, "one question" a sensible number, no errors, no overflow.
//   node tests/ui.speed.mjs <baseUrl> [outDir]      (serve the folder first)
import { createRequire } from 'node:module';
import path from 'node:path';
import os from 'node:os';
const require = createRequire(import.meta.url);
const pw = require(path.join(os.homedir(), '.claude/tools/node_modules/playwright'));
const [base, out] = process.argv.slice(2); let bad = 0;
const check = (ok, msg) => { console.log((ok ? 'PASS ' : 'FAIL ') + msg); if (!ok) bad++; };
const b = await pw.webkit.launch({ headless: true });
for (const [n, opts] of [['phone', { ...pw.devices['iPhone 15'], viewport: { width: 393, height: 659 } }], ['laptop', { viewport: { width: 1280, height: 800 } }]]) {
  const p = await (await b.newContext(opts)).newPage(), errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto(base.replace(/\/?$/, '/') + 'speed.html'); await p.click('#go'); await p.waitForFunction(() => window.__speed || /^Error/.test(document.querySelector('#prog').textContent), null, { timeout: 300000 });
  const r = await p.evaluate(() => ({ s: window.__speed, rows: [...document.querySelectorAll('#out tr')].map(t => [...t.children].map(c => c.textContent)), over: document.documentElement.scrollWidth > innerWidth + 1, low: document.querySelector('#one').getBoundingClientRect().bottom <= innerHeight }));
  check(!!r.s && r.s.one > 0.1 && r.s.one < 100, `${n}: one question ${r.s && r.s.one} ms; ${JSON.stringify(r.s)}`); check(r.rows.length === 6 && r.rows.every(x => x[1]), `${n}: ${JSON.stringify(r.rows)}`);
  check(!r.over && r.low, `${n}: no sideways overflow, the new line shows without scrolling`); check(!errs.length, `${n}: no console errors ${errs.slice(0, 3).join(' | ')}`);
  if (out) await p.screenshot({ path: path.join(out, `speed-${n}.png`) });
}
await b.close(); console.log(bad ? bad + ' FAILED' : 'ALL PASS'); process.exit(bad ? 1 : 0);
