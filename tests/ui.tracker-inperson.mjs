// In-person play in Safari's engine (headless WebKit), 2026-11-30: harbours in one tap each, towns into cities,
// taking back a wrong roll, the Odds switch, Advisor rings, and a side column that never scrolls.
// Usage: node tests/ui.tracker-inperson.mjs http://127.0.0.1:<port>/ [shotDir] [only: ports,cities,roll,back,odds,rings,fit,narrow,shots]
// (the site root: the page is checked on its own and inside the site's In-person play tab, as it is used)
import { createRequire } from 'node:module';
import path from 'node:path';
import os from 'node:os';
const require = createRequire(import.meta.url);
const pw = require(path.join(os.homedir(), '.claude/tools/node_modules/playwright'));
const FX = require('./tracker-fixture.cjs');
const TB = require('../js/tracker-board.js');
let TA = null; try { TA = require('../js/tracker-advice.js'); } catch (e) { TA = null; }

const base = process.argv[2], shots = process.argv[3] && process.argv[3] !== '-' ? process.argv[3] : null;
const only = process.argv[4] ? process.argv[4].split(',') : null;
if (!base) { console.error('usage: node tests/ui.tracker-inperson.mjs <site root url> [shotDir] [only]'); process.exit(2); }
const want = k => !only || only.includes(k);
const fails = [];
const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
const PHONE = { width: 393, height: 659 }, LAPTOP = { width: 1280, height: 720 }, WIDE = { width: 1440, height: 900 }, SMALL = { width: 1024, height: 768 };
const SIZES = [[LAPTOP, 'laptop'], [WIDE, 'wide'], [SMALL, 'small'], [PHONE, 'phone']];
const T = 6000; // old pages lack the new controls: fail fast instead of waiting 30 s each

const browser = await pw.webkit.launch();
const errors = [];
// a page with a saved game and settings already in place (seeded once, so a reload keeps what the page saved)
async function open(vp, { game, settings, site } = {}) {
  const ctx = await browser.newContext({ viewport: vp });
  await ctx.addInitScript(([g, s]) => { try { if (!sessionStorage.getItem('seeded')) { if (g) localStorage.setItem('catan.tracker', g); if (s) localStorage.setItem('catan.settings', s); sessionStorage.setItem('seeded', '1'); } } catch (e) {} },
    [game ? JSON.stringify(game) : null, settings ? JSON.stringify(settings) : null]);
  const page = await ctx.newPage();
  page.setDefaultTimeout(T);
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(base + (site ? 'index.html#tracker' : 'tracker.html'), { timeout: 30000 });
  let fr = page.mainFrame();
  if (site) {
    await page.waitForSelector('#trackerFrame', { timeout: 30000 });
    fr = null;
    for (let i = 0; i < 150 && !fr; i++) { fr = page.frames().find(f => /tracker\.html/.test(f.url())); if (!fr) await page.waitForTimeout(100); }
  }
  await fr.waitForSelector(game && game.stage === 'locked' ? '[data-summary]' : '[data-act=random]', { timeout: 30000 });
  await page.waitForTimeout(250);
  return { ctx, page, fr };
}
const section = async (name, fn) => { if (!want(name)) return; try { await fn(); } catch (e) { check(false, `${name}: ${String(e.message || e).split('\n')[0]}`); } };
const shot = async (page, name) => { if (shots) await page.screenshot({ path: path.join(shots, name + '.png') }); };
const rectOf = (fr, sel) => fr.$eval(sel, e => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(n => Math.round(n * 10) / 10).join(); });
const harbours = ports => ports.filter(p => p.mate && p.vertex < p.mate).map(p => ({ e: [p.vertex, p.mate].sort().join('|'), type: p.type }));
const plain = n => { const g = FX.fullGame(n); g.weighted = false; g.mine = false; return g; };

