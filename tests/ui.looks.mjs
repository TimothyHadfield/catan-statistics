// node tests/ui.looks.mjs <baseUrl> [screenshot folder]: Settings > Theme in a real page (WebKit, iPhone size). Serve this folder first.
// Picks Realistic in the middle of a game: same game, picture board, kept after a reload, seen by the In-person page;
// taps, odds badges, advice rings and the flash of a rolled number work on it; a lost picture leaves the drawing; Classic is back.
import { createRequire } from 'node:module'; import path from 'node:path'; import os from 'node:os';
const pw = createRequire(import.meta.url)(path.join(os.homedir(), '.claude/tools/node_modules/playwright')), [base, shots] = process.argv.slice(2);
let bad = 0; const ok = (x, name) => { console.log((x ? 'ok   ' : 'FAIL ') + name); if (!x) bad++; };
const b = await pw.webkit.launch({ headless: true });
const menu = { on: false };
async function open(set, block) {
  const ctx = await b.newContext({ viewport: { width: 393, height: 659 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }), errs = [], art = [];
  await ctx.route(/js\/net\.js/, r => r.fulfill({ contentType: 'text/javascript', body: '' }));
  if (block) await ctx.route(block, r => r.abort());
  await ctx.addInitScript(s => { if (!localStorage.getItem('catan.settings')) localStorage.setItem('catan.settings', s); }, JSON.stringify(Object.assign({ speed: 'test', n: 4, advisor: true }, set)));
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('request', r => { if (/art\/real/.test(r.url()) && !(menu.on && /(sea|wood0|brick0|ore0)\.webp/.test(r.url()))) art.push(r.url()); });
  await p.goto(base + '#play'); await p.waitForFunction(() => window.__catan); await p.waitForTimeout(700);
  return { ctx, p, errs, art };
}
const go = (p, tab) => p.evaluate(t => { location.hash = t; }, tab).then(() => p.waitForTimeout(900));
// the In-person page, once it has opened in this theme (a busy computer takes longer)
const inPerson = async (p, look) => { await go(p, 'tracker'); let f; for (let i = 0; i < 60; i++) { await p.waitForTimeout(1000); f = p.frames().find(x => /tracker\.html/.test(x.url())); if (f && await f.evaluate(k => document.documentElement.dataset.look === k && !!document.querySelector('#root > div'), look).catch(() => false)) break; } return f; };
const pick = async (p, id) => { menu.on = true; await p.click('#settingsView [data-looks]'); await p.click(`#sheet [data-v="${id}"]`); await p.waitForFunction(() => document.querySelector('#sheet').hidden); await p.waitForTimeout(300); }; // Settings > Theme: the button, then its picture
// the list of themes shows a small Realistic board: four pictures, fetched only when it is opened
const count = (p, s) => p.evaluate(q => document.querySelectorAll(q).length, s);
const game = p => p.evaluate(() => { const g = window.__catan.app.st; return g && JSON.stringify([g.hexRes, g.hexNum, g.vOwner, g.eOwner, g.players.map(x => x.res), g.turn, g.phase]); });
// one tap of whatever this seat has to place, in the middle of the mark
const tap = async p => { const q = await p.evaluate(() => { const t = document.querySelector('#live .hl-v .hit, #live .hit-edge'); if (!t) return null; const r = t.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }); if (q) { await p.mouse.click(...q); await p.waitForTimeout(700); } return !!q; };
const yes = p => p.evaluate(() => { const x = document.querySelector('#confirm:not([hidden]), [data-act="confirm"]'); if (x) x.click(); });

const { ctx, p, errs, art } = await open({});
// start a game by hand against computers
await p.evaluate(() => { const a = [...document.querySelectorAll('button')].find(x => /start/i.test(x.id) && x.offsetParent); if (a) a.click(); }); await p.waitForTimeout(1500);
if (!(await game(p))) { await p.evaluate(() => { location.hash = 'menu'; }); await p.waitForTimeout(800); await p.evaluate(() => document.querySelector('#startBtn') && document.querySelector('#startBtn').click()); await p.waitForTimeout(1800); }
ok(await game(p), 'a game is on'); ok(art.length === 0, 'Classic fetches no picture'); ok(await count(p, '#static .rl') === 0, 'Classic draws none');
for (let i = 0; i < 4 && (await game(p)).includes('"setup') && await count(p, '#live .hl-v, #live .hit-edge'); i++) { if (i === 1) break; await tap(p); await yes(p); }
for (let i = 0, was = ''; i < 20; i++) { const s = await game(p); if (s === was) break; was = s; await p.waitForTimeout(1500); } // it waits for me
const g0 = await game(p), html0 = await p.evaluate(() => document.querySelector('#static').innerHTML);
await go(p, 'settings'); await pick(p, 'real'); await p.waitForTimeout(1500);
ok(await p.evaluate(() => JSON.parse(localStorage.getItem('catan.settings')).look) === 'real', 'the choice is saved on this device');
await go(p, 'play'); { const g1 = await game(p); ok(g1 === g0, 'the game is the same after the switch' + (g1 === g0 ? '' : ` ${g0} >>> ${g1}`)); }
await p.waitForFunction(() => document.querySelectorAll('#static .hex .rl').length === 19 && !document.querySelector('#live .bld, #live .road'), null, { timeout: 15000 }).catch(() => {}); // a busy computer takes longer over the pictures
ok(await count(p, '#static .hex .rl') === 19, 'all 19 tiles are pictures'); ok(await count(p, '#static .tok .rl') === 18, 'all 18 numbers'); ok(await count(p, '#live .bld, #live .road') === 0 && await count(p, '#live .rl') > 0, 'every piece is a picture');
ok(await count(p, '#live .adv-r') > 0, 'advice rings'); ok(await count(p, '#live .hl-c') > 0, 'odds badges');
const pieces = () => p.evaluate(() => { const g = window.__catan.app.st; return g.vOwner.filter(o => o === 0).length + g.eOwner.filter(o => o === 0).length; });
const n0 = await pieces(); await tap(p); await yes(p); await p.waitForTimeout(600); ok(await pieces() === n0 + 1, 'a tap on a mark places the piece');
for (let i = 0; i < 6 && (await pieces()) < 4; i++) { await tap(p); await yes(p); await p.waitForTimeout(600); } ok(await pieces() === 4, 'the whole setup by taps');
await p.evaluate(() => { window.flash = 0; new MutationObserver(L => L.forEach(m => { if (m.target.classList.contains('hit-num')) window.flash = getComputedStyle(m.target.querySelector('.tokc')).animationName; })).observe(document.querySelector('#static'), { subtree: true, attributes: true, attributeFilter: ['class'] }); });
await p.waitForTimeout(800); for (let i = 0; i < 25 && !(await p.evaluate(() => window.flash)); i++) { await p.evaluate(() => { const B = [...document.querySelectorAll('button')].filter(x => x.offsetParent && !x.disabled), q = B.find(x => /^\s*(Roll|End)/.test(x.textContent)); if (q) q.click(); }); await p.waitForTimeout(500); if (await count(p, '#live .hl-hex')) await p.evaluate(() => document.querySelector('#live .hl-hex').dispatchEvent(new MouseEvent('click', { bubbles: true }))); }
ok(await p.evaluate(() => window.flash) === 'numhit', 'a rolled number flashes');
if (shots) await p.screenshot({ path: path.join(shots, 'looks-real.png') });
ok(await p.evaluate(() => { const r = document.querySelector('#live .robber'), a = [...document.querySelectorAll('#live .rl image[href*="/p-"]')]; return r && a.length > 4 && a.every(x => x.compareDocumentPosition(r) & 4); }), 'the robber stands in front of towns and cities, never hidden by one');
await p.reload(); await p.waitForTimeout(2500); ok(await count(p, '#static .hex .rl') === 19, 'still Realistic after a reload');
// the In-person page beside it follows
const fr = await inPerson(p, 'real'); ok(fr && await fr.evaluate(() => document.documentElement.dataset.look) === 'real', 'In-person opens in it');
await go(p, 'settings'); await pick(p, 'clear'); await p.waitForTimeout(600);
ok(await fr.evaluate(() => document.documentElement.dataset.look) === 'clear', 'In-person follows a change while open');
await pick(p, 'classic'); await go(p, 'play'); ok(await count(p, '.rl') === 0 && await p.evaluate(() => document.querySelector('#static').innerHTML) === html0, 'Classic again: the very same board as at the start');
ok(!errs.length, 'no errors ' + errs.join(' | ')); await ctx.close();

// Far Stars, a theme drawn in code: no picture fetched, every piece its own drawing, taps tell both names, In-person follows, Classic comes back exactly
{ const { ctx, p, errs, art } = await open({}); await p.click('#startBtn'); await p.waitForTimeout(1500);
  for (let i = 0; i < 8 && (await game(p)).includes('"setup') && !(await p.evaluate(() => window.__catan.app.st.phase !== 'setup')); i++) { await tap(p); await yes(p); await p.waitForTimeout(500); }
  for (let i = 0, was = ''; i < 20; i++) { const s = await game(p); if (s === was) break; was = s; await p.waitForTimeout(2500); } // the computers' first turns are over, it waits for me
  const g0 = await game(p), html = () => p.evaluate(() => document.querySelector('#static').innerHTML.replace(/ hit-num/g, '')) /* but for the short flash of a rolled number */, h0 = await html();
  await go(p, 'settings'); await pick(p, 'stars'); await go(p, 'play');
  ok(await game(p) === g0, 'Far Stars: the same game'); ok(art.length === 0, 'Far Stars: fetches no picture');
  ok(await p.evaluate(() => { const g = window.__catan.app.st, n = g.vOwner.filter(o => o >= 0).length; return n >= 8 && !document.querySelector('#live .bld, #live .road') && !!document.querySelector('#live .robber path[fill="#17141f"]'); }), 'Far Stars: every piece is its own drawing');
  ok(await p.evaluate(() => { const r = document.querySelector('#live .robber'), t = [...document.querySelectorAll('#live path')].filter(q => /^M-1[27]/.test(q.getAttribute('d')) && !r.contains(q)); return t.length >= 8 && t.every(q => q.compareDocumentPosition(r) & 4); }), 'Far Stars: the raider stands in front of the buildings');
  const said = await p.evaluate(() => { const g = window.__catan.app.st, h = g.hexRes.indexOf(4), q = document.querySelector(`#static [data-h="${h}"]`).getBoundingClientRect(); return [q.x + q.width / 2, q.y + q.height * .24]; });
  await p.mouse.click(...said); await p.waitForTimeout(300); ok(/Crystal \(ore\) tile/.test(await p.evaluate(() => document.querySelector('#toast').textContent)), 'Far Stars: a tapped tile tells both names');
  await p.evaluate(() => document.querySelector('#mine .rc[data-r="0"]').click()); ok(/Algae \(wood\)/.test(await p.evaluate(() => document.querySelector('#toast').textContent)), 'Far Stars: so does a card in hand');
  const fr = await inPerson(p, 'stars'); ok(fr && await fr.evaluate(() => document.documentElement.dataset.look === 'stars' && window.CatanArt.RES_COL[4] === '#9733e1'), 'Far Stars: In-person opens in it');
  await go(p, 'settings'); await pick(p, 'classic'); await go(p, 'play'); const h1 = await html(), at = [...h0].findIndex((c, i) => c !== h1[i]);
  ok(h1 === h0 && await p.evaluate(() => !document.documentElement.dataset.look), 'Classic after Far Stars: the very same board' + (h1 === h0 ? '' : ` ${h0.slice(at - 60, at + 60)} >>> ${h1.slice(at - 60, at + 60)}`));
  await p.evaluate(() => { document.querySelector('#toast').textContent = ''; document.querySelector('#mine .rc[data-r="0"]').click(); }); ok(await p.evaluate(() => document.querySelector('#toast').textContent) === '', 'Classic: a card in hand says nothing, as before');
  ok(!errs.length, 'Far Stars: no errors ' + errs.join(' | ')); await ctx.close(); }

// every drawn theme in a running game: same game, all its own pieces, both names on a tap, nothing fetched
{ const { ctx, p, errs, art } = await open({}); await p.click('#startBtn'); await p.waitForTimeout(1200);
  await p.evaluate(() => { const c = window.__catan, g = c.app.st; for (let v = 0, n = 0; v < g.vOwner.length; v += 5, n++) { g.vOwner[v] = n % 4; g.vLevel[v] = n % 3 ? 1 : 2; } c.E.geo(g).E.forEach((e, i) => { const o = e.v.map(v => g.vOwner[v]).find(x => x >= 0); if (o >= 0 && i % 2) g.eOwner[i] = o; }); c.render(); });
  for (const id of await p.evaluate(() => window.CatanThemes.map(t => t.id))) {
    const g0 = await game(p); await go(p, 'settings'); await pick(p, id); await go(p, 'play');
    ok(await game(p) === g0 && await count(p, '#live .bld, #live .road') === 0 && await count(p, '#live .robber') === 1 && await p.evaluate(k => document.documentElement.dataset.look === k, id), id + ': the same game, every piece its own drawing');
    if (shots) await p.screenshot({ path: path.join(shots, `looks-${id}.png`) });
  }
  ok(!art.length && !errs.length, 'drawn themes: nothing fetched, no errors ' + errs.join(' | ')); await ctx.close(); }

// Seafarers with Cities & Knights: every piece of both on the table, and in a drawn theme not one line of Classic's pieces is left
{ const require = createRequire(import.meta.url), E = require('../js/engine.js'), CG = require('../js/adapter.js'); for (const f of ['sea', 'ck', 'sea-ai', 'ck-ai']) require(`../js/x/${f}.js`);
  let st = E.newGame(['You', 'Bart', 'Max', 'Chris'].map(name => ({ name, kind: 'cpu', level: 'easy' })), { x: { sea: { scenario: 'shores' }, ck: {} }, first: 0 }, 5), r = 77; const rng = () => (r = (r * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 6000 && !(st.phase === 'main' && st.turn === 0 && st.turns > 14); i++) { const q = E.actors(st)[0]; st = E.apply(st, q, CG.game.bot({ state: st }, q, rng)); }
  const G = E.geo(st); let ships = 0; G.E.forEach((e, i) => { if (ships < 4 && st.eOwner[i] < 0 && st.x.sea.ship[i] < 0 && e.v.every(v => st.vOwner[v] < 0) && e.hexes.length > 1 && e.hexes.every(h => E.isSea(st, h))) st.x.sea.ship[i] = ships++; });
  const D = st.x.ck, V = G.V, own = V.map((_, v) => v).filter(v => st.vOwner[v] >= 0), free = V.map((_, v) => v).filter(v => st.vOwner[v] < 0 && V[v].hexes.some(h => st.hexNum[h] > 0)); own.slice(0, 5).forEach(v => { st.vLevel[v] = 2; });
  D.kn = [1, 0].flatMap((on, j) => [1, 2, 3].map((s, i) => ({ p: i, v: free[(j * 3 + i) * 3], s, on, rest: 0, up: 0 }))); D.metro = [0, 1, 2].map(k => ({ p: st.vOwner[own[k]], v: own[k] })); D.walls = own.slice(3, 5); D.attacks = 0; D.ship = 4; D.merch = { h: st.hexNum.findIndex(n => n > 0), p: 1 };
  st.players.forEach((q, i) => { q.kind = i ? 'cpu' : 'human'; }); st.players[0].res = [1, 1, 1, 1, 1, 1, 1, 1]; st.gid = 'themes'; st.v = 1;
  const { ctx, p, errs, art } = await open({ x: { on: { sea: true, ck: true }, opt: {} }, advisor: false }); await p.evaluate(s => localStorage.setItem('catan.game', s), JSON.stringify(st)); await p.goto(base + '?x=all#play'); await p.reload(); await p.waitForFunction(() => window.__catan.app.st && document.querySelector('#live .ck-kn'));
  const LINES = '.sea-ship path, .sea-pirate path, .ck-kn path, .ck-stall path, .ck-metro path, .ck-wall, .ck-track svg path, .way g path, .rc .ri path, #static .port svg path, #static .ptok';
  const lines = all => p.evaluate(q => [...document.querySelectorAll(q)].map(e => (e.tagName === 'circle' ? 'round harbour' : e.getAttribute('d'))), all ? '#static path, #live path, .way path, .rc path, #static .ptok' : LINES);
  const old = new Set(await lines()), there = (await Promise.all(['.sea-ship', '.sea-pirate', '.ck-kn', '.ck-metro', '.ck-wall', '.ck-stall'].map(q => count(p, q)))).join(); ok(old.size > 40 && /^[1-9]\d*,1,6,3,2,1$/.test(there), `Classic: ships, pirate, knights, metropolises, walls and the merchant are on the table (${there}; ${old.size} lines)`);
  for (const id of await p.evaluate(() => window.CatanThemes.map(t => t.id))) { await p.evaluate(k => window.CatanLooks.set(k), id); await p.waitForTimeout(400); const left = (await lines(1)).filter(d => old.has(d));
    ok(!left.length && await count(p, '.ck-kn') === 6 && await count(p, '.ck-stall') === 1 && await count(p, '#mine .rc') >= 8, `${id}: no Classic piece is left` + (left.length ? ` (${left.length}: ${left[0]})` : ''));
    if (shots) await p.screenshot({ path: path.join(shots, `looks-x-${id}.png`) }); }
  await p.evaluate(() => window.CatanLooks.set('classic')); await p.waitForTimeout(400); const back = new Set(await lines()); ok(back.size === old.size && [...back].every(d => old.has(d)), 'Classic again: its own pieces');
  ok(!art.length && !errs.length, 'expansions in the drawn themes: nothing fetched, no errors ' + errs.join(' | ')); await ctx.close(); }

// no connection to the pictures: the drawings
{ const q = await open({ look: 'real' }, /art\/real/); ok(await count(q.p, '.hex, .mn-board, .ed') > 0 && !q.errs.length, 'pictures unreachable: the page works'); ok(await q.p.evaluate(() => !window.CatanLooks.real() && !document.querySelector('.rl')), 'and draws as always'); await q.ctx.close(); }
await b.close(); console.log(bad ? bad + ' FAILED' : 'all ok'); process.exit(bad ? 1 : 0);
