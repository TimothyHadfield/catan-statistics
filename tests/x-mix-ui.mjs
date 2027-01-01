// Islands and Cities and Knights in one game, on the page: headless WebKit at 393 px and 1280 px, only by tapping what is on screen.
//   node tests/x-mix-ui.mjs <baseUrl> [outDir] [phone|laptop|all] [cases, e.g. chase,free | none | all] [maps to play whole, e.g. shores,fog | none | all]
// 1. home, settings: the card of the pair on the first screen, its rules and menu, then the New game box: only the maps that go together, the points of the pair
// 2. cases: positions out of computers' games, changed so that one thing is possible, then done by real taps
// 3. whole games by tapping anything on offer, with a reload in the middle
import { createRequire } from 'node:module';
import path from 'node:path';
import os from 'node:os';
const require = createRequire(import.meta.url);
const pw = require(path.join(os.homedir(), '.claude/tools/node_modules/playwright'));
const E = require('../js/engine.js'), CG = require('../js/adapter.js'); for (const f of ['sea', 'ck', 'sea-ai', 'ck-ai']) require(`../js/x/${f}.js`);
const [base, out = '', sizes = 'all', only = 'all', maps = 'all'] = process.argv.slice(2), S = E.X.mods.sea.tools, C = E.X.mods.ck.tools;
const MAPS = S.scenariosWith({ ck: {} });
let bad = 0; const check = (ok, msg) => { console.log((ok ? 'PASS ' : 'FAIL ') + msg); if (!ok) bad++; return ok; };

// ---------------------------------------------------------------- positions
const lcg = r => () => (r = (r * 16807) % 2147483647) / 2147483647;
function find(sc, n, when, from = 1) { // the first position of the computers' games where when(st) holds; seat 0 becomes a person
  for (let seed = from; seed < from + 60; seed++) {
    let st = E.newGame(Array.from({ length: n }, (_, i) => ({ name: i ? E.COLORS[i].name : 'You', kind: 'cpu', level: 'medium' })), { x: { sea: { scenario: sc }, ck: {} }, first: 0 }, seed); const rng = lcg(seed * 77 + 1);
    for (let i = 0; i < 8000 && st.phase !== 'over'; i++) { if (when(st)) { st.players.forEach((q, p) => { q.kind = p ? 'cpu' : 'human'; }); st.gid = 'g' + seed; st.v = 1; return st; } const p = E.actors(st)[0]; st = E.apply(st, p, CG.game.bot({ state: st }, p, rng)); }
  }
  throw new Error('no such position on ' + sc);
}
const main = st => st.turn === 0 && st.phase === 'main', legal = (st, t) => E.legal(st, 0).filter(m => m.t === t), last = (g, k) => g.log.slice().reverse().find(e => e.k === k);
const hold = (st, p, res) => { st.players[p].res.forEach((c, r) => { st.bank[r] += c; }); st.players[p].res = res.slice(); res.forEach((c, r) => { st.bank[r] = Math.max(0, st.bank[r] - c); }); };
const RICH = [2, 2, 2, 2, 2, 2, 2, 2];
const card = (st, id) => { const D = st.x.ck, d = D.decks[C.DECK[id]], i = d.indexOf(id); D.hand[0].slice().forEach(q => D.decks[C.DECK[q]].push(q)); D.hand[0] = [id]; if (i >= 0) d.splice(i, 1); else D.hand.forEach((h, p) => { if (p && h.includes(id)) h.splice(h.indexOf(id), 1); }); };
const knight = (st, p, v, s = 1, on = 1) => { st.x.ck.kn = st.x.ck.kn.filter(k => k.v !== v); st.x.ck.kn.push({ p, v, s, on, rest: 0, up: 0 }); };
const shipEnds = st => [...new Set([].concat(...st.x.sea.ship.map((p, e) => (p === 0 ? E.geo(st).E[e].v : []))))].filter(v => st.vOwner[v] < 0 && !C.knightAt(st, v));
const sailor = st => main(st) && st.x.sea.ship.filter(p => p === 0).length > 1 && shipEnds(st).length > 1;

// ---------------------------------------------------------------- the page
const SIZE = { phone: { ...pw.devices['iPhone 15'], viewport: { width: 393, height: 659 } }, laptop: { viewport: { width: 1280, height: 800 } } };
const HOOK = () => { const t = setInterval(() => { const X = window.__catan; if (!X || X.E.__hook) return; clearInterval(t); X.E.__hook = 1; const ap = X.E.apply; window.__ran = {}; // what really arrived from the person's seat
  X.E.apply = (st, p, a) => { const me = st.players[p].kind === 'human', r = ap(st, p, a); if (me) { const k = a.t + (a.pirate ? '+pirate' : '') + (a.s != null && a.t !== 'ck.post' ? '+ship' : ''); window.__ran[k] = (window.__ran[k] || 0) + 1; } return r; }; }, 5); };
