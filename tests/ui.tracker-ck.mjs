// In-person play with Cities and Knights, in Safari's engine (headless WebKit), only by tapping what is on screen:
// the switch, a roll in 3 taps, who takes what and who draws, the ship landing, a lost city, undo, knights, walls,
// Improve, the robber, a reload, Past games; at 393 px and 1280 px, 4 and 6 colours. And Online play's odds table.
//   node tests/ui.tracker-ck.mjs http://127.0.0.1:<port>/ [shotDir] [only: phone4,phone6,laptop4,laptop6,site,setup,off,online]
import { createRequire } from 'node:module';
import path from 'node:path';
import os from 'node:os';
const require = createRequire(import.meta.url);
const pw = require(path.join(os.homedir(), '.claude/tools/node_modules/playwright'));
const FX = require('./tracker-fixture.cjs'), TB = require('../js/tracker-board.js'), TC = require('../js/tracker-ck.js');
const E = require('../js/engine.js'), CG = require('../js/adapter.js'); require('../js/x/ck-ai.js');

const base = process.argv[2], shots = process.argv[3] && process.argv[3] !== '-' ? process.argv[3] : null, only = process.argv[4] ? process.argv[4].split(',') : null;
if (!base) { console.error('usage: node tests/ui.tracker-ck.mjs <site root url> [shotDir] [only]'); process.exit(2); }
const fails = [], errors = [];
const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
const same = (a, b, what) => check(JSON.stringify(a) === JSON.stringify(b), `${what}${JSON.stringify(a) === JSON.stringify(b) ? '' : `: got ${JSON.stringify(a)}, not ${JSON.stringify(b)}`}`);
const browser = await pw.webkit.launch();
const PHONE = { width: 393, height: 659 }, LAPTOP = { width: 1280, height: 720 };
const section = async (name, fn) => { if (only && !only.includes(name)) return; try { await fn(name); } catch (e) { check(false, `${name}: ${String(e.message || e).split('\n')[0]}`); } };

async function open(vp, seed, url = 'tracker.html') {
  const ctx = await browser.newContext({ viewport: vp, hasTouch: vp.width < 800, deviceScaleFactor: shots ? 2 : 1 });
  await ctx.addInitScript(s => { if (!sessionStorage.seeded) { sessionStorage.seeded = '1'; Object.keys(s).forEach(k => localStorage.setItem(k, s[k])); } }, Object.fromEntries(Object.entries(seed || {}).map(([k, v]) => [k, JSON.stringify(v)])));
  const p = await ctx.newPage(); p.setDefaultTimeout(15000); p.setDefaultNavigationTimeout(90000); // a busy laptop loads slowly
  p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
  await p.goto(base + url, { timeout: 60000 }); return p;
}
const shot = (p, name) => (shots ? p.screenshot({ path: path.join(shots, name + '.png') }) : null);
const press = async (p, sel) => { await p.locator(sel).locator('visible=true').first().click(); await p.waitForTimeout(40); };
const saved = p => p.evaluate(() => JSON.parse(localStorage.getItem('catan.tracker')));
const row = (p, c) => p.$eval(`[data-ptable] [data-row="${c}"]`, r => ({ pts: +r.querySelector('[data-pts]').dataset.pts, awake: +r.querySelector('[data-awake]').dataset.awake, got: r.querySelector('[data-got]').dataset.got, draw: r.querySelector('[data-draw]').dataset.draw === '1' }));
// a tap on the board where a finger would land: the middle of a corner or a tile
const corner = async (p, k) => { const [x, y] = await p.$eval(`[data-vertex="${k}"]`, g => { const c = g.querySelector('circle') || g, r = c.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }); await p.mouse.click(x, y); await p.waitForTimeout(60); };
// everything shown: inside the screen, not cut off, 40 px or more to tap, no two buttons on each other
async function fit(p, what) {
  await p.waitForTimeout(300); // a button just pressed is still a little smaller, for longer on a busy laptop
  await p.waitForFunction(() => !document.getAnimations().some(a => a instanceof CSSTransition && a.playState === 'running'), null, { timeout: 15000 });
  const bad = await p.evaluate(() => {
    const out = [], W = innerWidth, H = innerHeight, B = [];
    if (document.documentElement.scrollWidth > W + 1) out.push('scrolls sideways'); if (document.documentElement.scrollHeight > H + 1) out.push(`page scrolls: ${document.documentElement.scrollHeight} > ${H}`);
    const sheet = document.querySelector('.sheet, .ip-sheet'), root = sheet || document.querySelector('.ip');
    root.querySelectorAll('button, label').forEach(b => { const r = b.getBoundingClientRect(); if (!r.width) return; const n = b.dataset.act || b.dataset.die || b.dataset.tab || b.textContent.trim().slice(0, 12), a = getComputedStyle(b, '::after'), h = Math.max(r.height, a.content !== 'none' && a.position === 'absolute' ? parseFloat(a.height) || 0 : 0);
      if (h < 39.5 || r.width < 39.5) out.push(`${n} is ${Math.round(r.width)}x${Math.round(h)}`);
      if (!sheet && (r.left < -0.5 || r.right > W + 0.5 || r.top < -0.5 || r.bottom > H + 0.5)) out.push(n + ' is off the screen');
      if (b.tagName === 'BUTTON') { if (b.scrollWidth > b.clientWidth + 1) out.push(`${n}: text wider than its button by ${b.scrollWidth - b.clientWidth}`); B.push([n, r]); } });
    B.forEach(([n, a], i) => B.slice(i + 1).forEach(([m, b]) => { if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1) out.push(`${n} on ${m}`); }));
    if (!sheet) document.querySelectorAll('.ck-box .main').forEach(m => { const r = m.getBoundingClientRect(); if (!r.width) return; m.querySelectorAll('[data-row], .ck-strip').forEach(q => { const s = q.getBoundingClientRect(); if (s.height && s.bottom > r.bottom + 1.5) out.push(`row ${q.dataset.row || 'strip'} cut off by ${Math.round(s.bottom - r.bottom)}`); }); });
    return out;
  });
  check(!bad.length, `${what}: fits, nothing overlaps, 40 px targets${bad.length ? ': ' + bad.slice(0, 6).join('; ') : ''}`);
}

