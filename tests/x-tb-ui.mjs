// The page of variants and scenarios (js/x/tb-ui.js), headless WebKit at 393 px and 1280 px, by tapping only.
//   node tests/x-tb-ui.mjs <baseUrl> [outDir] [part,part] [phone|laptop]      (serve the project folder first)
// For each part: 1. its switches in Settings, 2. every one of its moves: real game states where seat 0 may make the move
// (found here in node by random play) are put on the page, and the move is made by tapping what the page offers,
// 3. a whole game by tapping, with a reload in the middle.
// Fails on: a page error, sideways overflow, a move the page doesn't offer, a small tap target, an action box that has to be
// scrolled, a sheet over the board while something must be tapped there.
import { createRequire } from 'node:module';
import path from 'node:path';
import os from 'node:os';
const require = createRequire(import.meta.url);
const pw = require(path.join(os.homedir(), '.claude/tools/node_modules/playwright'));
const E = require('../js/engine.js'); require('../js/x/tb.js');
const [base, out, only, size] = process.argv.slice(2);
let bad = 0, ran = 0;
const check = (ok, msg) => { ran++; console.log((ok ? 'PASS ' : 'FAIL ') + msg); if (!ok) bad++; };

// a move's name for the list: its type and which of its forms
const SIG = `(m, st) => { const X = typeof window === 'undefined' ? E : window.CatanEngine; if (m.t === 'tb.wagon2' && m.to !== undefined && st.x.tb.traders.wagon[0] >= X.geo(st).V.length) return 'tb.wagon2:leave'; // out of a trade place
  const k = ['fix', 'c', 'stop', 'v', 'skip', 'done', 'wheat', 'off', 'swift', 'stay', 'to', 'b', 'from'].find(q => m[q] !== undefined);
  if (m.t === 'play') return 'play:' + m.card; if (m.t === 'tb.treason' && m.h === -1) return 'tb.treason:stock';
  return ['tb.roads', 'tb.neutral', 'tb.treason', 'tb.march', 'tb.wagon2', 'tb.swapFish', 'tb.chase'].includes(m.t) && k ? m.t + ':' + k : m.t; }`;
