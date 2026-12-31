// The Islands expansion (js/x/sea-ui.js) on the page, headless WebKit at 393 px and 1280 px.
//   node tests/x-sea-ui.mjs <baseUrl> [outDir] [phone|laptop|all] [maps, e.g. shores,fog | none | all] [cases, e.g. gold,rob | none | all]
// 1. settings: every map can be picked, and says so when it is for 3-4 players only
// 2. cases: positions found by letting the computers play until the wanted choice comes up, then done by real taps
// 3. whole games on every map by tapping what the page offers, with a reload in the middle
import { createRequire } from 'node:module';
import path from 'node:path';
import os from 'node:os';
const require = createRequire(import.meta.url);
const pw = require(path.join(os.homedir(), '.claude/tools/node_modules/playwright'));
const E = require('../js/engine.js'); require('../js/x/sea.js'); require('../js/x/sea-ai.js'); const CG = require('../js/adapter.js');
const [base, out = '', sizes = 'all', maps = 'all', only = 'all'] = process.argv.slice(2), SC = E.X.mods.sea.tools.SC, K = E.X.mods.sea.tools;
let bad = 0; const check = (ok, msg) => { console.log((ok ? 'PASS ' : 'FAIL ') + msg); if (!ok) bad++; return ok; };

// ---------------------------------------------------------------- positions
const bot = (st, p, rng) => CG.game.bot({ state: st }, p, rng);
function start(sc, n, seed, more) { const seats = Array.from({ length: n }, (_, i) => ({ name: i ? E.COLORS[i].name : 'You', kind: 'cpu', level: 'medium' })); return E.newGame(seats, { x: { sea: Object.assign({ scenario: sc }, more) }, first: 0 }, seed); }
function find(sc, n, when, from = 1) { // the first position where when(st) holds, by whole computer games
  for (let seed = from; seed < from + 60; seed++) {
    let st = start(sc, n, seed), r = seed * 77 + 1; const rng = () => (r = (r * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 6000 && st.phase !== 'over'; i++) { if (when(st)) { st.players.forEach((q, p) => { q.kind = p ? 'cpu' : 'human'; }); st.gid = 'g' + seed; return st; } const p = E.actors(st)[0]; st = E.apply(st, p, bot(st, p, rng)); }
  }
  throw new Error(`no such position on ${sc}`);
}
const mine = st => st.turn === 0 && E.actors(st).includes(0), main = st => mine(st) && st.phase === 'main', legal = (st, t) => E.legal(st, 0).filter(m => m.t === t);
const after = (st, m, k) => { const q = structuredClone(st), n = q.logN; E.apply(q, 0, m); return q.log.slice(n - q.logN).find(e => e.k === k && e.p === 0); }; // does this move bring log line k?
const middle = (st, e) => { const G = E.geo(st), xs = G.V.map(v => v.x), ys = G.V.map(v => v.y), [a, b] = G.E[e].v.map(v => G.V[v]); return Math.hypot((a.x + b.x) / 2 - (Math.min(...xs) + Math.max(...xs)) / 2, (a.y + b.y) / 2 - (Math.min(...ys) + Math.max(...ys)) / 2); };
const give = (st, res) => { res.forEach((k, r) => { st.bank[r] += st.players[0].res[r] - k; st.players[0].res[r] = k; }); return st; };

// ---------------------------------------------------------------- the page
const b = await pw.webkit.launch({ headless: true });
const SIZE = { phone: { ...pw.devices['iPhone 15'], viewport: { width: 393, height: 659 } }, laptop: { viewport: { width: 1280, height: 800 } } };
async function open(size, sc, n, st, speed = 'test', more) {
  const ctx = await b.newContext(SIZE[size]), errs = [];
  await ctx.addInitScript(s => { if (sessionStorage.s) return; sessionStorage.s = 1; localStorage.setItem('catan.settings', JSON.stringify({ speed: s.speed, x: { on: { sea: true }, opt: { sea: Object.assign({ scenario: s.sc }, s.more) } }, n: s.n, seats: ['human', 'medium', 'medium', 'medium', 'medium', 'medium'] })); if (s.st) localStorage.setItem('catan.game', JSON.stringify(s.st)); }, { sc, n, st, speed, more });
  if (process.env.NO_HOOK) await ctx.route('**/sea-ui.js*', async r => { const f = await r.fetch(); await r.fulfill({ response: f, body: (await f.text()).replace('mine: mineOf, noTown,', 'mine: mineOf,') }); }); // proof that the odds case can fail
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto(base.replace(/\/?$/, '/') + '?x=all#play'); await p.waitForFunction(() => window.CatanEngine && window.CatanEngine.X.uis.sea); await p.waitForTimeout(st ? 700 : 300);
  return { ctx, p, errs, size };
}
const shot = (o, name) => (out ? o.p.screenshot({ path: path.join(out, `${name}-${o.size}.png`) }) : null);
const state = p => p.evaluate(() => window.__catan.app.st);
const fits = p => p.evaluate(() => { // nothing wider than the screen, and the action box (its buttons too) above the hand
  const box = document.querySelector('#panel .phase'), r = box && box.getBoundingClientRect(), m = document.querySelector('#mine'), top = m && m.offsetParent && innerWidth < 900 ? m.getBoundingClientRect().top : innerHeight;
  const cut = box ? [...box.querySelectorAll('button')].filter(q => { const k = q.getBoundingClientRect(); return k.width && (k.bottom > top + 1 || k.right > innerWidth || k.left < 0); }).map(q => q.innerText) : [];
  const wide = [...document.querySelectorAll('.sea-seat, .sea-x')].filter(q => { const k = q.getBoundingClientRect(), q2 = q.parentElement.getBoundingClientRect(); return q.scrollWidth > q.clientWidth + 1 || k.right > q2.right + 1; }).length;
  const low = box ? [...box.querySelectorAll('.sea-x button, [data-xdo]')].filter(q => { const k = q.getBoundingClientRect(); return k.height < 40 || k.width < 40; }).map(q => q.innerText) : [];
  return { side: document.documentElement.scrollWidth > innerWidth + 1, cut, wide, low, box: r ? Math.round(r.bottom) : 0, top: Math.round(top) };
});
async function good(o, what) { const f = await fits(o.p); check(!f.side && !f.cut.length && !f.wide && !f.low.length, `${o.size}: ${what} fits ${JSON.stringify(f)}`); }
const press = async (o, x, y) => (o.size === 'phone' ? o.p.touchscreen.tap(x, y) : o.p.mouse.click(x, y));
// taps the board at an edge, corner or tile, (dx, dy) px beside its middle
async function tapAt(o, at, id, dx = 0, dy = 0) {
  const xy = await o.p.evaluate(([at, id]) => { const L = document.querySelector('#live'), svg = L.ownerSVGElement, G = window.CatanEngine.geo(window.__catan.app.st), U = 40; let x, y;
    if (at === 'v') { x = G.V[id].x; y = G.V[id].y; } else if (at === 'e') { const [a, b] = G.E[id].v; x = (G.V[a].x + G.V[b].x) / 2; y = (G.V[a].y + G.V[b].y) / 2; } else { x = G.HEXES[id].x; y = G.HEXES[id].y; }
    const q = new DOMPoint(x * U, y * U).matrixTransform(L.getScreenCTM()); return [q.x, q.y]; }, [at, id]);
  await press(o, xy[0] + dx, xy[1] + dy); await o.p.waitForTimeout(60);
}
const button = async (o, text) => { const h = await o.p.evaluateHandle(t => [...document.querySelectorAll('#panel button, #mine button')].find(q => !q.disabled && q.innerText.trim().startsWith(t)), text), el = h.asElement(); if (!el) { check(false, `${o.size}: there is a button "${text}"`); return; } if (o.size === 'phone') await el.tap(); else await el.click(); await o.p.waitForTimeout(60); };
const press1 = async (o, sel) => { if (o.size === 'phone') await o.p.tap(sel); else await o.p.click(sel); await o.p.waitForTimeout(60); };
const text = p => p.innerText('#panel');

const CASES = {
  async setup(size) { // the road after a town on the coast: a road or a ship
    const st = find('shores', 4, s => s.phase === 'setup' && s.sub === 'road' && mine(s) && legal(s, 'road').some(m => legal(s, 'sea.ship').some(q => q.e === m.e)));
    const e = legal(st, 'road').find(m => legal(st, 'sea.ship').some(q => q.e === m.e)).e, o = await open(size, 'shores', 4, st);
    await good(o, 'placing the first road'); await shot(o, 'setup'); await tapAt(o, 'e', e); await good(o, 'road or ship'); await shot(o, 'setup-choice');
    check((await state(o.p)).logN === st.logN, `${size}: a coast edge asks first`); await button(o, 'Ship'); const now = await state(o.p); check(now.x.sea.ship[e] === 0 && now.eOwner[e] < 0, `${size}: a ship at the start`); return o;
  },
  async ship(size) { // building one, and moving another
    const st = give(find('shores', 4, s => main(s) && K.movable(s, 0).some(e => K.shipEdges(s, 0, e).length > 1) && !s.x.sea.moved && legal(s, 'settle').length === 0), [2, 1, 2, 1, 1]), o = await open(size, 'shores', 4, st);
    await good(o, 'a turn'); await shot(o, 'turn'); await button(o, 'Ship'); await good(o, 'ship mode'); await shot(o, 'ship');
    const to = K.shipEdges(st, 0).find(e => !K.movable(st, 0).includes(e)); await tapAt(o, 'e', to); let now = await state(o.p); check(now.x.sea.ship[to] === 0, `${size}: a ship built by tapping`);
    if (await o.p.evaluate(() => window.__catan.app.mode) !== 'sea.ship') await button(o, 'Ship');
    const from = K.movable(now, 0).find(e => K.shipEdges(now, 0, e).length), goal = K.shipEdges(now, 0, from)[0];
    await tapAt(o, 'e', from); await good(o, 'where to'); await shot(o, 'ship-move'); await tapAt(o, 'e', goal); now = await state(o.p); check(now.x.sea.ship[goal] === 0 && now.x.sea.ship[from] < 0, `${size}: a ship moved by tapping it and then the place`); return o;
  },
  async zoom(size) { // zoomed in, a finger may be 19 px off
    const st = give(find('fog', 4, s => main(s) && K.shipEdges(s, 0).some(e => middle(s, e) < 1)), [2, 0, 2, 0, 0]), o = await open(size, 'fog', 4, st); 
    await button(o, 'Ship'); for (let i = 0; i < 6; i++) { await o.p.click('#zoomIn'); await o.p.waitForTimeout(120); }
    const seen = await o.p.evaluate(ids => { const L = document.querySelector('#live'), G = window.CatanEngine.geo(window.__catan.app.st), m = L.getScreenCTM(), box = L.ownerSVGElement.getBoundingClientRect(); return ids.filter(e => { const [a, b] = G.E[e].v.map(v => G.V[v]), q = new DOMPoint((a.x + b.x) * 20, (a.y + b.y) * 20).matrixTransform(m); return q.x > box.left + 30 && q.x < box.right - 30 && q.y > box.top + 130 && q.y < Math.min(box.bottom, innerHeight * .6) - 30; }); }, K.shipEdges(st, 0));
    await shot(o, 'zoom'); if (!seen.length) { console.log('  (no edge in the zoomed view, tap size not measured)'); return o; }
    await tapAt(o, 'e', seen[0], 13, 13); check((await state(o.p)).x.sea.ship[seen[0]] === 0, `${size}: zoomed in, 19 px beside the edge still counts`); return o;
  },
  async robber(size) { // a 7: land = robber
    const st = find('shores', 4, s => mine(s) && s.phase === 'robber' && legal(s, 'sea.pirate').length > 0), h = legal(st, 'robber')[0].h, o = await open(size, 'shores', 4, st);
    await good(o, 'robber or pirate'); await shot(o, 'robber'); check(/pirate/.test(await text(o.p)), `${size}: the pirate is offered`); await tapAt(o, 'h', h); if (await o.p.$('[data-rob]')) await o.p.click('[data-rob]'); check((await state(o.p)).robber === h, `${size}: the robber goes to land`); return o;
  },
  async pirate(size) { // water = pirate, two players to rob
    const two = s => { const L = legal(s, 'sea.pirate'); return L.find(m => L.some(q => q.h === m.h && q.from !== m.from)); };
    const st = find('shores', 4, s => mine(s) && s.phase === 'robber' && two(s)), m = two(st), o = await open(size, 'shores', 4, st); await tapAt(o, 'h', m.h); await good(o, 'who to rob'); await shot(o, 'pirate'); check(/Rob who/.test(await text(o.p)), `${size}: the title asks who to rob`);
    await button(o, st.players[m.from].name); const now = await state(o.p); check(now.x.sea.pirate === m.h && now.players[m.from].res.reduce((a, q) => a + q) === st.players[m.from].res.reduce((a, q) => a + q) - 1, `${size}: the pirate moved and robbed the player picked`); return o;
  },
  async gold(size) {
    const st = find('shores', 4, s => s.phase === 'sea.gold' && E.actors(s).includes(0)), o = await open(size, 'shores', 4, st); await good(o, 'gold'); await shot(o, 'gold');
    const was = st.players[0].res.slice(); await button(o, st.bank[4] ? 'Ore' : 'Wood'); check((await state(o.p)).players[0].res.some((k, r) => k > was[r]), `${size}: gold gives the card picked`); return o;
  },
  async waiting(size) { // somebody else picks: what I see
    const st = find('shores', 4, s => s.phase === 'sea.gold' && !E.actors(s).includes(0)), o = await open(size, 'shores', 4, st, 'slow'); check(/pick/.test(await text(o.p)), `${size}: others choosing gold is told: ${(await text(o.p)).split('\n')[0]}`); await shot(o, 'waiting'); return o;
  },
  async fog(size) { // a hidden tile turns over
    const reach = s => legal(s, 'sea.ship').find(m => after(s, m, 'sea.found')); const st = find('fog', 4, s => main(s) && s.turns > 6 && reach(s)), m = reach(st), o = await open(size, 'fog', 4, st);
    await shot(o, 'fog'); await button(o, 'Ship'); await tapAt(o, 'e', m.e); await o.p.waitForTimeout(1400); await good(o, 'a tile found'); await shot(o, 'fog-found'); const now = await state(o.p); check(now.x.sea.ship[m.e] === 0 && now.log.some(q => q.k === 'sea.found' && q.p === 0) && /You found/.test(await o.p.innerText('body')), `${size}: the tile is found and told`); return o;
  },
  async island(size) { // the first town on a new island
    const go = s => legal(s, 'settle').find(m => after(s, m, 'sea.island')); const st = find('shores', 4, s => main(s) && go(s)), m = go(st), o = await open(size, 'shores', 4, st);
    await button(o, 'Town'); await tapAt(o, 'v', m.v); await o.p.waitForTimeout(300); await shot(o, 'island'); check((await state(o.p)).x.sea.got[0].length === 1 + st.x.sea.got[0].length && /new island/.test(await o.p.innerText('body')), `${size}: a new island pays and is told`); return o;
  },
  async roads(size) { // the free roads card: roads or ships
    const st = find('desert', 4, s => mine(s) && s.phase === 'roads' && legal(s, 'sea.ship').length > 0), o = await open(size, 'desert', 4, st), only = legal(st, 'sea.ship'), m = only.find(q => !legal(st, 'road').some(r => r.e === q.e)) || only[0];
    await good(o, 'free roads'); await shot(o, 'roads'); await tapAt(o, 'e', m.e); if (await o.p.$('[data-xdo^="seaShip"]')) await button(o, 'Ship'); check((await state(o.p)).x.sea.ship[m.e] === 0, `${size}: a free ship`); return o;
  },
  async six(size) { const st = find('desert', 6, s => main(s) && s.turns > 45 && s.x.sea.got.some(q => q.length)), o = await open(size, 'desert', 6, st); await good(o, 'six players'); await shot(o, 'six'); return o; },
  // ---- lost tribe
  async token(size) {
    const go = s => legal(s, 'sea.ship').find(m => after(s, m, 'sea.token')); const st = find('tribe', 4, s => main(s) && go(s)), m = go(st), o = await open(size, 'tribe', 4, st);
    await button(o, 'Ship'); await good(o, 'tribe'); await shot(o, 'tribe'); await tapAt(o, 'e', m.e); check((await state(o.p)).x.sea.tribe.vp[0] === st.x.sea.tribe.vp[0] + 1, `${size}: a ship takes the point`); return o;
  },
  async port(size) {
    const st = find('tribe', 4, s => s.phase === 'sea.port' && mine(s)); st.x.sea.tribe.held[0] = ['wheat', 'any']; const o = await open(size, 'tribe', 4, st), e = K.portSpots(st, 0)[0]; await good(o, 'placing a harbour'); await shot(o, 'tribe-port');
    await button(o, '3:1'); await tapAt(o, 'e', e); check((await state(o.p)).ports.some(q => q.e === e && q.type === 'any'), `${size}: the harbour picked goes to the coast tapped`); return o;
  },
  async odds(size) { // no odds number on a corner where the map never allows a town: in the game and before Start
    const read = o => o.p.evaluate(() => { const L = document.querySelector('#live').getScreenCTM().inverse(); return [...document.querySelectorAll('.odds-p')].map(t => { const c = t.querySelector('circle').getBoundingClientRect(), q = new DOMPoint(c.left + c.width / 2, c.top + c.height / 2).matrixTransform(L); return [q.x / 40, q.y / 40]; }); });
    let last; for (const sc of ['tribe', 'cloth', 'pirates']) {
      const st = find(sc, 4, s => main(s) && s.turns < 9), G = E.geo(st), no = G.V.map((_, v) => v).filter(v => E.landCorner(st, v) && !(st.x.sea.fleet && st.x.sea.fleet.land.includes(v)) && ![0, 1, 2, 3].some(p => SC[sc].town(st, p, v, false)));
      for (const how of ['game', 'before Start']) {
        const o = await open(size, sc, 4, how === 'game' ? st : null); await o.p.waitForTimeout(300); const got = await read(o), at = v => got.some(q => Math.hypot(q[0] - G.V[v].x, q[1] - G.V[v].y) < 0.12), wrong = no.filter(at).length;
        check(no.length > 0 && !wrong && got.length > 3, `${size}: ${sc}, ${how}: ${got.length} odds, ${wrong} of them on the ${no.length} corners without a town`); await shot(o, `odds-${sc}-${how === 'game' ? 'game' : 'start'}`); if (last) await last.ctx.close(); last = o;
      }
    }
    return last;
  },
  // ---- cloth trade
  async cloth(size) {
    const go = s => legal(s, 'sea.ship').find(m => after(s, m, 'sea.link')); const st = find('cloth', 4, s => main(s) && s.turns > 20 && go(s)), m = go(st), o = await open(size, 'cloth', 4, st);
    await button(o, 'Ship'); await good(o, 'cloth'); await shot(o, 'cloth'); await tapAt(o, 'e', m.e); check((await state(o.p)).x.sea.cloth.link[0].length > st.x.sea.cloth.link[0].length, `${size}: a village reached`); return o;
  },
  async robcloth(size) {
    const go = s => legal(s, 'sea.pirate').find(m => m.cloth); const st = find('cloth', 4, s => mine(s) && s.phase === 'robber' && go(s)), m = go(st), o = await open(size, 'cloth', 4, st); await tapAt(o, 'h', m.h); await good(o, 'cards or cloth'); await shot(o, 'cloth-rob');
    await press1(o, `[data-xdo="seaRob:${m.h}:${m.from}:1"]`); check((await state(o.p)).x.sea.cloth.have[0] === st.x.sea.cloth.have[0] + 1, `${size}: the pirate takes cloth`); return o;
  },
  // ---- great works
  async works(size) {
    const st = give(find('wonders', 4, s => main(s) && K.claims(s, 0).length > 0), [3, 3, 3, 3, 3]), w = K.claims(st, 0)[0], o = await open(size, 'wonders', 4, st); await good(o, 'great works'); await shot(o, 'works');
    await button(o, 'Great works'); await o.p.waitForTimeout(500); await shot(o, 'works-list'); const low = await o.p.$$eval('#sheet [data-xdo]', L => L.filter(q => q.getBoundingClientRect().height < 40).length); check(!low, `${size}: Claim buttons are big enough`);
    await press1(o, `[data-xdo="seaClaim:${w}"]`); await o.p.waitForTimeout(700); check((await state(o.p)).x.sea.wonder.of[0] === w, `${size}: ${w} claimed`); await good(o, 'a claimed work'); await shot(o, 'works-mine'); await press1(o, '[data-xdo^="seaBuild"]'); check((await state(o.p)).x.sea.wonder.lvl[0] === 1, `${size}: level 1 built`); return o;
  },
  // ---- pirate islands
  async take(size) {
    const st = find('pirates', 4, s => s.phase === 'sea.take' && mine(s) && s.players.slice(1).every(q => q.res.some(k => k))), o = await open(size, 'pirates', 4, st); await good(o, 'taking a card'); await shot(o, 'pirates-take');
    await press1(o, '[data-xdo="seaTake:2"]'); check(E.sum((await state(o.p)).players[2].res) === E.sum(st.players[2].res) - 1, `${size}: a card taken from the player picked`); return o;
  },
  async war(size) {
    const ok = s => legal(s, 'play').some(m => m.card === 'sea.war'); const st = find('pirates', 4, s => mine(s) && ['roll', 'main'].includes(s.phase) && s.x.sea.fleet.line[0].length > 3 && ok(s)), o = await open(size, 'pirates', 4, st); await good(o, 'pirate islands'); await shot(o, 'pirates');
    await button(o, 'Warship'); await o.p.waitForTimeout(200); await shot(o, 'pirates-war'); check((await state(o.p)).x.sea.fleet.war[0] === st.x.sea.fleet.war[0] + 1, `${size}: a warship`); return o;
  },
  async attack(size) {
    const st = find('pirates', 4, s => main(s) && s.x.sea.fleet.lairs[0] > 0 && s.x.sea.fleet.war[0] > 1 && K.lineOf(s, 0).pop() === s.x.sea.fleet.fort[0]), o = await open(size, 'pirates', 4, st); await good(o, 'before the attack'); await shot(o, 'pirates-attack'); check(/End turn attacks your fortress/.test(await text(o.p)), `${size}: the attack is announced`);
    await button(o, 'End'); check((await state(o.p)).log.some(q => q.k === 'sea.attack' && q.p === 0), `${size}: ending the turn attacks`); return o;
  },
  async listed(size) { // without ?x=all, as everybody opens it: Islands can be switched on in Settings, and the game starts with it
    const ctx = await b.newContext(SIZE[size]), errs = [], p = await ctx.newPage(), o = { ctx, p, errs, size }; p.on('pageerror', e => errs.push(e.message)); await p.goto(base.replace(/\/?$/, '/') + '#play'); await p.waitForSelector('#startBtn');
    await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('catan.settings') || '{}'); s.x = { on: { sea: true }, opt: {} }; s.speed = 'test'; localStorage.setItem('catan.settings', JSON.stringify(s)); }); await p.reload(); await p.waitForSelector('#startBtn'); await p.waitForTimeout(500);
    check(/Ships, new islands and gold/.test(await text(p)), `${size}: Seafarers is offered to everybody`); await p.click('#startBtn'); await p.waitForTimeout(300); const st = await state(p); check(!!(st && st.x && st.x.sea), `${size}: and starts`); return o;
  },
  // ---- what lies over what
  async devs(size) { // holding all kinds of development cards (one just bought), the whole action box stays above the hand
    const hold = (st, k) => { const P = st.players[0]; P.dev = k.slice(); P.fresh = [k[0]]; return give(st, [3, 3, 3, 3, 3]); }, base5 = ['K', 'R', 'P', 'M', 'V'];
    const sail = s => main(s) && K.movable(s, 0).some(e => K.shipEdges(s, 0, e).length) && !s.x.sea.moved;
    const list = [['shores', hold(find('shores', 4, sail), base5), 'Ship'], ['cloth', hold(find('cloth', 4, sail), base5), 'Ship'], ['tribe', hold(find('tribe', 4, sail), base5), 'Ship'], ['wonders', hold(find('wonders', 4, s => main(s) && s.x.sea.wonder.of[0]), base5)],
      ['pirates', hold(find('pirates', 4, s => main(s) && s.x.sea.fleet.lairs[0] > 0 && s.x.sea.fleet.war[0] > 1 && K.lineOf(s, 0).pop() === s.x.sea.fleet.fort[0]), ['sea.war', 'R', 'P', 'M', 'V'])],
      ['shores', hold(find('shores', 4, s => mine(s) && s.phase === 'robber' && legal(s, 'sea.pirate').length > 0), base5), '', 'robber'], ['shores', hold(find('shores', 4, s => s.phase === 'sea.gold' && E.actors(s).includes(0)), base5), '', 'gold']];
    list.push(['desert', hold(find('desert', 6, s => sail(s) && s.turns > 40), base5), 'Ship']);
    let last; for (const [sc, st, tapOn, what] of list) {
      if (last) await last.ctx.close(); const o = last = await open(size, sc, st.n, st); if (tapOn) await button(o, tapOn); await o.p.waitForTimeout(150); const f = await fits(o.p), n = await o.p.$$eval('#mine [data-dev]', L => L.length);
      check(n === 5 && f.box <= f.top && !f.side, `${size}: ${sc} ${what || tapOn || 'turn'} with ${n} development cards: action box ends at ${f.box}, the hand starts at ${f.top}`); await shot(o, `devs-${sc}${what ? '-' + what : ''}`);
    }
    return last;
  },
  async tags(size) { // a player's tag never lies on somebody's Longest road / Largest army
    let last; for (const sc of ['tribe', 'wonders']) { const pos = find(sc, 4, s => main(s) && s.turns > 20); for (const p of [1, 2, 3]) for (const both of [false, true]) {
      if (last) await last.ctx.close(); const st = structuredClone(pos), Q = st.x.sea;
      for (let i = 0; i < 4; i++) if (Q.tribe) Q.tribe.vp[i] = 2; else { Q.got[i] = [90]; Q.wonder.of[i] = Object.keys(K.WONDERS)[i]; }
      st.longest = { p, len: 9 }; st.army = { p: both ? p : -1, size: both ? 3 : 0 }; const o = last = await open(size, sc, 4, st);
      const r = await o.p.evaluate(() => { const box = q => q.getBoundingClientRect(), T = [...document.querySelectorAll('.seats .sea-seat')], A = [...document.querySelectorAll('.seats .aw')].filter(q => box(q).width), on = []; T.forEach((t, i) => A.forEach(a => { const x = box(t), y = box(a); if (x.left < y.right && y.left < x.right && x.top < y.bottom && y.top < x.bottom) on.push(i); })); return { tags: T.length, awards: A.length, on: on.length }; });
      check(r.tags === 3 && r.awards === (both ? 2 : 1) && !r.on, `${size}: ${sc}, player ${p} holds ${both ? 'both awards' : 'the longest road'}: ${JSON.stringify(r)}`); if (p === 3) await shot(o, `tags-${sc}-${both ? 2 : 1}`);
    } }
    return last;
  },
  async fleetgold(size) { const st = find('pirates', 3, s => s.phase === 'sea.gold' && E.actors(s).includes(0)), o = await open(size, 'pirates', 3, st); await good(o, 'a card for beating the pirates'); await shot(o, 'pirates-won'); await button(o, 'Wheat'); check((await state(o.p)).players[0].res[3] === st.players[0].res[3] + 1, `${size}: the card picked`); return o; },
};