// blue: one city, alone on an ore 8, politics 2; red: strongest awake knight; nobody else has a knight
function realGame(n) {
  const g = FX.fullGame(n, { cities: 0, rolls: 0 }), G = FX.geometry(g.hexes), corners = h => [0, 1, 2, 3, 4, 5].map(i => TB.cornerKey(h, i));
  const near = (a, b) => a === b || G.nbrs[a].includes(b), ore = g.hexes.find(h => h.resource === 'ore'); ore.number = '8';
  g.hexes.forEach(h => { if (h !== ore && h.number === '8') h.number = '3'; });
  const K = corners(ore).find(k => g.hexes.every(h => h === ore || !corners(h).includes(k) || h.number)) || corners(ore)[0];
  g.settlements = g.settlements.filter(s => !near(s.vertex, K) && !corners(ore).includes(s.vertex)); const used = g.settlements.filter(s => s.player === 'blue')[0]; g.settlements = g.settlements.filter(s => s.player !== 'blue' || s === used);
  g.roads = g.roads.filter(r => g.settlements.some(s => r.player === s.player && r.edge.split('|').includes(s.vertex)));
  g.settlements.push({ vertex: K, player: 'blue', city: true }); const red = g.settlements.filter(s => s.player === 'red'); red.slice(0, 2).forEach(s => { s.city = true; });
  let s = Object.assign(g, { ck: TC.fresh() }); s.ck.lvl.blue = [0, 0, 2]; return { s, K, red: red.map(x => x.vertex) };
}