// ------------------------------------------------------------ 1. harbours: one tap per coast edge
await section('ports', async () => {
  const { ctx, page, fr } = await open(PHONE);
  await fr.click('[data-act=manual]'); await fr.click('[data-act=lock]');
  await fr.waitForSelector('[data-mode=port]');
  const barBefore = await rectOf(fr, '[data-players]'), segBefore = await rectOf(fr, '[data-players] .seg'), boardBefore = await rectOf(fr, '[data-board] svg');
  let taps = 0;
  // a real tap at the middle of the thing (an upright coast edge has no width of its own, so it is tapped by position)
  const tapMid = async sel => { const [x, y] = await fr.$eval(sel, e => { const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }); await page.mouse.click(x, y); await page.waitForTimeout(60); };
  const tap = async sel => { taps++; if (/data-edge/.test(sel)) await tapMid(sel); else await fr.click(sel); };
  await tap('[data-mode=port]');
  check(await rectOf(fr, '[data-players]') === barBefore && await rectOf(fr, '[data-players] .seg') === segBefore && await rectOf(fr, '[data-board] svg') === boardBefore, 'Port mode: the bar, its Settlement/Road/Port buttons and the board stay exactly where they were');
  const label = await fr.$eval('[data-row=table] .dn', e => e.scrollWidth - e.clientWidth);
  check(label <= 0, `the "Table" label is not cut off when no colour has a name (${label}px over)`);
  const coast = await fr.$$eval('[data-coast]', gs => gs.length);
  check(coast === 30, `the 30 coast edges take taps in Port mode (${coast})`);
  // the 9 harbours of the standard board, kind by kind
  const std = harbours(TB.standardPorts(FX.fullGame(4).hexes)).sort((x, y) => TB.PORT_TYPES.indexOf(x.type) - TB.PORT_TYPES.indexOf(y.type));
  for (const h of std) {
    const picked = await fr.$eval('[data-port-type][aria-pressed="true"]', b => b.dataset.portType);
    if (picked !== h.type) await tap(`[data-port-type="${h.type}"]`);
    await tap(`[data-edge="${h.e}"]`);
    if (h === std[4]) await shot(page, 'ports-placing-phone');
  }
  const drawn = await fr.$$eval('[data-port]', gs => gs.map(g => [g.dataset.at, g.dataset.mate].sort().join('|') + ' ' + g.dataset.port).sort());
  check(JSON.stringify(drawn) === JSON.stringify(std.map(h => h.e + ' ' + h.type).sort()), `9 harbours, each on both corners of its coast edge (${drawn.length} drawn)`);
  check(taps <= 11, `taps for the 9 standard harbours, Port mode included: ${taps} (before: 49)`);
  check(await rectOf(fr, '[data-players]') === barBefore && await rectOf(fr, '[data-board] svg') === boardBefore, 'nothing moved while placing harbours');
  // same kind again on a harbour: gone; another kind: changed; its token takes the tap too
  const h0 = std[0];
  await fr.click(`[data-port-type="ore"]`); await tapMid(`[data-edge="${h0.e}"]`);
  const retyped = await fr.$$eval('[data-port]', (gs, e) => gs.filter(g => [g.dataset.at, g.dataset.mate].sort().join('|') === e).map(g => g.dataset.port).join(), h0.e);
  await tapMid(`[data-port][data-at="${h0.e.split('|')[0]}"] .ptok, [data-port][data-at="${h0.e.split('|')[1]}"] .ptok`);
  check(retyped === 'ore' && (await fr.$$eval('[data-port]', gs => gs.length)) === 8, `another kind changes a harbour (${retyped}); the same kind on its token takes it away`);
  await fr.click('[data-act=undo-all]');
  check((await fr.$$eval('[data-port]', gs => gs.length)) === 9, 'Undo brings the harbour back');
  await page.reload({ timeout: 30000 }); await fr.waitForSelector('[data-summary]', { timeout: 30000 });
  check((await fr.$$eval('[data-port][data-mate]', gs => gs.length)) === 9, 'harbours are still there after a reload');
  await ctx.close();
  // Standard: all of them in one tap
  const b = await open(LAPTOP);
  await b.fr.click('[data-act=manual]'); await b.fr.click('[data-act=lock]');
  await b.fr.click('[data-mode=port]');
  await b.fr.click('[data-act=std-ports]');
  const all = await b.fr.$$eval('[data-port][data-mate]', gs => gs.map(g => g.dataset.port).sort().join());
  check(all === '3:1,3:1,3:1,3:1,brick,ore,sheep,wheat,wood', `Standard: the 9 harbours in one tap (${all})`);
  await shot(b.page, 'ports-standard-laptop');
  await b.fr.click('[data-act=undo-all]');
  check((await b.fr.$$eval('[data-port]', gs => gs.length)) === 0, 'Undo takes Standard back');
  await b.ctx.close();
});

