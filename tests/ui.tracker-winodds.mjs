// In-person page in Safari's engine: pick playing colours + names, place the starting towns and roads,
// see the chance to win appear (only then, only chosen colours, adds to 100), finish, find it in Past games.
// Usage: node tests/ui.tracker-winodds.mjs http://127.0.0.1:<port>/tracker.html [shotDir]
import { createRequire } from 'node:module';
import path from 'node:path';
import os from 'node:os';
const require = createRequire(import.meta.url);
const pw = require(path.join(os.homedir(), '.claude/tools/node_modules/playwright'));

const [url, shots] = process.argv.slice(2);
if (!url) { console.error('usage: node tests/ui.tracker-winodds.mjs <tracker.html url> [shotDir]'); process.exit(2); }
const fails = [];
const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };

const browser = await pw.webkit.launch();
for (const [w, h, tag] of [[393, 659, 'phone'], [1280, 800, 'laptop']]) {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(url);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForSelector('[data-act=random]', { timeout: 30000 });
  console.log(`-- ${tag} ${w}x${h}`);

  const picked = () => page.$$eval('[data-pick-color][aria-pressed="true"]', bs => bs.map(b => b.dataset.pickColor + b.textContent));
  check(JSON.stringify(await picked()) === JSON.stringify(['red1', 'blue2', 'white3', 'orange4']), `start screen: four colours picked, numbered in turn order (${await picked()})`);
  await page.click('[data-pick-color=orange]');
  await page.fill('[data-name=red]', 'Jake');
  await page.fill('[data-name=white]', 'Ana');
  check(JSON.stringify(await picked()) === JSON.stringify(['red1', 'blue2', 'white3']), 'orange taken out');
  if (shots) await page.screenshot({ path: path.join(shots, `start-${tag}.png`) });
  await page.click('[data-act=random]');
  await page.waitForSelector('[data-summary]');
  const bar = await page.$$eval('[data-players] .ip-col', bs => bs.map(b => b.getAttribute('aria-label') + ':' + b.textContent));
  check(JSON.stringify(bar) === JSON.stringify(['red player:J', 'blue player:', 'white player:A']), `player bar shows only the 3 chosen colours, with name letters (${bar})`);

  // snake setup: red blue white white blue red, a town then a road each
  const order = ['red', 'blue', 'white', 'white', 'blue', 'red'];
  const winCells = () => page.$$eval('[data-summary] [data-row] [data-win]', cs => cs.map(c => c.textContent));
  let early = [];
  for (let i = 0; i < order.length; i++) {
    const c = order[i];
    await page.click(`[aria-label="${c} player"]`);
    await page.click('[data-mode=settlement]');
    const k = await page.evaluate(i => {
      const open = [...document.querySelectorAll('[data-vertex]')].filter(g => g.querySelector('[data-sum],[data-low]'));
      return open[(i * 7 + 3) % open.length].dataset.vertex;
    }, i);
    await page.dispatchEvent(`[data-vertex="${k}"]`, 'click');
    await page.click('[data-mode=road]');
    const e = await page.$eval(`[data-edge*="${k}"]`, g => g.dataset.edge);
    await page.dispatchEvent(`[data-edge="${e}"]`, 'click');
    if (i < order.length - 1) early = early.concat(await winCells());
  }
  check(early.length > 0 && early.every(t => t === '–'), `no chance shown before every start is placed (${[...new Set(early)]})`);
  const wins = await page.$$eval('[data-summary] [data-row] [data-win]', cs => cs.map(c => [c.closest('[data-row]').dataset.row, c.textContent]));
  const total = wins.reduce((a, [, t]) => a + parseInt(t, 10), 0);
  check(wins.length === 3 && wins.every(([, t]) => /^\d+%$/.test(t)) && total === 100, `chance to win for the 3 colours, adds to 100: ${JSON.stringify(wins)}`);
  check(JSON.stringify(wins.map(x => x[0])) === JSON.stringify(['red', 'blue', 'white']), 'rows in turn order');
  const names = await page.$$eval('[data-summary] [data-row] .nm', ns => ns.map(n => n.textContent));
  check(JSON.stringify(names) === JSON.stringify(['Jake', 'Blue', 'Ana']), `names in the table (${names})`);
  // fits: no page scroll, the table's win column is on screen
  const fit = await page.evaluate(() => {
    const r = document.querySelector('[data-summary] [data-row] [data-win]').getBoundingClientRect();
    return { sx: document.documentElement.scrollWidth > innerWidth, sy: document.documentElement.scrollHeight > innerHeight, vis: r.right <= innerWidth && r.bottom <= innerHeight && r.width > 0 };
  });
  check(!fit.sx && !fit.sy && fit.vis, `fits without scrolling, win column visible ${JSON.stringify(fit)}`);
  for (const n of [6, 8, 5]) await page.click(`[data-roll="${n}"]`);
  if (shots) await page.screenshot({ path: path.join(shots, `odds-${tag}.png`) });
  await page.click('[data-act=why]');
  const why = await page.textContent('[data-sheet=why] .why');
  check(/computer games/.test(why) && /off by about \d+ points/.test(why), 'the ? says how it was made and how accurate it is');
  if (shots) await page.screenshot({ path: path.join(shots, `why-${tag}.png`) });
  await page.click('[data-sheet=why] [data-act=close]');

  // finish: Ana (white) won -> Past games
  await page.click('[data-act=finish]');
  await page.click('[data-winner=white]');
  await page.waitForSelector('[data-sheet=past] [data-game]', { timeout: 15000 });
  const rows = await page.$$eval('[data-sheet=past] [data-game]', bs => bs.map(b => b.innerText.replace(/\s+/g, ' ')));
  check(rows.length === 1 && /Ana won/.test(rows[0]), `Past games lists it (${rows})`);
  if (shots) await page.screenshot({ path: path.join(shots, `past-${tag}.png`) });
  await page.click('[data-sheet=past] [data-game]');
  const det = await page.$$eval('[data-detail] [data-row]', rs => rs.map(r => r.innerText.replace(/\s+/g, ' ')));
  const detSum = det.reduce((a, t) => a + parseInt((t.match(/(\d+)%/) || [0, 0])[1], 10), 0);
  check(det.length === 3 && /Jake/.test(det[0]) && /Ana .*won/.test(det[2]) && detSum === 100, `detail: players, start chances, winner (${JSON.stringify(det)})`);
  check(await page.textContent('[data-sheet=game] [data-total]') === '3 rolls', 'detail: dice chart of the game');
  if (shots) await page.screenshot({ path: path.join(shots, `detail-${tag}.png`) });
  await page.click('[data-sheet=game] [data-act=close]');
  check(!!(await page.$('[data-act=random]')), 'a new game starts with the same players');
  await page.reload();
  await page.waitForSelector('[data-act=random]', { timeout: 30000 });
  check(await page.inputValue('[data-name=red]') === 'Jake' && JSON.stringify(await picked()) === JSON.stringify(['red1', 'blue2', 'white3']), 'colours and names survive a reload');
  const recent = await page.$$eval('#ip-recent option', os => os.map(o => o.value));
  check(recent.includes('Jake') && recent.includes('Ana'), `recent names remembered (${recent})`);
  check(!errors.length, `no page errors ${errors.join(' | ')}`);
  await page.close();
}
await browser.close();
console.log(fails.length ? `${fails.length} FAILED` : 'all ok');
process.exit(fails.length ? 1 : 0);