// ------------------------------------------------------------ a round at the table, by tapping
for (const [vp, tag] of [[PHONE, 'phone'], [LAPTOP, 'laptop']]) for (const n of [4, 6]) await section(tag + n, async name => {
  const { s: G0, K, red } = realGame(n), p = await open(vp, { 'catan.tracker': G0 }); await p.waitForSelector('[data-pad]', { timeout: 60000 }); await p.waitForTimeout(400);
  const die = async (...d) => { for (const x of d) await press(p, `[data-die="${x}"]`); };
  await fit(p, name);
  check(!(await p.$('[data-act=mine], [data-act=advisor], [data-win]')), `${name}: no Mine, Advisor or win chance`);
  // Tim's example: 3 taps, any order
  await die('y5', 'f2'); same((await saved(p)).history.length, 0, `${name}: two taps are no roll yet`); await die('r3'); await p.waitForTimeout(200);
  let b = await row(p, 'blue'); same([b.got, b.draw], ['1 ore, 1 coin', true], `${name}: 8 with red 3 and Politics: blue takes 1 ore + 1 coin and draws`);
  await fit(p, `${name} after a roll`); await shot(p, `${name}-roll`);
  await die('r4', 'f2', 'y4'); b = await row(p, 'blue'); same([b.got, b.draw], ['1 ore, 1 coin', false], `${name}: 8 with red 4: the same, no card`);
  await press(p, '[data-act=undo-roll]'); same([(await saved(p)).history, (await row(p, 'blue')).draw], [[8], true], `${name}: a roll taken back`);
  // odds: the commodity has its own column (5 dots of coin, on the 8)
  if (tag === 'phone') await press(p, '[data-tab=odds]'); if (await p.isChecked('[data-act=weighted] input')) await p.locator('[data-act=weighted]').first().click(); await p.waitForTimeout(100);
  const od = await p.$$eval('[data-summary] [data-row=blue] .dc', q => q.filter(e => e.offsetWidth).map(e => +e.textContent)); same([od.length, od[6]], [9, 5], `${name}: odds table: 8 kinds and all; blue has 5 dots of coin`);
  await fit(p, `${name} odds`); await shot(p, `${name}-odds`); if (tag === 'phone') { await press(p, '[data-tab=dice]'); await fit(p, `${name} dice`); await press(p, '[data-tab=table]'); }
  // a knight for red at the end of its road; strength 2, awake
  await press(p, 'button[aria-label="red player"]'); await press(p, '[data-mode=knight]'); const s0 = await saved(p), spot = TC.recruitSpots(s0, 'red')[0]; await corner(p, spot);
  same((await saved(p)).ck.kn, [{ c: 'red', v: spot, s: 1, on: 0 }], `${name}: a knight placed, asleep, strength 1`);
  await fit(p, `${name} knight`); await press(p, '[data-str="2"]'); await press(p, '[data-act=wake]'); same([(await row(p, 'red')).awake, await p.locator('[data-ck] .ck-kn').count()], [2, 1], `${name}: strength 2, awake, drawn on the board`); await shot(p, `${name}-knight`);
  await p.click('[data-act=ck-ship]'); check(/Awake/i.test(await p.innerText('[data-sheet=ck-ship]')), `${name}: the raiders sheet opens`); await fit(p, `${name} raiders sheet`); await p.click('[data-close]');
  // a wall on blue's city
  await press(p, 'button[aria-label="blue player"]'); await press(p, '[data-mode=wall]'); await corner(p, K); same((await saved(p)).ck.walls, [K], `${name}: a wall under blue's city`);
  // Improve: blue 2 up in trade; one down again
  await press(p, '[data-act=ck-improve]'); await press(p, '[data-track="1"] [data-act=up]'); await press(p, '[data-track="1"] [data-act=up]'); await press(p, '[data-track="1"] [data-act=down]'); await press(p, '[data-count=cards] button >> nth=1');
  same([(await saved(p)).ck.lvl.blue, await p.$eval('[data-total]', e => +e.dataset.total)], [[0, 1, 2], (await row(p, 'blue')).pts], `${name}: levels up and down`); await fit(p, `${name} Improve`); await shot(p, `${name}-improve`); await press(p, '[data-act=close]');
  check((await row(p, 'blue')).pts === 4, `${name}: blue 4 points: town 1, city 2, card 1`);
  // the ship: 7 steps; strength 3 (red 2, blue 1) against 2: blue, the weakest with a city, loses it on the roll that lands
  for (let i = 0; i < 6; i++) await die('y1', 'r1', 'fship'); same([await p.getAttribute('[data-ship]', 'data-ship'), await p.getAttribute('[data-end]', 'data-end')], ['6', 'blue'], `${name}: 6 steps, and it says blue would lose a city`);
  check((await p.$('[data-robber][opacity]')) !== null, `${name}: the robber sleeps`);
  // computer: Online play's track in the board's corner, with the ship and the locked cell; a phone shows it in the bar
  const track = () => p.$$eval('#board .ck-track', L => L.filter(e => e.getClientRects().length).map(e => [e.dataset.left, /locked/.test(e.getAttribute('aria-label'))].join()).join()); same([await track(), await p.isVisible('[data-act=ck-ship] svg.way')], tag === 'phone' ? ['', true] : ['1,true', false], `${name}: the barbarians' track is drawn once: ${tag === 'phone' ? 'in the bar' : 'in the board\'s corner'}`);
  if (tag === 'laptop') { await p.locator('#board .ck-track').click(); check(!!(await p.$('[data-sheet=ck-ship]')), `${name}: a tap on the track opens the barbarians box`); await p.click('[data-close]'); }
  const before = await saved(p);
  await die('y5', 'r3', 'fship'); await p.waitForTimeout(150); let a = await saved(p);
  check(/blue|Maximiliana/i.test(await p.innerText('[data-strip=land]')), `${name}: it says who lost: ${(await p.innerText('[data-strip=land]')).replace(/\s+/g, ' ')}`);
  same([a.settlements.find(q => q.vertex === K).city || false, a.ck.walls, a.ck.kn[0].on, a.ck.ship, a.ck.attacks, (await row(p, 'blue')).got], [false, [], 0, 0, 1, '1 ore'], `${name}: city to town, wall gone, knights asleep, ship back, and the 8 pays a town`);
  check((await p.$('[data-robber][opacity]')) === null, `${name}: the robber is awake now`); await fit(p, `${name} landing`); await shot(p, `${name}-lost`);
  await press(p, '[data-act=undo-roll]'); a = await saved(p); same([a.settlements, a.ck, a.history], [before.settlements, before.ck, before.history], `${name}: the landing taken back whole`);
  // red wakes a second strength: 3 against 3 is held, red the only one: a defender point
  await press(p, '[data-mode=knight]'); await corner(p, spot); await press(p, '[data-str="3"]'); await die('y2', 'r2', 'fship'); a = await saved(p); same([a.ck.def, a.settlements.find(q => q.vertex === K).city], [{ red: 1 }, true], `${name}: a draw is a win for the knights: red's defender point, no city lost`);
  // both of red's cities open: red has to choose (raiders again, red's knight asleep; blue's knight stays awake)
  await press(p, 'button[aria-label="blue player"]'); await press(p, '[data-mode=knight]'); await corner(p, TC.recruitSpots(a, 'blue')[0]); await press(p, '[data-act=wake]');
  for (let i = 0; i < 7; i++) await die('y1', 'r1', 'fship'); a = await saved(p); check(/Bartholomew: tap the city/.test(await p.innerText('[data-strip=land]')), `${name}: red has 2 cities and is asked which one falls`); check(await p.isDisabled('[data-die=y1]'), `${name}: no new roll before that`); await shot(p, `${name}-pick`);
  await corner(p, red[1]); a = await saved(p); same([red.slice(0, 2).map(v => !!a.settlements.find(q => q.vertex === v).city), await p.isDisabled('[data-die=y1]')], [[true, false], false], `${name}: the tapped one fell`);
  // the robber on a 7: picked up by itself, one tap puts it down
  await die('y3', 'r4', 'f0'); const to = a.hexes.find(h => h.number && !a.settlements.some(q => [0, 1, 2, 3, 4, 5].some(i => TB.cornerKey(h, i) === q.vertex))) || a.hexes.find(h => h.number);
  const mid = await p.evaluate(h => { const svg = document.querySelector('[data-board] svg'), q = svg.createSVGPoint(); q.x = h.x; q.y = h.y; const r = q.matrixTransform((document.querySelector('[data-robber]').parentNode).getScreenCTM()); return [r.x, r.y]; }, to); await p.mouse.click(...mid); await p.waitForFunction(id => document.querySelector('[data-robber]').dataset.robber === id, String(to.id), { timeout: 5000 }).catch(() => {});
  same(String(await p.getAttribute('[data-robber]', 'data-robber')), String(to.id), `${name}: after a 7 the robber goes where you tap`); if (await p.$('[data-strip] [data-act=ck-ok]')) await press(p, '[data-act=ck-ok]');
  // a reload keeps it all
  const was = await saved(p), pic = await p.innerText('[data-ptable]'); await p.reload({ timeout: 60000 }); await p.waitForSelector('[data-pad]', { timeout: 60000 }); await p.waitForTimeout(300); const now = await saved(p); same([now.ck, now.settlements, await p.innerText('[data-ptable]')], [was.ck, was.settlements, pic], `${name}: a reload changes nothing`); await fit(p, `${name} at the end`);
  // Finish: it lands in Past games with the raiders and the points
  await press(p, '[data-act=finish]'); await fit(p, `${name} Finish`); await shot(p, `${name}-finish`); await p.context().close();
});