// ------------------------------------------------------------ 2. towns into cities
await section('cities', async () => {
  const game = plain(4), g = FX.geometry(game.hexes);
  const { ctx, page, fr } = await open(PHONE, { game });
  const town = game.settlements.find(s => s.player === 'red').vertex, dots = g.dots(town);
  const row = () => fr.$eval('[data-row=red]', r => ({ all: Number(r.querySelector('.dc.all').textContent), win: r.querySelector('[data-win]').dataset.win, cells: r.innerText.replace(/\s+/g, ' ') }));
  const wins = () => fr.$$eval('[data-win]', cs => cs.map(c => c.dataset.win).join());
  const before = await row(), winsBefore = await wins(), boardBefore = await rectOf(fr, '[data-board] svg'), sideBefore = await rectOf(fr, '.ip-side');
  await fr.click(`[data-vertex="${town}"]`);
  const hasCity = async () => !!(await fr.$(`[data-vertex="${town}"] [data-city]`));
  check(await hasCity(), 'tap a town: it becomes a city');
  const after = await row();
  check(after.all === before.all + dots, `the city counts double in the dots table: ${before.all} -> ${after.all} (its corner is worth ${dots})`);
  check(await wins() === winsBefore && /\d/.test(winsBefore), `the chance-to-win column does not move (${winsBefore})`);
  check(await rectOf(fr, '[data-board] svg') === boardBefore && await rectOf(fr, '.ip-side') === sideBefore, 'nothing moved or resized');
  const d = await fr.$eval(`[data-vertex="${town}"] [data-city]`, p => p.getAttribute('d'));
  const same = await fr.evaluate(([dd, key]) => { const [x, y] = key.split('_').map(Number); return window.CatanArt.cityD(x, y, 0.36 * 40) === dd; }, [d, town]);
  check(same, 'the city is the shared shape from js/board-art.js (Online play draws the same one)');
  await fr.click('[data-act=undo-all]');
  check(!(await hasCity()) && !!(await fr.$(`[data-vertex="${town}"] [data-town]`)) && (await row()).all === before.all, 'Undo turns it back into a town');
  await fr.click(`[data-vertex="${town}"]`);
  await shot(page, 'cities-phone');
  await page.reload({ timeout: 30000 }); await fr.waitForSelector('[data-summary]', { timeout: 30000 });
  check(await hasCity() && (await row()).all === before.all + dots, 'the city is still a city after a reload');
  // Finish: the game goes to Past games in the old shape
  await fr.click('[data-act=finish]'); await fr.click('[data-winner=red]');
  await fr.waitForSelector('[data-game]');
  const rec = await fr.evaluate(() => JSON.parse(localStorage.getItem('catan.history') || '[]')[0]);
  check(rec && rec.winner === 'red' && rec.start.settlements.length === 8 && rec.start.settlements.every(s => Object.keys(s).sort().join() === 'player,vertex') && rec.towns.red === 3 && rec.dots.red.end === before.all + dots,
    `Finish saves the game for Past games as before (towns ${rec && JSON.stringify(rec.towns)}, red's dots at the end ${rec && rec.dots.red.end})`);
  await ctx.close();
});

// ------------------------------------------------------------ 3. taking back a wrong roll
await section('roll', async () => {
  const game = plain(4), last = game.history[game.history.length - 1];
  const { ctx, page, fr } = await open(PHONE, { game });
  const pad = () => fr.$$eval('[data-pad] button', bs => bs.map(b => { const r = b.getBoundingClientRect(); return [b.dataset.roll || b.dataset.act, Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)].join(':'); }).join(' '));
  const state = () => fr.evaluate(() => ({ total: document.querySelector('[data-total]').textContent, counts: [...document.querySelectorAll('[data-roll]')].map(b => b.innerText.replace(/\s+/g, ' ')).join('|'), bars: document.querySelector('[data-chart] .plot').innerHTML }));
  const s0 = await state(), p0 = await pad();
  const u = await fr.$('[data-pad] [data-act=undo-roll]');
  check(!!u, 'a take-back button sits in the roll pad itself');
  if (!u) throw new Error('no [data-act=undo-roll] in the pad');
  check(await u.getAttribute('data-last') === String(last) && !(await u.isDisabled()), `it shows the last roll (${await u.getAttribute('data-last')}), right after a reload too`);
  const where = await fr.evaluate(() => { const b = document.querySelector('[data-act=undo-roll]').getBoundingClientRect(), k = document.querySelector('[data-roll="8"]').getBoundingClientRect(); return { w: Math.round(b.width), h: Math.round(b.height), gap: Math.round(Math.hypot(b.x + b.width / 2 - k.x - k.width / 2, b.y + b.height / 2 - k.y - k.height / 2)), inView: b.bottom <= innerHeight && b.right <= innerWidth }; });
  check(where.w >= 44 && where.h >= 44 && where.inView && where.gap < 330, `finger-sized and next to the numbers: ${where.w}x${where.h}px, ${where.gap}px from the 8 (the top-left arrow was about 540px away)`);
  await fr.click('[data-roll="8"]');
  const s1 = await state();
  check(s1.total === '46 rolls' && await fr.getAttribute('[data-act=undo-roll]', 'data-last') === '8', `a roll: ${s1.total}, the button now shows 8`);
  await shot(page, 'roll-takeback-phone');
  await fr.click('[data-act=undo-roll]');
  const s2 = await state();
  check(JSON.stringify(s2) === JSON.stringify(s0) && await fr.getAttribute('[data-act=undo-roll]', 'data-last') === String(last), `take-back: ${s2.total}, counts and chart as before, the button shows ${last} again`);
  await page.mouse.move(5, 300); await page.waitForTimeout(250); // let the buttons' own press effect (scale .97) finish
  const p1 = await pad(), moved = p1.split(' ').filter((x, i) => x !== p0.split(' ')[i]);
  check(p1 === p0, `the pad did not move or resize through any of it${moved.length ? ' :: now ' + moved.join(' ') + ' was ' + p0.split(' ').filter((x, i) => x !== p1.split(' ')[i]).join(' ') : ''}`);
  await page.reload({ timeout: 30000 }); await fr.waitForSelector('[data-summary]', { timeout: 30000 });
  await fr.click('[data-act=undo-roll]');
  check((await state()).total === '44 rolls', 'works after a reload (when the top-left arrow has nothing to undo)');
  await fr.click('[data-act=reset-rolls]');
  await fr.waitForFunction(() => document.querySelector('[data-total]').textContent === '0 rolls');
  await page.mouse.move(5, 300); await page.waitForTimeout(250);
  check(await fr.$eval('[data-act=undo-roll]', b => b.disabled) && await pad() === p0, 'no rolls: greyed out, same size');
  await ctx.close();
  // inside the site: Undo takes the roll back (the header's arrow only leaves: section back)
  for (const [vp, tag] of [[PHONE, 'phone'], [LAPTOP, 'laptop']]) {
    const s = await open(vp, { game, site: true });
    const dis0 = await s.page.$eval('#backBtn', b => b.disabled);
    await s.fr.click('[data-roll="8"]');
    await s.page.waitForTimeout(250);
    const dis1 = await s.page.$eval('#backBtn', b => b.disabled), t1 = await s.fr.textContent('[data-total]');
    await s.fr.click('[data-act=undo-all]');
    await s.page.waitForTimeout(250);
    const t2 = await s.fr.textContent('[data-total]');
    check(!dis0 && !dis1 && t1 === '46 rolls' && t2 === '45 rolls' && await s.page.evaluate(() => location.hash) === '#tracker', `in the site (${tag}): Undo takes the roll back (${t1} -> ${t2}); the header's arrow is always on`);
    await s.fr.click('[data-roll="8"]');
    if (tag !== 'phone') await shot(s.page, `roll-takeback-${tag}`);
    await s.ctx.close();
  }
});