// ---------------------------------------------------------------- whole games: taps something the page offers
const step = p => p.evaluate(() => {
  const X = window.__catan, c = X.current(); if (!c) return 'wait'; if (c.g.phase === 'over') return 'over'; if (!c.toAct.includes(c.seat)) return 'wait';
  const all = s => [...document.querySelectorAll(s)].filter(e => !e.disabled), any = a => a[Math.floor(Math.random() * a.length)], click = (e, name) => { e.click(); return name; };
  const tap = (e, name) => { const r = e.getBoundingClientRect(), o = { bubbles: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, view: window }; (document.elementFromPoint(o.clientX, o.clientY) || e).dispatchEvent(new MouseEvent('click', o)); return name; };
  if (document.querySelector('#sheet') && !document.querySelector('#sheet').hidden) {
    const claim = all('#sheet [data-xdo]'); if (claim.length) { const e = any(claim); return click(e, e.dataset.xdo.split(':')[0]); }
    const done = all('#sheet #xPicked')[0]; if (done) return click(done, 'picked'); const plus = all('#sheet [data-st="pk"][data-d="1"]'); if (plus.length) return click(any(plus), 'pick+');
    const pk = all('#sheet [data-pick]'); if (pk.length) return click(any(pk), 'cardpick'); const x = all('#sheet [data-close]')[0]; if (x) return click(x, 'close');
  }
  const list = all('#panel [data-xdo^="seaWorks"]'), xdo = all('#panel [data-xdo]').filter(e => !list.includes(e)); if (list.length && Math.random() < 0.1) return click(list[0], 'seaWorks'); if (xdo.length && Math.random() < 0.6) { const e = any(xdo); return click(e, e.dataset.xdo.split(':')[0]); }
  const board = all('#live [data-x], #live [data-v], #live [data-e], #live .hl-hex'); if (board.length) { const e = any(board); return tap(e, 'tap:' + (e.dataset.x !== undefined ? 'x' : e.dataset.v ? 'v' : e.dataset.e ? 'e' : 'h')); }
  const g = c.g; if (g.phase === 'discard') { const d = all('#discardBtn')[0]; return d ? click(d, 'discard') : click(any(all('#mine [data-pick]')), 'give'); }
  for (const s of ['[data-rob]', '#rollBtn', '[data-ans="0"]', '[data-deal]']) { const a = all(s); if (a.length) return click(any(a), s); }
  if (xdo.length) return click(any(xdo), 'xdo');
  const dev = all('#mine [data-dev]'); if (dev.length && Math.random() < 0.5) { const e = any(dev); return click(e, 'dev:' + e.dataset.dev); }
  if (g.phase === 'main' || g.phase === 'build') {
    if (X.app.mode) return click(document.querySelector('#cancelMode') || document.querySelector('[data-build].on,[data-xb].on'), 'cancel');
    const B = all('.builds button').filter(e => e.id !== 'endBtn' && e.id !== 'tradeBtn'); if (B.length && Math.random() < 0.8) { const e = any(B); return click(e, e.querySelector('span').textContent); }
    return click(document.querySelector('#endBtn'), 'end');
  }
  const pb = all('#panel [data-xb], #stopRoads, #cancelDeal'); if (pb.length) return click(any(pb), 'panel'); return 'stuck:' + g.phase;
});
async function play(p, stop, seen, n = 9000) {
  let still = 0, last = '';
  for (let i = 0; i < n; i++) {
    const k = await step(p); seen[k] = (seen[k] || 0) + 1; if (k === 'over') return 'over';
    if (k !== 'pick+' && await p.evaluate(stop) && await p.evaluate(() => document.querySelector('#sheet').hidden)) return 'stopped';
    if (k === 'wait') await p.waitForTimeout(4);
    const now = await p.evaluate(() => { const c = window.__catan.current(); if (!c) return ''; const s = c.g; return s.logN + s.phase + s.turn + window.__catan.app.mode + JSON.stringify(s.players.map(q => q.res)); });
    still = now === last ? still + 1 : 0; last = now; if (still > 1500 || k.startsWith('stuck')) return 'stuck at ' + k + ' ' + now;
  }
  return 'too long';
}

