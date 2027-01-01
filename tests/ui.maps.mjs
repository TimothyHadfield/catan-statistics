// The new-game screens of Seafarers (Tim 2026-12-31), headless WebKit.
//   node tests/ui.maps.mjs <baseUrl> [outDir] [393|small|1440|all] [cases: shuffle,mixed,menu,onoff | all]     (serve the folder first)
// shuffle: the button names what it changes: every map, 3 to 6 players, tapped until the drawn board really changed (or never does)
import { createRequire } from 'node:module';
import path from 'node:path';
import os from 'node:os';
const require = createRequire(import.meta.url);
const pw = require(path.join(os.homedir(), '.claude/tools/node_modules/playwright'));
const [base, out = '', sizes = 'all', only = 'all'] = process.argv.slice(2);
let bad = 0; const check = (ok, msg) => { console.log((ok ? 'PASS ' : 'FAIL ') + msg); if (!ok) bad++; return ok; };
const SIZE = { 393: { ...pw.devices['iPhone 15'], viewport: { width: 393, height: 659 } }, small: { ...pw.devices['iPhone 15'], viewport: { width: 320, height: 568 } }, 1440: { viewport: { width: 1440, height: 900 } } };
const b = await pw.webkit.launch({ headless: true });
async function open(size, settings, hash, more = {}) {
  const ctx = await b.newContext(SIZE[size]), errs = [];
  await ctx.addInitScript(([s, m]) => { if (sessionStorage.s) return; sessionStorage.s = 1; localStorage.setItem('catan.settings', JSON.stringify(Object.assign({ speed: 'test' }, s), (k, v) => (v === null ? undefined : v))); Object.entries(m).forEach(([k, v]) => localStorage.setItem(k, JSON.stringify(v))); }, [settings, more]);
  if (process.env.WIDE) await ctx.addInitScript(() => addEventListener('DOMContentLoaded', () => document.head.insertAdjacentHTML('beforeend', '<style>body, button, select, input { font-family: "Open Sans", Verdana, sans-serif !important; }</style>'))); // the iPhone's letters are wider than Windows'
  const p = await ctx.newPage(); p.setDefaultTimeout(20000); p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto(base.replace(/\/?$/, '/') + hash); await p.waitForTimeout(500); return { ctx, p, errs, size };
}
const shot = (o, name) => (out ? o.p.screenshot({ path: path.join(out, `maps-${name}-${o.size}.png`) }) : null);
const wide = p => p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
const sea = (scenario, more) => ({ x: { on: { sea: true }, opt: { sea: Object.assign({ scenario }, more) } } });
const MAPS = ['shores', 'four', 'fog', 'desert', 'world', 'tribe', 'cloth', 'wonders', 'pirates'], SMALL = ['tribe', 'cloth', 'wonders', 'pirates'];

