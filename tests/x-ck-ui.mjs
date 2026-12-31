// The page of Cities and Knights (js/x/ck-ui.js), headless WebKit at 393 px and 1280 px, only by tapping what is on screen.
//   node tests/x-ck-ui.mjs <baseUrl> [outDir] [phone|laptop] [scene]     (serve the project folder first)
// 1. scenes: a saved mid-game of the computers, changed so that one thing is possible; then real taps, and the move must arrive
// 2. whole games by tapping, with a reload in the middle
// 3. every move type, every phase and every card of the rules must have come up by tapping; no page error, no sideways overflow
import { createRequire } from 'node:module';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url), here = path.dirname(fileURLToPath(import.meta.url));
const pw = require(path.join(os.homedir(), '.claude/tools/node_modules/playwright'));
const E = require('../js/engine.js'), CG = require('../js/adapter.js'), T = require('../js/x/ck.js'); require('../js/x/ck-ai.js');
const [base, out, only, scene1] = process.argv.slice(2);
let bad = 0;
const check = (ok, msg) => { console.log((ok ? 'PASS ' : 'FAIL ') + msg); if (!ok) bad++; };
const copy = o => JSON.parse(JSON.stringify(o));
const mulberry = a => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

// ------------------------------------------------------------ saved games
const NAMES = ['Me', 'Blue', 'White', 'Orange', 'Green', 'Brown'];
// a computers' game, stopped on seat 0's turn once it has what the scenes need; seat 0 then becomes a person
function midGame(n = 4) {
  for (let seed = 143; seed < 700; seed++) { // 143 fits today; the search is slow (a second a game), so it starts there
    const r = mulberry(seed); let st = E.newGame(NAMES.slice(0, n).map(name => ({ name, kind: 'cpu', level: 'medium' })), { vp: 13, x: { ck: {} } }, seed);
    for (let i = 0; i < 900 && st.phase !== 'over'; i++) {
      const p = E.actors(st)[0]; st = E.apply(st, p, CG.game.bot({ state: st }, p, r));
      if (st.turn !== 0 || st.phase !== 'main' || st.turns < 20 || E.vp(st, 0) > 9) continue;
      const D = st.x.ck, kn = T.knightsOf(st, 0);
      if (T.plainCities(st, 0).length >= 2 && T.corners(st, 0, 1).length >= 1 && kn.length === 2 && kn.every(k => T.reach(st, 0, k.v).to.length >= 2) && D.walls.filter(v => st.vOwner[v] === 0).length === 0 && T.knightsOf(st, 1).length && T.knightsOf(st, 2).length) {
        st.players[0].kind = 'human'; st.gid = 'test'; st.v = 1; D.hand[0].slice().forEach(id => { D.hand[0].splice(D.hand[0].indexOf(id), 1); D.decks[T.DECK[id]].push(id); }); D.fleet = []; D.force = null;
        return st;
      }
    }
  }
  throw new Error('no fitting game found');
}
const MID = midGame(), WHEAT = 3, ORE = 4, CLOTH = 5, COIN = 6, PAPER = 7;
const hold = (st, p, res) => { st.players[p].res.forEach((c, r) => { st.bank[r] += c; }); st.players[p].res = res.slice(); res.forEach((c, r) => { st.bank[r] = Math.max(0, st.bank[r] - c); }); };
const card = (st, p, ...ids) => ids.forEach(id => { const d = st.x.ck.decks[T.DECK[id]], i = d.indexOf(id); if (i >= 0) d.splice(i, 1); else { const q = st.x.ck.hand.find(h => h.includes(id)); q.splice(q.indexOf(id), 1); } st.x.ck.hand[p].push(id); });
const open = (st, phase, data) => { st.x.at.push({ phase, data, back: st.phase }); st.phase = phase; }; // a question that is open now
const RICH = [4, 4, 4, 4, 4, 4, 4, 4], POOR = [1, 0, 1, 0, 0, 0, 0, 0];
const awake = (k, s = k.s) => Object.assign(k, { on: 1, rest: 0, up: 0, s });
const asleep = k => Object.assign(k, { on: 0, rest: 0, up: 0, s: 1 });
const setup = f => () => { const st = copy(MID); hold(st, 0, RICH); T.knightsOf(st, 0).forEach(asleep); return f(st) || st; };

