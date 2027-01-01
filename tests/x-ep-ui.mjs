// The page of Explorers (js/x/ep-ui.js), headless WebKit at 393 px and 1280 px, by tapping only.
//   node tests/x-ep-ui.mjs <baseUrl> [outDir] [s1,s2] [phone|laptop] [moves|game|settings]      (serve the project folder first)
// For each scenario: 1. its choice in Settings, 2. every one of its moves: states of real games where seat 0 may make the
// move (found here in node, the computers play) are put on the page, and the move is made by tapping what the page offers,
// 3. a chosen way is sailed to its end, 4. a whole game by tapping, with a reload in the middle.
// Fails on: a page error, sideways overflow, a move the page doesn't offer, a small tap target, an action box that has to be
// scrolled, anything lying over a spot on the board that must be tapped.
import { createRequire } from 'node:module';
import path from 'node:path';
import os from 'node:os';
const require = createRequire(import.meta.url);
const pw = require(path.join(os.homedir(), '.claude/tools/node_modules/playwright'));
const E = require('../js/engine.js'), CG = require('../js/adapter.js'); require('../js/x/ep.js'); require('../js/x/ep-ai.js');
const [base, out, only, size, just] = process.argv.slice(2);
let bad = 0, ran = 0;
const check = (ok, msg) => { ran++; console.log((ok ? 'PASS ' : 'FAIL ') + msg); if (!ok) bad++; };

// a move's name for the list: its type and which of its forms
const SIG = `(m, st) => {
  if (m.t === 'ep.setup') { const Q = st.x.q || [], d = window_phase(st); return 'ep.setup:' + d.steps[d.i][1]; }
  if (st.phase === 'build') return 'build:' + m.t;
  if (m.t === 'ep.raid' || m.t === 'ep.pickup') return m.t + ':' + m.c; if (m.t === 'ep.ship') return m.scrap === undefined ? m.t : m.t + ':scrap';
  if (m.t === 'ep.settler' || m.t === 'ep.crew') return m.t + (m.drop ? ':drop' : m.s !== undefined ? ':ship' : ':port');
  if (m.t === 'ep.pirate') return m.t + (m.from >= 0 ? ':rob' : ''); if (m.t === 'ep.dump') return m.t + (m.v !== undefined ? ':port' : ''); return m.t; }`.replace('const Q = st.x.q || [], d = window_phase(st);', "const d = (typeof window === 'undefined' ? E : window.CatanEngine).phaseData(st);");