// ------------------------------------------------------------ Back only leaves, Undo only takes back (Tim 2026-12-31)
await section('back', async () => {
  const game = FX.fullGame(4);
  for (const [vp, tag] of [[PHONE, 'phone'], [LAPTOP, 'laptop']]) {
    const s = await open(vp, { game, site: true }), hash = () => s.page.evaluate(() => location.hash), total = () => s.fr.textContent('[data-total]');
    const back = async () => { await s.page.click('#backBtn'); await s.page.waitForTimeout(300); };
    const saved = () => s.page.evaluate(() => localStorage.getItem('catan.tracker'));
    check(await s.fr.$eval('[data-act=undo-all]', b => b.disabled && b.textContent === 'Undo') && !(await s.fr.$('.back-btn')), `${tag}: an Undo button, grey with nothing to take back, and no second arrow`);
    await s.fr.click('[data-roll="8"]'); await s.page.waitForTimeout(200); const kept = await saved();
    // a box on top: the arrow closes it and stays
    for (const [open1, box] of [['[data-act=why]', '[data-sheet=why]'], ['[data-act=finish]', '[data-sheet=finish]']]) {
      await s.fr.click(open1); await s.fr.waitForSelector(box); await s.page.waitForTimeout(150); await back();
      check(!(await s.fr.$(box)) && await hash() === '#tracker' && await total() === '46 rolls', `${tag}: Back closes the box ${box} and stays on the game`);
    }
    await s.fr.click('[data-act=edit]'); await s.fr.waitForSelector('[data-act=back]'); await s.page.waitForTimeout(150); await back();
    check(!!(await s.fr.$('[data-summary]')) && await hash() === '#tracker', `${tag}: Back on the Edit screen goes back to the game`);
    // nothing on top: the menu, and nothing is lost
    await back(); check(await hash() !== '#tracker' && await saved() === kept, `${tag}: Back goes to the menu (${await hash()}); the game is saved as it was`);
    await s.page.evaluate(() => __catan.goTab('tracker')); await s.page.waitForTimeout(300);
    check(await total() === '46 rolls', `${tag}: the game goes on where it was (${await total()})`);
    await s.fr.click('[data-act=undo-all]'); await s.page.waitForTimeout(100); // the Edit screen and back
    for (let i = 0; i < 3 && await total() !== '45 rolls'; i++) { await s.fr.click('[data-act=undo-all]'); await s.page.waitForTimeout(100); }
    check(await total() === '45 rolls' && !!(await s.fr.$('[data-summary]')), `${tag}: Undo still takes the roll back after that`);
    // the Edit screen, then the page opened anew: the game is still one tap away
    await s.fr.click('[data-act=edit]'); await s.page.waitForTimeout(150); await s.page.reload({ timeout: 30000 });
    let fr = null; for (let i = 0; i < 150 && !fr; i++) { fr = s.page.frames().find(f => /tracker\.html/.test(f.url())); if (!fr) await s.page.waitForTimeout(100); }
    await fr.waitForSelector('[data-act=random]', { timeout: 30000 }); check(!!(await fr.$('[data-act=back]')), `${tag}: left on the Edit screen and opened again: Back to the game is still there`);
    if (await fr.$('[data-act=back]')) { await fr.click('[data-act=back]'); check((await fr.$$('[data-town]')).length === game.settlements.length, `${tag}: with every town`); }
    await s.ctx.close();
  }
  // on/off options: lit, or crossed off; no switches
  const o = await open(PHONE, { game });
  const look = () => o.fr.$$eval('.tog:not(.off)', L => L.map(l => [l.dataset.act, l.querySelector('input').checked, getComputedStyle(l.querySelector('span')).textDecorationLine].join(':')).join(' '));
  const was = await look(); await o.fr.click('[data-act=odds]'); const now = await look();
  check(!(await o.fr.$('.switch')) && /odds:true:none/.test(was) && /odds:false:line-through/.test(now), `options are lit or crossed off (${was} -> ${now})`);
  await o.ctx.close();
});