const sig = eval(SIG);
const EVENTS = ['tb.quake', 'tb.repair', 'tb.give', 'tb.pick', 'tb.steal', 'tb.help', 'tb.roads', 'tb.roads:fix', 'tb.roads:stop', 'play:tb.road'];
const PARTS = {
  small: [[{ friendly: true, harbour: true, events: true }, 4, EVENTS]],
  two: [[{ two: true, events: true, harbour: true }, 2, ['tb.force', 'tb.back', 'tb.chase', 'tb.sellKnight', 'tb.neutral', 'tb.neutral:v']]],
  fish: [[{ scenario: 'fish' }, 4, ['tb.fishRobber', 'tb.fishSteal', 'tb.fishCard', 'tb.fishRoad', 'tb.fishDev', 'tb.boot', 'tb.swapFish', 'tb.swapFish:skip']], [{ scenario: 'fish', two: true }, 2, ['tb.neutral']], [{ scenario: 'fish' }, 6, ['tb.fishRoad']]],
  rivers: [[{ scenario: 'rivers' }, 4, ['tb.bridge', 'tb.goldBuy', 'tb.goldSell']], [{ scenario: 'rivers', two: true }, 2, ['tb.neutral']], [{ scenario: 'rivers' }, 6, ['tb.bridge']]],
  caravans: [[{ scenario: 'caravans' }, 4, ['tb.bid', 'tb.vote', 'tb.wagon']], [{ scenario: 'caravans' }, 6, ['tb.wagon']]],
  attack: [[{ scenario: 'attack' }, 4, ['tb.card', 'tb.knight', 'tb.capture', 'tb.treason', 'tb.treason:stock', 'tb.treason:skip', 'tb.march', 'tb.march:done', 'tb.steal']], [{ scenario: 'attack', two: true }, 2, ['tb.chase:to', 'tb.knight']], [{ scenario: 'attack' }, 6, ['tb.march']]],
  traders: [[{ scenario: 'traders' }, 4, ['tb.path', 'tb.upgrade', 'tb.barb', 'tb.push', 'tb.wagon2:to', 'tb.wagon2:leave', 'tb.wagon2:wheat', 'tb.wagon2:off', 'tb.wagon2:swift', 'tb.wagon2:stay', 'tb.roads:c', 'play:tb.road', 'play:tb.knight']], [{ scenario: 'traders', two: true }, 2, ['tb.chase:b']], [{ scenario: 'traders' }, 6, ['tb.wagon2:to', 'tb.path']]],
};
const rnd = a => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
// states of real games where seat 0 may do each of these moves: { sig: [state, state] }
function find(o, n, want) {
  const got = {}; want.forEach(k => { got[k] = []; });
  const per = 2, open = () => want.some(k => got[k].length < per);
  for (let seed = 1; seed < 160 && open(); seed++) {
    const R = rnd(seed), pick = a => a[Math.floor(R() * a.length)], used = {};
    let st = E.newGame(Array.from({ length: n }, (_, i) => ({ name: i ? E.COLORS[i].name : 'You', kind: i ? 'cpu' : 'human', level: 'medium' })), { x: { tb: JSON.parse(JSON.stringify(o)) }, vp: 18, first: 0 }, seed);
    for (let i = 0; i < 2500 && st.phase !== 'over' && open(); i++) {
      const p = pick(E.actors(st)), L = E.legal(st, p), by = {}; L.forEach(m => { (by[sig(m, st)] = by[sig(m, st)] || []).push(m); });
      if (p === 0 && st.turns > 5) for (const k of Object.keys(by)) if (got[k] && got[k].length < per && !used[k]) { used[k] = 1; got[k].push(JSON.parse(JSON.stringify(st))); }
      let k = pick(Object.keys(by)); if (k === 'end' && Object.keys(by).length > 2 && R() < .5) k = pick(Object.keys(by));
      st = E.apply(st, p, pick(by[k]));
    }
  }
  return got;
}

