// Live chart + steal marks (Tim 2026-12-17: "show one of the graphs in the top left cornor in small and have it
// constantly be live while you play" / "when people steal from you ... a -1 or something on or by that resource").
// Headless WebKit, a real mid-game save vs computers ({speed:'test'}), 4 and 6 players, 393x659 and 1280x800:
//   - the chart shows on the board, one line per player, and covers no tile, harbour, corner, road spot or dice
//   - it moves while the game is played; tapping it opens Stats on that measure; Settings has the picker
//   - a computer robbing you puts "−1" over the stolen kind in your hand; Monopoly "−N"; the hand doesn't move
//   - no page scroll, no sideways overflow, no page errors
//   node tests/ui.livechart.mjs <baseUrl> [outDir]      (serve the folder first)
import { createRequire } from 'node:module';
import path from 'node:path';
import os from 'node:os';
const require = createRequire(import.meta.url);
const pw = require(path.join(os.homedir(), '.claude/tools/node_modules/playwright'));
const E = require('../js/engine.js'), AI = require('../js/ai.js');
const [base, out] = process.argv.slice(2);
function mulberry(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

function midGame(n) {
  const names = ['You', 'Bart', 'Max', 'Chris', 'Dee', 'Eve'];
  let st = E.newGame(names.slice(0, n).map((nm, i) => ({ name: nm, kind: 'cpu', level: i ? 'medium' : 'hard' })), { board: 'random' }, 4242 + n);
  const r = mulberry(5 + n);
  for (let g = 0; g < 300000; g++) {
    const p = E.actors(st)[0];
    st = E.apply(st, p, AI.choose(st, p, r));
    if (st.phase === 'roll' && st.turn === 0 && st.turns >= 24 && E.sum(st.players[0].res) >= 3) break;
  }
  st.players[0].kind = 'human';
  return st;
}

let bad = 0;
const check = (ok, msg) => { console.log((ok ? 'PASS ' : 'FAIL ') + msg); if (!ok) bad++; };
const b = await pw.webkit.launch({ headless: true });
const sizes = [['phone', { ...pw.devices['iPhone 15'], viewport: { width: 393, height: 659 } }], ['laptop', { viewport: { width: 1280, height: 800 } }]];
for (const n of [4, 6]) for (const [nm, opts] of sizes) {
  const tag = `${nm}-${n}p`, st = midGame(n);
  const ctx = await b.newContext(opts);
  await ctx.addInitScript(s => { try { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('catan.game', s); localStorage.setItem('catan.settings', JSON.stringify({ speed: 'test' })); sessionStorage.setItem('seeded', '1'); } } catch (e) {} }, JSON.stringify(st));
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto(base + '#play'); await p.waitForTimeout(1500);

  // 1. visible, one line per player, clear of everything tappable on the board, and of the dice
  const m = await p.evaluate(() => {
    const C = window.__catan, c = C.current(), el = document.querySelector('#liveChart');
    if (!el || el.hidden) return { shown: false };
    const R = el.getBoundingClientRect(), svg = document.querySelector('#board'), M = svg.getScreenCTM(), inv = M.inverse();
    const scr = (x, y) => { const q = svg.createSVGPoint(); q.x = x; q.y = y; const s = q.matrixTransform(M); return [s.x, s.y]; };
    const dist = (x, y) => Math.hypot(Math.max(R.left - x, 0, x - R.right), Math.max(R.top - y, 0, y - R.bottom));
    const geo = C.E.geo(c.g), U = 40, unit = M.a; // screen px per svg unit
    const hits = [];
    geo.V.forEach((v, i) => { const [x, y] = scr(v.x * U, v.y * U); if (dist(x, y) < 0.32 * U * unit) hits.push('corner ' + i); });
    geo.E.forEach((e, i) => { const a = geo.V[e.v[0]], bb = geo.V[e.v[1]]; for (const t of [0.25, 0.5, 0.75]) { const [x, y] = scr((a.x + (bb.x - a.x) * t) * U, (a.y + (bb.y - a.y) * t) * U); if (dist(x, y) < 0.12 * U * unit) { hits.push('edge ' + i); break; } } });
    document.querySelectorAll('#static .ptok').forEach((k, i) => { const r = k.getBoundingClientRect(); if (dist(r.left + r.width / 2, r.top + r.height / 2) < r.width / 2) hits.push('harbour ' + i); });
    const hexes = [...document.querySelectorAll('#static .hex polygon:first-child')];
    for (let fx = 0.02; fx < 1; fx += 0.08) for (let fy = 0.02; fy < 1; fy += 0.08) {
      const q = svg.createSVGPoint(); q.x = R.left + R.width * fx; q.y = R.top + R.height * fy; const u = q.matrixTransform(inv);
      if (hexes.some(h => h.isPointInFill(u))) { hits.push('tile'); fx = fy = 2; }
    }
    const dice = document.querySelector('#dice'), D = dice && dice.getBoundingClientRect();
    const overDice = !!D && D.width > 0 && !(D.right < R.left || D.left > R.right || D.bottom < R.top || D.top > R.bottom);
    const wrap = document.querySelector('#boardWrap').getBoundingClientRect();
    return { shown: true, lines: el.querySelectorAll('polyline').length, n: c.g.players.length, label: (el.querySelector('.lc-k') || {}).textContent, rect: [R.left, R.top, R.width, R.height].map(Math.round),
      inWrap: R.left >= wrap.left - 1 && R.right <= wrap.right + 1 && R.top >= wrap.top - 1 && R.bottom <= wrap.bottom + 1, hits: [...new Set(hits)], overDice,
      scroll: document.documentElement.scrollHeight - innerHeight, side: document.documentElement.scrollWidth - innerWidth, pts: el.querySelector('polyline:last-of-type').getAttribute('points') };
  });
  check(m.shown, `${tag}: live chart shown at the table`);
  if (!m.shown) { await ctx.close(); continue; }
  check(m.lines === m.n && m.label === 'Points', `${tag}: ${m.lines} lines for ${m.n} players, measure "${m.label}" (default Points)`);
  check(m.inWrap, `${tag}: inside the board area ${JSON.stringify(m.rect)}`);
  check(!m.hits.length, `${tag}: covers no tile, harbour, corner or road spot ${m.hits.join(', ')}`);
  check(!m.overDice, `${tag}: not over the dice`);
  check(m.scroll <= 0 && m.side <= 0, `${tag}: no page scroll (${m.scroll}) or sideways overflow (${m.side})`);
  if (out) await p.screenshot({ path: path.join(out, `livechart-${tag}.png`) });

  // 2. a steal by a computer: "−1" over that kind in your hand, the hand doesn't move
  const s = await p.evaluate(() => {
    const C = window.__catan, E = C.E;
    const st = JSON.parse(JSON.stringify(C.app.st)), geo = E.geo(st);
    const h = geo.HEXES.map((_, i) => i).find(i => i !== st.robber && geo.hexVerts[i].some(v => st.vOwner[v] === 0) && E.victims(st, 1, i).includes(0));
    if (h == null) return { err: 'no hex to rob' };
    st.phase = 'robber'; st.robberBack = 'main'; st.turn = 1; st.offer = null;
    const before = [...document.querySelectorAll('#mine .rc')].map(e => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(Math.round).join(); });
    C.app.st = E.apply(st, 1, { t: 'robber', h, from: 0 });
    C.changed();
    const e = C.app.st.log[C.app.st.log.length - 1], mk = [...document.querySelectorAll('.hand-mark')];
    const card = document.querySelector(`#mine .rc[data-r="${e.r}"]`).getBoundingClientRect(), M = mk[0] && mk[0].getBoundingClientRect();
    const after = [...document.querySelectorAll('#mine .rc')].map(e => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(Math.round).join(); });
    return { r: e.r, marks: mk.map(x => [x.textContent, +x.dataset.r]), over: !!M && M.left + M.width / 2 > card.left && M.left + M.width / 2 < card.right && M.top < card.bottom && M.bottom > card.top, still: before.join('|') === after.join('|') };
  });
  check(!s.err && s.marks.length === 1 && s.marks[0][0] === '−1' && s.marks[0][1] === s.r, `${tag}: robbed by a computer -> "−1" on the stolen kind (${s.err || JSON.stringify(s.marks)} vs r=${s.r})`);
  check(s.over, `${tag}: the mark sits on that card`);
  check(s.still, `${tag}: the hand did not move or resize`);
  if (out) { await p.waitForTimeout(250); await p.screenshot({ path: path.join(out, `steal-${tag}.png`) }); }
  await p.waitForTimeout(2700);
  check(await p.evaluate(() => !document.querySelector('.hand-mark')), `${tag}: the mark is gone after ~2.5 s`);

  // 3. Monopoly by a computer: "−N" on that kind
  const mo = await p.evaluate(() => {
    const C = window.__catan, E = C.E, st = JSON.parse(JSON.stringify(C.app.st));
    const r = st.players[0].res.findIndex(x => x > 0); if (r < 0) return { err: 'empty hand' };
    st.phase = 'main'; st.turn = 1; st.devUsed = false; st.offer = null; st.players[1].dev.push('M'); st.players[1].fresh = [];
    const had = st.players[0].res[r];
    C.app.st = E.apply(st, 1, { t: 'play', card: 'M', r1: r });
    C.changed();
    return { had, r, marks: [...document.querySelectorAll('.hand-mark')].map(x => [x.textContent, +x.dataset.r]) };
  });
  check(!mo.err && mo.marks.length === 1 && mo.marks[0][0] === '−' + mo.had && mo.marks[0][1] === mo.r, `${tag}: Monopoly -> "−${mo.had}" on that kind (${mo.err || JSON.stringify(mo.marks)})`);
  if (out && n === 4) { await p.waitForTimeout(250); await p.screenshot({ path: path.join(out, `mono-${tag}.png`) }); }

  // 4. live: play on (computers and the page's own moves for you); the chart's lines change
  await p.evaluate(() => new Promise(res => {
    const C = window.__catan; let k = 0; const t0 = C.app.st.turns;
    const iv = setInterval(() => {
      const c = C.current();
      if (!c || c.g.phase === 'over' || c.g.turns >= t0 + 6 || ++k > 3000) { clearInterval(iv); res(); return; }
      if (c.toAct.includes(c.seat)) { try { C.act(window.CatanAI.choose(c.g, c.seat, Math.random)); } catch (e) {} }
    }, 30);
  }));
  const pts2 = await p.evaluate(() => { const el = document.querySelector('#liveChart'); return el && !el.hidden ? el.querySelector('polyline:last-of-type').getAttribute('points') : ''; });
  check(pts2 && pts2 !== m.pts, `${tag}: the chart changed as the game went on`);

  // 5. tap it: Stats on Points
  if (await p.evaluate(() => window.__catan.current().g.phase !== 'over')) {
    await p.click('#liveChart'); await p.waitForTimeout(400);
    const sh = await p.evaluate(() => { const s = document.querySelector('#sheet'); return { open: !s.hidden, h: (s.querySelector('.h') || {}).textContent, pick: (s.querySelector('.st-pick') || {}).value }; });
    check(sh.open && sh.h === 'Stats this game' && sh.pick === 'vp', `${tag}: tap opens Stats on Points ${JSON.stringify(sh)}`);
    if (out && n === 4) await p.screenshot({ path: path.join(out, `tap-${tag}.png`) });
    await p.evaluate(() => document.querySelector('#sheet [data-close]').click()); await p.waitForTimeout(300);
  }

  // 6. Settings: the picker; Off hides it, Collected shows Collected
  if (n === 4) {
    await p.evaluate(() => window.__catan.goTab('settings')); await p.waitForTimeout(300);
    const set = await p.evaluate(() => { const s = document.querySelector('#lcSel'); s.scrollIntoView({ block: 'center' }); return { v: s.value, opts: s.options.length }; });
    check(set.v === 'vp' && set.opts === 15, `${tag}: Settings "Live chart" picker (${set.v}, ${set.opts} choices)`);
    if (out) await p.screenshot({ path: path.join(out, `setting-${tag}.png`) });
    await p.selectOption('#lcSel', 'got'); await p.evaluate(() => window.__catan.goTab('play')); await p.waitForTimeout(300);
    check(await p.evaluate(() => (document.querySelector('#liveChart .lc-k') || {}).textContent) === 'Collected', `${tag}: picking Collected shows Collected`);
    await p.evaluate(() => window.__catan.goTab('settings')); await p.selectOption('#lcSel', 'off'); await p.evaluate(() => window.__catan.goTab('play')); await p.waitForTimeout(300);
    check(await p.evaluate(() => { const el = document.querySelector('#liveChart'); return !el || el.hidden; }), `${tag}: Off hides it`);
  }
  check(!errs.length, `${tag}: no page errors ${errs.join(' | ')}`);
  await ctx.close();
}
await b.close();
console.log(bad ? `${bad} FAILED` : 'ALL PASS');
process.exit(bad ? 1 : 0);
