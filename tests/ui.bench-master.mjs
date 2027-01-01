// Master as a level of the Benchmark (docs/master-plan.md, C2), headless. Both widths start with a stored Master series of one game (played here by Hard).
// Laptop: the level comes by itself after the short timing, plays at a fixed number of tables, a reload goes on, the moves are kept, the waits are printed.
// Phone: the level stands there greyed out ("computer only") and nothing of the look-ahead starts, but the stored game opens by its link and replays.
//   node tests/ui.bench-master.mjs <baseUrl> [outDir] [turns]      (serve the folder first)     FAULT=phone|worlds|moves plants a fault it must catch
import { createRequire } from 'node:module';
import path from 'node:path';
import os from 'node:os';
const require = createRequire(import.meta.url);
const pw = require(path.join(os.homedir(), '.claude/tools/node_modules/playwright'));
const [base, out, turns] = process.argv.slice(2), FAULT = process.env.FAULT || '';
let bad = 0;
const check = (ok, msg) => { console.log((ok ? 'PASS ' : 'FAIL ') + msg); if (!ok) bad++; };
const shot = (p, name) => (out ? p.screenshot({ path: path.join(out, name) }) : null);
const overflow = p => p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
const visible = (p, sel) => p.evaluate(s => { const e = document.querySelector(s); if (!e) return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.top >= 0 && r.bottom <= innerHeight && r.right <= innerWidth; }, sel);
const levels = p => p.evaluate(() => [...document.querySelectorAll('[data-blv]')].map(x => x.textContent));
const chips = p => p.evaluate(() => [...document.querySelectorAll('.opp .lv')].map(e => e.textContent).join(','));
const keys = p => p.evaluate(() => { const m = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (/^catan\.bench\./.test(k)) m[k] = localStorage.getItem(k); } return m; });
// plays your moves at once; between two of your turns it adds up the time in which you had nothing to do (as tests/ui.look.mjs)
const play = (p, n) => p.evaluate(n => new Promise(res => {
  const C = window.__catan, t0 = performance.now(), g0 = C.current().g.turns, waits = []; let wait = 0, last = t0, was = true, first = true;
  const iv = setInterval(() => {
    const now = performance.now(), c = C.current(), dt = now - last; last = now;
    if (!c || c.g.phase === 'over' || c.g.turns >= g0 + n || now - t0 > 900000) { clearInterval(iv); res({ phase: c && c.g.phase, turns: c && c.g.turns, waits }); return; }
    const mine = (c.g.phase === 'setup' ? c.g.order[c.g.step] : c.g.turn) === c.seat;
    if (mine) { if (!was) { if (!first) waits.push(Math.round(wait)); first = false; } wait = 0; } was = mine;
    if (c.toAct.includes(c.seat)) { try { const s = JSON.parse(JSON.stringify(C.app.st)); s.players[c.seat].level = 'hard'; C.act(window.CatanAI.choose(s, c.seat, Math.random)); } catch (e) {} } else wait += dt;
  }, 10);
}), n);

// a stored series: deal 1 played to the end by Hard in every seat, as the page writes it
const BN = require('../js/bench.js'), EN = require('../js/engine.js'), AI = require('../js/ai.js'), L = require('../js/gamelog.js'), F = require('./bench-fixture.cjs'), { MASTER } = require('../js/own/look-client.js');
const LV = BN.masterId(MASTER.tag), BUILD = BN.masterTag(MASTER.tag), store = F.memStore(), rng = F.rngOf(7), copy = x => JSON.parse(JSON.stringify(x)), acts = [];
BN.startSeries(store, LV); let st = BN.newGame(EN, 1, LV); L.track(st);
while (st.phase !== 'over') { const p = EN.actors(st)[0], s = copy(st); s.players[p].level = 'hard'; const a = AI.choose(s, p, rng); st = EN.apply(copy(st), p, a); acts.push([p, a]); L.track(st); }
BN.finish(store, LV, { E: EN, st, deal: 1, build: BUILD, actions: acts, det: L.details(st, 0, st.lk), t: 1 });
if (FAULT === 'moves') { const r = store.get(BN.replayKey(LV, 1)); r.actions.splice(40, 1); store.set(BN.replayKey(LV, 1), r); }
const end = [0, 1, 2, 3].map(i => EN.vp(st, i)).join(','), hard = { v: 1, level: 'hard', series: [{ n: 1, games: [{ deal: 1, build: 'hard@5', won: true, place: 1, vp: 10, t: 1, x: { got: 50 }, turns: 60 }] }] };