const sig = eval(SIG);
const SETUP = ['ep.setup:port', 'ep.setup:town', 'ep.setup:road', 'ep.setup:ship'];
const PARTS = {
  s1: [[4, ['ep.sail', 'ep.step', 'ep.pick', 'ep.boost', 'ep.cargo', 'ep.dump', 'ep.dump:port', 'ep.land', 'ep.done', 'ep.port', 'ep.ship', 'ep.ship:scrap', 'ep.settler:port', 'ep.settler:ship', 'ep.settler:drop', 'ep.sell', 'ep.buy', 'road', 'end']], [2, ['ep.step']]],
  s2: [[4, SETUP.concat(['ep.crew:port', 'ep.crew:ship', 'ep.crew:drop', 'ep.raid:1', 'ep.raid:2', 'ep.pickup:1', 'ep.pirate', 'ep.pirate:rob', 'ep.chase'])], [2, ['ep.setup:nport', 'ep.setup:ntown']], [6, ['build:ep.ship', 'build:end', 'ep.raid:1']]],
  s3: [[4, ['ep.nets', 'ep.net', 'ep.deliver', 'ep.raid:2', 'ep.pirate:rob']], [6, ['ep.net', 'ep.step']]],
  s4: [[4, ['ep.trade', 'ep.deliver', 'ep.sale', 'ep.nets', 'ep.chase']], [6, ['ep.trade', 'build:ep.crew']]],
  s5: [[4, ['ep.trade', 'ep.net', 'ep.deliver', 'ep.raid:1', 'ep.pickup:1', 'ep.sale']], [6, ['ep.step', 'ep.deliver', 'ep.setup:port', 'ep.pirate']]],
};
const NAME = { s1: 'First crossing', s2: 'Pirate hideouts', s3: 'Hideouts and fish', s4: 'Fish and spice', s5: 'Everything' };
const rnd = a => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
// states of real computer games where seat 0 may do each of these moves: { sig: [state, state] }
function find(scenario, n, want) {
  const got = {}; want.forEach(k => { got[k] = []; });
  const per = 2, open = () => want.some(k => got[k].length < per);
  for (let seed = 1; seed < 60 && open(); seed++) {
    const R = rnd(seed), used = {};
    let st = E.newGame(Array.from({ length: n }, (_, i) => ({ name: i ? E.COLORS[i].name : 'You', kind: 'cpu', level: 'medium' })), { x: { ep: { scenario } }, first: 0 }, seed);
    for (let i = 0; i < 5000 && st.phase !== 'over' && open(); i++) {
      const p = E.actors(st)[0];
      if (p === 0) {
        const L = [...new Set(E.legal(st, 0).map(m => sig(m, st)))];
        for (const k of L) if (got[k] && got[k].length < per && !used[k]) { used[k] = 1; const s = JSON.parse(JSON.stringify(st)); s.players[0].kind = 'human'; got[k].push(s); }
        if (got['ep.pick'] && got['ep.pick'].length < per && !used.pick && st.phase === 'ep.move') { // two unexplored tiles at once: can't come up in a real game (tests/x-ep.test.js proves it), the page still knows it. Prepared by putting a ship among unexplored tiles
          const R = E.X.mods.ep.api, next = R.tab(st).next, s = st.x.ep.ships.find(q => q.p === 0);
          for (let e = 0; e < next.length && !used.pick && s; e++) if (R.unknown(st, e).length > 1) for (const a of next[e]) if (E.seaEdge(st, a) && !R.shipsAt(st, a)) {
            const c = JSON.parse(JSON.stringify(st)); Object.assign(c.x.ep.ships.find(q => q.id === s.id), { e: a, used: 0, done: false }); c.x.ep.cur = null;
            const m = E.legal(c, 0).find(q => q.t === 'ep.step' && q.s === s.id && q.e === e); if (!m) continue;
            const d = E.apply(c, 0, m); if (d.phase !== 'ep.pick') continue; d.players[0].kind = 'human'; got['ep.pick'].push(d); used.pick = 1; break;
          }
        }
        if (R() < .12) { const m = E.legal(st, 0).filter(q => ['ep.settler', 'ep.crew', 'ep.ship'].includes(q.t)); if (m.length) { st = E.apply(st, 0, m[Math.floor(R() * m.length)]); continue; } } // fuller ships and docks than the computer would have
      }
      st = E.apply(st, p, CG.game.bot({ state: st }, p, R));
    }
  }
  return got;
}

