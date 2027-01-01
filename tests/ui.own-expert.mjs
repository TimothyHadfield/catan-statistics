// Expert v5.2 on the page, headless WebKit at 393 px and 1280 px: the seat menu says which Expert plays (v5.2 where it was
// trained, v4.2 with a house rule it wasn't), a whole game vs 3 v5.2 with a reload in the middle, no fallbacks, how long a move
// takes, v4.2 and v5.2 in the Benchmark on the same board, and a series half played
// against v5.1 going on against v5.1.
//   node tests/ui.own-expert.mjs <baseUrl> [outDir] [phone|laptop]      (serve the folder first)
import { createRequire } from 'node:module';
import path from 'node:path';
import os from 'node:os';
const require = createRequire(import.meta.url);
const pw = require(path.join(os.homedir(), '.claude/tools/node_modules/playwright'));
const [base, out, only] = process.argv.slice(2);
let bad = 0;
const check = (ok, msg) => { console.log((ok ? 'PASS ' : 'FAIL ') + msg); if (!ok) bad++; };
const shot = (p, name) => (out ? p.screenshot({ path: path.join(out, name) }) : null);
const q = (a, f) => a[Math.min(a.length - 1, Math.floor(f * a.length))];
const overflow = p => p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
const play = (p, turns) => p.evaluate(n => new Promise(res => {
  const C = window.__catan, t0 = Date.now();
  const iv = setInterval(() => {
    const c = C.current(); if (!c || c.g.phase === 'over' || (n && c.g.turns >= n) || Date.now() - t0 > 400000) { clearInterval(iv); res(c ? [c.g.phase, c.g.turns] : null); return; }
    if (c.toAct.includes(c.seat)) { try { const s = JSON.parse(JSON.stringify(C.app.st)); s.players[c.seat].level = 'hard'; C.act(window.CatanAI.choose(s, c.seat, Math.random)); } catch (e) {} }
  }, 10);
}), turns || 0);
const chips = p => p.evaluate(() => [...document.querySelectorAll('.opp .lv')].map(e => e.textContent).join(','));