// ------------------------------------------------------------ setting up from nothing, and Finish to Past games
await section('setup', async () => {
  const p = await open(PHONE); await p.waitForSelector('[data-act=random]'); check(!(await p.isChecked('[data-act=ck] input')), 'setup: Cities & Knights is off by default'); await shot(p, 'setup');
  const box = await p.locator('[data-act=ck]').boundingBox(); check(box.height >= 40 && box.y + box.height < 659, 'setup: its button is on screen, 40 px high');
  await p.click('[data-act=ck]'); await p.click('[data-act=random]'); await p.waitForTimeout(200); if (await p.$('[data-act=lock]')) await p.click('[data-act=lock]'); await p.waitForSelector('[data-pad] [data-die=fship]'); check(true, 'setup: Random and Lock lead to the Cities and Knights page'); await fit(p, 'setup: empty board');
  // the first towns: a colour's second building is a city by itself
  const s = await saved(p), g = FX.geometry(s.hexes), pick = []; const no = new Set(); for (const k of g.keys) { if (pick.length === 2) break; if (no.has(k)) continue; pick.push(k); no.add(k); g.nbrs[k].forEach(u => no.add(u)); }
  for (const k of pick) await corner(p, k); const t = await saved(p); same(t.settlements.map(q => !!q.city), [false, true], 'setup: town first, then a city');
  for (const d of ['y6', 'r6', 'fship']) await press(p, `[data-die=${d}]`);
  await p.click('[data-act=finish]'); await p.waitForTimeout(200); const names = await p.$$eval('.sheet button, .ip-sheet button', b => b.map(x => x.dataset.act || x.textContent.trim())); await shot(p, 'finish');
  const win = await p.$('[data-act=finish-save], [data-winner], .ip-sheet .btn.primary, .sheet .btn.primary'); check(!!win, 'Finish: something to save with: ' + names.join(', '));
  await win.click(); await p.waitForTimeout(400); const list = await p.evaluate(() => Object.keys(localStorage).filter(k => /hist|past|games/i.test(k)).map(k => localStorage.getItem(k)).join()); check(/"ck":\{/.test(list), 'Finish: the saved game knows it was Cities and Knights'); await shot(p, 'past');
  await p.context().close();
});

// ------------------------------------------------------------ the switch off: today's page
await section('off', async () => {
  const g = FX.fullGame(4), p = await open(PHONE, { 'catan.tracker': g }); await p.waitForSelector('[data-summary]');
  check(!(await p.$('.ck, .ck-bar, [data-die], [data-mode=knight]')), 'off: nothing of the expansion on an old saved game'); check(!('ck' in (await saved(p))), 'off: the save has no new field'); check(!!(await p.$('[data-act=mine]')), 'off: Mine is still there');
  await p.context().close();
});

// ------------------------------------------------------------ inside the site's own tab
await section('site', async () => {
  const p = await open({ width: 393, height: 659 }, { 'catan.tracker': realGame(6).s }, 'index.html#tracker'); await p.waitForSelector('#trackerFrame'); let f = null; for (let i = 0; i < 150 && !f; i++) { f = p.frames().find(q => /tracker\.html/.test(q.url())); if (!f) await p.waitForTimeout(100); }
  await f.waitForSelector('[data-pad]', { timeout: 30000 }); await p.waitForTimeout(400); const o = await f.evaluate(() => [document.documentElement.scrollHeight - innerHeight, document.documentElement.scrollWidth - innerWidth, Math.round(document.querySelector('[data-pad]').getBoundingClientRect().bottom - innerHeight)]);
  check(o[0] <= 1 && o[1] <= 1 && o[2] <= 0, `site tab: no scrolling, the dice are on screen (${o})`); await shot(p, 'site-6'); await p.context().close();
});

// ------------------------------------------------------------ Online play: the odds table counts commodities
await section('online', async () => {
  const game = x => { let q = 9; const r = () => { q = (q * 16807) % 2147483647; return q / 2147483647; }; let st = E.newGame(['Me', 'Blue', 'White', 'Orange'].map(name => ({ name, kind: 'cpu', level: 'easy' })), { vp: 13, ...(x ? { x: { ck: {} } } : {}) }, 143);
    for (let i = 0; i < 900; i++) { const a = E.actors(st)[0]; st = E.apply(st, a, CG.game.bot({ state: st }, a, r)); if (st.turn === 0 && st.phase === 'main' && st.turns > 24 && st.vLevel.some((l, v) => l === 2 && E.geo(st).V[v].hexes.some(h => [0, 2, 4].includes(st.hexRes[h])))) break; }
    st.players[0].kind = 'human'; st.gid = 'test'; st.v = 1; return st; };
  for (const x of [true, false]) { const st = game(x), kinds = x ? 8 : 5;
    const want = st.players.map(() => Array(kinds).fill(0)); st.vOwner.forEach((o, v) => { if (o >= 0) E.geo(st).V[v].hexes.forEach(h => { const r = st.hexRes[h], n = r < 0 ? 0 : 6 - Math.abs(7 - st.hexNum[h]); if (r < 0) return; const com = { 0: 7, 2: 5, 4: 6 }[r]; if (st.vLevel[v] === 2 && x && com) { want[o][r] += n; want[o][com] += n; } else want[o][r] += n * st.vLevel[v]; }); });
    for (const [vp, tag] of [[PHONE, 'phone'], [LAPTOP, 'laptop']]) {
      const nm = `online ${x ? 'Cities and Knights' : 'base'} ${tag}`, p = await open(vp, { 'catan.settings': { speed: 'test', x: { on: { ck: x }, opt: {} } } }, 'css/style.css'); await p.context().route(/js\/net\.js/, r => r.fulfill({ contentType: 'text/javascript', body: '' }));
      await p.evaluate(s => localStorage.setItem('catan.game', s), JSON.stringify(st)); await p.goto(base + '?x=all#play'); await p.waitForFunction(() => window.__catan && window.__catan.app.st && document.querySelector('#statsBtn')); await p.waitForTimeout(500);
      if (tag === 'phone') { await p.click('#statsBtn'); await p.waitForTimeout(300); await p.click('#sheet .st-groups [data-grp="income"]'); } // the dots table is in Stats, under Income
      const root = tag === 'phone' ? '#diceLive' : '#dotsBox', off = async () => { for (const l of await p.$$(`${root} .odds-lever`)) if (/Weighted/.test(await l.innerText()) && await l.$eval('input', i => i.checked)) { await l.click(); await p.waitForTimeout(150); } };
      const read = () => p.$eval(root + ' .dots', d => { const R = [...d.querySelectorAll('.dr')].map(r => ({ h: Math.round(r.getBoundingClientRect().height * 10) / 10, over: Math.max(...[...r.children].map(c => c.scrollWidth - c.clientWidth)), t: [...r.querySelectorAll('.dc')].map(c => c.textContent.trim()) })), b = d.getBoundingClientRect(); return { cols: R[0].t.length, rows: R.slice(2, 6).map(r => r.t), hs: R.map(r => r.h), over: Math.max(...R.map(r => r.over)), w: Math.round(b.width), spill: d.scrollWidth - d.clientWidth }; });
      await shot(p, nm.replace(/ /g, '-')); const wt = await read(); await off(); const t = await read(), extra = tag === 'laptop' ? 2 : 1;
      same(t.cols, kinds + extra, `${nm}: ${kinds} kinds of cards`); same(t.rows.map(r => r.slice(0, kinds).map(Number)), want, `${nm}: every colour's dots, kind by kind`); same(t.rows.map(r => +r[kinds]), want.map(r => r.reduce((a, b) => a + b, 0)), `${nm}: all`);
      check(t.spill <= 0 && t.over <= 1 && wt.over <= 1, `${nm}: nothing sticks out (${t.spill}, ${t.over}, weighted ${wt.over})`); console.log(`     ${nm}: ${t.w} px wide, rows ${t.hs}`); await shot(p, nm.replace(/ /g, '-') + '-plain');
      if (x) { const h2 = await p.$eval(root + ' .dots', d => { d.classList.remove('k8'); d.querySelectorAll('.dr').forEach(r => [...r.children].slice(6, 9).forEach(c => c.remove())); return [...d.querySelectorAll('.dr')].map(r => Math.round(r.getBoundingClientRect().height * 10) / 10); }); same(t.hs.map(Math.round), h2.map(Math.round), `${nm}: rows as high as with five kinds`); }
      await p.context().close(); } }
});

check(!errors.length, 'no page errors ' + errors.slice(0, 3).join(' | '));
await browser.close(); console.log(fails.length ? `${fails.length} FAILED` : 'all passed'); process.exit(fails.length ? 1 : 0);
