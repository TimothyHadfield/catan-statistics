// Benchmark vs an older Expert, headless WebKit (Tim 2026-12-20: a series is finished against the version it started
// with; js/bench.js KEPT). Seeds a half-done Expert v3.2 series (5/10), opens the Benchmark, checks the v3.2 level is
// there and playable (not "incomplete"), plays its game 6 for a while (your seat by Hard's choice) and checks every
// Expert question names v3.2 (+ its switch notrade), no worker errors, think time p95 <= 1.5 s, saves untouched.
// Laptop: the same with game 6 already started (Resume).
//   node tests/ui.bench-versions.mjs <baseUrl> [outDir]      (serve the folder first)
import { createRequire } from 'node:module';
import path from 'node:path';
import os from 'node:os';
const require = createRequire(import.meta.url);
const pw = require(path.join(os.homedir(), '.claude/tools/node_modules/playwright'));
const [base, out] = process.argv.slice(2);
let bad = 0;
const check = (ok, msg) => { console.log((ok ? 'PASS ' : 'FAIL ') + msg); if (!ok) bad++; };
const shot = (p, name) => (out ? p.screenshot({ path: path.join(out, name) }) : null);
const playOut = (p, untilTurns) => p.evaluate(n => new Promise(res => {
  const C = window.__catan, t0 = Date.now();
  const iv = setInterval(() => {
    const c = C.current();
    if (!c || c.g.phase === 'over' || (n && c.g.turns >= n) || Date.now() - t0 > 240000) { clearInterval(iv); res(c ? c.g.turns : null); return; }
    if (c.toAct.includes(c.seat)) { try { const s = JSON.parse(JSON.stringify(C.app.st)); s.players[c.seat].level = 'hard'; C.act(window.CatanAI.choose(s, c.seat, Math.random)); } catch (e) {} }
  }, 10);
}), untilTurns || 0);
const visible = (p, sel) => p.evaluate(s => { const e = document.querySelector(s); if (!e) return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.top >= 0 && r.bottom <= innerHeight && r.right <= innerWidth; }, sel);
const overflow = p => p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
const LV = 'expert-v3.2', BUILD = 'expert@v3.2/b32/s0/neutral';