let b;
async function open(size, sc, n, st, speed = 'test', at = '#play') {
  const ctx = await b.newContext(SIZE[size]), errs = [];
  await ctx.route(/js\/net\.js/, r => r.fulfill({ contentType: 'text/javascript', body: '' })); await ctx.addInitScript(HOOK);
  await ctx.addInitScript(s => { if (sessionStorage.s) return; sessionStorage.s = 1; localStorage.setItem('catan.settings', JSON.stringify({ speed: s.speed, x: { on: s.sc ? { sea: true, ck: true } : {}, opt: s.sc ? { sea: { scenario: s.sc } } : {} }, n: s.n, seats: ['human', 'medium', 'medium', 'medium', 'medium', 'medium'] })); if (s.st) localStorage.setItem('catan.game', JSON.stringify(s.st)); }, { sc, n, st, speed });
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto(base.replace(/\/?$/, '/') + at); await p.waitForFunction(on => window.CatanEngine && window.__catan && (!on || (window.CatanEngine.X.uis.ck && window.CatanEngine.X.uis.sea)), !!sc); await p.waitForTimeout(st ? 700 : 300);
  return { ctx, p, errs, size };
}
const shot = (o, name) => (out ? o.p.screenshot({ path: path.join(out, `${name}-${o.size}.png`) }) : null);
const state = p => p.evaluate(() => window.__catan.app.st);
const text = p => p.innerText('#panel');
// nothing wider than the screen, no page scroll, no button cut, covered or too small, and a tag never lies on words or buttons
const fits = p => p.evaluate(() => {
  const box = q => q.getBoundingClientRect(), seen = q => { const k = box(q); return k.width && k.height; }, out = {}, H = document.documentElement;
  if (H.scrollWidth > innerWidth + 1) out.side = H.scrollWidth; const pc = document.querySelector('.panel-col'), ph = document.querySelector('#panel .phase'), table = document.body.classList.contains('at-table'); if (table && H.scrollHeight > innerHeight + 1) out.down = H.scrollHeight; if (table && ph) { const k = Math.round(box(ph).bottom - Math.min(innerHeight, box(pc).bottom) + pc.scrollTop); if (k > 1) out.below = k; }
  if (document.querySelector('#sheet').hidden) {
    const L = [...document.querySelectorAll('#panel .phase button, .ck-bar button')].filter(seen), name = q => q.innerText.replace(/\s+/g, ' ').slice(0, 20);
    const cut = L.filter(q => { const k = box(q); return k.left < -1 || k.right > innerWidth + 1 || k.top < 0 || k.bottom > innerHeight + 1; }).map(name); if (cut.length) out.cut = cut;
    const under = L.filter(q => { const k = box(q), at = document.elementFromPoint(k.left + k.width / 2, k.top + k.height / 2); return !at || !(q.contains(at) || at.contains(q)); }).map(name); if (under.length) out.covered = under;
    const min = innerWidth < 900 ? 40 : 32 /* a mouse */, low = L.filter(q => { const k = box(q); return (k.height < min || k.width < min) && q.matches('[data-xdo],[data-xb],[data-build]'); }).map(q => name(q) + ' ' + Math.round(box(q).width) + 'x' + Math.round(box(q).height)); if (low.length) out.small = low;
    const wide = L.filter(q => !q.matches('[data-why], [data-feed]' /* the last-move line ends in dots on purpose */) && q.scrollWidth > q.clientWidth + 1 && getComputedStyle(q).display !== 'inline').map(name); if (wide.length) out.wide = wide;
    const on = []; document.querySelectorAll('.sea-seat').forEach(t => { const x = box(t); if (!x.width) return; document.querySelectorAll('.ck-b, .ck-seat > *, .aw, #mine .res, #mine button').forEach(a => { const y = box(a); if (y.width && x.left < y.right - 1 && y.left < x.right - 1 && x.top < y.bottom - 3 && y.top < x.bottom - 3) on.push(a.className + ' ' + (a.innerText || '').slice(0, 12)); }); }); if (on.length) out.tagOver = [...new Set(on)];
  }
  return out;
});
async function good(o, what) { const f = await fits(o.p); check(!Object.keys(f).length, `${o.size}: ${what} fits ${Object.keys(f).length ? JSON.stringify(f) : ''}`); }
const press = (o, x, y) => (o.size === 'phone' ? o.p.touchscreen.tap(x, y) : o.p.mouse.click(x, y));
async function tapAt(o, at, id) { // a real tap at the middle of an edge, corner or tile
  const xy = await o.p.evaluate(([at, id]) => { const L = document.querySelector('#live'), G = window.CatanEngine.geo(window.__catan.app.st); let x, y;
    if (at === 'v') { x = G.V[id].x; y = G.V[id].y; } else if (at === 'e') { const [a, b] = G.E[id].v; x = (G.V[a].x + G.V[b].x) / 2; y = (G.V[a].y + G.V[b].y) / 2; } else { x = G.HEXES[id].x; y = G.HEXES[id].y; }
    const q = new DOMPoint(x * 40, y * 40).matrixTransform(L.getScreenCTM()); return [q.x, q.y]; }, [at, id]);
  await press(o, xy[0], xy[1]); await o.p.waitForTimeout(140);
}
async function button(o, t) {
  const q = o.p.locator('#panel button:not([disabled]), .ck-bar button:not([disabled])', { hasText: t }).first(); if (!(await q.count())) { check(false, `${o.size}: there is a button "${t}"`); return; }
  const k = await q.boundingBox(); await press(o, k.x + k.width / 2, k.y + k.height / 2); await o.p.waitForTimeout(140);
}
async function xdo(o, name) { const q = o.p.locator(`[data-xdo="${name}"]`).first(); if (!(await q.count())) { check(false, `${o.size}: ${name} is on the page`); return; } await q.scrollIntoViewIfNeeded(); if (o.size === 'phone') await q.tap(); else await q.click(); await o.p.waitForTimeout(350); }
const play = async (o, id) => { await xdo(o, 'ckCards'); await xdo(o, 'ckPlay:' + id); };