for (const [n, opts, eng] of [['phone', { ...pw.devices['iPhone 15'], viewport: { width: 393, height: 659 } }, 'webkit'], ['laptop', { viewport: { width: 1280, height: 800 } }, 'chromium']]) {
  const b = await pw[eng].launch({ headless: true }), ctx = await b.newContext(opts), seed = { ...store.m, 'catan.bench.hard': JSON.stringify(hard), 'catan.settings': JSON.stringify({ speed: 'fast', wait: 'never' }) };
  if (FAULT === 'phone' && n === 'phone') seed['catan.ahead'] = '1';
  await ctx.addInitScript(m => {
    try { if (!sessionStorage.getItem('seeded')) { localStorage.clear(); for (const k in m) localStorage.setItem(k, m[k]); sessionStorage.setItem('seeded', '1'); } } catch (e) {}
    const W0 = window.Worker; window.__far = []; window.__asked = []; window.__all = 0;
    window.Worker = function (url, o) { const w = new W0(url, o), post = w.postMessage.bind(w); window.__all++; if (/look-lead/.test(url)) { window.__far.push(w); w.postMessage = (...a) => { if (a[0].budget) window.__asked.push(a[0].budget.worlds || 0); post(...a); }; w.addEventListener('message', ev => { const d = ev.data || {}; if (d.looks) d.looks.forEach(l => window.__looks.push(l)); }); } return w; }; window.__looks = [];
  }, seed);
  const p = await ctx.newPage(), errs = [], warns = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('response', r => { if (r.status() >= 400) errs.push(r.status() + ' ' + r.url()); });
  p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); if (m.type() === 'warning') warns.push(m.text()); });
  await p.goto(base + '#bench'); await p.waitForTimeout(700); const first = await levels(p);
  if (n === 'phone') {
    await p.waitForTimeout(6000); const l = await levels(p); check(l[l.length - 1] === 'Master (computer only)' && l.includes('Hard') && await p.evaluate(() => [...document.querySelectorAll('[data-blv]')].pop().disabled), `phone: levels ${l.join(', ')}`);
    check(await p.evaluate(() => !window.__far.length), 'phone: nothing of the look-ahead started'); check(!(await overflow(p)), 'phone: no sideways overflow (Benchmark page)'); await shot(p, 'bench-master-phone.png');
  } else {
    check(!first.includes('Master'), `laptop: before the timing ${first.join(', ')}`); const t = Date.now(); let l; while (!(l = await levels(p)).includes('Master') && Date.now() - t < 30000) await p.waitForTimeout(100);
    check(l[l.length - 1] === 'Master', `laptop: after ${((Date.now() - t) / 1000).toFixed(1)} s ${l.join(', ')}`);
  }
  // the stored game: by its link, without a computer
  const all0 = await p.evaluate(() => window.__all); await p.evaluate(h => { location.hash = h; }, `#series-${LV}:1`); await p.waitForTimeout(500); const head = await p.evaluate(() => (document.querySelector('.pg-series .head') || {}).innerText || '');
  check(/Benchmark Master/.test(head), `${n}: the series opens by its link: ${head.replace(/\s+/g, ' ')}`); check(!(await overflow(p)), `${n}: no sideways overflow (series)`); await shot(p, `bench-master-${n}-series.png`);
  await p.click('[data-review]'); await p.waitForSelector('#rvSlider'); await p.evaluate(() => { const s = document.querySelector('#rvSlider'); s.value = s.max; s.dispatchEvent(new Event('input', { bubbles: true })); }); await p.waitForTimeout(500);
  const rv = await p.evaluate(() => { const C = window.__catan, r = C.app.rv, s = r.steps ? (r.steps.list || r.steps)[r.i] : null, g = s && (s.st || s); return { max: +document.querySelector('#rvSlider').max, over: g && g.phase, chips: [...document.querySelectorAll('.opp .lv')].map(e => e.textContent).join(','), vp: g && g.players ? g.players.map((_, i) => window.CatanEngine.vp(g, i)).join(',') : null }; });
  check(rv.max > 20 && (rv.vp === null || rv.vp === end) && rv.chips === 'Master,Master,Master', `${n}: the replay runs to the end: ${JSON.stringify(rv)}, want ${end}`);
  check(await p.evaluate(() => window.__all) === all0, `${n}: no computer was started for it`); check(!(await overflow(p)), `${n}: no sideways overflow (replay)`); await shot(p, `bench-master-${n}-replay.png`);
  if (n === 'laptop') {
    await p.evaluate(() => { location.hash = '#bench'; }); await p.waitForTimeout(400); const kept = await keys(p); await p.click(`[data-blv="${LV}"]`); await p.waitForTimeout(300);
    const bx = await p.evaluate(() => [document.querySelector('.pg-bench').innerText.replace(/\s+/g, ' '), document.querySelector('#benchBtn').textContent]); check(/3 Master computers/.test(bx[0]) && /Series 1 1\/10/.test(bx[0]) && bx[1] === 'Play', `laptop: ${bx.join(' | ')}`);
    check(await visible(p, '#benchSeg') && await visible(p, '#benchBtn'), 'laptop: levels and Play on screen without scrolling'); check(!(await overflow(p)), 'laptop: no sideways overflow (Benchmark page)');
    const cut = await p.evaluate(() => { const s = document.querySelector('#benchSeg').getBoundingClientRect(); return [...document.querySelectorAll('[data-blv]')].filter(b => b.getBoundingClientRect().right > s.right + 0.5).map(b => b.textContent); }); check(!cut.length, `laptop: every level fits ${cut.join(', ')}`); await shot(p, 'bench-master-laptop.png');
    await p.click('#benchBtn'); await p.waitForTimeout(400); const s = await p.evaluate(() => { const A = __catan.app; return [A.bench.level, A.bench.deal, A.bench.build, A.st.players.map(P => P.ahead || 0).join('')]; });
    check(JSON.stringify(s) === JSON.stringify([LV, 2, BUILD, '0111']) && await chips(p) === 'Master,Master,Master', `laptop: game 2 of the series: ${s.join(' ')}, ${await chips(p)}`);
    const r1 = await play(p, +turns || 12); await shot(p, 'bench-master-laptop-game.png'); const at = await p.evaluate(() => [__catan.app.st.logN, __catan.app.rec.length]);
    await p.reload(); await p.waitForTimeout(1200); await p.evaluate(() => __catan.goTab('play')); await p.waitForTimeout(300); const back = await p.evaluate(() => [__catan.app.st.logN, __catan.app.rec.length, __catan.app.bench && __catan.app.bench.level]);
    check(back[0] >= at[0] && back[1] >= at[1] && back[2] === LV, `laptop: a reload goes on: ${at} -> ${back}`); const asked1 = await p.evaluate(() => window.__asked.length);
    const r2 = await play(p, 8), w = await p.evaluate(() => [window.__asked, window.__looks.map(l => l[1]), window.__looks.filter(l => l[5]).length]), want = FAULT === 'worlds' ? 32 : BN.WORLDS;
    check(w[0].length > 5 && w[0].every(x => x === want) && Math.max(...w[1]) === want && !w[2], `laptop: ${w[0].length} questions (${asked1} at once), ${w[1].length} looks, most tables ${Math.max(...w[1])}, cut short ${w[2]}`);
    const W = r1.waits.concat(r2.waits); check(W.length > 1 && Math.max(...W) < 15000, `laptop: waits between your turns, ms: ${W.join(' ')}`);
    check(await chips(p) === 'Master,Master,Master' && !warns.length, `laptop: no fallbacks (${await chips(p)}) ${warns.slice(0, 2).join(' / ')}`);
    await p.click('#quitBtn'); await p.waitForTimeout(300); await p.click('#benchLater'); await p.waitForTimeout(400); const now = await keys(p), g = JSON.parse(now[`catan.bench.${LV}.game`]);
    check(g.deal === 2 && g.level === LV && g.actions.length > 10 && !g.fell, `laptop: set aside with its ${g.actions.length} moves`);
    const same = BN.replay(EN, g), bare = x => { const y = copy(x); ['lk', 'gid', 'sl', 'hist', 'histVp'].forEach(k => delete y[k]); return JSON.stringify(y); }; check(bare(same) === bare(g.st), 'laptop: the saved moves rebuild the saved game');
    check(Object.keys(kept).filter(k => k !== 'catan.bench.pick').every(k => now[k] === kept[k]), 'laptop: every other saved Benchmark key is unchanged');
  }
  check(!errs.length, `${n}: no console errors ${errs.slice(0, 3).join(' | ')}`);
  await b.close();
}
console.log(bad ? bad + ' FAILED' : 'ALL PASS');
process.exit(bad ? 1 : 0);