// ------------------------------------------------------------ scenes: [name, state, steps, what must have happened]
// steps: 'text:Play' style strings for the screen, ['v' 'e' 'h', id] for the board (id: number or function of the state)
const mine = (st, i = 0) => T.knightsOf(st, 0)[i].v;
const xdo = s => ({ sel: `[data-xdo="${s}"]` }), btn = t => ({ btn: t }), bar = 'ckCards';
const last = (g, k) => g.log.slice().reverse().find(e => e.k === k);
const play = id => [xdo(bar), xdo('ckPlay:' + id)];
const cardScene = (id, f, steps, ok) => ['card ' + id, setup(st => { card(st, 0, id); return f && f(st); }), play(id).concat(steps || []), ok || (g => !!last(g, 'ck.play') && last(g, 'ck.play').card === id)];
const any = (at, ring) => ({ any: at, ring });
const ask = (t, d, f) => setup(st => { st.x.ck.hand[0] = []; if (f) f(st); open(st, t, typeof d === 'function' ? d(st) : d); });
const behind = st => { st.x.ck.def[1] += 6; }; // seat 1 has more points
const SCENES = [
  ['recruit, back, again', setup(st => { const K = st.x.ck.kn; K.splice(K.findIndex(k => k.p === 0), 1); }), [btn('Knight'), any('v', false), { undo: 1 }, any('v', false)], g => !!last(g, 'ck.recruit')],
  ['wake', setup(() => {}), [{ knight: 0 }, btn('Wake')], (g, was) => T.knightAt(g, mine(was)).on === 1],
  ['stronger', setup(() => {}), [btn('Knight'), any('v', true), btn('Stronger')], g => !!last(g, 'ck.promote')],
  ['move', setup(st => { awake(T.knightsOf(st, 0)[0]); }), [{ knight: 0 }, btn('Move'), any('v', false)], g => !!last(g, 'ck.move')],
  ['push away', setup(st => { const k = awake(T.knightsOf(st, 0)[0], 2), to = T.reach(st, 0, k.v).to; st.x.ck.kn = st.x.ck.kn.filter(q => q.p === 0); st.x.ck.kn.push({ p: 1, v: to[to.length - 1], s: 1, on: 1, rest: 0, up: 0 }); }), [{ knight: 0 }, btn('Move'), any('v', true)], g => !!last(g, 'ck.displace')],
  ['chase the robber', setup(st => { const k = awake(T.knightsOf(st, 0)[0]); st.x.ck.attacks = 1; st.robber = E.geo(st).V[k.v].hexes[0]; }), [{ knight: 0 }, btn('Chase'), { chase: 1 }], g => !!last(g, 'ck.chase') && !!last(g, 'robber')],
  ['wall', setup(() => {}), [btn('Wall'), any('v', true)], g => !!last(g, 'ck.wall') && T.wallsOf(g, 0) === 1],
  ['improve', setup(st => { st.x.ck.lvl[0] = [1, 0, 2]; }), [xdo('ckImprove'), xdo('ckDoImp:0')], g => g.x.ck.lvl[0][0] === 2],
  ['metropolis, choosing the city', setup(st => { st.x.ck.lvl[0] = [1, 3, 2]; st.x.ck.metro = [null, null, null]; }), [xdo('ckImprove'), xdo('ckDoImp:1'), any('v', true)], g => g.x.ck.metro[1] && g.x.ck.metro[1].p === 0],
  ['loaded dice', setup(st => { card(st, 0, 'alchemy'); st.phase = 'roll'; st.dice = null; }), [xdo('ckPlay:alchemy'), xdo('ckDie:y3'), xdo('ckDie:r6'), xdo('ckSet'), { sel: '#rollBtn' }, { sum: 1 }], g => { const e = last(g, 'roll'); return !!e && e.d.join() === '3,6'; }],
  cardScene('crane', st => { st.x.ck.lvl[0] = [1, 3, 2]; st.x.ck.metro = [null, null, null]; }, [xdo('ckDoImp:1:crane'), any('v', true)]),
  cardScene('engineering', null, [any('v', true)]),
  cardScene('invention', null, [any('h'), any('h')]),
  cardScene('irrigation', st => { const h = T.tilesBeside(st, 0)[0]; st.hexRes[h] = WHEAT; }),
  cardScene('mining', st => { const h = T.tilesBeside(st, 0)[0]; st.hexRes[h] = ORE; }),
  cardScene('medicine', null, [any('v', true)], g => !!last(g, 'city')),
  cardScene('roads', null, [any('e'), any('e')], g => g.phase === 'main' && g.log.filter(e => e.k === 'road' && e.free).length >= 2),
  cardScene('smithing', null, [any('v', true), any('v', true)], g => T.knightsOf(g, 0).every(k => k.s === 2)),
  ['card smithing, one knight', setup(st => { card(st, 0, 'smithing'); }), play('smithing').concat([any('v', true), xdo('ckOne')]), g => T.knightsOf(g, 0).filter(k => k.s === 2).length === 1],
  cardScene('harbor', st => { [1, 2, 3].forEach(q => hold(st, q, [1, 0, 1, 0, 0, 1, 1, 0])); }, [xdo('ckSwap:1'), xdo('ckSwapR:1:0')], g => !!last(g, 'ck.swap')),
  cardScene('guild', st => { behind(st); hold(st, 1, [1, 2, 0, 0, 1, 1, 0, 0]); }, [xdo('ckTo:guild:1'), xdo('ckGive:1'), xdo('ckGive:5'), btn('Take')], g => { const e = last(g, 'ck.give'); return !!e && e.to === 0 && e.c === 2; }),
  cardScene('merchant', null, [any('h')], g => g.x.ck.merch.p === 0),
  cardScene('fleet', null, [xdo('ckKind:fleet:6')], g => g.x.ck.fleet.includes(6)),
  cardScene('monoRes', st => { hold(st, 1, POOR); }, [xdo('ckKind:monoRes:0')], g => !!last(g, 'ck.mono')),
  cardScene('monoCom', null, [xdo('ckKind:monoCom:5')], g => !!last(g, 'ck.mono')),
  cardScene('diplomacy', null, [any('e')], g => !!last(g, 'ck.unroad')),
  cardScene('encourage', null, [], g => T.knightsOf(g, 0).every(k => k.on)),
  cardScene('spy', st => { st.x.ck.hand[1] = []; card(st, 1, 'tax', 'mining'); }, [xdo('ckTo:spy:1'), btn('Look'), xdo('ckSpy:mining')], g => !!last(g, 'ck.spy') && last(g, 'ck.spy').c === 1),
  cardScene('intrigue', st => { const v = T.reach(st, 0, mine(st)).to[0]; st.x.ck.kn = st.x.ck.kn.filter(k => k.p === 0); st.x.ck.kn.push({ p: 2, v, s: 1, on: 0, rest: 0, up: 0 }); }, [any('v', true)], g => !!last(g, 'ck.flee')),
  cardScene('sabotage', st => { behind(st); hold(st, 1, [2, 2, 0, 0, 0, 0, 0, 0]); }),
  cardScene('tax', st => { st.x.ck.attacks = 1; }, [any('h')], g => !!last(g, 'robber')),
  cardScene('treason', null, [xdo('ckTo:treason:1'), { maybe: any('v', false) }], g => !!last(g, 'ck.desert')),
  cardScene('wedding', st => { behind(st); hold(st, 1, [2, 2, 0, 0, 0, 0, 0, 0]); }),
  ['lose a city', ask('ck.pillage', { left: { 0: 1 } }), [any('v', true)], g => !!last(g, 'ck.fall')],
  ['reward', ask('ck.reward', { queue: [0] }), [xdo('ckReward:2')], (g, was, me) => g.phase !== 'ck.reward' && (me.hand.length === 1 || g.x.ck.pts[0].length > was.x.ck.pts[0].length)],
  ['too many cards', ask('ck.toss', { left: { 0: 1 } }, st => card(st, 0, 'tax', 'mining', 'spy', 'roads', 'harbor')), [btn('Pick a card'), xdo('ckToss:spy')], (g, was, me) => me.hand.length === 4 && !me.hand.includes('spy')],
  ['waterworks', ask('ck.aqua', { left: { 0: 1 } }), [xdo('ckAqua:4')], g => !!last(g, 'ck.gain')],
  ['waterworks, none', ask('ck.aqua', { left: { 0: 1 } }), [btn('None')], g => g.phase === 'main'],
  ['knight must leave', setup(st => { const k = T.knightsOf(st, 0)[0]; st.turn = 1; st.x.ck.kn.splice(st.x.ck.kn.indexOf(k), 1); open(st, 'ck.flee', { p: 0, from: k.v, kn: { s: 1, on: 1, rest: 0, up: 0 } }); }), [any('v', false)], g => !!last(g, 'ck.flee')],
  ['bad rumours', ask('ck.pay', { why: 'sabotage', left: { 0: 3 }, to: -1 }), [xdo('ckGive:0'), xdo('ckGive:0'), btn('Reset'), xdo('ckGive:1'), xdo('ckGive:6'), xdo('ckGive:7'), btn('Lose')], g => !!last(g, 'ck.give') && last(g, 'ck.give').c === 3],
  ['grand feast', ask('ck.pay', { why: 'wedding', left: { 0: 2 }, to: 1 }), [xdo('ckGive:0'), xdo('ckGive:2'), btn('Give')], g => last(g, 'ck.give').to === 1],
  ['blind swap, my answer', ask('ck.pay', { why: 'harbor', left: { 0: 1 }, to: 1 }, st => { hold(st, 1, [2, 0, 0, 0, 0, 0, 0, 0]); st.turn = 1; st.x.ck.esc = { r: 0 }; }), [xdo('ckComm:6')], g => !!last(g, 'ck.swap')],
  ['turncoat, my knight', setup(st => { st.turn = 1; open(st, 'ck.desert', { p: 0 }); }), [any('v', true)], g => !!last(g, 'ck.desert')],
  ['place the turncoat', ask('ck.post', { s: 2, on: 1 }), [any('v', false)], g => !!last(g, 'ck.post') && last(g, 'ck.post').s === 2],
  ['place no knight', ask('ck.post', { s: 2, on: 1 }), [btn('No knight')], g => g.phase === 'main'],
  ['free roads, done', ask('ck.roads', { left: 2, why: 'roads' }), [any('e'), btn('Done')], g => g.phase === 'main'],
  ['spy, take none', setup(st => { st.x.ck.hand[1] = []; card(st, 1, 'tax'); open(st, 'ck.spy', { to: 1 }); }), [btn('Take none')], g => last(g, 'ck.spy').c === 0],
  ['the barbarians sheet', setup(st => { st.x.ck.ship = 5; st.x.ck.last = { barb: 5, def: 3, by: [1, 0, 2, 0], win: false, hero: -1, tied: [], lost: [{ p: 1, v: 0 }] }; }), [xdo('ckShip'), { see: /2 steps/ }, { close: 1 }], () => true],
  ['the ship lands', setup(st => { st.x.ck.ship = 6; card(st, 0, 'alchemy'); st.phase = 'roll'; st.dice = null; }), [{ land: 1 }], g => !!last(g, 'ck.attack')],
];

