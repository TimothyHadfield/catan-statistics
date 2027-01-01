// Live chart + steal marks (Tim 2026-12-17: "show one of the graphs in the top left cornor in small and have it
// constantly be live while you play" / "when people steal from you ... a -1 or something on or by that resource").
// Headless WebKit, a real mid-game save vs computers ({speed:'test'}). Full run: 4 and 6 players at 393x659 and
// 1280x800; placement only: 3 players on the phone, 3/4/6 players at 1280x800, 1440x900, 1366x700, 1920x1080.
//   - laptop (Tim 2026-12-18: "just the empty space above the opponents boards that is a nice square-like space"):
//     the chart fills the room above the first opponent box, in that column (plus the empty strip beside the board's
//     own box), width/height 0.6-1.7; the boxes stand at the bottom of the column (Tim 2026-12-31),
//     overlapping nothing (top bar, opponents and their tags, zoom buttons, board, panel, hand, the text under them);
//     the top bar keeps its logo/title/version; the opponents, board, panel and hand are where they are with it Off
//   - phone (opponents in a row, no room above them): in the top bar (back arrow .. Stats button), logo steps aside
//   - Tim 2026-12-31: Stats is in the top bar at the left by the chart, Quit game at its right end, no Dice button; the
//     dice chart, the dots table and Card counting are in the Stats sheet on the phone (on the laptop they're at the side)
//   - one line + one latest value per player; logo/title/version come back when it's Off or off the table
//   - it moves while the game is played; tapping it opens Stats on that measure; Settings has the picker;
//     the Stats drop-down changes the live chart and the setting too (but never turns Off into on)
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
const PHONE = { ...pw.devices['iPhone 15'], viewport: { width: 393, height: 659 } }, LAP = (w, h) => ({ viewport: { width: w, height: h } });
// [name, context options, players, full run (play on, tap, Settings...) or placement only]
const runs = [];
for (const n of [4, 6]) runs.push(['phone', PHONE, n, true], ['laptop', LAP(1280, 800), n, true]);
runs.push(['phone', PHONE, 3, false], ['laptop', LAP(1280, 800), 3, false]);
for (const [w, h] of [[1440, 900], [1366, 700], [1920, 1080]]) for (const n of [3, 4, 6]) runs.push([`${w}x${h}`, LAP(w, h), n, false]);
for (const [nm, opts, n, full] of runs) {
  const tag = `${nm}-${n}p`, st = midGame(n), lap = nm !== 'phone';
  const ctx = await b.newContext(opts);
  await ctx.addInitScript(s => { try { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('catan.game', s); localStorage.setItem('catan.settings', JSON.stringify({ speed: 'test' })); sessionStorage.setItem('seeded', '1'); } } catch (e) {} }, JSON.stringify(st));
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto(base + '#play'); await p.waitForTimeout(1500);

  // 1. where it sits. Laptop (Tim 2026-12-18: "I don't mean put it in the long bar at the top, just the empty space
  //    above the opponents boards that is a nice square-like space"): in the opponents' column above the first box.
  //    Phone (Tim 2026-12-17: "the top left of the entire screen"): the top bar, back arrow .. profile icon.
  const geom = () => {
    const el = document.querySelector('#liveChart'), r = e => { if (!e) return null; const R = e.getBoundingClientRect(); return { l: R.left, t: R.top, r: R.right, b: R.bottom, w: R.width, h: R.height }; };
    const vis = e => !!e && !e.hidden && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden';
    const all = s => [...document.querySelectorAll(s)].filter(vis).map(r);
    return { el: el && !el.hidden ? r(el) : null, top: r(document.querySelector('header.top')), back: r(document.querySelector('#backBtn')), me: r(document.querySelector('#meBtn')), stats: r(document.querySelector('header #statsBtn')), quit: r(document.querySelector('header #quitBtn')), dice: !!document.querySelector('#diceBtn'),
      seats: r(document.querySelector('#seats')), board: r(document.querySelector('#boardWrap')), frame: r(document.querySelector('#board .frame')), brand: vis(document.querySelector('.brand')), ver: vis(document.querySelector('.ver')),
      inTop: !!el && !!el.closest('header.top'), others: [...document.querySelectorAll('header.top > *')].filter(e => e !== el && vis(e)).map(r),
      opps: all('#seats .opp'), tags: all('#seats .opp .aw'), zoom: all('.zoom-bar .zoom'), panel: r(document.querySelector('#panel')), mine: vis(document.querySelector('#mine')) ? r(document.querySelector('#mine')) : null, netbar: all('.netbar'),
      scroll: document.documentElement.scrollHeight - innerHeight, side: document.documentElement.scrollWidth - innerWidth };
  };
  const ov = (a, b) => !!a && !!b && !(a.r <= b.l + 0.5 || a.l >= b.r - 0.5 || a.b <= b.t + 0.5 || a.t >= b.b - 0.5);
  const R = o => o && [o.l, o.t, o.w, o.h].map(Math.round).join(',');
  const m = await p.evaluate(geom);
  const ex = await p.evaluate(() => { const el = document.querySelector('#liveChart'), c = window.__catan.current(); return el ? { lines: el.querySelectorAll('polyline').length, vals: el.querySelectorAll('.lc-v b').length, n: c.g.players.length, label: (el.querySelector('.lc-k') || {}).textContent, pts: (el.querySelector('polyline:last-of-type') || { getAttribute: () => '' }).getAttribute('points') } : {}; });
  check(!!m.el, `${tag}: live chart shown at the table`);
  if (!m.el) { await ctx.close(); continue; }
  m.pts = ex.pts;
  check(!m.dice && m.stats && m.quit && m.stats.h >= 40 && m.quit.h >= 40 && m.quit.r <= m.me.l + 0.5 && m.quit.r > m.me.l - 16 && m.stats.r < m.quit.l && (lap ? m.stats.l < 200 : m.stats.l - m.el.r < 12), `${tag}: Stats at the upper left by the chart (${R(m.stats)}), Quit at the upper right (${R(m.quit)}), no Dice button`);
  check(ex.lines === ex.n && ex.vals === ex.n && ex.label === 'Points', `${tag}: ${ex.lines} lines and ${ex.vals} values for ${ex.n} players, measure "${ex.label}" (default Points)`);
  if (lap) {
    const o1 = m.opps[0], free = o1.t - m.seats.t; // the room above the first opponent box
    check(!m.inTop && m.el.t >= m.top.b - 0.5, `${tag}: not in the top bar, under it (chart ${R(m.el)}, bar bottom ${Math.round(m.top.b)})`);
    check(m.el.b <= o1.t - 9 && m.tags.every(t => !ov(t, m.el)), `${tag}: above the first opponent box and its tags (chart bottom ${Math.round(m.el.b)}, box top ${Math.round(o1.t)})`);
    check(m.el.l >= m.seats.l - 0.5 && m.el.r <= Math.max(m.seats.r, m.board.l) + 0.5, `${tag}: left of the board's own box (${Math.round(m.el.l)}..${Math.round(m.el.r)}; column ${Math.round(m.seats.l)}..${Math.round(m.seats.r)}, board from ${Math.round(m.board.l)})`);
    const hits = [['top bar', [m.top]], ['opponent', m.opps], ['zoom', m.zoom], ['board', [m.board, m.frame]], ['panel', [m.panel]], ['hand', [m.mine]], ['text under the boxes', m.netbar]].filter(([, a]) => a.some(x => ov(x, m.el))).map(x => x[0]);
    check(!hits.length, `${tag}: overlaps nothing ${hits.join(', ')}`);
    const asp = m.el.w / m.el.h;
    check(asp >= 0.6 && asp <= 1.7, `${tag}: square-ish ${Math.round(m.el.w)}x${Math.round(m.el.h)} (w/h ${asp.toFixed(2)}; room above the boxes ${Math.round(free)} px tall)`);
    check(m.el.h >= Math.min(free - 26, Math.max(1.6 * m.seats.w, 1.2 * m.el.w) - 3) && m.el.w >= m.seats.w - 2, `${tag}: fills the room (${Math.round(m.el.h)} of ${Math.round(free)} px tall, ${Math.round(m.el.w)} of ${Math.round(m.seats.w)} wide)`);
    const low = m.opps[m.opps.length - 1].b;
    check(low <= m.seats.b && low >= m.seats.b - 14, `${tag}: the opponents' boxes stand at the bottom (${Math.round(low)} of ${Math.round(m.seats.b)})`);
    check(m.brand && m.ver, `${tag}: the top bar keeps its logo, title and version`);
  } else {
    check(m.inTop && m.el.t >= m.top.t - 0.5 && m.el.b <= m.top.b + 0.5, `${tag}: inside the top bar ${JSON.stringify(m.el)} bar ${JSON.stringify(m.top)}`);
    check(m.el.b <= m.seats.t + 0.5 && m.el.b <= m.board.t + 0.5, `${tag}: above the opponents' boxes and the board`);
    check(m.el.l >= m.back.r - 0.5 && m.el.r <= m.stats.l + 0.5, `${tag}: between the back arrow and the Stats button`);
    check(!m.others.some(o => ov(o, m.el)), `${tag}: overlaps nothing else in the bar`);
    check(!m.brand && !m.ver, `${tag}: logo, title and version step aside during the game`);
    const span = m.stats.l - m.back.r;
    // all the room Stats and Quit leave, and two fifths of the screen at least (how wide the two buttons are depends on the letters)
    check(m.el.w >= span - 16 && m.el.w >= 0.4 * opts.viewport.width, `${tag}: as wide as it can go (${Math.round(m.el.w)} of ${Math.round(span)} px)`);
    check(m.el.h >= m.top.h - 12, `${tag}: uses the bar's height (${Math.round(m.el.h)} of ${Math.round(m.top.h)} px)`);
  }
  check(m.scroll <= 0 && m.side <= 0, `${tag}: no page scroll (${m.scroll}) or sideways overflow (${m.side})`);
  if (out) await p.screenshot({ path: path.join(out, `livechart-${tag}.png`) });
  // On vs Off: nothing else moves or resizes (opponents, board, zoom, panel, hand)
  {
    const lay = g => [R(g.seats), ...g.opps.map(R), R(g.board), R(g.frame), ...g.zoom.map(R), R(g.panel), R(g.mine)].join(' | ');
    await p.evaluate(() => window.__catan.goTab('settings')); await p.selectOption('#lcSel', 'off');
    await p.evaluate(() => window.__catan.goTab('play')); await p.waitForTimeout(300);
    const off = await p.evaluate(geom);
    check(!off.el && lay(off) === lay(m), `${tag}: with it Off everything else is in the same place${lay(off) === lay(m) ? '' : `\n  on:  ${lay(m)}\n  off: ${lay(off)}`}`);
    await p.evaluate(() => window.__catan.goTab('settings')); await p.selectOption('#lcSel', 'vp');
    await p.evaluate(() => window.__catan.goTab('play')); await p.waitForTimeout(300);
    const back = await p.evaluate(geom);
    check(!!back.el && R(back.el) === R(m.el), `${tag}: back On, the chart is in the same spot (${R(back.el)})`);
  }
  if (!full) { check(!errs.length, `${tag}: no page errors ${errs.join(' | ')}`); await ctx.close(); continue; }
  // after the roll the build row shows: the panel still fits (a taller bar made it scroll on the phone)
  await p.evaluate(() => window.__catan.act({ t: 'roll' })); await p.waitForTimeout(600);
  const pr = await p.evaluate(() => { const c = document.querySelector('#panel'); return { over: c.scrollHeight - c.clientHeight, phase: window.__catan.current().g.phase }; });
  check(pr.over <= 0, `${tag}: after the roll (${pr.phase}) the panel fits without scrolling (${pr.over})`);
  if (out) await p.screenshot({ path: path.join(out, `rolled-${tag}.png`) });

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
    const sh = await p.evaluate(() => { const s = document.querySelector('#sheet'); return { open: !s.hidden, h: (s.querySelector('.h') || {}).textContent, pick: (s.querySelector('.st-full') || { dataset: {} }).dataset.k, dice: !!s.querySelector('.st-groups [data-grp="dice"]'), dots: !!s.querySelector('#diceLive .dots'), count: !!s.querySelector('#diceLive [data-lever="count"]') }; });
    check(sh.open && sh.h === 'Stats this game' && sh.pick === 'vp', `${tag}: tap opens Stats on Points ${JSON.stringify(sh)}`);
    check(sh.count && sh.dice && sh.dots, `${tag}: Stats has Card counting, the Dice group and the dots table`);
    if (out && n === 4) await p.screenshot({ path: path.join(out, `tap-${tag}.png`) });
    // Tim 2026-12-17: "if you go into the graph and change the category of what it's graphing it should change on
    // the mini board aswell": pick Cards in hand in the sheet, close it; the mini chart and the setting follow
    await p.click('#sheet .st-tab:not([hidden]) tr[data-k="hand"]'); await p.waitForTimeout(200);
    await p.evaluate(() => document.querySelector('#sheet [data-close]').click()); await p.waitForTimeout(300);
    const sy = await p.evaluate(() => ({ k: (document.querySelector('#liveChart .lc-k') || {}).textContent, saved: JSON.parse(localStorage.getItem('catan.settings') || '{}').liveChart }));
    check(sy.k === 'Cards in hand' && sy.saved === 'hand', `${tag}: Stats drop-down -> mini chart and setting follow ${JSON.stringify(sy)}`);
    await p.click('#statsBtn'); await p.waitForTimeout(300);
    check(await p.evaluate(() => document.querySelector('#sheet .st-full').dataset.k) === 'hand', `${tag}: Stats opens on the live chart's measure`);
    await p.evaluate(() => document.querySelector('#sheet [data-close]').click()); await p.waitForTimeout(300);
    await p.evaluate(() => window.__catan.goTab('settings')); await p.waitForTimeout(300);
    check(await p.evaluate(() => document.querySelector('#lcSel').value) === 'hand', `${tag}: Settings "Live chart" shows the same measure`);
    await p.selectOption('#lcSel', 'vp'); await p.evaluate(() => window.__catan.goTab('play')); await p.waitForTimeout(300);
  }

  // 6. Settings: the picker; Off hides it, Collected shows Collected
  if (n === 4) {
    await p.evaluate(() => window.__catan.goTab('settings')); await p.waitForTimeout(300);
    const sv = await p.evaluate(geom);
    check(!sv.el && sv.brand && sv.ver, `${tag}: Settings shows the normal logo and title, no chart`);
    const set = await p.evaluate(() => { const s = document.querySelector('#lcSel'); s.scrollIntoView({ block: 'center' }); return { v: s.value, opts: s.options.length, all: window.CatanStats.MEASURES.length }; });
    check(set.v === 'vp' && set.opts === set.all + 2 && /* Off and Cycle */ set.opts >= 15, `${tag}: Settings "Live chart" picker (${set.v}, ${set.opts} choices)`);
    if (out) await p.screenshot({ path: path.join(out, `setting-${tag}.png`) });
    await p.selectOption('#lcSel', 'got'); await p.evaluate(() => window.__catan.goTab('play')); await p.waitForTimeout(300);
    check(await p.evaluate(() => (document.querySelector('#liveChart .lc-k') || {}).textContent) === 'Collected', `${tag}: picking Collected shows Collected`);
    await p.evaluate(() => window.__catan.goTab('settings')); await p.selectOption('#lcSel', 'off'); await p.evaluate(() => window.__catan.goTab('play')); await p.waitForTimeout(300);
    const off = await p.evaluate(geom);
    check(!off.el && off.brand && off.ver, `${tag}: Off hides it and the logo and title come back`);
    check(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.querySelector('#meBtn').getBoundingClientRect().right <= innerWidth), `${tag}: Off: the whole top bar fits`);
    check(Math.abs(off.board.h - m.board.h) < 1 && Math.abs(off.board.w - m.board.w) < 1, `${tag}: the board is the same size with the chart on (${Math.round(m.board.w)}x${Math.round(m.board.h)}) and off (${Math.round(off.board.w)}x${Math.round(off.board.h)})`);
    // Off stays off when the Stats drop-down changes
    await p.click('#statsBtn'); await p.waitForTimeout(300);
    await p.click('#sheet .st-groups [data-grp="income"]'); await p.click('#sheet .st-tab:not([hidden]) tr[data-k="got"]'); await p.evaluate(() => document.querySelector('#sheet [data-close]').click()); await p.waitForTimeout(300);
    check(await p.evaluate(() => { const el = document.querySelector('#liveChart'); return (!el || el.hidden) && JSON.parse(localStorage.getItem('catan.settings')).liveChart === 'off'; }), `${tag}: with Off, the Stats drop-down doesn't turn it on`);
  }
  check(!errs.length, `${tag}: no page errors ${errs.join(' | ')}`);
  await ctx.close();
}
await b.close();
console.log(bad ? `${bad} FAILED` : 'ALL PASS');
process.exit(bad ? 1 : 0);