const inPage = `
  window.__sig = ${SIG}; window.__did = [];
  addEventListener('DOMContentLoaded', () => { const e = window.CatanEngine; if (!e) return; const f = e.apply; e.apply = (st, p, a) => { const k = p === 0 && window.__watch ? window.__sig(a, st) : '', r = f(st, p, a); if (k) window.__did.push(k); return r; }; }); // named first: apply changes st itself
  window.__see = () => { // what is wrong with the page as it stands
    const w = [], P = document.querySelector('#panel'), box = P && P.firstElementChild, X = window.__catan, c = X.current(); if (!c || X.app.tab !== 'play') return w;
    if (document.documentElement.scrollWidth > innerWidth + 1) w.push('sideways overflow');
    const sheet = document.querySelector('#sheet'), shown = e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
    document.querySelectorAll('button[data-xdo], .tb-cards button, .tb-seats button, [data-xb]').forEach(e => { const r = e.getBoundingClientRect(); if (shown(e) && (r.height < 39.5 || r.width < 39.5)) w.push('small target ' + Math.round(r.width) + 'x' + Math.round(r.height) + ' ' + e.textContent.trim().slice(0, 20)); });
    if (sheet.hidden && box && c.toAct.includes(c.seat) && /^(tb\\.|main|build)/.test(c.g.phase)) { const col = P.closest('.panel-col') || P, a = box.getBoundingClientRect(), b = col.getBoundingClientRect(); if (a.bottom > b.bottom + 1 || a.bottom > innerHeight) w.push('action box cut by ' + Math.round(a.bottom - Math.min(b.bottom, innerHeight)) + ' px in ' + c.g.phase); }
    document.querySelectorAll('#panel .phase, #mine, .opp, .bld-btn, #sheet').forEach(e => { if (shown(e) && e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).overflowX !== 'auto') w.push('text too wide in ' + (e.id || e.className) + ': ' + e.textContent.trim().slice(0, 30)); });
    return w;
  };
  window.__tap = (go, not) => { // one tap on something the page offers now
    const X = window.__catan, c = X.current(), any = a => a[Math.floor(Math.random() * a.length)]; if (!c) return 'wait'; const g = c.g;
    if (g.phase === 'over') return 'over'; if (!c.toAct.includes(0)) return 'wait';
    const all = s => [...document.querySelectorAll(s)].filter(e => !e.disabled), sheet = !document.querySelector('#sheet').hidden;
    const click = e => { const r = e.getBoundingClientRect(), svg = e.ownerSVGElement;
      if (!svg) { e.click(); return (e.textContent || e.id).trim().slice(0, 24); }
      let x = r.left + r.width / 2, y = r.top + r.height / 2; const at = document.elementFromPoint(x, y); (at || e).dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: x, clientY: y, view: window })); return 'board'; };
    if (sheet) {
      const done = all('#sheet #xPicked')[0]; if (done) return click(done); const plus = all('#sheet [data-st="pk"][data-d="1"]'); if (plus.length) return click(any(plus));
      const L = all('#sheet [data-xdo], #sheet [data-pick], #sheet [data-xb]'); return click(L.length && Math.random() < .85 ? any(L) : document.querySelector('#sheet [data-close]'));
    }
    const B = all('#live [data-x]:not([data-x="-"]), #live [data-v], #live [data-e], #live .hl-hex, #live [data-xdo]');
    if (B.length && Math.random() < .8) return click(any(B));
    if (g.phase === 'discard') { const d = all('#discardBtn')[0]; return click(d || any(all('#mine [data-pick]'))); }
    const P = all('#panel .phase button, #mine [data-dev]').filter(e => !['tradeBtn', 'diceBtn', 'statsBtn', 'quitBtn', 'rollBtn', 'endBtn', 'cancelMode'].includes(e.id) && !e.matches('[data-feed], [data-why], [data-lever], .link, .q'));
    const next = all('#rollBtn, #endBtn'); if (go && next.length && (!P.length || Math.random() < .3)) return click(any(next));
    if (P.length) return click(any(P)); if (B.length) return click(any(B)); return 'nothing';
  };`;
const shot = (p, name) => (out ? p.screenshot({ path: path.join(out, name + '.png') }) : null);