// ------------------------------------------------------------ 4. the Odds button
await section('odds', async () => {
  const game = FX.fullGame(4);
  const { ctx, page, fr } = await open(PHONE, { game, site: true });
  const marks = () => fr.$$eval('[data-vertex] [data-sum], [data-vertex] [data-low], [data-vertex] [data-blocked]', es => es.length);
  const levers = () => fr.$$eval('.dots .dw .tog', ls => ls.map(l => { const r = l.getBoundingClientRect(); return [l.dataset.act, Math.round(r.x), Math.round(r.y), Math.round(r.width)].join(':'); }).join(' '));
  const lev = await fr.$('.dots .dw [data-act=odds]');
  check(!!lev, 'an Odds button sits with Weighted / Mine / Advisor');
  if (!lev) throw new Error('no Odds button');
  const names = await fr.$$eval('.dots .dw .tog', ls => ls.map(l => l.textContent.trim()).join());
  const tops = await fr.$$eval('.dots .dw .tog', ls => new Set(ls.map(l => Math.round(l.getBoundingClientRect().y))).size);
  const style = await fr.$$eval('.dots .dw .tog', ls => new Set(ls.map(l => { const c = getComputedStyle(l); return [c.fontSize, c.fontWeight, c.color, getComputedStyle(l.querySelector('span')).minHeight, l.className.replace(' off', '')].join(); })).size);
  check(names === 'Odds,Weighted,Mine,Advisor' && tops === 1 && style === 1, `same row, same style as the others (${names}; ${tops} line, ${style} style)`);
  const on = await marks(), l0 = await levers(), board0 = await rectOf(fr, '[data-board] svg'), side0 = await rectOf(fr, '.ip-side');
  check(await fr.$eval('[data-act=odds] input', i => i.checked) && on > 20, `on by default: ${on} corner numbers and dots`);
  await fr.click('[data-act=odds]');
  check(await marks() === 0, `off: no numbers or dots on the corners (${await marks()})`);
  check(await levers() === l0 && await rectOf(fr, '[data-board] svg') === board0 && await rectOf(fr, '.ip-side') === side0, 'nothing moved or resized');
  await shot(page, 'odds-off-phone');
  const open0 = FX.geometry(game.hexes).keys.find(k => !game.settlements.some(s => s.vertex === k || FX.geometry(game.hexes).nbrs[k].includes(s.vertex)));
  await fr.click(`[data-vertex="${open0}"]`);
  check(!!(await fr.$(`[data-vertex="${open0}"] [data-town]`)), 'corners still take taps with Odds off');
  check((await fr.evaluate(() => JSON.parse(localStorage.getItem('catan.settings') || '{}').spotOdds)) === false, 'saved under Online play\'s own key (catan.settings.spotOdds)');
  // Weighted off: Mine keeps its place, so the row does not jump
  const l1 = await levers();
  await fr.click('[data-act=weighted]');
  check(await levers() === l1 && await fr.$eval('[data-act=mine]', l => getComputedStyle(l).visibility) === 'hidden', 'Weighted off: Mine is hidden in place, the other buttons do not move');
  await fr.click('[data-act=weighted]');
  // the site's own settings do not undo it: change another setting there, Odds stays off
  await page.evaluate(() => __catan.goTab('settings')); // (the tab bar became the main menu, 2026-12-16)
  await page.click('.set-row:has([data-sw=friendly]) :is(.tog, .switch)');
  const kept = await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('catan.settings') || '{}'); return [s.spotOdds, s.friendly].join(); });
  check(kept === 'false,true', `a setting changed in the site keeps Odds off (spotOdds,friendly = ${kept})`);
  await page.evaluate(() => __catan.goTab('tracker'));
  await page.reload({ timeout: 30000 });
  const fr2 = await (async () => { for (let i = 0; i < 150; i++) { const f = page.frames().find(x => /tracker\.html/.test(x.url())); if (f) return f; await page.waitForTimeout(100); } })();
  await fr2.waitForSelector('[data-summary]', { timeout: 30000 });
  check(!(await fr2.$eval('[data-act=odds] input', i => i.checked)) && (await fr2.$$eval('[data-vertex] [data-sum], [data-vertex] [data-low], [data-vertex] [data-blocked]', es => es.length)) === 0, 'still off after a reload');
  await ctx.close();
});