const CASES = {
  async home(size) { // the first screen with six cards, without and with an unfinished game; the rules behind each ?; the pair's own menu
    const sees = p => p.evaluate(() => {
      const out = {}, H = document.documentElement, v = document.querySelector('#pageView'), box = q => q.getBoundingClientRect(); if (H.scrollWidth > innerWidth + 1) out.side = H.scrollWidth; if (H.scrollHeight > innerHeight + 1) out.page = H.scrollHeight; if (v.scrollHeight > v.clientHeight + 1) out.down = v.scrollHeight - v.clientHeight;
      const cards = [...document.querySelectorAll('.ed')].map(q => { const k = box(q), t = q.querySelector('.ed-tx'), i = box(t), w = q.querySelector('.q'), on = q.querySelector('.ed-on'), name = q.querySelector('b').innerText; const r = (x, y) => box(x).left < box(y).right && box(y).left < box(x).right && box(x).top < box(y).bottom && box(y).top < box(x).bottom, bad = [];
        if (k.left < 0 || k.top < 0 || k.right > innerWidth || k.bottom > innerHeight) bad.push('off the screen'); const words = [...t.children].map(box); if (i.top < k.top - 1 && words[0].top < k.top + 4) bad.push('words higher than the card'); if ([...t.children].some(c => c.scrollWidth > c.clientWidth + 1)) bad.push('words too wide');
        const lab = q.querySelector('b'); if (r(w.firstElementChild, lab)) { const g = document.createRange(); g.selectNodeContents(lab); if ([...g.getClientRects()].some(c => c.right > box(w.firstElementChild).left && c.top < box(w.firstElementChild).bottom)) bad.push('? on the name'); } if (on) { const g = document.createRange(); g.selectNodeContents(lab); if ([...g.getClientRects()].some(c => c.top < box(on).bottom && c.left < box(on).right)) bad.push('turn on the name'); }
        const at = document.elementFromPoint(k.left + k.width / 2, k.top + k.height / 2); if (!at || !at.closest('[data-xgame]')) bad.push('covered'); return [name, Math.round(k.width) + 'x' + Math.round(k.height), bad]; });
      const bad = cards.filter(c => c[2].length); if (bad.length) out.cards = bad; const last = box([...document.querySelectorAll('.home > *')].pop()); if (last.bottom > innerHeight + 1) out.cut = last.bottom; return { out, n: cards.length, sizes: cards.map(c => c[1]).join(' ') };
    });
    const o = await open(size, '', 4, null, 'test', '#home'), { p } = o, tap = async s => { if (size === 'phone') await p.tap(s); else await p.click(s); await p.waitForTimeout(450); }; if (size === 'laptop') await p.setViewportSize({ width: 1280, height: 720 }); await p.waitForSelector('[data-xgame="sea+ck"]'); await p.waitForTimeout(300);
    let f = await sees(p); check(f.n === 6 && !Object.keys(f.out).length, `${size}: six cards fit the first screen, ${f.sizes} ${JSON.stringify(f.out)}`); await shot(o, 'home');
    const sheet = async key => { await tap(`[data-why="ed:${key}"]`); await p.waitForFunction(() => !document.querySelector('#sheet').hidden, null, { timeout: 30000 }); await p.waitForTimeout(300); await p.click('#sheet .ex-full > summary'); /* under the pictures */ const t = await p.innerText('#sheet .ex-full') + await p.innerText('#sheet .sheet-h'), wide = await p.evaluate(() => document.querySelector('#sheet').scrollWidth > document.querySelector('#sheet').clientWidth + 1); if (key === 'sea+ck') await shot(o, 'home-rules'); await p.click('#sheet [data-close]'); await p.waitForTimeout(400); return wide ? 'too wide' : t; };
    const both = t => /Seafarers \+ Cities & Knights/.test(t) && /16 points/.test(t) && /With Cities & Knights/.test(t) && /roads or ships/.test(t) && /Base game/i.test(t) && !/13 points win|undefined/.test(t), sea = t => /14 points/.test(t) && !/With Cities & Knights|undefined/.test(t), ck = t => /13 points win/.test(t) && !/undefined/.test(t);
    check(both(await sheet('sea+ck')), `${size}: ? of the pair, both games' rules, nothing picked yet`); check(sea(await sheet('sea')) && ck(await sheet('ck')), `${size}: ? of each alone`);
    await tap('[data-xgame="sea+ck"]'); await p.waitForSelector('.mp'); check(await p.evaluate(() => location.hash === '#maps' && document.body.dataset.x === 'sea+ck') && await p.locator('.mp').count() === MAPS.length, `${size}: the card opens the pair's maps, in its own look`); await shot(o, 'maps'); await tap('.mp[aria-pressed="true"]'); await p.waitForTimeout(500); check(await p.evaluate(() => location.hash === '#menu' && document.body.dataset.x === 'sea+ck'), `${size}: a map opens the pair's own menu and look`); const menu = async () => { const q = await p.evaluate(() => { const v = document.querySelector('#pageView'), H = document.documentElement; return [v.scrollHeight - v.clientHeight, H.scrollHeight - innerHeight, H.scrollWidth - innerWidth, [...v.querySelectorAll('button:not(.mn-pic), .ed-tx b')].filter(b => b.scrollWidth > b.clientWidth + 1 || b.getBoundingClientRect().bottom > innerHeight).map(b => b.innerText)]; }); return q[0] <= 1 && q[1] <= 1 && q[2] <= 1 && !q[3].length ? '' : JSON.stringify(q); };
    let m = await menu(); check(!m && /Seafarers \+ Cities & Knights/.test(await p.innerText('.mn-t')), `${size}: the menu fits ${m}`); await shot(o, 'menu'); await tap('[data-menu="rules"]'); await p.click('#sheet .ex-full > summary'); check(both(await p.innerText('#sheet')), `${size}: Rules on the menu`); await p.click('#sheet [data-close]'); await p.waitForTimeout(400);
    await tap('#backBtn'); await tap('#backBtn'); check(sea(await sheet('sea')) && ck(await sheet('ck')), `${size}: ? of each alone while the pair is picked`);
    await o.ctx.close(); const st = find('shores', 4, s => main(s) && s.turns > 40), r = await open(size, '', 4, st, 'test', '#home'), q = r.p; if (size === 'laptop') await q.setViewportSize({ width: 1280, height: 720 }); await q.waitForSelector('.ed-cont'); await q.waitForTimeout(300);
    f = await sees(q); check(f.n === 6 && !Object.keys(f.out).length, `${size}: and with a game to go on with, ${f.sizes} ${JSON.stringify(f.out)}`); check(await q.locator('.ed.pair .ed-on').count() === 1 && await q.locator('.ed-on').count() === 1, `${size}: the pair's card says the turn`); await shot(r, 'home-continue');
    await q.click('[data-xgame="sea+ck"]'); await q.waitForFunction(() => window.CatanEngine.X.uis.ck && window.CatanEngine.X.uis.sea); await q.waitForTimeout(700); await q.waitForSelector('.mp'); check(/Continue/.test(await q.innerText('.maps .mn-go')), `${size}: its maps offer Continue`); await shot(r, 'maps-continue'); await q.evaluate(() => window.__catan.goTab('menu')); await q.waitForSelector('.mn-main .mn-go'); check(/Continue/.test(await q.innerText('.mn-go')), `${size}: and so does its menu`); await shot(r, 'menu-continue'); await q.click('.mn-main .mn-go'); await q.waitForTimeout(500); const now = await state(q); check(now && now.gid === st.gid && !!now.x.ck && !!now.x.sea, `${size}: and goes on with it`); return r;
  },
  async settings(size) { // the New game box
    const o = await open(size, '', 4, null, 'test', '#home'), { p } = o, sel = '[data-xopt="sea:scenario"]', on = () => p.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('catan.settings')).x.on).sort().join());
    const press1 = async s => { if (size === 'phone') await p.tap(s); else await p.click(s); await p.waitForTimeout(250); }, names = () => p.$$eval(sel + ' option', L => L.map(q => q.textContent)), row = () => p.evaluate(s => document.querySelector(s).closest('.set-row').innerText, sel);
    const pick = async k => { while (await p.evaluate(() => location.hash !== '#home')) await press1('#backBtn'); await press1(`[data-xgame="${k}"]`); await p.waitForFunction(L => L.every(k => window.CatanEngine.X.uis[k]), k.split('+').filter(Boolean), { timeout: 30000 }); await p.waitForTimeout(300); if (k.includes('sea')) await press1('.mp[aria-pressed="true"]'); await press1('[data-menu="setup"]'); await p.waitForSelector('#startBtn'); if (k.includes('sea')) await p.waitForSelector(sel); };
    await pick('sea'); const all = await names(); check(all.length === Object.keys(S.SC).length, `${size}: Islands alone offers ${all.length} maps`);
    await p.selectOption(sel, { label: S.SC.tribe.name }); await pick('sea+ck'); check(await on() === 'ck,sea', `${size}: one card for the pair, and it is saved: ${await on()}`); check(await p.locator('#xBox .x-sub').count() === 2, `${size}: a line for each game`);
    const L = await names(); check(L.length === MAPS.length && MAPS.every(id => L.some(t => t.startsWith(S.SC[id].name))), `${size}: together ${L.join(', ')}`); check(/To 16 points/.test(await row()), `${size}: a map that doesn't fit any more gives way: ${(await row()).replace(/\s+/g, ' ').slice(0, 90)}`);
    check(!(await fits(p)).side, `${size}: nothing wider than the screen`); await shot(o, 'new');
    for (const id of MAPS) { await p.selectOption(sel, { label: S.SC[id].name }); await p.waitForTimeout(250); check((await row()).includes(`To ${S.goalOf(id, { ck: {} })} points`) && !/&amp;/.test(await row()) && !(await fits(p)).side, `${size}: ${S.SC[id].name}: ${(await row()).replace(/\s+/g, ' ').slice(-110)}`); await shot(o, 'new-' + id); } await p.selectOption(sel, { label: S.SC.shores.name });
    await p.click('[data-why="x:sea"]'); await p.waitForTimeout(400); let t = await p.innerText('#sheet'); check(/16 points/.test(t) && /With Cities & Knights/.test(t) && !/undefined/.test(t), `${size}: How to play, Seafarers`); await shot(o, 'rules-sea'); await p.click('#sheet [data-close]'); await p.waitForTimeout(400);
    await p.click('[data-why="x:ck"]'); await p.waitForTimeout(400); t = await p.innerText('#sheet'); check(!/13 points win/.test(t) && /roads or ships/.test(t), `${size}: How to play, Cities and Knights`); await p.click('#sheet [data-close]'); await p.waitForTimeout(400);
    await pick('sea'); check((await names()).length === all.length, `${size}: Islands alone again, all maps`); await pick('ck'); check(await on() === 'ck', `${size}: Cities and Knights alone`); await pick('tb'); check(await on() === 'tb', `${size}: Variants still goes alone`); await pick('sea+ck'); check(await on() === 'ck,sea', `${size}: and back to the pair`);
    await p.reload(); await p.waitForSelector('#startBtn'); await p.waitForSelector(sel); await p.waitForTimeout(600); check(await p.evaluate(() => document.body.dataset.x) === 'sea+ck', `${size}: still picked after a reload`); await p.click('#startBtn'); await p.waitForTimeout(400);
    const st = await state(p); check(st && st.x.sea && st.x.ck && st.rules.vp === 16, `${size}: and starts, to ${st && st.rules.vp}`); await good(o, 'the first town'); await shot(o, 'start'); return o;
  },
  async seats(size) { // the seats remember Master and Expert from a base game: with the pair neither is offered, both play as Hard, and the base game has them back
    const o = await open(size, 'shores', 4, null), { p } = o, seats = () => p.evaluate(() => [...document.querySelectorAll('select[data-seat]')].map(q => ({ on: q.selectedOptions[0].textContent, all: [...q.options].map(x => x.textContent).join(' ') })));
    const go = async pair => { await p.evaluate(on => { localStorage.setItem('catan.ahead', '1'); const s = JSON.parse(localStorage.getItem('catan.settings')); s.x.on = on ? { sea: true, ck: true } : {}; s.n = 4; s.seats = ['human', 'ahead', 'expert', 'medium', 'medium', 'medium']; localStorage.setItem('catan.settings', JSON.stringify(s)); }, pair); await p.reload(); await p.waitForSelector('#startBtn'); await p.waitForTimeout(900); return seats(); };
    let L = await go(false); const far = L.some(q => /Master/.test(q.all)); check(L.length === 3 && L.every(q => /Expert/.test(q.all)) && /Master|Expert/.test(L[0].on), `${size}: the base game alone: ${L.map(q => q.on).join(', ')}${far ? '' : ' (no Master on this browser)'}`); if (size === 'laptop') check(far && /Master/.test(L[0].on), 'laptop: and Master is there'); await shot(o, 'seats-base');
    L = await go(true); check(L.length === 3 && L.every(q => !/Master|Expert|ahead/i.test(q.all)) && L.map(q => q.on.split(' ').pop()).join() === 'Hard,Hard,Medium', `${size}: with the pair: ${L.map(q => q.on).join(', ')}`); check(!(await fits(p)).side, `${size}: the New game box is no wider than the screen`); await shot(o, 'seats');
    await p.click('#startBtn'); await p.waitForTimeout(500); const st = await state(p); check(!!st.x.sea && !!st.x.ck && st.players.slice(1).map(q => q.level + (q.ahead ? '+ahead' : '')).join() === 'hard,hard,medium', `${size}: the game starts with ${st.players.slice(1).map(q => q.level).join()}`);
    const turn = () => p.waitForFunction(() => { const X = window.__catan, s = X.app.st; return s.phase === 'over' || X.E.actors(s).includes(0); }, null, { timeout: 60000 }); // a few moves of its own, the computers in between
    for (let i = 0; i < 6; i++) { await turn(); const a = await p.evaluate(() => { const X = window.__catan, s = X.app.st, m = X.E.legal(s, 0)[0]; return m && (m.v != null ? ['v', m.v] : m.e != null ? ['e', m.e] : null); }); if (!a) break; await tapAt(o, a[0], a[1]); await p.waitForTimeout(400); const road = p.locator('#panel button', { hasText: /^\s*Road\s*$/ }); if ((await state(p)).phase === 'setup' && await road.count()) { await road.first().click(); await p.waitForTimeout(400); } }
    await turn(); const t = await state(p), words = await p.evaluate(() => document.body.innerText); check(t.phase !== 'setup' && t.vOwner.filter(q => q === 0).length === 2, `${size}: and goes on: ${t.phase}, ${t.log.length} lines`); check(!/Master|Look-ahead|E v?5/.test(words), `${size}: no seat says Master or Expert`); await good(o, 'the started game'); await shot(o, 'seats-game'); return o;
  },
  async turn(size) { // both sets of buttons and bars, and nothing jumps when Ship is chosen
    const st = find('shores', 4, s => sailor(s) && s.x.sea.got.every(q => q.length < 2) && s.x.sea.got.some(q => q.length) && s.turns > 40); st.x.sea.got[0] = st.x.sea.got[0].length ? st.x.sea.got[0] : [2]; hold(st, 0, RICH); const o = await open(size, 'shores', 4, st);
    await good(o, 'a turn'); await shot(o, 'turn'); const at = () => o.p.evaluate(() => Math.round(document.querySelector('#board').getBoundingClientRect().height)), was = await at(); await button(o, 'Ship'); await good(o, 'Ship chosen'); await shot(o, 'ship'); check(Math.abs(await at() - was) < 2, `${size}: the board keeps its size (${was}, ${await at()})`);
    const e = S.shipEdges(st, 0).find(q => !S.movable(st, 0).includes(q)); await tapAt(o, 'e', e); check((await state(o.p)).x.sea.ship[e] === 0, `${size}: a ship built`); return o;
  },
  async six(size) { const st = find('desert', 6, s => main(s) && s.turns > 70 && s.x.sea.got.filter(q => q.length).length > 1); hold(st, 0, RICH); const o = await open(size, 'desert', 6, st); await good(o, 'six players'); await shot(o, 'six'); return o; },
  async extra(size) { const st = find('shores', 6, s => s.phase === 'build' && E.actors(s).includes(0) && s.turns > 40); hold(st, 0, RICH); const o = await open(size, 'shores', 6, st); check(await o.p.locator('.builds > *').count() === 7, `${size}: seven buttons in the extra build`); await good(o, 'the extra build'); await shot(o, 'extra'); return o; },
  async recruit(size) { // a knight at a ship
    const st = find('shores', 4, s => sailor(s) && C.knightsOf(s, 0).length < 2); hold(st, 0, RICH); const road = v => E.geo(st).V[v].edges.some(e => st.eOwner[e] === 0), v = C.recruitSpots(st, 0).find(q => !road(q)), o = await open(size, 'shores', 4, st);
    if (v == null) { console.log('  (no corner with ships only)'); return o; } await button(o, 'Knight'); await good(o, 'placing a knight'); await shot(o, 'recruit'); await tapAt(o, 'v', v); check(!!C.knightAt(await state(o.p), v), `${size}: a knight placed at a ship`); return o;
  },
  async sail(size) { // a knight walks over ships
    let v, to; const st = find('shores', 4, s => { if (!sailor(s)) return false; for (const u of shipEnds(s).filter(q => E.landCorner(s, q))) { const q = structuredClone(s); knight(q, 0, u); const t = C.reach(q, 0, u).to.filter(w => !E.geo(s).V[w].edges.some(e => s.eOwner[e] === 0)); if (t.length) { v = u; to = t[t.length - 1]; return true; } } return false; }); knight(st, 0, v);
    const o = await open(size, 'shores', 4, st); await tapAt(o, 'v', v); await good(o, 'a knight picked'); await shot(o, 'knight'); await button(o, 'Move'); await shot(o, 'knight-move'); await tapAt(o, 'v', to); check(!!C.knightAt(await state(o.p), to), `${size}: a knight walked over ships`); return o;
  },
  async chase(size) { // the pirate, and somebody with commodities to rob
    let v, m; const st = find('shores', 4, s => main(s) && s.x.sea.pirate >= 0 && s.x.sea.ship.filter(p => p > 0).length > 5 && (() => { const G = E.geo(s), spots = G.HEXES[s.x.sea.pirate] ? G.V.map((_, i) => i).filter(i => G.V[i].hexes.includes(s.x.sea.pirate) && E.landCorner(s, i) && s.vOwner[i] < 0 && !C.knightAt(s, i)) : []; if (!spots.length) return false; const q = structuredClone(s); q.x.ck.attacks = 1; [1, 2, 3].forEach(p => hold(q, p, [0, 0, 0, 0, 0, 1, 1, 1])); knight(q, 0, spots[0]); const L = legal(q, 'ck.chase').filter(a => a.pirate && a.v === spots[0] && a.h >= 0 && a.from > 0); v = spots[0]; m = L[0]; return !!m; })());
    st.x.ck.attacks = 1; [1, 2, 3].forEach(p => hold(st, p, [0, 0, 0, 0, 0, 1, 1, 1])); knight(st, 0, v); const o = await open(size, 'shores', 4, st); await tapAt(o, 'v', v); await shot(o, 'chase-knight'); await button(o, 'Chase'); await good(o, 'chasing the pirate'); await shot(o, 'chase'); await tapAt(o, 'h', m.h); if (await o.p.locator('[data-xdo^="ckRob"]').count()) { await o.p.waitForTimeout(300); await xdo(o, 'ckRob:0'); }
    const now = await state(o.p); check(now.x.sea.pirate === m.h && last(now, 'ck.chase').pirate === 1, `${size}: the knight chased the pirate`); const say = await o.p.evaluate(() => document.body.innerText); check(!/undefined/.test(say), `${size}: the commodity taken has its name`); return o;
  },
  async pirate(size) { // a 7 with both on
    const st = find('shores', 4, s => s.turn === 0 && s.phase === 'robber' && legal(s, 'sea.pirate').some(m => m.h >= 0)), m = legal(st, 'sea.pirate').find(q => q.h >= 0), o = await open(size, 'shores', 4, st); await good(o, 'robber or pirate'); await shot(o, 'robber'); await tapAt(o, 'h', m.h); const rob = o.p.locator('[data-xdo^="seaRob"]'); if (await rob.count()) { await good(o, 'who to rob'); await rob.first().click(); await o.p.waitForTimeout(100); } check((await state(o.p)).x.sea.pirate === m.h, `${size}: the pirate moved`); return o;
  },
  async free(size) { // Road Building: a ship, then the choice on the coast
    const st = find('shores', 4, s => { if (!main(s) || S.shipEdges(s, 0).length < 2) return false; const q = structuredClone(s); card(q, 'roads'); q.x.ck.kn = []; E.apply(q, 0, { t: 'ck.play', card: 'roads' }); const L = E.legal(q, 0); return L.some(a => a.s != null && L.some(z => z.e === a.s)); }); card(st, 'roads'); st.x.ck.kn = [];
    const o = await open(size, 'shores', 4, st); await play(o, 'roads'); await good(o, 'free roads or ships'); await shot(o, 'free'); let now = await state(o.p), L = E.legal(now, 0); const e = L.find(a => a.s != null && L.some(z => z.e === a.s)).s; await tapAt(o, 'e', e); await good(o, 'road or ship'); await shot(o, 'free-choice'); check((await state(o.p)).logN === now.logN, `${size}: the coast asks first`); await button(o, 'Back'); await tapAt(o, 'e', e); await button(o, 'Ship');
    now = await state(o.p); check(now.x.sea.ship[e] === 0 && now.eOwner[e] < 0, `${size}: a free ship`); if (now.phase === 'ck.roads') { L = E.legal(now, 0); const r = L.find(a => a.e >= 0 && !L.some(z => z.s === a.e)); if (r) { await tapAt(o, 'e', r.e); check((await state(o.p)).eOwner[r.e] === 0, `${size}: and a free road`); } } return o;
  },
  async closed(size) { // Diplomacy on a ship of my own: it may be built again
    const st = find('shores', 4, s => { if (!sailor(s)) return false; const q = structuredClone(s); q.x.ck.kn = []; card(q, 'diplomacy'); return legal(q, 'ck.play').some(a => a.s != null && s.x.sea.ship[a.s] === 0); }); st.x.ck.kn = []; card(st, 'diplomacy'); const s = legal(st, 'ck.play').find(a => a.s != null && st.x.sea.ship[a.s] === 0).s, o = await open(size, 'shores', 4, st);
    await xdo(o, 'ckCards'); await shot(o, 'cards'); await xdo(o, 'ckPlay:diplomacy'); await good(o, 'Diplomacy'); await shot(o, 'closed'); await tapAt(o, 'e', s); let now = await state(o.p); check(now.x.sea.ship[s] < 0 && last(now, 'ck.unroad').ship === 1, `${size}: the ship is gone`); await shot(o, 'closed-again');
    if (now.phase === 'ck.roads') { const L = E.legal(now, 0).filter(a => a.s != null); check(/free ship/.test(await text(o.p)), `${size}: ${(await text(o.p)).split('\n')[0]}`); await tapAt(o, 'e', L[0].s); now = await state(o.p); check(now.x.sea.ship[L[0].s] === 0, `${size}: and built again`); } return o;
  },
  async gold(size) { const st = find('shores', 4, s => s.phase === 'sea.gold' && E.actors(s).includes(0)), o = await open(size, 'shores', 4, st); await good(o, 'gold'); await shot(o, 'gold'); const was = E.sum(st.players[0].res); await xdo(o, 'seaGold:' + [4, 3, 2, 1, 0].find(r => st.bank[r] > 0)); check(E.sum((await state(o.p)).players[0].res) === was + 1, `${size}: gold gives the card picked`); return o; },
  async questions(size) { // the questions of Cities and Knights with the boards of Islands
    let last1; for (const [name, phase, data] of [['pay', 'ck.pay', { why: 'sabotage', left: { 0: 3 }, to: -1 }], ['aqua', 'ck.aqua', { left: { 0: 1 } }], ['reward', 'ck.reward', { queue: [0] }], ['pillage', 'ck.pillage', { left: { 0: 1 } }]]) {
      const st = find('four', 4, s => main(s) && C.plainCities(s, 0).length > 1); hold(st, 0, RICH); st.x.at.push({ phase, data, back: 'main' }); st.phase = phase; if (last1) await last1.ctx.close(); const o = last1 = await open(size, 'four', 4, st); await good(o, 'question ' + name); await shot(o, 'ask-' + name);
    } return last1;
  },
};