const b = await pw.webkit.launch({ headless: true });
for (const [n, opts] of [['phone', { ...pw.devices['iPhone 15'], viewport: { width: 393, height: 659 } }], ['laptop', { viewport: { width: 1280, height: 800 } }]]) {
  if (only && only !== n) continue;
  const ctx = await b.newContext(opts);
  await ctx.addInitScript(() => {
    try { if (!sessionStorage.getItem('seeded')) { localStorage.clear(); localStorage.setItem('catan.settings', JSON.stringify({ speed: 'test', n: 4, seats: ['human', 'expert', 'expert', 'expert', 'medium', 'medium'] })); localStorage.setItem('catan.bench.expert-v5.1', JSON.stringify({ v: 1, level: 'expert-v5.1', series: [{ n: 1, games: [1, 2, 3, 4, 5].map(d => ({ deal: d, build: 'expert@v5.1/s30m', won: d === 2, place: d === 2 ? 1 : 3, vp: 7, t: 1, x: { got: 50, town: 3 } })) }] })); sessionStorage.setItem('seeded', '1'); } } catch (e) {}
    const W0 = window.Worker; window.__xt = [];
    window.Worker = function (url, o) {
      const w = new W0(url, o), t = new Map(), post = w.postMessage.bind(w);
      w.postMessage = d => { if (d && d.id && d.view) t.set(d.id, [performance.now(), d]); post(d); };
      w.addEventListener('message', ev => { const s = t.get(ev.data && ev.data.id); if (s) window.__xt.push({ rt: performance.now() - s[0], think: ev.data.ms, own: !!s[1].own, seen: s[1].notes && s[1].notes.seen, ver: ev.data.ver || null, bad: ev.data.error || ev.data.fell || null }); });
      return w;
    };
    let last = performance.now(); window.__gap = 0; const tick = () => { const now = performance.now(); if (window.__on) window.__gap = Math.max(window.__gap, now - last); last = now; requestAnimationFrame(tick); }; requestAnimationFrame(tick);
  });
  const p = await ctx.newPage(); const errs = [], warns = [];
  p.on('pageerror', e => errs.push(e.message));
  p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); if (m.type() === 'warning' && /Expert/.test(m.text())) warns.push(m.text()); });
  await p.goto(base + '#play'); await p.waitForTimeout(1200);
  const opt = () => p.evaluate(() => document.querySelector('select[data-seat="1"] option:checked').textContent);
  check(await opt() === 'Computer · Expert v5.2', `${n}: seat menu: ${await opt()}`);
  await p.evaluate(() => document.querySelector('select[data-seat="3"]').scrollIntoView({ block: 'center' })); await shot(p, `own-${n}-newgame.png`);
  check(!(await overflow(p)), `${n}: no sideways overflow (new game)`);
  await p.click('#startBtn'); await p.waitForTimeout(500);
  check(await chips(p) === 'E v5.2,E v5.2,E v5.2', `${n}: the table shows ${await chips(p)}`);
  await p.evaluate(() => { window.__on = true; });
  await play(p, 24); await p.waitForTimeout(300); await shot(p, `own-${n}-game.png`);
  check(!(await overflow(p)), `${n}: no sideways overflow (game)`);
  const before = await p.evaluate(() => ({ xt: window.__xt, gap: window.__gap, n: __catan.app.st.logN, saved: JSON.parse(localStorage.getItem('catan.own'))[0] }));
  await p.reload(); await p.waitForTimeout(1200);
  await p.evaluate(() => __catan.goTab('play')); await p.waitForTimeout(500);
  const back = await p.evaluate(() => ({ n: __catan.app.st && __catan.app.st.logN, first: window.__xt[0] || null }));
  check(back.n >= before.n && back.n - before.n < 60, `${n}: reload in the middle goes on (log ${before.n} -> ${back.n})`);
  const end = await play(p); await p.waitForTimeout(500); await shot(p, `own-${n}-end.png`);
  check(end && end[0] === 'over', `${n}: game played to the end, ${end && end[1]} turns`);
  const after = await p.evaluate(() => window.__xt), xt = before.xt.concat(after), rt = xt.map(x => x.rt).sort((a, c) => a - c);
  check(xt.length > 80 && xt.every(x => x.own && x.ver === 'v5.2' && !x.bad), `${n}: ${xt.length} moves, all by v5.2`);
  check(after[0].seen >= before.saved.seats[1].seen, `${n}: the notes went on after the reload`);
  check(!warns.length, `${n}: no fallbacks ${warns.slice(0, 2).join(' / ')}`);
  console.log(`${n}: a move p50 ${q(rt, 0.5).toFixed(0)} p95 ${q(rt, 0.95).toFixed(0)} max ${rt[rt.length - 1].toFixed(0)} ms (the first one waits for the weights); longest the page stood still ${before.gap.toFixed(0)} ms`);
  check(q(rt, 0.95) < 1000, `${n}: 95% of moves under 1 s`);
  const tag = await p.evaluate(() => (Object.keys(localStorage).map(k => localStorage.getItem(k)).join('\n').match(/expert@v[^"\\]+/) || [])[0]);
  check(tag === 'expert@v5.2/s30m', `${n}: game log: ${tag}`);
  // a house rule it wasn't trained on: v4.2
  await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('catan.settings')); s.friendly = true; localStorage.setItem('catan.settings', JSON.stringify(s)); }); await p.reload(); await p.waitForTimeout(800);
  await p.evaluate(() => __catan.goTab('play')); await p.waitForTimeout(400);
  check(await opt() === 'Computer · Expert v4.2', `${n}: friendly robber: ${await opt()}`);
  await p.click('#startBtn'); await p.waitForTimeout(400); await play(p, 6);
  const old = await p.evaluate(() => window.__xt); check(await chips(p) === 'E v4.2,E v4.2,E v4.2' && old.length > 5 && old.every(x => !x.own && !x.bad), `${n}: v4.2 plays it (${await chips(p)}, ${old.length} moves)`);
  // the Benchmark: a game against each, v4.2 and v5.2 on the same board; v5.1 at its game 6
  const boards = [];
  for (const v of ['v4.2', 'v5.1', 'v5.2']) {
    await p.evaluate(() => { __catan.goTab('bench'); window.__xt.length = 0; }); await p.waitForTimeout(400);
    const seg = await p.evaluate(() => [...document.querySelectorAll('[data-blv]')].map(x => x.textContent).join(' | ')); if (v === 'v4.2') check(/Hard \| Expert v5\.1 \| Expert v4\.2 \| Expert v5\.2 \| Master( \(.+\))?$/.test(seg), `${n}: Benchmark levels: ${seg}`);
    await p.click(`[data-blv="expert-${v}"]`); await p.waitForTimeout(300); await shot(p, `own-${n}-bench-${v}.png`); check(!(await overflow(p)), `${n}: no sideways overflow (Benchmark)`);
    await p.click('#benchBtn'); await p.waitForTimeout(500);
    boards.push(await p.evaluate(() => JSON.stringify([__catan.app.st.hexRes, __catan.app.st.hexNum, __catan.app.st.ports, __catan.app.st.order]))); await play(p, 10); await shot(p, `own-${n}-bench-${v}-game.png`);
    const x = await p.evaluate(() => ({ xt: window.__xt, deal: __catan.app.bench.deal, c: __catan.app.bench.level + ' ' + __catan.app.bench.build }));
    check(x.xt.length > 5 && x.xt.every(m => m.own === (v !== 'v4.2') && (!m.own || m.ver === v) && !m.bad) && x.deal === (v === 'v5.1' ? 6 : 1) && await chips(p) === Array(3).fill('E ' + v).join(), `${n}: ${x.c}, game ${x.deal}: ${x.xt.length} moves, ${await chips(p)}`);
    await p.click('#quitBtn'); await p.waitForTimeout(300); await p.click('#benchLater'); await p.waitForTimeout(400);
  }
  check(boards[0] === boards[2], `${n}: v4.2 and v5.2 on the same board, harbours and turn order`);
  check(!warns.length && !errs.length, `${n}: no console errors ${errs.concat(warns).slice(0, 3).join(' | ')}`);
  await ctx.close();
}
await b.close();
console.log(bad ? bad + ' FAILED' : 'ALL PASS');
process.exit(bad ? 1 : 0);