// ------------------------------------------------------------ 5. Advisor rings (gold = best, silver = second best)
const GOLD = '#f2c14e', SILVER = '#c9ced6', U = 40;
function expectedRings(a, colorHex) {
  const at = k => k.split('_').map(Number), out = [];
  const mid = e => { const [p, q] = e.split('|').map(at); return [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; };
  const add = (xy, r, col, opp) => out.push([xy[0].toFixed(1), xy[1].toFixed(1), (r * U).toFixed(1), col, opp ? 'opp' : ''].join());
  a.opp.forEach(x => add(at(x.v), 0.31, colorHex[x.p], true));
  a.silver.forEach(v => add(at(v), a.gold.includes(v) ? 0.37 : 0.31, SILVER));
  a.gold.forEach(v => add(at(v), 0.31, GOLD));
  a.silverCity.forEach(v => add(at(v), 0.44, SILVER));
  a.goldCity.forEach(v => add(at(v), 0.44, GOLD));
  a.silverEdges.forEach(e => add(mid(e), 0.2, SILVER));
  a.goldEdges.forEach(e => add(mid(e), 0.2, GOLD));
  return out.sort();
}
const drawnRings = fr => fr.evaluate(() => {
  const hex = c => { const m = /(\d+),\s*(\d+),\s*(\d+)/.exec(c); return m ? '#' + [1, 2, 3].map(i => Number(m[i]).toString(16).padStart(2, '0')).join('') : c; };
  return [...document.querySelectorAll('#board [data-rings] circle.adv-r')].map(c => [Number(c.getAttribute('cx')).toFixed(1), Number(c.getAttribute('cy')).toFixed(1), Number(c.getAttribute('r')).toFixed(1), hex(getComputedStyle(c).stroke), c.classList.contains('opp') ? 'opp' : ''].join()).sort();
});
await section('rings', async () => {
  if (!TA) throw new Error('js/tracker-advice.js is missing');
  const HEX = Object.fromEntries(require('../js/engine.js').COLORS.map(c => [c.id, c.hex]));
  const full = plain(4);
  // start phase: nobody has placed; then red has a town and no road
  const empty = { ...full, settlements: [], roads: [], history: [] };
  const a0 = TA.advise(empty, 'red', {});
  const { ctx, page, fr } = await open(PHONE, { game: empty, settings: { advisor: true } });
  const d0 = await drawnRings(fr), e0 = expectedRings(a0, HEX);
  check(a0.gold.length === 2 && a0.silver.length === 2 && a0.opp.length > 0 && JSON.stringify(d0) === JSON.stringify(e0),
    `start: gold pair, silver pair and the others' likely towns, exactly where js/advice.js says (${d0.length} rings drawn, ${e0.length} expected)`);
  await shot(page, 'rings-setup-phone');
  const tok = await fr.evaluate(() => {
    const rs = [...document.querySelectorAll('#board [data-rings] circle.adv-r')].map(c => [+c.getAttribute('cx'), +c.getAttribute('cy'), +c.getAttribute('r') + 1.9]);
    const ts = [...document.querySelectorAll('#board .ptok')].map(c => [+c.getAttribute('cx'), +c.getAttribute('cy'), +c.getAttribute('r') + 1.2]);
    let worst = Infinity; rs.forEach(r => ts.forEach(t => { worst = Math.min(worst, Math.hypot(r[0] - t[0], r[1] - t[1]) - r[2] - t[2]); }));
    return { tokens: ts.length, worst: Math.round(worst * 10) / 10, taps: getComputedStyle(document.querySelector('#board .adv')).pointerEvents };
  });
  check(tok.tokens === 9 && tok.worst > 0 && tok.taps === 'none', `rings never touch a harbour symbol (closest gap ${tok.worst} board units) and take no taps (pointer-events ${tok.taps})`);
  await fr.click(`[data-vertex="${a0.gold[0]}"]`); // a real tap in the middle of the gold ring
  check(!!(await fr.$(`[data-vertex="${a0.gold[0]}"] [data-town]`)), 'a tap on a ringed corner places the town');
  const one = { ...empty, settlements: [{ vertex: a0.gold[0], player: 'red' }] }, a1 = TA.advise(one, 'red', {});
  check(a1.goldEdges.length === 1 && JSON.stringify(await drawnRings(fr)) === JSON.stringify(expectedRings(a1, HEX)), 'then: a gold and a silver ring on the two best roads from that town');
  await fr.click('[aria-label="blue player"]');
  check(JSON.stringify(await drawnRings(fr)) === JSON.stringify(expectedRings(TA.advise(one, 'blue', {}), HEX)), 'pick another colour: the rings are for that colour');
  await fr.click('[data-act=advisor]');
  check(!(await fr.$('#board [data-rings]')), 'Advisor off: no rings');
  await ctx.close();
  // later in the game: next town / city, and roads in Road mode
  const b = await open(PHONE, { game: full, settings: { advisor: true } });
  const m = TA.advise(full, 'red', {}), r = TA.advise(full, 'red', { roadMode: true });
  check(m.gold.length + m.goldCity.length === 1 && m.silver.length + m.silverCity.length === 1 && JSON.stringify(await drawnRings(b.fr)) === JSON.stringify(expectedRings(m, HEX)),
    `mid-game: gold = next upgrade, silver = second (${m.goldCity.length ? 'city' : 'town'} then ${m.silverCity.length ? 'city' : 'town'})`);
  await shot(b.page, 'rings-mid-phone');
  await b.fr.click('[data-mode=road]');
  check(r.goldEdges.length === 1 && JSON.stringify(await drawnRings(b.fr)) === JSON.stringify(expectedRings(r, HEX)), 'Road mode: gold and silver rings on the two best roads too');
  await shot(b.page, 'rings-road-phone');
  await b.fr.click('[data-mode=port]');
  check(!(await b.fr.$('#board [data-rings]')), 'Port mode: no rings in the way');
  await b.ctx.close();
});

// ------------------------------------------------------------ 6. the side column never scrolls
const measure = fr => fr.evaluate(() => {
  const q = s => document.querySelector(s), de = document.documentElement, bad = [];
  const side = q('.ip-side'), sr = side.getBoundingClientRect();
  // nothing scrolls or is cut off inside the side column
  [side, ...side.querySelectorAll('*')].forEach(e => {
    const cs = getComputedStyle(e);
    if (e.clientHeight > 0 && cs.overflowY !== 'visible' && e.scrollHeight > e.clientHeight + 1) bad.push(`${(e.className && String(e.className).split(' ')[0]) || e.tagName} is cut off: ${e.scrollHeight} of content in ${e.clientHeight}`);
  });
  // every row, switch, bar label and caption is inside it and on screen
  const need = [...side.querySelectorAll('[data-row], .dr.dh, .tog:not(.off), .chart .lbls, .chart .plot, [data-total]')];
  need.forEach(e => {
    const r = e.getBoundingClientRect();
    if (r.height < 1 || r.top < sr.top - 1 || r.bottom > sr.bottom + 1 || r.left < sr.left - 1 || r.right > sr.right + 1 || r.bottom > innerHeight + 1) bad.push(`${e.dataset.row || e.dataset.act || e.className} is outside the column (${Math.round(r.top)}-${Math.round(r.bottom)} in ${Math.round(sr.top)}-${Math.round(sr.bottom)})`);
  });
  const wrap = new Set([...side.querySelectorAll('.tog')].map(l => Math.round(l.getBoundingClientRect().y))).size;
  if (wrap !== 1) bad.push(`option buttons on ${wrap} lines`);
  const pad = q('[data-pad]').getBoundingClientRect(), bd = q('[data-board] svg').getBoundingClientRect(), plot = q('.ip-side .chart .plot').getBoundingClientRect();
  if (de.scrollHeight > innerHeight + 1 || de.scrollWidth > innerWidth) bad.push(`the page itself scrolls (${de.scrollWidth}x${de.scrollHeight} in ${innerWidth}x${innerHeight})`);
  if (pad.bottom > innerHeight + 1) bad.push('the roll pad is off screen');
  if (plot.height < 30) bad.push(`dice chart only ${Math.round(plot.height)}px tall`);
  if (bd.height < 150) bad.push(`board only ${Math.round(bd.height)}px tall`);
  return { bad, view: innerWidth + 'x' + innerHeight, side: side.scrollHeight + '/' + side.clientHeight, rows: side.querySelectorAll('[data-row]').length,
    board: Math.round(bd.width) + 'x' + Math.round(bd.height), chart: Math.round(plot.height), sideH: Math.round(sr.height) };
});
await section('fit', async () => {
  for (const n of [4, 6]) for (const site of [true, false]) for (const [vp, tag] of SIZES) {
    const game = FX.fullGame(n, { more: 2, cities: 1 });
    const { ctx, page, fr } = await open(vp, { game, settings: { advisor: true, oddsAll: true }, site });
    const m = await measure(fr);
    check(!m.bad.length && m.rows === n + 1, `${n} colours, ${vp.width}x${vp.height} ${site ? 'in the site' : 'page alone'} (area ${m.view}): nothing scrolls or is cut off; side ${m.side}, ${m.rows} rows, board ${m.board}, chart ${m.chart}px${m.bad.length ? ' :: ' + m.bad.join('; ') : ''}`);
    // taps do not move things: a roll, a switch, another colour
    const boxes = () => fr.evaluate(() => ['.ip-side', '[data-board] svg', '[data-pad]', '[data-players]', '.ip-side .chart'].map(s => { const r = document.querySelector(s).getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(Math.round).join(); }).join(' | '));
    const b0 = await boxes();
    await fr.click('[data-roll="6"]'); await fr.click('[data-act=advisor]'); await fr.click('[data-act=advisor]'); await fr.click('[aria-label="blue player"]');
    check(await boxes() === b0, `${n} colours, ${tag}${site ? '' : ' alone'}: a roll, a switch and another colour move nothing`);
    if (site && tag !== 'small') await shot(page, `side-${n}p-${tag}`);
    await ctx.close();
  }
});

// ------------------------------------------------------------ narrow phones and wide letters: nothing cut off, off the screen or on another
await section('narrow', async () => {
  const TC = require('../js/tracker-ck.js');
  for (const ck of [false, true]) for (const n of [3, 4, 6]) for (const wide of [false, true]) for (const [vp, tag] of [[{ width: 320, height: 568 }, '320'], [PHONE, '393'], [LAPTOP, 'laptop']]) {
    if (n === 3 && wide) continue;
    const game = FX.fullGame(n, { cities: 1 }); if (ck) game.ck = TC.fresh();
    const s = await open(vp, { game: ck ? null : game }), nm = `${ck ? 'ck' : 'base'}-${n}p-${tag}${wide ? '-wide' : ''}`;
    if (ck) { await s.page.evaluate(g => localStorage.setItem('catan.tracker', g), JSON.stringify(game)); await s.page.reload({ timeout: 30000 }); await s.fr.waitForSelector('[data-die=y1]', { timeout: 30000 }); }
    if (wide) { await s.page.addStyleTag({ content: '* { font-family: Verdana, sans-serif !important; }' }); await s.page.waitForTimeout(200); }
    const bad = () => s.fr.evaluate(() => {
      const out = [], W = innerWidth, H = innerHeight, B = [];
      if (document.documentElement.scrollWidth > W || document.documentElement.scrollHeight > H + 1) out.push('the page scrolls');
      document.querySelectorAll('.ip button:not(.q), .ip .tog span').forEach(b => { const r = b.getBoundingClientRect(); if (!r.width || getComputedStyle(b).visibility === 'hidden') return; const l = b.closest('[data-act]'), name = (l && l.dataset.act) || b.getAttribute('aria-label') || b.textContent.trim();
        if (r.left < -.5 || r.right > W + .5 || r.top < -.5 || r.bottom > H + .5) out.push(name + ' is off the screen'); if (b.scrollWidth > b.clientWidth + 1) out.push(`${name}: text cut by ${b.scrollWidth - b.clientWidth}`); B.push([name, r]); });
      const L = document.querySelector('[data-players] .undo-btn'), line = L && new Set([L, ...document.querySelectorAll('[data-players] > .ip-col')].map(e => { const r = e.getBoundingClientRect(); return Math.round((r.y + r.bottom) / 6); })).size; if (line > 1) out.push('Undo and the colours are on two lines');
      if (W === 393 && document.querySelector('.ip:not(.ck) [data-players]') && document.querySelector('[data-players]').offsetHeight > 48) out.push('the bar is two lines high');
      B.forEach(([m, a], i) => B.slice(i + 1).forEach(([k, b]) => { if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1) out.push(`${m} on ${k}`); }));
      return out;
    });
    const b1 = await bad(); check(!b1.length, `${nm}: nothing cut off or covered${b1.length ? ': ' + b1.slice(0, 6).join('; ') : ''}`); await shot(s.page, nm);
    if (ck && tag !== 'laptop') { await s.fr.locator('[data-tab=odds] >> visible=true').first().click(); await s.page.waitForTimeout(80); const b2 = await bad(); check(!b2.length, `${nm} odds: nothing cut off or covered${b2.length ? ': ' + b2.slice(0, 6).join('; ') : ''}`); if (n === 6) await shot(s.page, nm + '-odds'); }
    if (n === 6) { await s.fr.click('[data-act=edit]'); await s.page.waitForTimeout(100); const b3 = await bad(); check(!b3.length, `${nm} start screen: nothing cut off or covered${b3.length ? ': ' + b3.slice(0, 6).join('; ') : ''}`); await shot(s.page, nm + '-start'); }
    await s.ctx.close();
  }
});

