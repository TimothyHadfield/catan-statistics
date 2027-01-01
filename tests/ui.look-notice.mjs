// The notice that waits for OK (js/notice.js, default setting) and the 15 s clock of Master (js/own/look-clock.js), on the real page, headless.
// A computer does something to you early in a round; the notice stays open for 20 s. The same position is played with no waiting. What counts:
// the time left that the page gives the first question afterwards (must be the same, not less and not more), the tables a look, moves Master
// didn't make itself, and how long the rest of the round takes.
//   node tests/ui.look-notice.mjs <baseUrl> [outDir] [lost]      (serve the folder first; lost = planted fault: held time is not given back)
import { createRequire } from 'node:module';
import path from 'node:path';
import os from 'node:os';
const require = createRequire(import.meta.url), pw = require(path.join(os.homedir(), '.claude/tools/node_modules/playwright'));
const E = require('../js/engine.js'), AI = require('../js/ai.js'), [base, , fault] = process.argv.slice(2), HOLD = 20000, copy = o => JSON.parse(JSON.stringify(o));
const rng = a => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
let bad = 0; const check = (ok, msg) => { console.log((ok ? 'PASS ' : 'FAIL ') + msg); if (!ok) bad++; };
// games of four Hard computers up to a move of seat 1, which plays right after you (seat 0), that does `want` to you
function find(want, seed) {
  for (; seed < 400; seed++) {
    const r = rng(seed); let st = E.newGame(['You', 'Blue', 'White', 'Orange'].map(name => ({ name, kind: 'cpu', level: 'hard' })), {}, seed);
    for (let i = 0; i < 1500 && st.phase !== 'over'; i++) {
      const p = E.actors(st)[0], mv = AI.choose(st, p, r), was = copy(st), n = st.logN; st = E.apply(st, p, mv);
      if (p === 1 && was.turn === 1 && was.turns > 20 && was.turns < 45 && st.phase !== 'over' && want(st, st.log.filter(e => e.n > n))) { was.players.forEach((P, k) => { if (k) Object.assign(P, { level: 'expert', ahead: 1 }); else P.kind = 'human'; }); was.gid = 'n' + seed; was.v = 1; return { was, mv, seed }; }
    }
  }
  throw new Error('no such game');
}
const robbed = (st, L) => L.some(e => e.k === 'robber' && e.from === 0 && e.r >= 0) && E.actors(st)[0] === 1;
const seven = (st, L) => st.phase === 'discard' && L.some(e => e.k === 'roll') && st.discard[0] > 0 && Object.keys(st.discard).length === 1;
const A = find(robbed, 1), B = find(robbed, A.seed + 1), C7 = find(seven, 1);
const b = await pw.chromium.launch({ headless: true });
// how: 'held' = OK after 20 s; 'answer' = your answer (and with it the notice) after 20 s; 'quick' = your answer at once, which leaves the notice open, OK after 20 s; 'free' = nobody waits
async function round(s, how) {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } }), warns = []; if (fault === 'lost') await ctx.route(/js\/app\.js/, async r => { const q = await r.fetch(), t = await q.text(), u = t.replace('app.clock.longer(held)', '0'); if (u === t) throw new Error('nothing planted'); await r.fulfill({ response: q, body: u }); });
  await ctx.addInitScript(free => {
    if (sessionStorage.getItem('seeded')) return; sessionStorage.setItem('seeded', '1'); localStorage.clear(); localStorage.setItem('catan.settings', JSON.stringify(Object.assign({ speed: 'fast', n: 4 }, free ? { wait: 'never' } : {}))); localStorage.setItem('catan.ahead', '1');
  }, how === 'free');
  await ctx.addInitScript(() => {
    const W0 = window.Worker; window.__asked = []; window.__looks = [];
    window.Worker = function (url, o) { const w = new W0(url, o); if (/look-lead/.test(url)) { const post = w.postMessage.bind(w); w.postMessage = (m, ...x) => { if (m && m.budget) window.__asked.push({ at: performance.now(), left: m.budget.left, seat: m.seat }); return post(m, ...x); }; w.addEventListener('message', ev => { const d = ev.data || {}; if (d.looks) d.looks.forEach(l => window.__looks.push(l)); }); } return w; };
  });
  const p = await ctx.newPage(); p.on('pageerror', e => { check(false, 'page error ' + e.message); }); p.on('console', m => { if (m.type() === 'warning') warns.push(m.text()); }); p.setDefaultTimeout(120000);
  await p.goto(base + '#play'); await p.waitForFunction(() => window.__catan);
  await p.evaluate(g => { const C = __catan; C.app.st = JSON.parse(g); C.app.logN = C.app.st.logN; C.goTab('play'); C.changed(); }, JSON.stringify(s.was)); // Master starts here and is asked, so the clock runs
  await p.waitForFunction(() => window.__asked.length > 0);
  if (process.env.TRACE) await p.evaluate(() => { const c = __catan.app.clock, t = () => Math.round(performance.now()); window.__tr = [['start', t(), Math.round(c.spent(performance.now()))]]; for (const k of ['go', 'stop', 'longer', 'budget']) { const f = c[k]; c[k] = (...a) => { const r = f(...a); window.__tr.push([k, t(), Math.round(c.spent(performance.now())), k === 'longer' ? Math.round(a[0]) : k === 'budget' ? Math.round(r.left) : !!document.querySelector('#notice')]); return r; }; } });
  await p.waitForTimeout(1500);
  const r = await p.evaluate(([g, mv, how, hold]) => new Promise(res => {
    const C = __catan, me = () => { const c = C.current(); if (!c || !c.toAct.includes(0)) return; const q = JSON.parse(JSON.stringify(C.app.st)); q.players[0].level = 'hard'; try { C.act(window.CatanAI.choose(q, 0, Math.random)); } catch (e) { /* again in 10 ms */ } };
    const ok = () => { const k = document.querySelector('#notice [data-nt="ok"]'); if (k) k.click(); return !!k; };
    C.app.held = 0; ok(); /* loading the table opened a notice of its own: closed here, its wait not given back, so that only the 20 s count */
    clearTimeout(C.app.botTimer); C.app.st = JSON.parse(g); C.app.logN = C.app.st.logN; C.app.farJob = null; C.render(); clearTimeout(C.app.botTimer); // the thinking before the forced move is over: the round's clock went on
    const t0 = performance.now(); window.__asked.length = 0; window.__looks.length = 0; C.app.st = C.E.apply(C.app.st, 1, mv); C.changed(); let open = false, opened = 0, free = 0, after = 0, used = null;
    const iv = setInterval(() => {
      const now = performance.now(), held = how !== 'free' && !free; if (!after && window.__asked.length) { after = now; used = C.app.clock.spent(now); }
      if (held) {
        open = open || !!document.querySelector('#notice'); if (open && !opened) opened = now;
        if (how === 'quick') me(); if (now - t0 > hold) { if (how === 'answer') me(); else ok(); free = now; } return;
      }
      if (how !== 'free') ok(); me(); const c = C.current(), g = c.g;
      if (g.phase === 'over' || g.turn === 0 || now - t0 > 90000) { clearInterval(iv); res({ open, held: Math.round((free || t0) - t0), askedWhileHeld: free ? window.__asked.filter(a => a.at < free - 50).length : 0, left: window.__asked.length ? Math.round(window.__asked[0].left) : null, asked: window.__asked.length, used: Math.round(used), rest: Math.round(now - (free || t0)), worlds: window.__looks.map(l => l[1]), ended: g.turn === 0 || g.phase === 'over' }); }
    }, 10);
  }), [JSON.stringify(s.was), s.mv, how, HOLD]);
  if (process.env.TRACE) console.log(how, JSON.stringify(await p.evaluate(() => window.__tr.slice(0, 14)))); await ctx.close(); r.fell = warns.filter(w => /look-ahead|fell back/.test(w)).length; r.mean = r.worlds.length ? r.worlds.reduce((x, y) => x + y, 0) / r.worlds.length : 0; return r;
}
const line = r => `time left ${r.left} ms, ${r.asked} questions, ${r.worlds.length} looks of ${r.mean.toFixed(1)} tables, ${r.fell} not its own, rest of the round ${(r.rest / 1000).toFixed(1)} s`;
for (const [name, s, hows] of [['robbed (game ' + A.seed + ')', A, ['held']], ['robbed (game ' + B.seed + ')', B, ['held']], ['a 7, you give back cards (game ' + C7.seed + ')', C7, ['answer', 'quick']]]) {
  const free = await round(s, 'free'); console.log(`     ${name}, nobody waits: ${line(free)}`); check(free.ended && free.left > 5000 && !free.fell, `${name}: the round without a wait is a fair measure`);
  for (const how of hows) {
    const r = await round(s, how); console.log(`     ${name}, ${how}: ${line(r)}`);
    check(r.open && r.held >= HOLD && !r.askedWhileHeld && r.ended, `${name}, ${how}: the notice was open for ${(r.held / 1000).toFixed(1)} s and Master waited`);
    check(r.left !== null && r.left > free.left - 700, `${name}, ${how}: no time lost (${r.left} ms left, ${free.left} without the notice)`);
    check(r.left !== null && r.left < free.left + 700, `${name}, ${how}: no time gained, so the round keeps its 15 s`);
    check(!r.fell && r.mean > 0.6 * free.mean, `${name}, ${how}: Master plays on as strongly (${r.mean.toFixed(1)} tables a look, ${free.mean.toFixed(1)} without the notice, ${r.fell} moves not its own)`);
    check(r.rest < 15000, `${name}, ${how}: the rest of the round is under 15 s`);
  }
}
await b.close(); console.log(bad ? bad + ' FAILED' : 'ALL PASS'); process.exit(bad ? 1 : 0);