const b = await pw.webkit.launch({ headless: true });
const found = {};
for (const [n, opts] of [['phone', { ...pw.devices['iPhone 15'], viewport: { width: 393, height: 659 } }], ['laptop', { viewport: { width: 1280, height: 800 } }]]) {
  if (size && size !== n) continue;
  for (const part of Object.keys(PARTS)) {
    if (only && only !== 'all' && !only.split(',').includes(part)) continue;
    const errs = [], wrong = {}, note = (L, at) => L.forEach(w => { wrong[w] = wrong[w] || at; });
    const ctx = await b.newContext(opts); await ctx.addInitScript(inPage);
    await ctx.addInitScript(() => { if (!sessionStorage.getItem('s')) { localStorage.setItem('catan.settings', JSON.stringify({ speed: 'test', seats: ['human', 'hard', 'medium', 'easy'], n: 4, x: { on: {}, opt: {} } })); sessionStorage.setItem('s', '1'); } });
    const p = await ctx.newPage(); p.setDefaultTimeout(120000); // a busy laptop
    p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    const url = base.replace(/\/?$/, '/') + '?x=all';
    // 1. Settings
    await p.goto(url + '#home'); await p.click('[data-xgame="tb"]'); await p.click('[data-menu="setup"]'); await p.waitForSelector('#xBox'); await p.waitForSelector('[data-xopt="tb:events"]', { state: 'attached' });
    const o = PARTS[part][0][0];
    if (o.scenario) await p.selectOption('[data-xopt="tb:scenario"]', { label: { fish: 'Fishermen', rivers: 'Rivers', caravans: 'Caravans', attack: 'Barbarian attack', traders: 'Traders' }[o.scenario] });
    for (const k of ['two', 'friendly', 'harbour', 'events']) if (o[k]) await p.click(`label:has([data-xopt="tb:${k}"])`);
    await p.evaluate(() => document.querySelector('#xBox').scrollIntoView({ block: 'center' })); await shot(p, `${part}-${n}-settings`);
    check(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${n} ${part}: Settings fit`);
    await p.click('[data-why="x:tb"]'); await p.waitForTimeout(250); await shot(p, `${part}-${n}-rules`); check((await p.innerText('#sheet')).length > 400, `${n} ${part}: rules`); await p.click('#sheet [data-close]'); await p.waitForTimeout(150);
    await p.goto(url + '#play'); await p.reload(); await p.waitForFunction(() => window.CatanEngine.X.uis.tb && document.querySelector('#startBtn')); await p.waitForTimeout(200); await shot(p, `${part}-${n}-new`);
    await p.click('#startBtn'); await p.waitForTimeout(150);
    const R = await p.evaluate(() => window.__catan.app.st.rules.x.tb); check(Object.keys(o).every(k => R[k] === o[k]), `${n} ${part}: the game has what was picked ${JSON.stringify(R)}`);
    // 2. every move by tapping, from real states
    await p.evaluate(() => { window.__watch = true; });
    for (const [i, [oo, seats, want]] of PARTS[part].entries()) {
      const F = found[part + i] || (found[part + i] = find(oo, seats, want));
      for (const k of want) {
        const L = F[k]; if (!L.length) { check(false, `${part} ${seats}: no state found for ${k}`); continue; }
        const st = L[n === 'phone' ? 0 : L.length - 1]; let r = null;
        r = await p.evaluate(async ([st, k, seats]) => {
          const X = window.__catan, A = X.app, wrong = {}, wait = ms => new Promise(q => setTimeout(q, ms)), stop = () => clearTimeout(A.botTimer);
          const load = async () => { if (!document.querySelector('#sheet').hidden) { document.querySelector('#sheet [data-close]').click(); await wait(20); } A.st = JSON.parse(JSON.stringify(st)); A.st.gid = 't' + Math.random(); A.viewer = 0; A.coverFor = -1; A.mode = null; A.robHex = -1; A.logN = st.logN; A.finale = null; X.changed(); stop(); };
          await load(); const first = window.__see(), taps = [];
          for (let i = 0; i < 1500; i++) {
            const at = A.st; window.__did = []; const t = window.__tap(false); taps.push(t); if (!document.querySelector('#sheet').hidden || A.st === at) await wait(t === 'board' ? 0 : 12); stop();
            window.__see().forEach(w => { wrong[w] = 1; });
            if (window.__did.includes(k)) return { ok: true, taps: i + 1, first, wrong: Object.keys(wrong) };
            if (A.st !== at && A.st.phase !== at.phase || t === 'wait' || t === 'over' || (A.st !== at && !window.CatanEngine.legal(A.st, 0).some(m => window.__sig(m, A.st) === k))) await load();
          }
          return { ok: false, taps: taps.slice(-14), first, wrong: Object.keys(wrong), phase: st.phase };
        }, [st, k, seats]);
        check(r.ok, `${n} ${part} ${seats}: ${k} by tapping${r.ok ? '' : ' ' + JSON.stringify(r)}`); note(r.first.concat(r.wrong), k);
        if (out) { await p.evaluate(([st]) => { const X = window.__catan, A = X.app; A.st = JSON.parse(JSON.stringify(st)); A.st.gid = 't' + Math.random(); A.viewer = 0; A.mode = null; A.robHex = -1; A.logN = st.logN; X.changed(); clearTimeout(A.botTimer); }, [st]); await p.waitForTimeout(60); if (await p.evaluate(() => !document.querySelector('#sheet').hidden)) { await p.click('#sheet [data-close]'); await p.waitForTimeout(150); } await shot(p, `${part}${i || ''}-${n}-${k.replace(/[^\w.]/g, '-')}`); }
      }
    }
    if (part === 'traders') { // the wagon drives a way of several steps by itself, at the normal speed
      const r = await p.evaluate(async ([L, sp]) => {
        const X = window.__catan, A = X.app, wait = ms => new Promise(q => setTimeout(q, ms)), N = window.CatanEngine.X.mods.tb.fn;
        for (const st of L) for (let i = 0; i < 40; i++) {
          A.st = JSON.parse(JSON.stringify(st)); A.st.gid = 'w' + i; A.st.x.tb.traders.barb = [0, 1, 2]; A.viewer = 0; A.mode = null; A.logN = st.logN; X.changed(); clearTimeout(A.botTimer);
          const B = [...document.querySelectorAll('#live [data-x]')]; if (i >= B.length) break;
          const b = B[i].getBoundingClientRect(); document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2).dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: b.left + b.width / 2, clientY: b.top + b.height / 2, view: window })); await wait(5);
          const n = document.querySelectorAll('#live line[stroke="#f5d76e"]').length; if (n < 3) continue;
          const from = A.st.x.tb.traders.wagon[0], k = A.st.logN; document.querySelector('[data-xdo="tbGo"]').click(); await wait(n * 700 + 800); clearTimeout(A.botTimer);
          return { n, went: A.st.log.filter(e => e.n > k && e.k === 'tb.step' && e.p === 0).length, from, at: A.st.x.tb.traders.wagon[0] };
        }
        return { n: 0 };
      }, [found.traders0['tb.wagon2:to']]);
      check(r.n >= 3 && r.went === r.n && r.at !== r.from, `${n} traders: Go drives the whole way ${JSON.stringify(r)}`);
    }
    // 3. a whole game by tapping
    await p.evaluate(() => { const A = window.__catan.app; A.st = null; localStorage.removeItem('catan.game'); }); await p.reload(); await p.waitForFunction(() => window.CatanEngine.X.uis.tb && document.querySelector('#startBtn')); await p.waitForTimeout(150); await p.click('#startBtn'); await p.waitForTimeout(100);
    const run = stop => p.evaluate(async stop => {
      const X = window.__catan, wrong = {}, t0 = Date.now(); let last = null, still = 0;
      while (Date.now() - t0 < 150000) {
        const t = window.__tap(true); await new Promise(q => setTimeout(q, t === 'wait' || !document.querySelector('#sheet').hidden ? 6 : 1));
        window.__see().forEach(w => { wrong[w] = 1; }); const s = X.app.st; if (!s || s.phase === 'over') return { end: 'over', turns: s && s.turns, wrong: Object.keys(wrong) };
        still = s === last ? still + 1 : 0; last = s; if (still > 2500) return { end: 'stuck in ' + s.phase + ' ' + t, wrong: Object.keys(wrong) };
        if (stop && s.turns >= stop && window.CatanEngine.actors(s).includes(0) && document.querySelector('#sheet').hidden) return { end: 'half', wrong: Object.keys(wrong) };
      }
      return { end: 'too long', turns: X.app.st.turns, wrong: Object.keys(wrong) };
    }, stop);
    let g = await run(18); note(g.wrong, 'game');
    if (g.end === 'half') {
      await shot(p, `${part}-${n}-game`); const was = await p.evaluate(() => window.__catan.app.st.logN);
      await p.reload(); await p.waitForFunction(() => window.__catan && window.__catan.app.st, null, { timeout: 8000 }).catch(() => {});
      check(await p.evaluate(w => { const s = window.__catan.app.st; return !!s && !!s.x.tb && s.logN >= w; }, was), `${n} ${part}: goes on after a reload`);
      g = await run(0); note(g.wrong, 'game');
    }
    check(g.end === 'over', `${n} ${part}: a whole game by tapping: ${g.end}, ${g.turns} turns`); await p.waitForTimeout(100); await shot(p, `${part}-${n}-end`);
    check(!errs.length, `${n} ${part}: no page errors ${JSON.stringify([...new Set(errs)].slice(0, 4))}`);
    check(!Object.keys(wrong).length, `${n} ${part}: everything fits ${JSON.stringify(wrong)}`);
    await ctx.close();
  }
}
await b.close(); check(ran > 0, 'something was tested');
console.log(bad ? `${bad} FAILED` : 'all passed'); process.exit(bad ? 1 : 0);