// ------------------------------------------------------------ screenshots at laptop and wide (phone ones are taken above)
await section('shots', async () => {
  if (!shots || !TA) return;
  const full = plain(4), empty = { ...full, settlements: [], roads: [], history: [] };
  const half = { ...full, ports: TB.standardPorts(full.hexes).slice(0, 10), settlements: [], roads: [], history: [] };
  const withCities = FX.fullGame(4, { more: 2, cities: 1 });
  for (const [vp, tag] of [[LAPTOP, 'laptop'], [WIDE, 'wide']]) {
    let s = await open(vp, { game: half, site: true }); await s.fr.click('[data-mode=port]'); await s.fr.click('[data-port-type="wheat"]'); await shot(s.page, `ports-placing-${tag}`); await s.ctx.close();
    s = await open(vp, { game: withCities, site: true }); await shot(s.page, `cities-${tag}`); await s.ctx.close();
    s = await open(vp, { game: full, site: true }); await s.fr.click('[data-act=odds]'); await shot(s.page, `odds-off-${tag}`); await s.ctx.close();
    s = await open(vp, { game: empty, settings: { advisor: true }, site: true }); await shot(s.page, `rings-setup-${tag}`); await s.ctx.close();
    s = await open(vp, { game: full, settings: { advisor: true }, site: true }); await shot(s.page, `rings-mid-${tag}`); await s.fr.click('[data-mode=road]'); await shot(s.page, `rings-road-${tag}`); await s.ctx.close();
  }
  for (const [name, game, settings] of [['cities', withCities, null], ['rings-setup', empty, { advisor: true }], ['rings-mid', full, { advisor: true }]]) {
    const s = await open(PHONE, { game, settings, site: true }); await shot(s.page, `${name}-site-phone`); await s.ctx.close();
  }
});

check(!errors.length, `no page errors ${errors.join(' | ')}`);
await browser.close();
console.log(fails.length ? `${fails.length} FAILED` : 'all ok');
process.exit(fails.length ? 1 : 0);