const b = await pw.webkit.launch({ headless: true });
for (const [n, opts, resume] of [['phone', { ...pw.devices['iPhone 15'], viewport: { width: 393, height: 659 } }, false], ['laptop', { viewport: { width: 1280, height: 800 } }, true]]) {
  const ctx = await b.newContext(opts);
  const BN = require('../js/bench.js'), EN = require('../js/engine.js'), seed = {};
  const g = d => ({ deal: d, build: BUILD, won: d === 2, place: d === 2 ? 1 : 3, vp: 7, t: 1, x: { got: 50, town: 3 } });
  seed['catan.bench.' + LV] = { v: 1, level: LV, series: [{ n: 1, games: [1, 2, 3, 4, 5].map(g) }] };
  if (resume) { const st = BN.newGame(EN, 6, LV); st.gid = 'x6'; seed['catan.bench.' + LV + '.game'] = { deal: 6, level: LV, build: BUILD, st, actions: [] }; }
  seed['catan.settings'] = { speed: 'test' };
  await ctx.addInitScript(m => { try { if (!sessionStorage.getItem('seeded')) { localStorage.clear(); for (const k in m) localStorage.setItem(k, JSON.stringify(m[k])); sessionStorage.setItem('seeded', '1'); } } catch (e) {} }, seed);
  // watch the Expert worker: what each question asks for, how long the answer takes, worker errors
  await ctx.addInitScript(() => {
    const W0 = window.Worker; window.__xq = [];
    window.Worker = function (url, o) {
      const w = new W0(url, o), sent = new Map(); if (!/expert-worker/.test(url)) return w; // on a laptop the page also times itself for Master, in a worker of its own
      const post = w.postMessage.bind(w);
      w.postMessage = m => { sent.set(m.id, { t: performance.now(), knobs: m.knobs }); post(m); };
      w.addEventListener('message', ev => { const d = ev.data || {}, s = sent.get(d.id); if (s) window.__xq.push({ ms: performance.now() - s.t, knobs: s.knobs, error: d.error || null, by: d.a ? 'expert' : 'none' }); });
      return w;
    };
  });
  const p = await ctx.newPage(); const errs = [], reqs = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  ctx.on('request', r => reqs.push(r.url()));
  await p.goto(base + '#bench'); await p.waitForTimeout(1500);
  const XV = await p.evaluate(() => CatanExpert.VERSION);
  const seg = await p.evaluate(() => [...document.querySelectorAll('[data-blv]')].map(x => x.dataset.blv));
  check(seg.includes(LV) && seg.includes('expert-' + XV) && seg.indexOf(LV) < seg.indexOf('expert-' + XV), `${n}: levels ${seg.join(' ')}`);
  const masters = await p.evaluate(() => CatanLookClient.MASTER.weights); // the only ones allowed here: a laptop loads them to time itself for Master, a phone never
  check(!reqs.some(u => /nets\/expert-net-w/.test(u) && (n === 'phone' || !u.includes(`expert-net-w-${masters}.js`))), `${n}: no old weights loaded before its game`);
  await p.click(`[data-blv="${LV}"]`); await p.waitForTimeout(200);
  const bx = await p.evaluate(() => ({ box: document.querySelector('.bench-row').innerText.replace(/\s+/g, ' '), btn: document.querySelector('#benchBtn').textContent, rows: [...document.querySelectorAll('.ser-row')].map(r => r.innerText.replace(/\s+/g, ' ').trim()) }));
  check(/Benchmark Expert v3\.2/.test(bx.box) && bx.btn === (resume ? 'Resume' : 'Play') && bx.rows.some(r => /^Series 1 5\/10/.test(r)) && !bx.rows.some(r => /incomplete/.test(r)), `${n}: v3.2 picked: ${bx.box} | ${bx.btn} | ${bx.rows.join(' | ')}`);
  check(await visible(p, '#benchSeg') && await visible(p, '#benchBtn'), `${n}: level picker and ${bx.btn} on screen without scrolling`);
  check(!(await overflow(p)), `${n}: no horizontal overflow (Benchmark page)`);
  await shot(p, `bench-v32-${n}.png`);
  const cut = await p.evaluate(() => { const s = document.querySelector('#benchSeg').getBoundingClientRect(); return [...document.querySelectorAll('[data-blv]')].filter(b => b.getBoundingClientRect().right > s.right + 0.5).map(b => b.textContent); });
  check(!cut.length, `${n}: every level fits in the picker ${cut.join(', ')}`);
  await p.click('#benchBtn'); await p.waitForTimeout(600);
  const s = await p.evaluate(() => ({ lv: __catan.app.bench && __catan.app.bench.level, deal: __catan.app.bench && __catan.app.bench.deal, build: __catan.app.bench && __catan.app.bench.build, levels: __catan.app.st.players.map(P => P.level).slice(1).join(','), bar: (document.querySelector('.netbar .grow') || {}).textContent }));
  check(s.lv === LV && s.deal === 6 && s.build === BUILD && s.levels === 'expert,expert,expert' && /Benchmark 6\/10/.test(s.bar || ''), `${n}: v3.2 game 6: ${JSON.stringify(s)}`);
  await shot(p, `bench-v32-${n}-game.png`);
  const turns = await playOut(p, n === 'phone' ? 16 : 6);
  const xq = await p.evaluate(() => window.__xq);
  const ms = xq.map(q => q.ms).sort((x, y) => x - y), p95 = ms.length ? ms[Math.min(ms.length - 1, Math.floor(ms.length * 0.95))] : NaN;
  check(xq.length > 20 && xq.every(q => q.knobs && q.knobs.ver === 'v3.2' && JSON.stringify(q.knobs.exp) === '["v3","notrade"]'), `${n}: ${xq.length} Expert moves over ${turns} turns, every one asked of v3.2 + notrade`);
  check(xq.every(q => !q.error && q.by === 'expert'), `${n}: no worker errors (${xq.filter(q => q.error).map(q => q.error).slice(0, 2).join(' | ')})`);
  check(p95 <= 1500, `${n}: Expert move p95 ${Math.round(p95)} ms (max ${Math.round(ms[ms.length - 1])} ms, median ${Math.round(ms[Math.floor(ms.length / 2)])} ms)`);
  console.log(`INFO ${n}: weights request seen by the browser: ${reqs.filter(u => /nets\//.test(u)).map(u => u.replace(/^.*\/js\//, 'js/')).join(', ') || 'none (worker requests may not be reported)'}`);
  await p.click('#quitBtn'); await p.waitForTimeout(300); await p.click('#benchLater'); await p.waitForTimeout(400);
  check(await p.evaluate(lv => { const S = JSON.parse(localStorage.getItem('catan.bench.' + lv)), g = JSON.parse(localStorage.getItem('catan.bench.' + lv + '.game')); return S.series.length === 1 && S.series[0].games.length === 5 && g.deal === 6 && g.level === lv && g.actions.length > 0; }, LV), `${n}: series still 5/10, game 6 saved under ${LV} with its moves`);
  check(!errs.length, `${n}: no page errors ${errs.slice(0, 3).join(' | ')}`);
  await ctx.close();
}
await b.close();
console.log(bad ? `${bad} FAILED` : 'ALL PASS');
process.exit(bad ? 1 : 0);