const inPage = `
  window.__sig = ${SIG}; window.__did = [];
  addEventListener('DOMContentLoaded', () => { const e = window.CatanEngine; if (!e) return; const f = e.apply; e.apply = (st, p, a) => { const k = p === 0 && window.__watch ? window.__sig(a, st) : ''; let r; try { r = f(st, p, a); } catch (x) { if (p === 0) (window.__no = window.__no || []).push(a.t + ': ' + x.message); throw x; } if (k) window.__did.push(k); return r; }; }); // named first: apply changes st itself
  window.__see = () => { // what is wrong with the page as it stands
    const w = [], P = document.querySelector('#panel'), box = P && P.firstElementChild, X = window.__catan, c = X.current(); if (!c || X.app.tab !== 'play') return w;
    if (document.documentElement.scrollWidth > innerWidth + 1) w.push('sideways overflow');
    const sheet = document.querySelector('#sheet'), shown = e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
    document.querySelectorAll('button[data-xdo], [data-xb], .bld-btn').forEach(e => { const r = e.getBoundingClientRect(); if (shown(e) && (r.height < 39.5 || r.width < 39.5)) w.push('small target ' + Math.round(r.width) + 'x' + Math.round(r.height) + ' ' + e.textContent.trim().slice(0, 20)); if (shown(e) && e.scrollWidth > e.clientWidth + 1) w.push('label too wide: ' + e.textContent.trim().slice(0, 30)); });
    if (sheet.hidden && box && c.toAct.includes(c.seat) && /^(ep\\.|main|build)/.test(c.g.phase)) {
      const col = P.closest('.panel-col') || P, a = box.getBoundingClientRect(), b = col.getBoundingClientRect(); if (a.bottom > b.bottom + 1 || a.bottom > innerHeight) w.push('action box cut by ' + Math.round(a.bottom - Math.min(b.bottom, innerHeight)) + ' px in ' + c.g.phase);
      const bw = document.querySelector('#board').getBoundingClientRect(), V = document.querySelector('#board').viewBox.baseVal, z = V.width < X.app.fitW - 1;
      if (!z) document.querySelectorAll('#live [data-x]').forEach(e => { const r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, t = document.elementFromPoint(x, y); if (!t || !(t.closest('#board') || t.closest('.board-wrap') && !t.closest('button'))) w.push('a spot is covered by ' + (t ? t.id || t.className : 'nothing')); });
    }
    document.querySelectorAll('#panel .phase, #mine, .opp, #sheet').forEach(e => { if (shown(e) && e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).overflowX !== 'auto') w.push('text too wide in ' + (e.id || e.className) + ': ' + e.textContent.trim().slice(0, 30)); });
    document.querySelectorAll('.opp .ep-line').forEach(e => { if (e.scrollWidth > e.clientWidth + 1) w.push('points line too wide'); });
    return w;
  };
  window.__click = e => { const r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, at = document.elementFromPoint(x, y); (at || e).dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: x, clientY: y, view: window })); };
  window.__tap = go => { // one tap on something the page offers now
    const X = window.__catan, c = X.current(), any = a => a[Math.floor(Math.random() * a.length)]; if (!c) return 'wait'; const g = c.g;
    if (g.phase === 'over') return 'over'; if (!c.toAct.includes(0)) return 'wait';
    const all = s => [...document.querySelectorAll(s)].filter(e => !e.disabled), sheet = !document.querySelector('#sheet').hidden;
    const click = e => { if (e.ownerSVGElement) { window.__click(e); return 'board'; } e.click(); return (e.textContent || e.id).trim().slice(0, 24); };
    if (sheet) { const L = all('#sheet [data-xdo]'); return click(L.length && Math.random() < .85 ? any(L) : document.querySelector('#sheet [data-close]')); }
    const B = all('#live [data-x], #live [data-v], #live [data-e], #live .hl-hex'), sail = all('[data-xdo="epSail"]')[0];
    if (sail && Math.random() < .5) return click(sail); if (B.length && Math.random() < .6) return click(any(B));
    if (g.phase === 'discard') { const d = all('#discardBtn')[0]; return click(d || any(all('#mine [data-pick]'))); }
    const P = all('#panel .phase button').filter(e => !['tradeBtn', 'diceBtn', 'statsBtn', 'quitBtn', 'rollBtn', 'endBtn', 'cancelMode'].includes(e.id) && !e.matches('[data-feed], [data-why], [data-lever], .link, .q'));
    const next = all('#rollBtn, #endBtn'); if (go && next.length && (!P.length || Math.random() < .3)) return click(any(next));
    if (P.length) return click(any(P)); if (B.length) return click(any(B)); if (next.length) return click(any(next)); return 'nothing';
  };
  window.__load = async st => { const X = window.__catan, A = X.app; if (!document.querySelector('#sheet').hidden) { document.querySelector('#sheet [data-close]').click(); await new Promise(q => setTimeout(q, 40)); } A.st = JSON.parse(JSON.stringify(st)); A.st.gid = 't' + Math.random(); A.viewer = 0; A.coverFor = -1; A.mode = null; A.robHex = -1; A.logN = st.logN; A.finale = null; X.changed(); clearTimeout(A.botTimer); };`;