// ------------------------------------------------------------ in the browser
const overflow = p => p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
const cutOff = p => p.evaluate(() => { // px of the question or the build buttons hidden below the fold, with no sheet open
  const a = document.querySelector('#panel .phase'), b = document.querySelector('.panel-col'); if (!a || !document.querySelector('#sheet').hidden) return 0;
  return Math.round(a.getBoundingClientRect().bottom - Math.min(innerHeight, b.getBoundingClientRect().bottom) + b.scrollTop);
});
const shot = (p, name) => (out ? p.screenshot({ path: path.join(out, name) }) : null);
const calm = p => p.waitForTimeout(140);
const HOOK = () => { // counts what really arrived at the rules from the person's seat
  const t = setInterval(() => { const X = window.__catan; if (!X || X.E.__hook) return; clearInterval(t); X.E.__hook = 1; const ap = X.E.apply; window.__ran = { m: {}, p: {}, c: {} };
    X.E.apply = (st, p, a) => { const ph = st.phase, me = st.players[p].kind === 'human', r = ap(st, p, a); if (me) { const R = window.__ran; R.m[a.t] = (R.m[a.t] || 0) + 1; R.p[ph] = (R.p[ph] || 0) + 1; if (a.card) R.c[a.card] = (R.c[a.card] || 0) + 1; if (a.t === 'ck.alchemy') R.c.alchemy = 1; } return r; }; }, 5);
};
async function point(p, x, y) { if (p.phone) await p.touchscreen.tap(x, y); else await p.mouse.click(x, y); }
async function press(p, loc) { // a real tap in the middle; it must be on screen, big enough and not covered
  await loc.waitFor({ state: 'visible', timeout: 2500 }); await loc.scrollIntoViewIfNeeded();
  const b = await loc.boundingBox(), W = p.viewportSize(); if (b.x < -1 || b.x + b.width > W.width + 1) throw new Error('off screen');
  if (b.height < 40 && !(await loc.evaluate(e => e.closest('#panel .netbar') || e.matches('[data-close]')))) throw new Error('only ' + Math.round(b.height) + ' px high');
  if (await loc.isDisabled()) throw new Error('disabled');
  await point(p, b.x + b.width / 2, b.y + b.height / 2);
}
async function board(p, at, ring, id) {
  const q = await p.evaluate(([at, ring, id]) => {
    const X = window.__catan, L = X.app.xTaps.map((t, i) => ({ t, i })).filter(o => o.t.at === at && (ring == null || !!o.t.ring === ring) && (id == null || o.t.id === id)); if (!L.length) return null;
    if (!document.querySelector('#sheet').hidden) return 'a sheet covers the board';
    for (const o of L) { // the first one a finger reaches
      const e = document.querySelector(`#live [data-x="${o.i}"]`), r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, h = document.elementFromPoint(x, y);
      if (h && h.closest('[data-x]') && h.closest('[data-x]').dataset.x === String(o.i)) return { x, y };
    }
    return 'covered';
  }, [at, ring, id]);
  if (!q || typeof q === 'string') throw new Error(`nothing to tap on the board (${at}): ${q}`);
  await point(p, q.x, q.y);
}
async function step(p, s, name) {
  if (s.maybe) { try { await step(p, s.maybe, name); } catch (e) { /* not asked this time */ } return; }
  if (s.any) return board(p, s.any, s.ring);
  if (s.sel) return press(p, p.locator(s.sel + ':visible').first());
  if (s.btn) return press(p, p.locator('#panel button', { hasText: s.btn }).first());
  if (s.undo) return p.click('#undoBtn');
  if (s.sum) { // three dice and the total fit in the box of the roll
    const o = await p.waitForFunction(() => { const b = document.querySelector('#diceFx:not([hidden])'), t = b && b.querySelector('.dfx-sum'); return t && { over: Math.round(t.getBoundingClientRect().right - b.getBoundingClientRect().right) }; }, null, { timeout: 4000 }).then(h => h.jsonValue());
    if (o.over > 0) throw new Error(`the total is ${o.over} px outside its box`); return undefined;
  }
  if (s.close) return p.click('#sheet [data-close]');
  if (s.see) { const t = await p.innerText('#sheet'); if (!s.see.test(t)) throw new Error('the sheet says ' + t.slice(0, 80)); return undefined; }
  if (s.knight != null) { const q = await p.evaluate(i => { const v = window.CatanEngine.X.mods.ck.tools.knightsOf(window.__catan.app.st, 0)[i].v, r = document.querySelector(`[data-xdo="ckKnight:${v}"]`).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, s.knight); return point(p, q.x, q.y); }
  if (s.chase) { await board(p, 'h'); await calm(p); const rob = p.locator('#sheet [data-xdo^="ckRob"]'); if (await rob.count()) { await p.waitForTimeout(300); if (out) await shot(p, `${p.size}-rob.png`); await press(p, rob.first()); } return undefined; }
  if (s.land) { // roll until the ship comes; nobody else moves meanwhile
    for (let i = 0; i < 40; i++) { const done = await p.evaluate(() => { const X = window.__catan; if (X.app.st.x.ck.attacks > 0 && X.app.st.log.some(e => e.k === 'ck.attack')) return true; if (X.app.st.phase !== 'roll') { const s = JSON.parse(window.__start); s.seed = (s.seed + 977 * (window.__try = (window.__try || 0) + 1)) >>> 0; s.dseed = (s.dseed + 977 * window.__try) >>> 0; X.app.st = s; X.render(); } return false; }); if (done) break; await press(p, p.locator('#rollBtn')); await p.waitForTimeout(60); }
    try { await p.waitForSelector('#notice', { timeout: 2500 }); } catch (e) { throw new Error('no news of the attack'); } if (out) await shot(p, `${p.size}-attack.png`);
  }
}
async function openPage(b, n, opts, extra) {
  const ctx = await b.newContext(opts), errs = [];
  await ctx.route(/js\/net\.js/, r => r.fulfill({ contentType: 'text/javascript', body: '' })); // no network
  await ctx.addInitScript(s => { if (!sessionStorage.getItem('s')) { localStorage.setItem('catan.settings', s); sessionStorage.setItem('s', '1'); } }, JSON.stringify(Object.assign({ speed: 'test', x: { on: { ck: true }, opt: {} } }, extra)));
  await ctx.addInitScript(HOOK);
  const p = await ctx.newPage(); p.phone = n === 'phone'; p.size = n;
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  return { ctx, p, errs };
}
const url = base.replace(/\/?$/, '/') + '?x=all#play';
async function load(p, st) {
  const s = JSON.stringify(st); await p.goto(base.replace(/\/?$/, '/') + 'css/style.css'); // away first: the old game's computers would save over it
  await p.evaluate(s => localStorage.setItem('catan.game', s), s); await p.goto(url);
  await p.waitForFunction(() => window.__catan && window.__catan.app.st && window.__catan.E.__hook && document.querySelector('.ck-bar'), null, { timeout: 15000 });
  await p.evaluate(s => { window.__start = s; }, s);
}
// ------------------------------------------------------------ a person who taps anything on offer
const wander = p => p.evaluate(() => {
  const X = window.__catan, c = X.current(); if (!c) return 'wait'; if (c.g.phase === 'over') return 'over'; if (!c.toAct.includes(c.seat)) return 'wait';
  const all = s => [...document.querySelectorAll(s)].filter(e => !e.disabled), any = a => a[Math.floor(Math.random() * a.length)], click = (e, n) => { e.dispatchEvent(new MouseEvent('click', { bubbles: true })); return n; };
  const tap = (e, n) => { const r = e.getBoundingClientRect(), o = { bubbles: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, view: window }; (document.elementFromPoint(o.clientX, o.clientY) || e).dispatchEvent(new MouseEvent('click', o)); return n; };
  if (!document.querySelector('#sheet').hidden) { const L = all('#sheet [data-xdo]'); return L.length && Math.random() < .85 ? click(any(L), 'sheet') : click(all('#sheet [data-close]')[0], 'close'); }
  const g = c.g, spots = all('#live [data-x], #live [data-v], #live [data-e], #live .hl-hex');
  if (spots.length) return tap(any(spots), 'board');
  if (g.phase === 'discard') { const d = all('#discardBtn')[0]; return d ? click(d, 'discard') : click(any(all('#mine [data-pick]')), 'give'); }
  for (const s of ['[data-rob]', '[data-ans="0"]', '[data-deal]']) { const a = all(s); if (a.length) return click(any(a), s); }
  const own = all('#panel [data-xdo], .ck-bar [data-xdo], #live [data-xdo]'); if (own.length && Math.random() < .4) return click(any(own), 'own');
  if (g.phase === 'roll') return click(all('#rollBtn')[0], 'roll');
  if (g.phase === 'main' || g.phase === 'build') { const b = all('.builds button').filter(e => e.id !== 'tradeBtn'); return click(any(b), 'build'); }
  const give = all('#panel [data-xdo^="ckGive"]'); if (give.length && Math.random() < .9) return click(any(give), 'pick'); // else Reset wins nearly every time
  const pb = all('#panel [data-xb], #stopRoads, #cancelDeal'); if (pb.length) return click(any(pb), 'panel');
  return own.length ? click(any(own), 'own') : 'stuck:' + g.phase;
});
async function game(p, stop, n = 40000) {
  let still = 0, was = '';
  for (let i = 0; i < n; i++) {
    const k = await wander(p); if (k === 'over') return 'over'; if (k.startsWith('stuck')) return k; if (k === 'wait') await p.waitForTimeout(3); if (/sheet|close/.test(k)) await p.waitForTimeout(8);
    const s = await p.evaluate(() => { const g = window.__catan.app.st; return g ? [g.logN + g.phase + g.turn, g.turns, g.phase, document.querySelector('#sheet').hidden] : ['', 0, '', true]; });
    if (stop && stop(s)) return 'stopped'; still = s[0] === was ? still + 1 : 0; was = s[0]; if (still > 3000) return 'nothing happens any more at ' + s[0] + ' ' + k;
  }
  return 'too long';
}

for (const [n, opts] of [['phone', { ...pw.devices['iPhone 15'], viewport: { width: 393, height: 659 } }], ['laptop', { viewport: { width: 1280, height: 800 } }]]) {
  if (only && only !== n) continue;
  const b = await pw.webkit.launch({ headless: true }); // a new browser for each size: less memory in use
  const ran = { m: {}, p: {}, c: {} }, add = async p => { const r = await p.evaluate(() => window.__ran); for (const k of ['m', 'p', 'c']) for (const q of Object.keys((r || {})[k] || {})) ran[k][q] = (ran[k][q] || 0) + r[k][q]; };
  const { ctx, p, errs } = await openPage(b, n, opts);
  await p.goto(url); await p.waitForFunction(() => window.__catan);
  for (const [name, make, steps, ok] of SCENES) {
    if (scene1 && scene1 !== 'games' && !name.includes(scene1)) continue; if (scene1 === 'games') break;
    const was = make(), file = `${n}-${name.replace(/[^a-z]+/gi, '-')}`; let msg = '';
    try {
      await load(p, was); if (await overflow(p)) throw new Error('scrolls sideways');
      for (let i = 0; i < steps.length; i++) {
        if (steps[i].btn || steps[i].any || steps[i].see || i) await shot(p, `${file}-${i}.png`);
        const cut = await cutOff(p); if (cut > 1) throw new Error(`${cut} px of the question are below the fold`);
        await step(p, steps[i], file); await calm(p); if (await overflow(p)) throw new Error('scrolls sideways after step ' + i);
      }
      const r = await p.evaluate(() => { const c = window.__catan.current(), s = window.__catan.app.st; return { g: s, me: { hand: s.x.ck.hand[0] }, mode: window.__catan.app.mode, c: !!c }; });
      if (!ok(r.g, was, r.me)) msg = 'it did not happen: ' + r.g.phase + ' ' + JSON.stringify(r.g.log.slice(-3));
    } catch (e) { msg = e.message.split('\n')[0]; }
    if (msg) await shot(p, `${file}-FAILED.png`);
    if (errs.length) { msg += ' page errors: ' + errs.splice(0).slice(0, 2).join(' | '); }
    check(!msg, `${n}: ${name}${msg ? ': ' + msg : ''}`); await add(p).catch(() => {});
  }
  await ctx.close();
  if (!scene1 || scene1 === 'games') for (let i = 0; i < 2; i++) { // whole games, from the New game button, 4 and then 6 players
    const o = await openPage(b, n, opts, { n: i ? 6 : 4 }); const q = o.p; await q.goto(url); await q.waitForSelector('#startBtn'); await q.waitForFunction(() => window.CatanEngine.X.uis.ck);
    await q.waitForTimeout(200); check(/barbarian ship/.test(await q.innerText('#panel')), `${n}: the new game names the expansion`); if (!i) await shot(q, `${n}-new.png`);
    if (!i) { await q.click('[data-why="game"]'); await q.waitForTimeout(300); const t = await q.innerText('#sheet'); check(/Event die/.test(t) && /Turncoat/.test(t) && !/undefined|\[object/.test(t), `${n}: How to play explains it`); await shot(q, `${n}-rules.png`); await q.click('#sheet [data-close]'); await q.waitForTimeout(300); }
    await q.click('#startBtn'); await q.waitForFunction(() => window.__catan.app.st);
    let r = await game(q, s => s[1] >= 12 && s[2] === 'main' && s[3]); check(r === 'stopped', `${n}: game ${i + 1}, first part: ${r}`); await shot(q, `${n}-game${i + 1}.png`); check(!(await overflow(q)), `${n}: no sideways overflow in play`);
    await add(q); const at = await q.evaluate(() => JSON.parse(localStorage.getItem('catan.game')).logN); await q.reload(); await q.waitForFunction(() => window.__catan && window.__catan.app.st && window.__catan.E.__hook);
    check(await q.evaluate(w => window.__catan.app.st.logN >= w && !!window.__catan.app.st.x.ck, at), `${n}: game ${i + 1} goes on after a reload`);
    r = await game(q); check(r === 'over', `${n}: game ${i + 1} to the end: ${r}`); await add(q); await q.waitForTimeout(400); await shot(q, `${n}-end${i + 1}.png`); check(!(await overflow(q)), `${n}: no sideways overflow at the end`);
    check(!o.errs.length, `${n}: game ${i + 1} without page errors ${o.errs.slice(0, 3)}`);
    if (r === 'over') await q.click('#againBtn'); check(!!(await q.waitForSelector('#startBtn', { timeout: 4000 }).catch(() => null)), `${n}: New game after the end`); await o.ctx.close();
  }
  if (!scene1) {
    const M = Object.keys(E.X.mods.ck.moves).map(k => 'ck.' + k), P = Object.keys(E.X.mods.ck.phases).map(k => 'ck.' + k), C = Object.keys(T.DECK).filter(k => !T.POINT.includes(k));
    const miss = M.filter(k => !ran.m[k]).concat(P.filter(k => !ran.p[k]), C.filter(k => !ran.c[k])); check(!miss.length, `${n}: all ${M.length} moves, ${P.length} phases and ${C.length} cards were tapped ${miss}`);
  }
  await b.close();
}
console.log(bad ? `${bad} FAILED` : 'all passed'); process.exit(bad ? 1 : 0);