const CASES = {
  async shuffle(size) {
    const o = await open(size, { n: 4, ...sea('shores') }, '#play'), { p } = o; await p.waitForSelector('[data-xopt="sea:scenario"]');
    for (const id of MAPS) for (const n of SMALL.includes(id) ? [3, 4] : [3, 4, 5, 6]) for (const mixed of [false, true]) {
      const r = await p.evaluate(([id, n, mixed]) => { // what the board on the page shows, before and after 8 taps
        const $ = s => document.querySelector(s), name = window.CatanEngine.X.mods.sea.tools.SC[id].name, seat = k => { const q = $(`#nPl [data-n="${k}"]`); if (q) q.click(); };
        seat(4); const sel = $('[data-xopt="sea:scenario"]'); sel.selectedIndex = [...sel.options].findIndex(q => q.textContent.startsWith(name)); sel.dispatchEvent(new Event('change', { bubbles: true })); seat(n);
        const mx = $('[data-xopt="sea:mixed"]'); if (mx && mx.checked !== mixed) mx.click();
        const see = () => { const q = s => [...document.querySelectorAll(s)], html = L => L.map(e => e.outerHTML).join();
          return { islands: q('#static .hex').map(e => (e.querySelector('polygon[fill="none"]') ? 0 : 1)).join(''), tiles: q('#static .hex').map(e => { const k = e.querySelector('polygon'); return k ? k.getAttribute('fill') : ''; }).join(), numbers: q('#static .tok').map(e => e.dataset.num + ':' + e.querySelector('text').textContent).join(),
            ports: html(q('#static .port')) + html(q('#live circle[fill="#f6ecd2"], #live svg')) }; }; // the harbours at sea of Lost tribe are drawn by js/x/sea-ui.js
        const a = see(), diff = new Set(), btn = () => document.querySelector('#boardSeg button'), says = btn().textContent.replace('↻', '').trim(), off = btn().disabled;
        for (let i = 0; i < 8 && !btn().disabled; i++) { btn().click(); const c = see(); Object.keys(c).forEach(k => { if (c[k] !== a[k]) diff.add(k); }); }
        return { says, off, diff: ['islands', 'tiles', 'numbers', 'ports'].filter(k => diff.has(k)), n: document.querySelector('#nPl [aria-pressed="true"]').dataset.n, wide: document.documentElement.scrollWidth > innerWidth + 1 };
      }, [id, n, mixed]);
      const want = r.diff.length ? 'Shuffle ' + r.diff.join(', ') : 'This map can\'t be shuffled';
      check(r.says === want && +r.n === n && r.off === !r.diff.length && !r.wide, `${size}: ${id}, ${n} players${mixed ? ', mixed' : ''}: "${r.says}"${r.says === want ? '' : ` but it changes: ${r.diff.join(', ') || 'nothing'}`}`);
    }
    await shot(o, 'shuffle'); return o;
  },
  // Mixed board: beside the shuffle button, on for who never chose, gone where it means nothing; who chose keeps the choice
  async mixed(size) {
    const sel = '[data-xopt="sea:mixed"]', look = p => p.evaluate(s => { const m = document.querySelector(s), b = document.querySelector('#boardSeg').getBoundingClientRect(), r = m && m.closest('label').getBoundingClientRect(); return { on: m && m.checked, beside: !!r && r.left >= b.right && r.top < b.bottom && r.bottom > b.top && r.right <= innerWidth, says: document.querySelector('#boardSeg').textContent.trim(), box: [b.left, b.top - document.querySelector('#startBtn').getBoundingClientRect().top, b.height].map(Math.round).join() }; }, sel);
    const seen = (o, name) => o.p.evaluate(() => document.querySelector('#boardSeg').scrollIntoView({ block: 'center' })).then(() => shot(o, name));
    const start = async p => { await p.click('#startBtn'); await p.waitForTimeout(300); return p.evaluate(() => window.__catan.app.st.rules.x.sea); };
    for (const ck of [false, true]) { // never chose (only a map)
      const s = sea('shores'); if (ck) s.x.on.ck = true; const o = await open(size, { n: 4, ...s }, '#play'), { p } = o; await p.waitForSelector(sel, { state: 'attached' }); await p.waitForTimeout(200);
      const a = await look(p); check(a.on === true && a.beside && /^Shuffle tiles, numbers, ports/.test(a.says) && !(await wide(p)), `${size}: ${ck ? 'with Cities & Knights: ' : ''}never chose: on, beside the button ${JSON.stringify(a)}`); await seen(o, 'mixed-on' +(ck ? '-ck' : ''));
      await p.click(`label:has(${sel})`); await p.waitForTimeout(200); const z = await look(p); check(z.on === false && z.box === a.box && /can't be shuffled/.test(z.says), `${size}: one tap: off, nothing moves ${JSON.stringify(z)}`); await seen(o, 'mixed-off' +(ck ? '-ck' : ''));
      await p.reload(); await p.waitForSelector(sel, { state: 'attached' }); await p.waitForTimeout(200); check((await look(p)).on === false, `${size}: and stays off after a reload`);
      const r = await start(p); check(r.mixed === false && r.scenario === 'shores', `${size}: the game starts as printed ${JSON.stringify(r)}`); check(!o.errs.length, `${size}: no page errors ${o.errs.slice(0, 3)}`); await o.ctx.close();
    }
    for (const was of [false, true]) { const o = await open(size, { n: 4, ...sea('desert', { mixed: was }) }, '#play'); await o.p.waitForSelector(sel, { state: 'attached' }); await o.p.waitForTimeout(200); check((await look(o.p)).on === was && (await start(o.p)).mixed === was, `${size}: chose ${was ? 'on' : 'off'} before: kept`); await o.ctx.close(); }
    let o; for (const id of ['world', 'pirates']) { if (o) await o.ctx.close(); o = await open(size, { n: 4, ...sea(id) }, '#play'); await o.p.waitForSelector('[data-xopt="sea:scenario"]'); await o.p.waitForTimeout(200); check(!(await o.p.$(sel)) && (await start(o.p)).mixed === false, `${size}: ${id}: no switch, and the game isn't mixed`); }
    return o;
  },
  // the map menu: Seafarers on the first screen -> a picture card per map -> that game's menu. Each card is compared with the game that map really starts
  async menu(size) {
    const rects = p => p.evaluate(() => { const v = document.querySelector('#pageView'), L = [...document.querySelectorAll('.mp')], bad = [];
      if (v.scrollHeight > v.clientHeight + 1 || document.documentElement.scrollWidth > innerWidth + 1) bad.push('scrolls');
      L.forEach(e => { const r = e.getBoundingClientRect(), t = e.querySelector('b').textContent, s = e.querySelector('svg').getBoundingClientRect(); const g = e.parentElement, scrolls = innerWidth < 380 && g.scrollHeight > g.clientHeight; if (r.left < 0 || r.right > innerWidth || (r.bottom > innerHeight && !scrolls) || g.getBoundingClientRect().bottom > innerHeight) bad.push(t + ' off screen'); if (s.height < 40 || s.width < 60) bad.push(`${t}: picture ${Math.round(s.width)}x${Math.round(s.height)}`);
        e.querySelectorAll('b, small, small span').forEach(q => { const z = q.getBoundingClientRect(); if (z.right > r.right + 0.5 || z.bottom > r.bottom + 0.5 || z.top < s.top || q.scrollWidth > q.clientWidth + 1 && q.clientWidth) bad.push(`"${q.textContent}" cut off`); }); }); return bad; });
    const cards = p => p.$$eval('.mp', L => L.map(e => ({ name: e.querySelector('b').textContent, text: e.querySelector('.mp-tx').innerText.replace(/\s+/g, ' '), hexes: e.querySelectorAll('.hex').length, now: e.getAttribute('aria-pressed') === 'true' })));
    const hash = p => p.evaluate(() => location.hash);
    for (const ck of [false, true]) {
      const key = ck ? 'sea+ck' : 'sea', tag = `${size}${ck ? ' with C&K' : ''}`, o = await open(size, { n: 4 }, '#home'), { p } = o; await p.waitForSelector(`[data-xgame="${key}"]`); await p.click(`[data-xgame="${key}"]`); await p.waitForSelector('.mp', { timeout: 8000 }); await p.waitForTimeout(300);
      const L = await cards(p), want = await p.evaluate(on => { const E = window.CatanEngine, S = E.X.mods.sea.tools, all = E.X.uis.sea.options.find(q => q.id === 'scenario').values(4, {}, on ? ['sea', 'ck'] : ['sea']).map(c => c[0]); return all.map(id => ({ id, name: S.SC[id].name, n: S.SC[id].players })); }, ck);
      check(L.length === want.length && L.length === (ck ? 5 : 9) && L.every((c, i) => c.name === want[i].name) && L.filter(c => c.now).length === 1, `${tag}: a card per map: ${L.map(c => c.name).join(', ')}`);
      const bad = await rects(p); check(!bad.length, `${tag}: all of it on screen ${bad.join('; ')}`); await shot(o, 'menu' + (ck ? '-ck' : ''));
      for (const c of L) { // what the card says against the game itself
        await p.evaluate(() => window.__catan.goTab('maps')); await p.waitForSelector('.mp'); await p.click(`.mp:has(b:text-is("${c.name.replace(/"/g, '')}"))`); await p.waitForTimeout(150);
        const m = await p.evaluate(() => [location.hash, document.querySelector('.mn-t').innerText]); await p.click('[data-menu="setup"]'); await p.waitForSelector('#startBtn'); await p.waitForSelector('[data-xopt="sea:scenario"]');
        const seats = await p.$$eval('#nPl [data-n]:not([disabled])', q => q.map(e => +e.dataset.n)), hexes = await p.evaluate(() => { const q = document.querySelector('[data-xopt="sea:mixed"]'); if (q && q.checked) q.click(); return document.querySelectorAll('#static .hex').length; });
        await p.click('#startBtn'); await p.waitForFunction(() => window.__catan.app.st); const g = await p.evaluate(() => { const st = window.__catan.app.st, r = { goal: st.rules.vp, id: st.rules.x.sea.scenario, each: window.CatanEngine.X.mods.sea.tools.SC[st.rules.x.sea.scenario].each }; return r; });
        const w = want.find(q => q.name === c.name), said = `${seats[0]}-${seats[seats.length - 1]} players ${g.goal} points`, plus = (c.text.match(/\+(\d)/) || [])[1];
        check(m[0] === '#menu' && m[1].includes(c.name) && g.id === w.id && c.text.includes(said) && (plus == null || +plus === g.each) && c.hexes === hexes, `${tag}: "${c.text}" is what it starts: ${said}, ${hexes} hexes${plus ? `, +${g.each}` : ''}`);
        await p.evaluate(() => { localStorage.removeItem('catan.game'); window.__catan.app.st = null; window.__catan.app.setup = true; }); // the next card starts from nothing
      }
      check(!o.errs.length, `${tag}: no page errors ${o.errs.slice(0, 3)}`); await o.ctx.close();
    }
    // back: one step at a time, by the button and on a page opened by its link; the picked map is remembered and its players fit
    let o = await open(size, { n: 5, ...sea('fog') }, '#home'), { p } = o; await p.click('[data-xgame="sea"]'); await p.waitForSelector('.mp'); check((await cards(p)).find(c => c.now).name === await p.evaluate(() => window.CatanEngine.X.mods.sea.tools.SC.fog.name), `${size}: the last map is marked`);
    await p.click('.mp >> nth=6'); await p.waitForTimeout(200); check(await hash(p) === '#menu' && await p.evaluate(() => JSON.parse(localStorage.getItem('catan.settings')).n) === 4, `${size}: five players and a map for 3-4: four`); await shot(o, 'after');
    await p.click('[data-menu="setup"]'); await p.waitForSelector('#startBtn'); const trail = []; for (let i = 0; i < 3; i++) { await p.click('#backBtn'); await p.waitForTimeout(250); trail.push(await hash(p)); } check(trail.join() === '#menu,#maps,#home', `${size}: back: ${trail.join()}`); await o.ctx.close();
    o = await open(size, { n: 4, ...sea('fog') }, '#menu'); p = o.p; const t2 = []; for (let i = 0; i < 2; i++) { await p.click('#backBtn'); await p.waitForTimeout(300); t2.push(await hash(p)); } check(t2.join() === '#maps,#home', `${size}: back on a page opened by its link: ${t2.join()}`);
    await p.click('[data-xgame=""]'); await p.waitForTimeout(250); check(await hash(p) === '#menu', `${size}: a game without maps goes straight to its menu`); await o.ctx.close();
    // a game under way: Continue on the map menu; picking a map offers a new game and keeps the old one
    o = await open(size, { n: 4, ...sea('fog') }, '#play'); p = o.p; await p.waitForSelector('[data-xopt="sea:scenario"]'); await p.click('#startBtn'); await p.waitForFunction(() => window.__catan.app.st); const gid = await p.evaluate(() => window.__catan.app.st.gid);
    await p.evaluate(() => window.__catan.goTab('home')); await p.waitForTimeout(200); await p.click('[data-xgame="sea"]'); await p.waitForSelector('.mp'); check(await p.locator('.maps .ed-cont').count() === 1 && !(await rects(p)).length, `${size}: Continue under the maps, still no scrolling ${await rects(p)}`); await shot(o, 'menu-continue');
    await p.click('.mp >> nth=0'); await p.waitForTimeout(250); const mt = await p.innerText('.mn-main'); check(/^Play/.test(mt) && /Continue/.test(mt), `${size}: a map picked: Play it, or go on with the old one: ${mt.replace(/\s+/g, ' ')}`); await shot(o, 'picked');
    await p.click('.mn-more'); await p.waitForTimeout(300); check(await p.evaluate(() => window.__catan.app.st.gid) === gid, `${size}: and that goes on with it`);
    // how long the pictures take: first time and after
    const ms = await p.evaluate(async () => { const go = window.__catan.goTab, t = []; go('home'); for (let i = 0; i < 2; i++) { const a = performance.now(); go('maps'); document.querySelector('.maps').getBoundingClientRect(); t.push(Math.round(performance.now() - a)); await new Promise(r => requestAnimationFrame(() => setTimeout(r, 0))); go('home'); } return t; }); console.log(`INFO ${size}: opening the map menu again: ${ms.join(' and ')} ms`);
    await p.reload(); await p.waitForTimeout(500); await p.evaluate(() => window.__catan.goTab('home')); const first = await p.evaluate(async () => { const a = performance.now(); window.__catan.goTab('maps'); while (!document.querySelector('.mp')) await new Promise(r => setTimeout(r, 5)); document.querySelector('.maps').getBoundingClientRect(); const b = performance.now(); await new Promise(r => requestAnimationFrame(() => setTimeout(r, 0))); return [b - a, performance.now() - a].map(Math.round); }); check(first[1] < 2000 && ms[1] < first[1], `${size}: first time ${first[0]} ms drawn, ${first[1]} ms on screen`);
    // an address of it with another game picked, and with the files missing
    await o.ctx.close(); o = await open(size, { n: 4 }, '#maps'); await o.p.waitForTimeout(200); check(await hash(o.p) === '#menu', `${size}: #maps with the base game: its menu`); return o;
  },
  // one kind of on/off button: every on/off control of the new-game box and Settings is lit or crossed off (the shared kits' Challenge and sound too); a choice of two shows which one is on
  async onoff(size) {
    const all = (p, box) => p.evaluate(b => { const root = document.querySelector(b); const L = [...root.querySelectorAll('input[type="checkbox"], [data-assist]')];
      return L.map(e => { const chip = e.matches('button') ? e : e.nextElementSibling, on = e.matches('button') ? e.getAttribute('aria-pressed') === 'true' : e.checked, c = getComputedStyle(chip), r = chip.getBoundingClientRect(); return { label: chip.textContent.trim(), on, crossed: c.textDecorationLine.includes('line-through'), look: c.backgroundColor + c.borderTopColor + c.borderRadius, h: r.height, out: r.right > innerWidth + 1 || chip.scrollWidth > chip.clientWidth + 2 }; }); }, box);
    const judge = (L, tag) => { const bad = L.filter(t => !t.label || t.crossed === t.on || t.h < 30 || t.out).map(t => JSON.stringify(t)), lit = new Set(L.filter(t => t.on).map(t => t.look)), dark = new Set(L.filter(t => !t.on).map(t => t.look)); check(L.length && !bad.length && lit.size <= 1 && dark.size <= 1 && ![...lit].some(q => dark.has(q)), `${size}: ${tag}: ${L.map(t => (t.on ? t.label : `(${t.label})`)).join(', ')} ${bad.slice(0, 3)} ${lit.size}/${dark.size}`); };
    let o; const saved = { n: 4, spotOdds: true, weighted: false, advisor: false, count: true, assists: { table: false }, friendly: true };
    for (const [tag, x] of [['base', null], ['sea', sea('shores').x], ['sea-ck', { on: { sea: true, ck: true } }], ['tb', { on: { tb: true }, opt: { tb: { events: true } } }], ['ep', { on: { ep: true } }]]) {
      if (o) await o.ctx.close(); o = await open(size, x ? { ...saved, x } : saved, '#play'); const { p } = o; await p.waitForSelector('#startBtn'); await p.waitForTimeout(700);
      const ng = await all(p, '#panel'); judge(ng, `new game, ${tag}`); check(ng.some(t => t.label === 'Challenge game' && !t.on) && !(await p.$('#panel .switch, #panel .pf-chal > i')), `${size}: ${tag}: Challenge game is a button, no slider left in the box`); check(!(await wide(p)), `${size}: ${tag}: nothing wider than the screen`); await shot(o, 'onoff-' + tag);
      await p.evaluate(() => window.__catan.goTab('settings')); await p.waitForTimeout(300); judge(await all(p, '#settingsView'), `settings, ${tag}`); check(!(await p.$('#settingsView .switch')), `${size}: ${tag}: no slider left in Settings`);
      for (const [was, want] of [[null, 'Normal'], ['fast', 'Fast']]) { // null = nothing saved, and Fast saved (this file's own 'test' speed is neither)
        const q = await open(size, { ...saved, ...(x ? { x } : {}), speed: was }, '#settings'); await q.p.waitForSelector('#fxSet .seg'); await q.p.waitForTimeout(400);
        const G = await q.p.evaluate(() => [...document.querySelectorAll('#settingsView .seg')].map(s => [...s.querySelectorAll('button')].map(b => { const c = getComputedStyle(b); return { t: b.textContent, on: b.getAttribute('aria-pressed') === 'true', look: [c.color, c.backgroundColor, c.boxShadow] }; })));
        check(G.length === 4 && G.every(s => { const on = s.filter(b => b.on), off = s.find(b => !b.on); return on.length === 1 && on[0].look.every((v, i) => v !== off.look[i]) && on[0].look[2] !== 'none'; }) && G.find(s => s.some(b => b.t === 'Fast')).find(b => b.on).t === want, `${size}: ${tag}: Computer speed ${was || 'never saved'}: ${JSON.stringify(G.map(s => s.filter(b => b.on)))}`);
        if (!was) { await shot(q, 'speed-' + tag); await q.p.evaluate(() => document.querySelector('#fxSet').scrollIntoView({ block: 'center' })); await shot(q, 'sound-' + tag); } await q.ctx.close();
      }
      check(!(await wide(p)), `${size}: ${tag}: settings no wider than the screen`); await shot(o, 'settings-' + tag);
    }
    await o.ctx.close(); o = await open(size, saved, '#settings'); const { p } = o; await p.waitForSelector('#oddsSw', { state: 'attached' });
    const keep = () => p.evaluate(() => { const s = JSON.parse(localStorage.getItem('catan.settings')); return [s.spotOdds, s.weighted, s.count, s.friendly, s.assists.table].join(); }), was = await keep();
    const place = () => p.evaluate(() => JSON.stringify([...document.querySelectorAll('.settings .set-row')].slice(0, 6).map(e => { const r = e.getBoundingClientRect(); return [r.top - document.querySelector('.settings').getBoundingClientRect().top, r.height].map(Math.round); }))), at = await place();
    for (const s of ['#oddsSw', '[data-sw="weighted"]', '[data-sw="friendly"]']) await p.click(`label:has(${s})`); check(was === 'true,false,true,true,false' && await keep() === 'false,true,true,false,false', `${size}: saved settings read, a tap flips each: ${was} -> ${await keep()}`); check(await place() === at, `${size}: nothing moves on a tap`);
    // sound and Challenge still do what they did: the kits hear the tap and keep it
    const fx = () => p.evaluate(() => { const s = k => document.querySelector(`[data-fx="${k}"]`).checked; return [s('sound'), s('alerts'), !!document.querySelector('[data-row="alerts"].dim')].join(); }), f0 = await fx(); await p.click('label:has([data-fx="alerts"])'); const f1 = await fx(); await p.click('label:has([data-fx="sound"])'); const f2 = await fx(); await p.reload(); await p.waitForSelector('[data-fx="sound"]', { state: 'attached' }); await p.waitForTimeout(300); const f3 = await fx();
    check(f0 !== f1 && f1.split(',')[0] !== f2.split(',')[0] && f2.split(',')[2] !== f1.split(',')[2] && f3 === f2, `${size}: sound buttons work and are kept: ${[f0, f1, f2, f3].join(' -> ')}`);
    await p.evaluate(() => window.__catan.goTab('play')); await p.waitForSelector('.pf-chal'); const ch = () => p.evaluate(() => { const c = document.querySelector('.pf-chal').getBoundingClientRect(); return [document.querySelector('[data-pf-chal]').checked === window.Profile.challengeOn() && window.Profile.challengeOn(), Math.round(c.height), document.querySelector('#nPl').getBoundingClientRect().top - c.top].join(); }), c0 = await ch(); await p.click('.pf-chal .tog'); const c1 = await ch(); await p.click('.pf-chal small'); const c2 = await ch(); check(c0.startsWith('false') && c1 === c0.replace('false', 'true') && c2 === c0, `${size}: Challenge on and off by a tap, nothing moves: ${[c0, c1, c2].join(' -> ')}`);
    await p.waitForSelector('label:has([data-lever="spotOdds"])'); await p.click('label:has([data-lever="spotOdds"])'); check((await keep()).startsWith('true,true'), `${size}: and the ones in the new-game box`); return o;
  },
};
for (const size of sizes === 'all' ? Object.keys(SIZE) : [sizes]) for (const id of only === 'all' ? Object.keys(CASES) : only.split(',')) {
  try { const o = await CASES[id](size); check(!o.errs.length, `${size}: ${id}, no page errors ${o.errs.slice(0, 3)}`); await o.ctx.close(); } catch (e) { check(false, `${size}: ${id}: ${e.message.split('\n')[0]}`); }
}
await b.close(); console.log(bad ? bad + ' FAILED' : 'all passed'); process.exit(bad ? 1 : 0);