const shot = (p, name) => (out ? p.screenshot({ path: path.join(out, name + '.png') }) : null), doing = k => !just || just === k;

const b = await pw.webkit.launch({ headless: true });
const found = {};
for (const [n, opts] of [['phone', { ...pw.devices['iPhone 15'], viewport: { width: 393, height: 659 } }], ['laptop', { viewport: { width: 1280, height: 800 } }]]) {
  if (size && size !== 'both' && size !== n) continue;
  for (const sc of Object.keys(PARTS)) {
    if (only && only !== 'all' && !only.split(',').includes(sc)) continue;
    const errs = [], wrong = {}, note = (L, at) => L.forEach(w => { wrong[w] = wrong[w] || at; });
    const ctx = await b.newContext(opts); await ctx.addInitScript(inPage);
    await ctx.addInitScript(() => { if (!sessionStorage.getItem('s')) { localStorage.setItem('catan.settings', JSON.stringify({ speed: 'test', seats: ['human', 'hard', 'medium', 'easy'], n: 4, x: { on: {}, opt: {} } })); sessionStorage.setItem('s', '1'); } });
    const p = await ctx.newPage(); p.setDefaultTimeout(120000); // a busy laptop
    p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    const url = base.replace(/\/?$/, '/') + '?x=all', fresh = async () => { await p.reload(); await p.waitForFunction(() => window.CatanEngine.X.uis.ep && document.querySelector('#startBtn')); await p.waitForTimeout(150); };
    // 1. Settings
    await p.goto(url + '#home'); await p.click('[data-xgame="ep"]'); await p.click('[data-menu="setup"]'); await p.waitForSelector('#xBox'); await p.waitForSelector('[data-xopt="ep:scenario"]', { state: 'attached' });
    await p.selectOption('[data-xopt="ep:scenario"]', { label: NAME[sc] }); await p.evaluate(() => document.querySelector('#xBox').scrollIntoView({ block: 'center' })); await shot(p, `${sc}-${n}-settings`);
    const line = await p.evaluate(() => document.querySelector('.set-row:has([data-xopt="ep:scenario"]) .sub').textContent);
    check(line.length > 10 && (sc === 's1') === line.includes('2 to 4 players'), `${n} ${sc}: one line about it: ${line}`);
    check(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${n} ${sc}: Settings fit`);
    await p.click('[data-why="x:ep"]'); await p.waitForTimeout(250); await shot(p, `${sc}-${n}-rules`); check((await p.innerText('#sheet')).length > 700, `${n} ${sc}: How to play`); await p.click('#sheet [data-close]'); await p.waitForTimeout(150);
    await p.goto(url + '#play'); await fresh(); await shot(p, `${sc}-${n}-new`);
    if (sc === 's1') { // six seats picked before: this map takes four, and starts
      await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('catan.settings')); s.n = 6; localStorage.setItem('catan.settings', JSON.stringify(s)); }); await fresh();
      await p.click('#startBtn'); await p.waitForTimeout(150); check(await p.evaluate(() => window.__catan.app.st.n) === 4, `${n} s1: six players become four`);
      await p.evaluate(() => { window.__catan.app.st = null; localStorage.removeItem('catan.game'); const s = JSON.parse(localStorage.getItem('catan.settings')); s.n = 4; localStorage.setItem('catan.settings', JSON.stringify(s)); }); await fresh();
    }
    await p.click('#startBtn'); await p.waitForTimeout(150);
    const R = await p.evaluate(() => window.__catan.app.st.rules); check(R.x.ep.scenario === sc && R.vp === E.X.mods.ep.api.SCEN[sc].goal, `${n} ${sc}: the game has what was picked, to ${R.vp} points`);
    // 2. every move by tapping, from real states
    await p.evaluate(() => { window.__watch = true; });
    if (doing('moves')) for (const [i, [seats, want]] of PARTS[sc].entries()) {
      const F = found[sc + i] || (found[sc + i] = find(sc, seats, want));
      for (const k of want) {
        const L = F[k]; if (!L.length) { check(false, `${sc} ${seats}: no state found for ${k}`); continue; }
        const st = L[n === 'phone' ? 0 : L.length - 1];
        const r = await p.evaluate(async ([st, k]) => {
          const X = window.__catan, A = X.app, wrong = {}, wait = ms => new Promise(q => setTimeout(q, ms)), stop = () => clearTimeout(A.botTimer);
          await window.__load(st); await wait(10); const first = window.__see(), taps = [];
          for (let i = 0; i < 1500; i++) {
            const at = A.st; window.__did = []; const t = window.__tap(/end$/.test(k)); taps.push(t); if (!document.querySelector('#sheet').hidden || A.st === at) await wait(t === 'board' ? 0 : 12); stop();
            window.__see().forEach(w => { wrong[w] = 1; });
            if (window.__did.includes(k)) return { ok: true, first, wrong: Object.keys(wrong) };
            if (A.st !== at && A.st.phase !== at.phase || t === 'wait' || t === 'over' || (A.st !== at && !window.CatanEngine.legal(A.st, 0).some(m => window.__sig(m, A.st) === k))) await window.__load(st);
          }
          return { ok: false, taps: taps.slice(-14), first, wrong: Object.keys(wrong), phase: st.phase };
        }, [st, k]);
        check(r.ok, `${n} ${sc} ${seats}: ${k} by tapping${r.ok ? '' : ' ' + JSON.stringify(r)}`); note(r.first.concat(r.wrong), k);
        if (out) { await p.evaluate(st => window.__load(st), st); await p.waitForTimeout(60); await shot(p, `${sc}${i ? '-' + seats : ''}-${n}-${k.replace(/[^\w.]/g, '-')}`); }
      }
    }
    // the longest line under every name: much gold and every track at its end
    if (doing('moves')) for (const [i, [seats, want]] of PARTS[sc].entries()) {
      const F = found[sc + i], k = want.find(q => F[q].length), st = JSON.parse(JSON.stringify(F[k][0])), D = st.x.ep; D.gold = D.gold.map(() => 28); Object.keys(D.track).forEach(q => { D.track[q].pos = D.track[q].pos.map(() => E.X.mods.ep.api.TRACK[q].length - 1); });
      const w = await p.evaluate(async st => { await window.__load(st); await new Promise(q => setTimeout(q, 60)); return window.__see(); }, st); note(w, 'much gold'); check(!w.length, `${n} ${sc} ${seats}: much gold and full tracks fit ${JSON.stringify(w)}`); await shot(p, `${sc}-${seats}-${n}-gold`);
    }
    // 3. sailing a way of several steps, and room for a finger when zoomed in
    if (doing('moves')) {
      const S = found[sc + 'w'] || (found[sc + 'w'] = find(sc, 4, ['ep.step'])['ep.step'][0]);
      const r = await p.evaluate(async st => {
        const X = window.__catan, A = X.app, wait = ms => new Promise(q => setTimeout(q, ms));
        for (let i = 0; i < 80; i++) {
          await window.__load(st); const B = [...document.querySelectorAll('#live line[data-x]')]; if (i >= B.length) break; window.__click(B[i]); await wait(5);
          const b = document.querySelector('[data-xdo="epSail"]'), n = +((b && b.textContent.match(/Sail (\d+)/)) || [])[1]; if (!(n >= 3)) continue;
          const k = A.st.logN; b.click(); await wait(n * 420 + 500); clearTimeout(A.botTimer); return { n, went: A.st.log.filter(e => e.n > k && e.k === 'ep.step' && e.p === 0).length };
        }
        return { n: 0 };
      }, S);
      check(r.n >= 3 && r.went === r.n, `${n} ${sc}: Sail goes the whole way ${JSON.stringify(r)}`);
      const px = await p.evaluate(async st => { await window.__load(st); for (let i = 0; i < 12; i++) document.querySelector('#zoomIn').click(); const m = document.querySelector('#board').getScreenCTM().a, E = window.CatanEngine, V = E.geo(st).V, U = window.__catan.app.U || 44; document.querySelector('#fitBtn').click(); return m; }, S);
      const u = await p.evaluate(() => { const h = document.querySelector('#static .hex polygon, #static .hex path'), b = h.getBBox(); return b.height / 2; });
      check(px * u * .866 >= 40, `${n} ${sc}: zoomed in, neighbouring spots are ${Math.round(px * u * .866)} px apart`);
    }
    // 4. a whole game by tapping
    if (doing('game')) {
      await p.evaluate(() => { const A = window.__catan.app; A.st = null; localStorage.removeItem('catan.game'); }); await fresh(); await p.click('#startBtn'); await p.waitForTimeout(100);
      const run = stop => p.evaluate(async stop => {
        const X = window.__catan, wrong = {}, t0 = Date.now(); let last = null, still = 0;
        while (Date.now() - t0 < 420000) {
          const t = window.__tap(true), walking = document.querySelector('#panel').textContent.includes('Sailing…'); await new Promise(q => setTimeout(q, walking ? 60 : t === 'wait' || !document.querySelector('#sheet').hidden ? 6 : 1));
          window.__see().forEach(w => { wrong[w] = 1; }); const s = X.app.st; if (!s || s.phase === 'over') return { end: 'over', turns: s && s.turns, wrong: Object.keys(wrong) };
          still = s === last ? still + 1 : 0; last = s; if (still > 2500) return { end: 'stuck in ' + s.phase + ' ' + t, wrong: Object.keys(wrong) };
          if (stop && s.turns >= stop && window.CatanEngine.actors(s).includes(0) && document.querySelector('#sheet').hidden) return { end: 'half', wrong: Object.keys(wrong) };
        }
        return { end: 'too long', turns: X.app.st.turns, wrong: Object.keys(wrong) };
      }, stop);
      let g = await run(18); note(g.wrong, 'game');
      if (g.end === 'half') {
        await shot(p, `${sc}-${n}-game`); const was = await p.evaluate(() => window.__catan.app.st.logN);
        await p.reload(); await p.waitForFunction(() => window.__catan && window.__catan.app.st, null, { timeout: 8000 }).catch(() => {});
        check(await p.evaluate(w => { const s = window.__catan.app.st; return !!s && !!s.x.ep && s.logN >= w; }, was), `${n} ${sc}: goes on after a reload`);
        g = await run(0); note(g.wrong, 'game');
      }
      const no = await p.evaluate(() => [...new Set(window.__no || [])]); check(!no.length, `${n} ${sc}: the page offered nothing the rules refuse ${JSON.stringify(no)}`); // since the reload
      check(g.end === 'over', `${n} ${sc}: a whole game by tapping: ${g.end}, ${g.turns} turns`); await p.waitForTimeout(100); await shot(p, `${sc}-${n}-end`);
    }
    check(!errs.length, `${n} ${sc}: no page errors ${JSON.stringify([...new Set(errs)].slice(0, 4))}`);
    check(!Object.keys(wrong).length, `${n} ${sc}: everything fits ${JSON.stringify(wrong)}`);
    await ctx.close();
  }
}
await b.close(); check(ran > 0, 'something was tested');
console.log(bad ? `${bad} FAILED` : 'all passed'); process.exit(bad ? 1 : 0);