// ---------------------------------------------------------------- whole games: a person who taps anything on offer
const wander = p => p.evaluate(() => {
  const X = window.__catan, c = X.current(); if (!c) return 'wait'; if (c.g.phase === 'over') return 'over'; if (!c.toAct.includes(c.seat)) return 'wait';
  const all = s => [...document.querySelectorAll(s)].filter(e => !e.disabled), any = a => a[Math.floor(Math.random() * a.length)], click = (e, n) => { e.dispatchEvent(new MouseEvent('click', { bubbles: true })); return n; };
  const tap = (e, n) => { const r = e.getBoundingClientRect(), o = { bubbles: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, view: window }; (document.elementFromPoint(o.clientX, o.clientY) || e).dispatchEvent(new MouseEvent('click', o)); return n; };
  if (!document.querySelector('#sheet').hidden) { const L = all('#sheet [data-xdo]'); return L.length && Math.random() < .85 ? click(any(L), 'sheet') : click(all('#sheet [data-close]')[0], 'close'); }
  const g = c.g, ask = all('#panel [data-xdo^="sea"]'); if (ask.length && Math.random() < .7) return click(any(ask), 'choice');
  if (X.app.mode && Math.random() < .1) return click(all('.builds .on')[0] || all('#endBtn')[0], 'off');
  const pb = all('#panel [data-xb]:not(.bld-btn)'); if (g.phase === 'ck.roads' && pb.length > 1) return click(any(pb), 'road or ship');
  const spots = all('#live [data-x], #live [data-v], #live [data-e], #live .hl-hex'); if (spots.length) return tap(any(spots), 'board');
  if (g.phase === 'discard') { const d = all('#discardBtn')[0]; return d ? click(d, 'discard') : click(any(all('#mine [data-pick]')), 'give'); }
  for (const s of ['[data-rob]', '[data-ans="0"]', '[data-deal]']) { const a = all(s); if (a.length) return click(any(a), s); }
  const own = all('#panel [data-xdo], .ck-bar [data-xdo], #live [data-xdo]'); if (own.length && Math.random() < .4) return click(any(own), 'own');
  if (g.phase === 'roll') return click(all('#rollBtn')[0], 'roll');
  if (g.phase === 'main' || g.phase === 'build') return click(any(all('.builds button').filter(e => e.id !== 'tradeBtn')), 'build');
  const give = all('#panel [data-xdo^="ckGive"]'); if (give.length && Math.random() < .9) return click(any(give), 'pick');
  const pc = all('#panel [data-xb], #stopRoads, #cancelDeal'); if (pc.length) return click(any(pc), 'panel');
  return own.length ? click(any(own), 'own') : 'stuck:' + g.phase;
});
async function tour(o, stop, worst) {
  const p = o.p; let still = 0, was = '';
  for (let i = 0; i < 40000; i++) {
    const k = await wander(p); if (k === 'over') return 'over'; if (k.startsWith('stuck')) return k; if (k === 'wait') await p.waitForTimeout(3); if (/sheet|close/.test(k)) await p.waitForTimeout(8);
    if (i % 25 === 0 && k !== 'wait') { const f = await fits(p); delete f.covered; if (Object.keys(f).length) { const id = JSON.stringify(f); if (!worst[id]) { worst[id] = 1; if (Object.keys(worst).length < 6) await shot(o, 'worst' + Object.keys(worst).length + '-' + Math.floor(Math.random() * 1000)); } else worst[id]++; } }
    const s = await p.evaluate(() => { const g = window.__catan.app.st; return g ? [g.logN + g.phase + g.turn, g.turns, g.phase, document.querySelector('#sheet').hidden] : ['', 0, '', true]; });
    if (stop && stop(s)) return 'stopped'; still = s[0] === was ? still + 1 : 0; was = s[0]; if (still > 3000) return 'nothing happens any more at ' + s[0] + ' ' + k;
  }
  return 'too long';
}

