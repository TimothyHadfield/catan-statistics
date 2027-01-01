// The guide (js/guide.js): opens from every game's menu and from the table, in the basic game and every expansion, always
// leads back to Basics, fits, and closing it leaves the page and the game exactly as they were. Headless: WebKit 393, Chromium 1280.
//   node tests/ui.guide.mjs <baseUrl> [outDir]      (serve the folder first)
//   ONLY=menu|table|corner|online   one part.   BREAK=<name in BREAKS>   spoils the page on purpose: the checks must then fail
import { createRequire } from 'node:module';
import path from 'node:path';
import os from 'node:os';
const require = createRequire(import.meta.url), pw = require(path.join(os.homedir(), '.claude/tools/node_modules/playwright'));
const E = require('../js/engine.js'), CG = require('../js/adapter.js');
for (const k of ['sea', 'ck', 'tb', 'ep']) { require(`../js/x/${k}.js`); require(`../js/x/${k}-ai.js`); }
const base = (process.argv[2] || 'http://127.0.0.1:18500/').replace(/\/?$/, '/'), out = process.argv[3], ONLY = process.env.ONLY; let bad = 0;
const check = (ok, msg) => { console.log((ok ? 'PASS ' : 'FAIL ') + msg); if (!ok) bad++; };
const NAMES = { sea: 'Seafarers', ck: 'Cities & Knights', tb: 'Traders & Barbarians', ep: 'Explorers & Pirates' };
const GAMES = [['', {}], ['sea', { sea: {} }], ['ck', { ck: {} }], ['tb', { tb: { scenario: 'fish' } }], ['ep', { ep: { scenario: 's5' } }], ['sea+ck', { sea: {}, ck: {} }]];
const SIZES = { phone: [pw.webkit, { ...pw.devices['iPhone 15'], viewport: { width: 393, height: 659 } }], laptop: [pw.chromium, { viewport: { width: 1280, height: 800 } }] };
const BREAKS = {
  moves: [/js\/app\.js/, s => s.replace('function guideSheet() {', 'function guideSheet() { if (app.st) { app.st.log.push({ k: "nodeal", p: 0 }); app.st.phase = "roll"; }')], // opening it touches the game
  leaves: [/js\/app\.js/, s => s.replace('function guideSheet() {', 'function guideSheet() { goTab("home");')],                                        // opening it leaves the table
  basics: [/js\/guide\.js/, s => s.replace("${tab('', 'Basics')}", '')],                                                                                   // no way to the basic guide
  wide: [/css\/guide\.css/, s => s + '.gd-k { width: 560px; }'],
  corner: [/css\/guide\.css/, s => s.replace('bottom: 2px; width: 40px', 'bottom: 90px; width: 40px')],                                                 // the phone's button lies on the map
  small: [/css\/guide\.css/, s => s + '.gd-s > summary { min-height: 20px !important; }'],
  live: [/js\/guide\.js/, s => s.replace('const inert = h =>', 'const inert = h => String(h || ""); const inert0 = h =>')],                            // pictures that can be tapped
};
function position(x) { // a real game at the start of the person's own turn, after the roll
  for (let seed = 7; seed < 40; seed++) {
    let s = seed; const rng = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; };
    let st; try { st = E.newGame(['You', 'Ben', 'Mia'].map((name, i) => ({ name, kind: i ? 'cpu' : 'human', level: 'medium' })), { board: 'random', x: Object.keys(x).length ? x : undefined, layout: { seed }, first: 0 }, seed); } catch (e) { continue; }
    for (let i = 0; i < 3000 && st.phase !== 'over'; i++) { if (st.turn === 0 && st.phase === 'main' && (st.turns || 0) >= 9) { st.players.forEach((q, p) => { q.kind = p ? 'cpu' : 'human'; }); st.gid = 'gd' + seed; st.v = 1; return st; } const p = E.actors(st)[0]; st = E.apply(st, p, CG.game.bot({ state: st }, p, rng)); }
  }
  throw new Error('no position for ' + JSON.stringify(x));
}
const settings = (x, more) => ({ speed: 'test', n: 3, seats: ['human', 'medium', 'medium', 'medium', 'medium', 'medium'], x: { on: Object.fromEntries(Object.keys(x).map(k => [k, true])), opt: x }, ...more });
async function open(b, opts, { set, game, net, at }) {
  const ctx = await b.newContext(opts), errs = [];
  if (!net) await ctx.route(/js\/net\.js/, r => r.fulfill({ contentType: 'text/javascript', body: '' }));
  const B = BREAKS[process.env.BREAK]; if (B) await ctx.route(B[0], async r => { const q = await r.fetch(), a = await q.text(), z = B[1](a); if (a === z) throw new Error('nothing was broken'); await r.fulfill({ response: q, body: z }); });
  await ctx.addInitScript(s => { if (sessionStorage.s) return; sessionStorage.s = 1; localStorage.setItem('catan.settings', JSON.stringify(s.set)); if (s.game) localStorage.setItem('catan.game', JSON.stringify(s.game)); }, { set, game });
  const p = await ctx.newPage(); p.setDefaultTimeout(30000); p.on('pageerror', e => { if (!/firestore\.googleapis\.com.*channel/.test(e.message)) errs.push(e.message); }); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto(base + at); await p.waitForFunction(() => window.__catan); await p.waitForTimeout(300); return { ctx, p, errs };
}
const guideOpen = p => p.waitForFunction(() => { const q = document.querySelector('#sheet'); return !q.hidden && q.querySelector('.gd'); }).then(() => p.waitForTimeout(400));
const closed = p => p.waitForFunction(() => document.querySelector('#sheet').hidden).then(() => p.waitForTimeout(250));
// everything of a page that must be the same afterwards. The picture of the board is drawn again with new ids, so it isn't compared as text
const snap = p => p.evaluate(() => { const C = window.__catan, st = C.app.st, c = st && C.current(), n = C.app.net; return JSON.stringify({ hash: location.hash, tab: C.app.tab, game: st, log: c && c.g.log.length, phase: c && c.g.phase, panel: (document.querySelector('#panel') || {}).innerText, mine: (document.querySelector('#mine') || {}).innerText, page: document.querySelector('.mn-main') ? document.querySelector('.mn-main').innerText : '', room: n && n.pub ? [n.status, n.code, n.mySeat] : null, saved: st ? localStorage.getItem('catan.game') : null }); });
// open every part, then look for anything too wide, cut, too small to tap, or alive inside a picture
const look = p => p.evaluate(() => {
  const S = document.querySelector('#sheet'), P = [...S.querySelectorAll('[data-gdpage]')].find(q => !q.hidden) || S.querySelector('.gd'), L = [], box = q => q.getBoundingClientRect(), sr = box(S);
  const was = [...P.querySelectorAll('details')].map(d => d.open); P.querySelectorAll('details').forEach(d => { d.open = true; });
  if (S.scrollWidth > S.clientWidth + 1) L.push('sheet sideways ' + S.scrollWidth); if (document.documentElement.scrollWidth > innerWidth + 1) L.push('page sideways');
  P.querySelectorAll('b, p, li, .gd-p, .gd-p *, .gd-opp *, .gd-bar *, .gd-i *').forEach(q => { const r = box(q); if (r.width && (r.right > sr.right - 4 || r.left < sr.left + 4)) L.push('cut: ' + (q.textContent || q.className).slice(0, 30)); });
  P.querySelectorAll('.gd-r').forEach(r => { const a = r.querySelector('.gd-p'), z = r.lastElementChild; if (a && [...a.children].some(q => box(q).right > box(z).left + 1 || box(q).left < box(r).left - 1)) L.push('picture on the words: ' + z.innerText.slice(0, 30)); });
  P.querySelectorAll('.gd-i').forEach(q => { const t = q.nextElementSibling; if ([...q.children].some(c => box(c).right > box(t).left + 1)) L.push('sign on the words: ' + t.innerText.slice(0, 30)); });
  S.querySelectorAll('button, summary').forEach(q => { const r = box(q); if (r.width && (r.height < 40 || r.width < 40)) L.push(`small ${q.innerText} ${Math.round(r.width)}x${Math.round(r.height)}`); if (q.scrollWidth > q.clientWidth + 1) L.push('button cut ' + q.innerText); });
  const alive = P.querySelectorAll('button, a, input, [id], [data-build], [data-dev], [data-xdo], [data-xb], [data-give], [data-get], [data-opp]').length; if (alive) L.push(alive + ' live things in pictures');
  if (/undefined|NaN|\[object|null/.test(P.innerText)) L.push('undefined'); const words = [...P.querySelectorAll('.gd-r p')].flatMap(q => q.innerText.split(/[.?!]\s/)).filter(t => t.split(/\s+/).length > 15); if (words.length) L.push('long: ' + words.join(' / '));
  const n = P.querySelectorAll('details').length; P.querySelectorAll('details').forEach((d, i) => { d.open = was[i]; }); return { L: [...new Set(L)], n };
});
async function shots(p, v, name) { // the first screen, then every part unfolded on a taller screen
  if (!out) return; await p.screenshot({ path: path.join(out, name + '-first.png') });
  await p.evaluate(() => document.querySelectorAll('#sheet details').forEach(d => { d.dataset.was = d.open; d.open = true; })); const h = await p.evaluate(() => document.querySelector('#sheet').scrollHeight);
  await p.setViewportSize({ width: v.width, height: Math.ceil(h / .84) + 40 }); await p.waitForTimeout(250); await p.locator('#sheet').screenshot({ path: path.join(out, name + '-all.png') });
  await p.setViewportSize(v); await p.evaluate(() => document.querySelectorAll('#sheet details').forEach(d => { d.open = d.dataset.was === 'true'; delete d.dataset.was; })); await p.waitForTimeout(150);
}
const keysOf = k => k.split('+').filter(Boolean);
async function readIt(p, v, size, k, pics) { // the guide is open: is it this game's, whole, and does it lead to Basics?
  const t = await p.innerText('#sheet'), keys = keysOf(k), tag = `${size} ${k || 'base'}`; check(t.startsWith('Guide') && (keys.length ? t.includes('Only what ' + NAMES[keys[0]] + ' adds') : /You know Catan/.test(t)), `${tag}: the guide of this game`);
  const first = await p.evaluate(() => { const s = [...document.querySelectorAll('#sheet summary')].filter(q => q.getBoundingClientRect().height), r = document.querySelector('#sheet').getBoundingClientRect(); return s[1].getBoundingClientRect().bottom <= Math.min(r.bottom, innerHeight); }); check(first, `${tag}: the next part is in sight without scrolling`);
  for (const id of keys.length ? [...keys, ''] : [null]) {
    if (id != null) { const q = p.locator(`#sheet [data-gdtab="${id}"]`); if (!await q.count()) { check(false, `${tag}: a tab for ${NAMES[id] || 'Basics'}`); continue; } await q.click(); await p.waitForTimeout(120); const s = await p.innerText('#sheet'); check(id ? s.includes('Only what ' + NAMES[id] + ' adds') : /Start a game/.test(s) && /Trade with players/.test(s) && !/Only what/.test(s), `${tag}: the tab ${NAMES[id] || 'Basics'} shows it`); }
    const m = await look(p); check(!m.L.length && m.n >= 4, `${tag} ${id == null ? '' : NAMES[id] || 'Basics'}: ${m.n} parts, all fit ${m.L.join('; ')}`); if (pics && id !== '' && !(keys.length > 1)) await shots(p, v, `guide-${id || 'basics'}-${size}`);
  }
}
async function part(size, b, opts) {
  const v = opts.viewport;
  if (!ONLY || ONLY === 'menu') for (const [k, x] of GAMES) {
    const o = await open(b, opts, { set: settings({}, {}), at: '#home' }), { p } = o; await p.click(`[data-xgame="${k}"]`); await p.waitForFunction(L => L.every(q => window.CatanEngine.X.uis[q]), keysOf(k)); await p.waitForTimeout(300);
    if (k.includes('sea')) await p.click('.mp[aria-pressed="true"]'); await p.waitForSelector('[data-menu="guide"]'); await p.waitForTimeout(300);
    const fit = await p.evaluate(() => { const r = [...document.querySelectorAll('.mn-tile')].map(q => q.getBoundingClientRect()), q = document.querySelector('#pageView'); return [r.length, r.every(a => a.right <= innerWidth && a.bottom <= innerHeight && a.width >= 44) && [...document.querySelectorAll('.mn-l')].every(a => a.getBoundingClientRect().width <= a.parentElement.clientWidth) && q.scrollHeight <= q.clientHeight + 1]; }); check(fit[1], `${size} ${k || 'base'}: the menu's ${fit[0]} tiles fit`);
    if (out && ['', 'ck'].includes(k)) await p.screenshot({ path: path.join(out, `menu-${k || 'base'}-${size}.png`) });
    const was = await snap(p); await p.click('[data-menu="guide"]'); await guideOpen(p); await readIt(p, v, size, k, true); await p.click('#sheet [data-close]'); await closed(p); check(was === await snap(p), `${size} ${k || 'base'}: Close goes back to the same menu`);
    await p.click('[data-menu="guide"]'); await guideOpen(p); await p.goBack(); await closed(p); check(was === await snap(p), `${size} ${k || 'base'}: Back too`); check(!o.errs.length, `${size} ${k || 'base'} menu: no page errors ${o.errs.slice(0, 2).join(' | ')}`); await o.ctx.close();
  }
  if (!ONLY || ONLY === 'table') for (const [k, x] of GAMES) {
    const st = position(x), o = await open(b, opts, { set: settings(x), game: st, at: '#play' }), { p } = o, tag = `${size} ${k || 'base'} table`; await p.waitForFunction(() => window.__catan.current() && window.__catan.current().g.phase === 'main' && document.querySelector('#panel').innerText.trim()); await p.waitForTimeout(900);
    const g = p.locator('.gd-btn:visible'), r = await g.boundingBox(); check(r && r.width >= (/phone ep/.test(tag) ? 34 : 40) /* there it is as wide as the map's own + and − */ && r.height >= 40 && r.x + r.width <= v.width && r.y >= 0 && await p.evaluate(() => { const q = [...document.querySelectorAll('.gd-btn')].find(e => e.offsetWidth).getBoundingClientRect(), a = document.elementFromPoint(q.x + q.width / 2, q.y + q.height / 2); return !!a.closest('.gd-btn') && document.documentElement.scrollWidth <= innerWidth + 1; }), `${tag}: the button ${r && Math.round(r.width) + 'x' + Math.round(r.height)} is in sight`);
    if (out) await p.screenshot({ path: path.join(out, `table-${k.replace('+', '-') || 'base'}-${size}.png`) });
    const was = await snap(p), w = JSON.parse(was); check(w.phase === 'main' && w.log > 10, `${tag}: a real turn (log ${w.log})`);
    await g.click(); await guideOpen(p); await readIt(p, v, size, k); if (k === 'tb') check(await p.$eval('#sheet [data-gd="fish"]', q => q.open), `${tag}: the scenario on the table is open`); await p.click('#sheet [data-close]'); await closed(p);
    const now = await snap(p); check(was === now, `${tag}: Close: same game, log ${JSON.parse(now).log}, phase ${JSON.parse(now).phase}, panel and hand`);
    await g.click(); await guideOpen(p); await p.goBack(); await closed(p); check(was === await snap(p), `${tag}: Back: the same`);
    // in the middle of something: a picked build button stays picked
    const road = p.locator('#panel .bld-btn:not([disabled])').first(); if (await road.count()) { await road.click(); await p.waitForTimeout(250); if (await p.evaluate(() => document.querySelector('#sheet').hidden)) { const mid = await snap(p), m = await p.evaluate(() => JSON.stringify(window.__catan.app.mode || null)); await g.click(); await guideOpen(p); await p.click('#sheet [data-close]'); await closed(p); check(mid === await snap(p) && m === await p.evaluate(() => JSON.stringify(window.__catan.app.mode || null)), `${tag}: with a button picked (${m}): still picked`); } }
    check(!o.errs.length, `${tag}: no page errors ${o.errs.slice(0, 2).join(' | ')}`); await o.ctx.close();
  }
}
const SEA = E.X.mods.sea.tools;
async function corner(b, opts) { // a phone: the button in the board's corner lies on no tile, corner or harbour, on any board
  const B = [['base 4', {}, 4], ['base 6', {}, 6], ['fish 4', { tb: { scenario: 'fish' } }, 4], ['rivers 4', { tb: { scenario: 'rivers' } }, 4], ['traders 6', { tb: { scenario: 'traders' } }, 6], ['ep 4', { ep: { scenario: 's5' } }, 4], ['ep 6', { ep: { scenario: 's5' } }, 6], ...Object.keys(SEA.SC).flatMap(k => [3, 4, 6].map(n => [k + ' ' + n, { sea: { scenario: k } }, n]))];
  for (const [name, x, n] of B) {
    let st; try { st = E.newGame(Array.from({ length: n }, (_, i) => ({ name: 'P' + i, kind: i ? 'cpu' : 'human', level: 'medium' })), { board: 'random', x: Object.keys(x).length ? x : undefined, first: 0 }, 7); } catch (e) { console.log('     ' + name + ': not with this many players'); continue; } st.gid = 'c'; st.v = 1;
    const o = await open(b, opts, { set: settings(x, { n }), game: st, at: '#play' }), { p } = o; await p.waitForFunction(() => window.__catan.current() && [...document.querySelectorAll('.gd-btn')].some(q => q.offsetWidth)); await p.waitForTimeout(500);
    const m = await p.evaluate(() => { const s = window.__catan.app.st, G = window.CatanEngine.geo(s), M = document.querySelector('#live').getScreenCTM(), at = q => { const d = new DOMPoint(q.x * 40, q.y * 40).matrixTransform(M); return [d.x, d.y]; }, u = 40 * M.a, r = [...document.querySelectorAll('.gd-btn')].find(q => q.offsetWidth).getBoundingClientRect();
      const P = []; for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) P.push([r.left + r.width * i / 4, r.top + r.height * j / 4]); const near = (c, d) => P.some(q => Math.hypot(q[0] - c[0], q[1] - c[1]) < d);
      return { tiles: G.HEXES.filter((h, i) => s.hexRes[i] !== -2 && near(at(h), u * .87)).length, corners: G.V.filter((v, i) => v.hexes.some(h => s.hexRes[h] !== -2) && near(at(v), 12)).length, in: r.right <= innerWidth && r.bottom <= document.querySelector('#panel').getBoundingClientRect().top + 1 }; });
    check(!m.tiles && !m.corners && m.in, `phone corner, ${name}: the button is on no tile or corner ${JSON.stringify(m)}`); if (out && (m.tiles || m.corners || /base 6|ep 4|world 4|fish/.test(name))) await p.screenshot({ path: path.join(out, `corner-${name.replace(' ', '-')}.png`) }); await o.ctx.close();
  }
}
async function online(b, opts) { // the real free room server, the same as tests/ui.online.mjs
  const set = nm => settings({}, { seats: ['human', 'online', 'medium'], netName: nm }), h = await open(b, opts, { set: set('Ann'), net: 1, at: '#online' }), f = await open(b, opts, { set: set('Sam'), net: 1, at: '#online' });
  for (const o of [h, f]) await o.p.waitForFunction(() => !!window.CatanNet);
  await h.p.click('#startBtn'); await h.p.waitForSelector('.code'); const code = (await h.p.textContent('.code')).trim(); await f.p.fill('#netCode', code); await f.p.click('#joinBtn'); await f.p.waitForSelector('.code');
  await h.p.waitForFunction(() => window.__catan.app.net && window.__catan.app.net.seats.filter(s => s.kind === 'human').length === 2); await h.p.click('#netStart');
  for (const o of [h, f]) await o.p.waitForFunction(() => { const c = window.__catan.current(); return c && c.online && document.querySelector('.gd-btn'); });
  const room = p => p.evaluate(() => { const n = window.__catan.app.net, c = window.__catan.current(); return JSON.stringify([n.status, n.code, n.mySeat, n.seats.map(s => [s.kind, s.name]), c.g.phase, c.g.log.length, location.hash]); }); await h.p.waitForTimeout(2500);
  for (const [who, o] of [['host', h], ['friend', f]]) for (const how of ['Close', 'Back']) { const was = await room(o.p); await o.p.click('.gd-btn:visible'); await guideOpen(o.p); await o.p.waitForTimeout(1500); if (how === 'Close') await o.p.click('#sheet [data-close]'); else await o.p.goBack(); await closed(o.p); const now = await room(o.p); check(was === now, `online ${who}: ${how}: same room, seat, log and phase ${now}`); }
  check(JSON.parse(await room(h.p))[3].filter(s => s[0] === 'human').length === 2, 'online: both people still have their seats'); check(![...h.errs, ...f.errs].length, `online: no page errors ${[...h.errs, ...f.errs].slice(0, 3).join(' | ')}`);
  await f.p.click('#leaveBtn').catch(() => {}); await h.p.click('#leaveBtn').catch(() => {}); await h.p.waitForTimeout(1500); await h.ctx.close(); await f.ctx.close();
}
for (const [size, [kind, opts]] of Object.entries(SIZES)) {
  if (process.env.SIZE && process.env.SIZE !== size) continue;
  const b = await kind.launch({ headless: true }); try { await part(size, b, opts); if (size === 'phone' && (!ONLY || ONLY === 'corner')) await corner(b, opts); if (size === 'phone' && (!ONLY || ONLY === 'online')) await online(b, opts); } catch (e) { check(false, `${size}: ${String(e.stack).slice(0, 600)}`); } finally { await b.close(); }
}
console.log(bad ? bad + ' FAILED' : 'all passed'); process.exit(bad ? 1 : 0);
