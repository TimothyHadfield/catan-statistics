// The expansion hooks on the page (docs/expansions/API.md, section 8), headless WebKit at 393 px and 1280 px.
//   node tests/x-base-ui.mjs <baseUrl> [outDir]      (serve the project folder first)
// 1. nothing ready: no word about expansions, no file of one asked for, and base games play as always
// 2. the demo expansion (tests/x-base-demo.cjs + x-base-demo-ui.js, served as js/x/demo*.js) ready: its switch and options,
//    whole games played by tapping what the page offers, a reload in the middle, and every page hook came up
// 3. files that don't load: a base game can still start, a saved game waits with "Try again"
import { createRequire } from 'node:module';
import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url), here = path.dirname(fileURLToPath(import.meta.url));
const pw = require(path.join(os.homedir(), '.claude/tools/node_modules/playwright'));
const [base, out] = process.argv.slice(2);
let bad = 0;
const check = (ok, msg) => { console.log((ok ? 'PASS ' : 'FAIL ') + msg); if (!ok) bad++; };
const read = f => fs.readFileSync(path.join(here, f), 'utf8'), js = body => ({ contentType: 'text/javascript', body });
const LIST = "window.CatanXList = { demo: { name: 'Demo', sub: 'Tests only', v: 1, ready: true } };";
const down = { on: false };
// online without the network: js/net.js is swapped for a room on this page (createLocal, the kit's own); no Firebase is touched
const NET = `import { createLocal } from './online.js';
const L = {}, on = (e, f) => { (L[e] = L[e] || []).push(f); }; let R = null, seat = 0;
const emit = s => (L.change || []).forEach(f => f(Object.assign({}, s, { code: 'DEMO', status: s.status })));
const open = (seats, options, me) => { seat = me; R = createLocal({ game: window.CatanGame.game, seats, options, botDelayMs: 1 }); R.on('change', () => emit(R.view(seat))); R.on('error', e => (L.error || []).forEach(f => f(e))); R.start(); return { ok: true }; };
window.CatanNet = { on, resume: async () => false, leave: async () => {}, start: async () => ({ ok: true }), act: async a => { await new Promise(r => setTimeout(r, 2)); return R.act(a, seat); },
  createRoom: async o => open(o.seats.map((k, i) => ({ kind: i ? 'computer' : k, name: i ? '' : o.name })), o.options, 0),
  joinRoom: async (code, name) => {
    const seats = [{ kind: 'computer', name: 'A' }, { kind: 'human', name }, { kind: 'computer', name: 'C' }], options = { rules: { vp: 5, x: { demo: { vp: 5 } } }, levels: ['hard', 'medium', 'easy'] };
    emit({ mode: 'online', status: 'lobby', seats, options, toAct: [], pub: null, mine: null, mySeat: 1, isHost: false });
    const t = setInterval(() => { if (window.CatanEngine.X.uis.demo) { clearInterval(t); open(seats, options, 1); } }, 50); return { ok: true }; } };
window.dispatchEvent(new Event('catannet'));`;
async function serveDemo(ctx) {
  await ctx.route(/js\/net\.js/, r => r.fulfill(js(NET)));
  await ctx.route(/js\/x\/list\.js/, r => r.fulfill(js(LIST)));
  await ctx.route(/js\/x\/demo/, r => { if (down.on) return r.abort(); const u = r.request().url(); r.fulfill(js(/-ai\.js/.test(u) ? '' : read(/-ui\.js/.test(u) ? 'x-base-demo-ui.js' : 'x-base-demo.cjs'))); });
}
const overflow = p => p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
const shot = (p, name) => (out ? p.screenshot({ path: path.join(out, name) }) : null);
// taps something the page offers this seat, building first. -> what was tapped, 'wait' or 'over'
const step = p => p.evaluate(() => {
  const X = window.__catan, c = X.current(); if (!c) return 'wait'; if (c.g.phase === 'over') return 'over';
  if (!c.toAct.includes(c.seat) || (c.online && X.app.net.sending)) return 'wait'; // online: one move at a time, as a person would
  const all = s => [...document.querySelectorAll(s)].filter(e => !e.disabled), any = a => a[Math.floor(Math.random() * a.length)];
  const click = (e, name) => { e.click(); return name; };
  const tap = (e, name) => { const r = e.getBoundingClientRect(), o = { bubbles: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, view: window }; (document.elementFromPoint(o.clientX, o.clientY) || e).dispatchEvent(new MouseEvent('click', o)); return name; };
  if (document.querySelector('#sheet') && !document.querySelector('#sheet').hidden) {
    const done = all('#sheet #xPicked')[0]; if (done) return click(done, 'picked');
    const plus = all('#sheet [data-st="pk"][data-d="1"]'); if (plus.length) return click(any(plus), 'pick+');
    const pk = all('#sheet [data-pick]'); if (pk.length) return click(any(pk), 'cardpick');
    const x = all('#sheet [data-close]')[0]; if (x) return click(x, 'close');
  }
  const board = all('#live [data-x], #live [data-v], #live [data-e], #live .hl-hex');
  if (board.length) { const e = any(board); return tap(e, 'tap:' + (e.dataset.x !== undefined ? 'x' : e.dataset.v ? 'v' : e.dataset.e ? 'e' : 'h')); }
  const g = c.g;
  if (g.phase === 'discard') { const d = all('#discardBtn')[0]; return d ? click(d, 'discard') : click(any(all('#mine [data-pick]')), 'give'); }
  for (const s of ['[data-rob]', '#rollBtn', '[data-ans="0"]', '[data-deal]']) { const a = all(s); if (a.length) return click(any(a), s); }
  const xdo = all('[data-xdo]'); if (xdo.length && Math.random() < 0.7) return click(any(xdo), 'xdo');
  const dev = all('#mine [data-dev]'); if (dev.length && Math.random() < 0.5) return click(any(dev), 'dev:' + any(dev).dataset.dev);
  if (g.phase === 'main' || g.phase === 'build') {
    if (X.app.mode) return click(document.querySelector('#cancelMode') || document.querySelector('[data-build].on,[data-xb].on'), 'cancel');
    const b = all('.builds button').filter(e => e.id !== 'endBtn' && e.id !== 'tradeBtn' && !/Sail/.test(e.textContent));
    if (b.length && Math.random() < 0.8) { const e = any(b); return click(e, e.querySelector('span').textContent); }
    const sail = all('.builds button').find(e => /Sail/.test(e.textContent)); if (sail && Math.random() < 0.3) return click(sail, 'Sail');
    return click(document.querySelector('#endBtn'), 'end');
  }
  const pb = all('#panel [data-xb], #stopRoads, #cancelDeal'); if (pb.length) return click(any(pb), 'panel');
  return 'stuck:' + g.phase;
});
async function play(p, stop, seen, n = 6000) { // until stop(state) or the end
  let still = 0, last = '';
  for (let i = 0; i < n; i++) {
    const k = await step(p); seen[k] = (seen[k] || 0) + 1;
    if (k === 'over') return 'over';
    if (k !== 'pick+' && await p.evaluate(stop) && await p.evaluate(() => document.querySelector('#sheet').hidden)) return 'stopped';
    if (k === 'wait') await p.waitForTimeout(4);
    const now = await p.evaluate(() => { const c = window.__catan.current(); if (!c) return ''; const s = c.g; return s.logN + s.phase + s.turn + window.__catan.app.mode + JSON.stringify(s.players.map(q => q.res)); });
    still = now === last ? still + 1 : 0; last = now; if (still > 1500 || k.startsWith('stuck')) return 'stuck at ' + k + ' ' + now + await p.evaluate(() => { const c = window.__catan.current(), a = window.__catan.app; return JSON.stringify({ phase: c.g.phase, turn: c.g.turn, toAct: c.toAct, seat: c.seat, mode: a.mode, sending: a.net && a.net.sending, toast: (document.querySelector('.toast') || {}).innerText, xt: a.xTaps && a.xTaps.length, live: document.querySelectorAll('#live [data-e]').length, legal: window.CatanEngine.legal(c.g, c.seat).length, tab: a.tab }); });
  }
  return 'too long';
}