for (const size of sizes === 'all' ? ['phone', 'laptop'] : [sizes]) {
  b = await pw.webkit.launch({ headless: true }); const ran = {};
  for (const id of only === 'all' ? Object.keys(CASES) : only.split(',').filter(k => CASES[k])) {
    try { const o = await CASES[id](size); check(!o.errs.length, `${size}: case ${id}, no page errors ${o.errs.slice(0, 3)}`); await o.ctx.close(); } catch (e) { check(false, `${size}: case ${id}: ${e.message.split('\n')[0]}`); }
  }
  for (const [i, sc] of (maps === 'all' ? MAPS : maps.split(',').filter(k => MAPS.includes(k))).entries()) {
    const n = 3 + (i + (size === 'phone' ? 1 : 3)) % 4, o = await open(size, sc, n, null), { p } = o, worst = {}, add = async () => { const r = await p.evaluate(() => window.__ran); Object.keys(r || {}).forEach(k => { ran[k] = (ran[k] || 0) + r[k]; }); };
    await p.click('#startBtn'); await p.waitForTimeout(200); const st0 = await state(p); check(st0 && st0.rules.x.sea.scenario === sc && !!st0.x.ck && st0.n === n, `${size}: ${sc} with ${n} starts`);
    let r = await tour(o, s => s[1] >= 6 * n && s[2] === 'main' && s[3], worst); check(r === 'stopped' || r === 'over', `${size}: ${sc}, first part: ${r}`); await p.waitForTimeout(300); await shot(o, 'map-' + sc); await add();
    const at = await p.evaluate(() => JSON.parse(localStorage.getItem('catan.game')).logN); await p.reload(); await p.waitForFunction(() => window.__catan && window.__catan.app.st && window.__catan.E.__hook, null, { timeout: 9000 }).catch(() => {}); const st = await state(p); check(st && st.logN >= at && !!st.x.ck && !!st.x.sea, `${size}: ${sc} goes on after a reload`);
    r = await tour(o, null, worst); check(r === 'over', `${size}: ${sc} to the end: ${r}`); await p.waitForTimeout(400); await shot(o, 'end-' + sc); await add();
    check(!Object.keys(worst).length, `${size}: ${sc}, everything fits all game ${Object.entries(worst).slice(0, 4).map(q => q[1] + 'x ' + q[0]).join(' ')}`); check(!o.errs.length, `${size}: ${sc}, no page errors ${[...new Set(o.errs)].slice(0, 3)}`); await o.ctx.close();
  }
  console.log('  tapped ' + JSON.stringify(ran)); await b.close();
}
console.log(bad ? `${bad} FAILED` : 'all passed'); process.exit(bad ? 1 : 0);