for (const size of sizes === 'all' ? ['phone', 'laptop'] : [sizes]) {
  if (only === 'all' || only.split(',').includes('settings')) {
    const o = await open(size, 'shores', 4, null), { p } = o; await shot(o, 'new'); check(/Ships, new islands and gold/.test(await text(p)), `${size}: the new game says what it is`); // its name is on the menu before (tests/ui.names.mjs)
    await p.waitForSelector('[data-xopt="sea:scenario"]'); await shot(o, 'settings'); const sel = '[data-xopt="sea:scenario"]', names = await p.$$eval(sel + ' option', L => L.map(q => q.textContent));
    check(names.length === Object.keys(SC).length, `${size}: ${names.length} of ${Object.keys(SC).length} maps to pick: ${names.join(', ')}`);
    for (let i = 0; i < names.length; i++) { await p.selectOption(sel, String(i)); await p.waitForTimeout(60); const row = await p.evaluate(s => document.querySelector(s).closest('.sw-row, .row, label, div').parentElement.innerText, sel); check(!(await fits(p)).side && /To \d+ points/.test(row), `${size}: ${names[i]} has its line`); const small = !K.seatsFor(Object.keys(SC).find(id => SC[id].name === names[i])).includes(5); if (small) check(/3 or 4 players/.test(row), `${size}: ${names[i]} says it is for 3 or 4`); }
    await p.selectOption(sel, '0'); await p.click('[data-why="x:sea"]'); await p.waitForTimeout(500); await shot(o, 'rules'); check(/Pirate/.test(await p.innerText('#sheet')) && !(await fits(p)).side, `${size}: How to play opens`);
    check(!o.errs.length, `${size}: settings, no errors ${o.errs}`); await o.ctx.close();
    const six = await open(size, 'shores', 6, null); await six.p.waitForSelector('[data-xopt="sea:scenario"]'); const off = await six.p.$$eval(sel + ' option', L => L.filter(q => q.disabled).map(q => q.textContent)); check(off.length === Object.keys(SC).filter(id => !K.seatsFor(id).includes(6)).length && off.every(q => /3-4 players/.test(q)), `${size}: with 6 players these can't be picked: ${off.join(', ')}`); await six.ctx.close();
  }
  for (const id of only === 'all' ? Object.keys(CASES) : only.split(',').filter(k => CASES[k])) {
    const o = await CASES[id](size); check(!o.errs.length, `${size}: case ${id}, no errors ${o.errs.slice(0, 3)}`); await o.ctx.close();
  }
  for (const sc of maps === 'all' ? Object.keys(SC) : maps.split(',').filter(k => SC[k])) {
    const n = size === 'phone' ? 4 : 3, o = await open(size, sc, n, null), { p } = o, seen = {}; await p.click('#startBtn'); await p.waitForTimeout(200);
    const on = await p.evaluate(() => { const s = window.__catan.app.st; return s && s.x && s.rules.x.sea.scenario; }); if (!check(on === sc, `${size}: ${sc} starts`)) { await o.ctx.close(); continue; }
    let r = await play(p, () => { const s = window.__catan.app.st; return s.turns >= 24 && s.phase === 'main'; }, seen); check(r === 'stopped' || r === 'over', `${size}: ${sc} first part: ${r}`); await good(o, sc); await p.waitForTimeout(300); await shot(o, 'map-' + sc);
    const was = (await state(p)).logN; await p.reload(); await p.waitForFunction(() => window.__catan && window.__catan.app.st, null, { timeout: 8000 }).catch(() => {}); const st = await state(p); check(!!st && st.logN >= was && st.rules.x.sea.scenario === sc, `${size}: ${sc} goes on after a reload`);
    r = await play(p, () => false, seen); check(r === 'over', `${size}: ${sc} played to the end: ${r}`); check(!(await fits(p)).side, `${size}: ${sc}, no sideways scroll at the end`);
    const kinds = {}; (await state(p)).log.forEach(e => { if (/^sea\./.test(e.k)) kinds[e.k + (e.p === 0 ? '*' : '')] = 1; }); check(!o.errs.length, `${size}: ${sc}, no errors ${o.errs.slice(0, 3)}`); console.log('  ' + Object.keys(kinds).join(' ') + '\n  tapped ' + JSON.stringify(seen)); await o.ctx.close();
  }
}
await b.close();
console.log(bad ? `${bad} FAILED` : 'all passed'); process.exit(bad ? 1 : 0);