const b = await pw.webkit.launch({ headless: true });
for (const [n, opts] of [['phone', { ...pw.devices['iPhone 15'], viewport: { width: 393, height: 659 } }], ['laptop', { viewport: { width: 1280, height: 800 } }]]) {
  const open = async (settings, demo) => {
    const ctx = await b.newContext(opts), errs = [], asked = [];
    await ctx.addInitScript(s => { if (!sessionStorage.getItem('s')) { localStorage.setItem('catan.settings', s); sessionStorage.setItem('s', '1'); } }, JSON.stringify(Object.assign({ speed: 'test' }, settings)));
    if (demo) await serveDemo(ctx);
    const p = await ctx.newPage();
    p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); }); p.on('request', r => { if (/js\/x\//.test(r.url())) asked.push(r.url().split('js/x/')[1]); });
    return { ctx, p, errs, asked };
  };
  // 1. nothing ready (the real list with every one held back)
  {
    const { ctx, p, errs, asked } = await open({ x: { on: { sea: true, ck: true }, opt: {} } });
    await ctx.route(/js\/x\/list\.js/, r => r.fulfill(js(read('../js/x/list.js').replace(/ready: true/g, 'ready: false'))));
    await p.goto(base + '#play'); await p.waitForSelector('#startBtn');
    const txt = await p.evaluate(() => document.body.innerText); check(!/Expansion|Islands|Base game/.test(txt), `${n}: nothing ready, the new game says nothing about expansions`);
    await shot(p, `x-${n}-new-none.png`);
    await p.goto(base + '#settings'); await p.waitForTimeout(200); check(!(await p.$('[data-xgame], [data-xopt]')), `${n}: nothing about expansions in Settings`); await shot(p, `x-${n}-settings-none.png`);
    await p.goto(base + '#play'); await p.click('#startBtn'); await p.waitForTimeout(300);
    check(await p.evaluate(() => { const s = window.__catan.app.st; return !!s && !('x' in s) && !('x' in s.rules); }), `${n}: Start makes a plain base game`);
    check(asked.every(u => u.startsWith('list.js')) && !errs.length, `${n}: only the list was loaded, no errors ${asked} ${errs}`);
    await ctx.close();
  }
  // 1a. the list as it ships: Settings offers exactly the ready ones, all off, and a base game loads none of their files
  {
    const want = Object.entries(require('../js/x/list.js')).filter(([, d]) => d.ready).map(([k]) => k).sort().join();
    const { ctx, p, errs, asked } = await open({});
    await p.goto(base + '#play'); await p.waitForSelector('#startBtn');
    const got = await p.evaluate(() => [...document.querySelectorAll('[data-xgame]')].map(e => e.dataset.xgame).filter(k => k && !k.includes('+')).sort().join()); check(got === want && await p.evaluate(() => document.querySelector('[data-xgame=""]').getAttribute('aria-pressed') === 'true'), `${n}: New game offers the ready ones, Base game picked: ${got || 'none'}`);
    await p.goto(base + '#play'); await p.click('#startBtn'); await p.waitForTimeout(300);
    check(await p.evaluate(() => { const s = window.__catan.app.st; return !!s && !('x' in s); }) && asked.every(u => u.startsWith('list.js')) && !errs.length, `${n}: nothing switched on, a plain base game and no expansion file ${asked} ${errs}`);
    await ctx.close();
  }
  // 1b. every one listed (?x=all), as they stand
  {
    const { ctx, p } = await open({});
    await p.goto(base.replace(/\/?$/, '/') + '?x=all#play'); await p.waitForSelector('#xBox'); await p.evaluate(() => document.querySelector('#xBox').scrollIntoView({ block: 'center' }));
    check((await p.$$('[data-xgame]:not([data-xgame=""]):not([data-xgame*="+"])')).length === 4 && !(await overflow(p)), `${n}: ?x=all lists the four`); await shot(p, `x-${n}-settings-all.png`);
    await ctx.close();
  }
  // 1c. online: a friend who never switched it on joins a room that has it; a host makes one
  {
    const { ctx, p, errs, asked } = await open({}, true); const seen = {};
    await p.goto(base + '#online'); await p.waitForFunction(() => window.CatanNet); check(!asked.some(u => /^demo/.test(u)), `${n}: online page loads no expansion by itself`);
    await p.fill('#netCode', 'DEMO'); await p.click('#joinBtn'); await p.waitForFunction(() => window.__catan.current() && window.__catan.current().online, null, { timeout: 8000 }).catch(() => {});
    const g = await p.evaluate(() => { const c = window.__catan.current(); return c && { x: c.g.x && c.g.x.on, seat: c.seat, leak: c.g.players.some((P, i) => i !== c.seat && Array.isArray(P.res)) || !!c.g.x.demo.secret }; });
    check(!!g && g.seat === 1 && !g.leak && asked.filter(u => /^demo/.test(u)).length === 3, `${n}: joining loads the files; own seat, nobody's secrets ${JSON.stringify(g)}`);
    const r = await play(p, () => false, seen); check(r === 'over' && !errs.length, `${n}: the online game ends: ${r} ${errs.slice(0, 3)}`);
    await ctx.close();
  }
  // 2. the demo
  {
    const { ctx, p, errs, asked } = await open({ friendly: true, seats: ['human', 'expert', 'medium', 'easy'] }, true);
    await p.goto(base + '#play'); await p.waitForSelector('#startBtn');
    check(await p.evaluate(() => document.querySelector('[data-xgame=""]').getAttribute('aria-pressed') === 'true') && asked.every(u => u.startsWith('list')), `${n}: Base game picked, nothing loaded yet`);
    await shot(p, `x-${n}-new-off.png`);
        check(await p.evaluate(() => { const r = document.querySelector('#xBox').getBoundingClientRect(); return r.top >= 0 && r.top < innerHeight - 60; }), `${n}: the games are on screen`);
    await p.click('[data-xgame="demo"]'); await p.waitForSelector('[data-xopt="demo:vp"]');
    check((await p.$$('[data-xopt]')).length === 3 && !(await overflow(p)), `${n}: its options show under it`);
    await p.evaluate(() => __catan.goTab('settings')); await p.waitForTimeout(150); check(!(await p.$('#vpSel')) && !(await p.$('[data-sw="balanced"]')) && !!(await p.$('[data-sw="friendly"]')), `${n}: rows that mean nothing now are gone`); await p.evaluate(() => __catan.goTab('play')); await p.waitForTimeout(150);
    check(await p.evaluate(() => { const t = document.querySelector('[data-xopt="demo:vp"]'); return t.options[2].disabled === false; }), `${n}: choices fit the players`);
    await shot(p, `x-${n}-settings-on.png`);
    await p.click('[data-why="x:demo"]'); await p.waitForTimeout(300); check(/Boats run on sea edges/.test(await p.innerText('#sheet')), `${n}: ? opens its rules`); await p.click('#sheet [data-close]'); await p.waitForTimeout(400);
    await p.selectOption('[data-xopt="demo:vp"]', '0');
    await p.goto(base + '#play'); await p.reload(); await p.waitForSelector('#startBtn'); await p.waitForFunction(() => window.CatanEngine.X.uis.demo); await p.waitForTimeout(300);
    const txt = await p.innerText('#panel'); check(await p.evaluate(() => document.querySelector('[data-xgame="demo"]').getAttribute('aria-pressed') === 'true') && !/Expert/.test(txt) && !/Advisor/.test(txt), `${n}: named in the new game, no Expert, no Advisor`);
    check((await p.$$('#nPl button')).length === 5, `${n}: 2 to 6 players as the demo says`); await shot(p, `x-${n}-new-on.png`);
    const seen = {}, ran = {}, add = async () => { const r = await p.evaluate(() => window.__xui); for (const k in r) ran[k] = (ran[k] || 0) + r[k]; };
    for (let game = 0; game < 3; game++) {
      await p.click('#startBtn'); await p.waitForTimeout(100);
      const x = await p.evaluate(() => { const s = window.__catan.app.st; return s && { on: s.x.on, vp: s.rules.vp, lv: s.players.map(q => q.level).join() }; });
      check(!!x && x.on.join() === 'demo' && x.vp === 5 && !/expert/.test(x.lv), `${n}: game ${game + 1} has the demo on, 5 points, no Expert ${JSON.stringify(x)}`);
      let r = await play(p, () => window.__catan.app.st.turns >= 9 && window.__catan.app.st.phase === 'main', seen);
      check(r === 'stopped' || r === 'over', `${n}: game ${game + 1} first half: ${r}`);
      check(!(await overflow(p)), `${n}: no sideways scroll in play`);
      if (r === 'stopped') {
        if (!game) { await p.waitForTimeout(600); await shot(p, `x-${n}-play.png`); }
        await add(); const was = await p.evaluate(() => JSON.parse(localStorage.getItem('catan.game')).logN);
        await p.reload(); await p.waitForFunction(() => window.__catan && window.__catan.app.st, null, { timeout: 8000 }).catch(() => {});
        check(await p.evaluate(w => { const s = window.__catan.app.st; return !!s && s.x.on[0] === 'demo' && s.logN >= w; }, was), `${n}: game ${game + 1} goes on after a reload`);
        r = await play(p, () => false, seen); check(r === 'over', `${n}: game ${game + 1} played to the end: ${r}`);
      }
      await add(); await p.waitForTimeout(500); if (!game) await shot(p, `x-${n}-end.png`);
      await p.waitForSelector('#againBtn'); await p.click('#againBtn'); await p.waitForSelector('#startBtn');
    }
    const miss = ['under', 'over', 'taps', 'buttons', 'panel', 'extra', 'waiting', 'seat', 'mine', 'dice', 'describe', 'fx', 'off', 'vp', 'demoPick', 'demoSwap'].filter(k => !ran[k]);
    if (n === 'phone') check(!miss.length, `${n}: every page hook ran ${miss.length ? 'but ' + miss : ''}`);
    console.log('  tapped: ' + JSON.stringify(seen));
    const log = await p.evaluate(() => JSON.parse(localStorage.getItem('gamelog:catan') || '{"g":[]}').g); check(log.length >= 3 && log.every(g => !g.l && /Demo/.test(JSON.stringify(g))), `${n}: in the game log by name, without a level ${JSON.stringify(log[0] || null).slice(0, 220)}`);
    // the look of things that seldom come up: level 3, an own tile, goods in the trade sheet
    await p.click('#startBtn'); await play(p, () => window.__catan.app.st.phase === 'main' && window.__catan.app.st.turn === window.__catan.current().seat, seen);
    await p.evaluate(() => { const X = window.__catan, s = X.app.st, me = X.current().seat, v = s.vOwner.indexOf(me); s.vLevel[v] = 3; s.x.demo.coin[me] = 2; s.x.demo.swapped = false; s.offers = 0; s.players[me].res = [4, 4, 4, 4, 4, 3]; s.hexRes[s.hexRes.findIndex((r, h) => X.E.isSea(s, h))] = -91; X.app.mode = null; X.render(); });
    check(await p.evaluate(() => !!document.querySelector('.demo-b3') && !!document.querySelector('[fill="url(#demoBar)"]') && document.querySelectorAll('.demo-mine').length === 1), `${n}: own building, own tile and own line drawn`);
    await p.click('#tradeBtn'); await p.waitForTimeout(500); check(/Coin/.test(await p.innerHTML('#sheet')) && /Shell/i.test(await p.innerHTML('#sheet')) && !(await overflow(p)), `${n}: coins and shells in the trade sheet`); await shot(p, `x-${n}-trade.png`);
    await p.evaluate(() => { const at = (s, r) => { const e = [...document.querySelectorAll('#sheet [data-d="1"]')].find(q => q.dataset.st === s && q.dataset.r === r); if (e) e.click(); }; at('gx', 'demo.coin'); at('get', '0'); });
    const offer = await p.evaluate(() => { const o = document.querySelector('#offerBtn'); return o ? { off: o.disabled, gx: window.__catan.app.gx, get: window.__catan.app.get } : null; }); check(!!offer && !offer.off, `${n}: a coin can be offered ${JSON.stringify(offer)}`);
    await p.evaluate(() => { const X = window.__catan; document.querySelector('#sheet [data-close]').click(); X.app.st.x.demo.noCoins = true; X.render(); }); await p.waitForTimeout(500);
    await p.click('#tradeBtn'); await p.waitForTimeout(400); check(!/Coin/.test(await p.innerHTML('#sheet')), `${n}: goods out of this game are not in the trade sheet`);
    await p.click('#sheet [data-close]'); await p.waitForTimeout(500);
    const easy = await p.evaluate(() => { const X = window.__catan, on = v => { document.querySelector('#gearBtn').click(); const s = document.querySelector('[data-sw="easyTrade"]'); if (s && s.checked !== v) s.click(); X.goTab('play'); return !!document.querySelector('#tradeBtn'); }; const off = on(true); X.app.st.x.demo.noCoins = false; X.render(); const back = !!document.querySelector('#tradeBtn'); return { off, back, after: on(false) }; });
    check(!easy.off && easy.back && easy.after, `${n}: Easy trade: the Trade button only comes back for goods in the game ${JSON.stringify(easy)}`);
    check(!errs.length, `${n}: no errors ${errs.slice(0, 4)}`);
    // 3. the files don't load
    await p.keyboard.press('Escape'); down.on = true; await p.reload(); await p.waitForSelector('#xAgain'); check(/Couldn't load Demo/.test(await p.innerText('#panel')), `${n}: a saved game says its files are missing`); await shot(p, `x-${n}-missing.png`);
    down.on = false; await p.click('#xAgain'); await p.waitForFunction(() => window.__catan.app.st, null, { timeout: 5000 }).catch(() => {}); check(await p.evaluate(() => !!window.__catan.app.st), `${n}: Try again brings it back`);
    await ctx.close();
  }
}
await b.close();
console.log(bad ? `${bad} FAILED` : 'all passed'); process.exit(bad ? 1 : 0);
