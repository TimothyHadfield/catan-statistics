// Every place that names the look-ahead computer says "Master" (Tim 12-31), and an Expert game still says Expert: the seats, the setup line on
// the home screen, a game under way, My stats ("Vs each level") and the list of games in the profile panel. The saved records keep their words.
//   node tests/ui.master.mjs <baseUrl> [outDir] [chromium|webkit]      (serve the folder first; laptop and phone width)
import { createRequire } from 'node:module';
import path from 'node:path';
import os from 'node:os';
const require = createRequire(import.meta.url);
const pw = require(path.join(os.homedir(), '.claude/tools/node_modules/playwright'));
const [base, out, engine] = process.argv.slice(2);
let bad = 0;
const check = (ok, msg) => { console.log((ok ? 'PASS ' : 'FAIL ') + msg); if (!ok) bad++; };
const NOW = Math.floor(Date.now() / 1000), rec = (i, r, l, build, more) => ({ i: 'g' + i, e: NOW - 3600 * i, s: NOW - 3600 * i - 900, u: 900, m: 'computer', l, n: 4, f: 1, r, sc: r === 'w' ? 10 : 7, os: [9, 6, 5], k: 60, x: { build, town: 2 }, ...more });
const A = 'expert@v5.1-ahead/s30m', B = 'expert@v5.1/s30m', LOG = [rec(1, 'w', 'expert', A), rec(2, 'l', 'expert', B), rec(3, 'l', null, A, { o: ['hard', 'expert', 'hard'] }), rec(4, 'l', null, A, { o: ['expert', 'expert', 'hard'] }), rec(5, 'w', 'hard', undefined), rec(6, 'l', 'expert', A)];

for (const [n, opts, eng] of [['laptop', { viewport: { width: 1280, height: 800 } }, engine || 'chromium'], ['phone', { ...pw.devices['iPhone 15'], viewport: { width: 393, height: 659 } }, 'webkit']]) {
  const b = await pw[eng].launch({ headless: true }), ctx = await b.newContext(opts), p = await ctx.newPage(), errs = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  // catan.ahead = 1 is what a laptop writes down after its timing; a phone is never timed (js/app.js farAsk), so it never has it
  await ctx.addInitScript(fast => { try { if (!sessionStorage.getItem('seeded')) { localStorage.clear(); if (fast) localStorage.setItem('catan.ahead', '1'); localStorage.setItem('catan.settings', JSON.stringify({ speed: 'normal', n: 4, seats: ['human', 'ahead', 'ahead', 'expert', 'medium', 'medium'] })); sessionStorage.setItem('seeded', '1'); } } catch (e) {} }, n === 'laptop');
  const shot = name => (out ? p.screenshot({ path: path.join(out, `master-${n}-${name}.png`) }) : null), wide = () => p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), text = () => p.evaluate(() => document.body.innerText);
  await p.goto(base + '#play'); await p.waitForTimeout(1500);
  const seats = await p.evaluate(() => [...document.querySelectorAll('select[data-seat] option:checked')].map(o => o.textContent)); await shot('seats');
  if (n === 'laptop') check(seats.filter(s => s === 'Computer · Master').length === 2, 'laptop: the seats say ' + seats.join(', ')); else { const far = await p.evaluate(() => [...document.querySelectorAll('select[data-seat] option[value="ahead"]')].map(o => o.textContent + (o.disabled ? ' off' : ' on'))); check(!seats.some(s => /Master|ahead/i.test(s)) && far.length === 3 && far.every(t => t === 'Computer · Master (computer only) off'), 'phone: Master can\'t be picked and says why: ' + seats.join(', ') + ' / ' + far[0]); }
  check(!/look-ahead/i.test(await text()) && !(await wide()), n + ': setup screen without the old name, no sideways overflow');
  await p.goto(base + '#home'); await p.waitForTimeout(800); await shot('home'); const home = await text(); check(!/look-ahead/i.test(home) && !(await wide()), n + ': home screen: ' + (home.match(/[^\n]*(Master|Expert)[^\n]*/g) || ['(names no computer)']).join(' | '));
  // the records, in the shape the page writes them
  const key = 'gamelog:catan'; await p.evaluate(([k, l]) => localStorage.setItem(k, JSON.stringify({ v: 1, g: l.slice().reverse(), old: { g: 0, w: 0, l: 0, d: 0 } })), [key, LOG]); await p.reload(); await p.waitForTimeout(1200); const before = await p.evaluate(k => JSON.stringify(JSON.parse(localStorage.getItem(k)).g), key);
  await p.goto(base + '#stats'); await p.waitForTimeout(800); await shot('stats');
  const rows = await p.evaluate(() => [...document.querySelectorAll('.vs-tbl tbody tr')].map(r => [...r.children].slice(0, 2).map(c => c.textContent.trim()).join(' '))); check(rows.includes('Master 2') && rows.some(r => /^Expert v5\.1 1$/.test(r)), n + ': Vs each level: ' + rows.join(' | ')); check(!(await wide()), n + ': stats: no sideways overflow');
  await p.evaluate(() => window.Profile.openPanel()); await p.waitForSelector('.pf-g'); await p.waitForTimeout(400);
  const list = () => p.evaluate(() => [...document.querySelectorAll('.pf-g')].map(r => r.querySelector('summary span').textContent + ' / ' + ((r.querySelector('p') || {}).textContent.match(/vs [^·]*/) || [''])[0].trim())), foe = l => l.map(t => t.split(' ·')[0]);
  let l = await list(); console.log(l.join('\n')); check(foe(l).join() === 'Master,Expert,Mixed,Mixed,Hard,Master', n + ': the list of games names Master only where the build says so'); check(/Hard, Master, Hard/.test(l[2]) && /Expert, Expert, Hard/.test(l[3]), n + ': a mixed table: the one Expert seat is Master; with two it stays as saved');
  await p.evaluate(() => document.querySelector('.pf-games').scrollIntoView()); await p.waitForTimeout(300); await shot('games');
  await p.selectOption('[data-pf-filter="level"]', 'expert'); await p.waitForTimeout(400); l = await list(); check(foe(l).join() === 'Master,Expert,Master', n + ': also with a filter on: ' + foe(l).join());
  check(before === await p.evaluate(k => JSON.stringify(JSON.parse(localStorage.getItem(k)).g), key), n + ': the saved records are untouched'); check(!errs.length, n + ': no errors ' + errs.join(' | '));
  await b.close();
}
console.log(bad ? bad + ' FAILED' : 'ALL PASS'); process.exit(bad ? 1 : 0);
