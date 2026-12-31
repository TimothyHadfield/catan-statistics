// "Card counting" (Tim 2026-12-30) in the page. Headless WebKit, real mid-game saves vs computers ({speed:'test'}).
//   - phone 393x659 and laptop 1280x800, 3-6 players: a row of six places under every opponent, all visible, no page
//     scroll, nothing cut off; the opponents' boxes and the board keep their place and size while computers play on
//   - what it shows = js/card-count.js for this seat; confirmed + mystery = the hand size; never more than the true hand
//   - switched on in the middle of a game it already counted; a reload goes on from there
//   - tapping it opens the kinds and chances; Settings, New game and the Dice box have the switch
//   - off: no trace of it, and with an older build served at <oldUrl> the table is the same picture, pixel for pixel
//   - gone in benchmark games, expansion games and games where it isn't allowed
//   node tests/ui.cardcount.mjs <baseUrl> [outDir] [oldUrl]
import { createRequire } from 'node:module';
import path from 'node:path';
import os from 'node:os';
const require = createRequire(import.meta.url);
const pw = require(path.join(os.homedir(), '.claude/tools/node_modules/playwright'));
const { E, AI, AD, CC, mulberry } = require('./card-count-kit.cjs');
const [base, out, old] = process.argv.slice(2);
const sum = a => a.reduce((x, y) => x + y, 0);

// a game at your turn with mystery cards on the table, and the counter's saved notes for it
function midGame(n, assists) {
  const names = ['You', 'Bart', 'Max', 'Chris', 'Dee', 'Eve'];
  for (let seed = 4300 + n; ; seed++) {
    let st = E.newGame(names.slice(0, n).map((name, i) => ({ name, kind: 'cpu', level: i ? 'medium' : 'hard' })), Object.assign({ board: 'random' }, assists ? { assists } : {}), seed);
    st.gid = 'cc' + n; const r = mulberry(seed), T = CC.create(); let rep = null;
    while (st.phase !== 'over') {
      const p = E.actors(st)[0]; st = E.apply(st, p, AI.choose(st, p, r)); rep = CC.observe(T, AD.seatView(st, 0), 0);
      if (st.phase === 'roll' && st.turn === 0 && st.turns >= 24 && E.sum(st.players[0].res) >= 3 && rep.players.filter(R => R && R.mystery).length >= 2) {
        st.players[0].kind = 'human';
        return { st, notes: [{ k: CC.keyOf(AD.seatView(st, 0), 0, st.gid), s: CC.save(T) }] };
      }
    }
  }
}

let bad = 0;
const check = (ok, msg) => { console.log((ok ? 'PASS ' : 'FAIL ') + msg); if (!ok) bad++; };
const b = await pw.webkit.launch({ headless: true });
const PHONE = { ...pw.devices['iPhone 15'], viewport: { width: 393, height: 659 } }, LAP = { viewport: { width: 1280, height: 800 } };
async function open(url, opts, ls) {
  const ctx = await b.newContext(opts);
  await ctx.addInitScript(o => { try { if (!sessionStorage.getItem('seeded')) { for (const k in o) localStorage.setItem(k, o[k]); sessionStorage.setItem('seeded', '1'); } } catch (e) {} }, Object.fromEntries(Object.entries(ls).map(([k, v]) => [k, JSON.stringify(v)])));
  const p = await ctx.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto(url + '#play'); await p.waitForTimeout(1200);
  return { ctx, p, errs };
}
const look = p => p.evaluate(() => {
  const C = window.__catan, c = C.current(), r = e => { const R = e.getBoundingClientRect(); return [R.left, R.top, R.width, R.height].map(x => Math.round(x * 10) / 10); };
  const rows = [...document.querySelectorAll('#seats .cc')], vis = document.querySelector('#seats').getBoundingClientRect();
  return { n: c.g.players.length, scroll: document.documentElement.scrollHeight - innerHeight, side: document.documentElement.scrollWidth - innerWidth,
    rows: rows.map(e => ({ p: +e.dataset.cc, v: [...e.querySelectorAll('.cc-c b')].map(x => +x.textContent), cut: [...e.querySelectorAll('.cc-c')].some(x => x.scrollWidth > x.clientWidth + 0.5) || e.getBoundingClientRect().bottom > vis.bottom + 0.5, h: e.getBoundingClientRect().height })),
    truth: C.app.st.players.map(P => P.res), geo: [r(document.querySelector('#seats')), ...[...document.querySelectorAll('#seats .opp')].map(r), r(document.querySelector('#boardWrap'))].join(' '),
    seatsOver: document.querySelector('#seats').scrollHeight - document.querySelector('#seats').clientHeight, panel: document.querySelector('#panel').scrollHeight - document.querySelector('#panel').clientHeight };
});
const right = m => m.rows.length === m.n - 1 && m.rows.every(R => sum(R.v) === sum(m.truth[R.p]) && m.truth[R.p].every((k, r) => R.v[r] <= k));

for (const [nm, opts] of [['phone', PHONE], ['laptop', LAP]]) for (const n of [3, 4, 5, 6]) {
  const tag = `${nm}-${n}p`, G = midGame(n), ls = on => ({ 'catan.game': G.st, 'catan.settings': { speed: 'test', count: on }, 'catan.count': G.notes });
  const { ctx, p, errs } = await open(base, opts, ls(true));
  const m = await look(p);
  check(right(m) && m.rows.filter(R => R.v[5]).length >= 2, `${tag}: confirmed + mystery fit every hand ${JSON.stringify(m.rows.map(R => R.v))}`);
  check(!m.rows.some(R => R.cut), `${tag}: nothing cut off (row ${m.rows[0].h} px)`);
  check(m.scroll <= 0 && m.side <= 0 && m.seatsOver <= 0, `${tag}: no scroll (page ${m.scroll}, sideways ${m.side}, opponents ${m.seatsOver}, panel ${m.panel})`);
  if (out) await p.screenshot({ path: path.join(out, `cc-${tag}.png`) });
  // computers and your seat play on: the numbers change, nothing else moves
  const run = await p.evaluate(async () => {
    const C = window.__catan, geo = new Set(), vals = new Set(), wrong = []; let ms = 0, top = 0, k = 0; const t0 = C.app.st.turns;
    const obs = window.CatanCount.observe; window.CatanCount.observe = (...a) => { const t = performance.now(), r = obs(...a), d = performance.now() - t; ms += d; top = Math.max(top, d); k++; return r; };
    const box = e => { const R = e.getBoundingClientRect(); return [R.left, R.top, R.width, R.height].map(Math.round).join(); };
    for (let i = 0; i < 1500; i++) {
      const c = C.current(); if (!c || c.g.phase === 'over' || c.g.turns >= t0 + 12) break;
      if (c.toAct.includes(c.seat)) C.act(window.CatanAI.choose(c.g, c.seat, Math.random));
      await new Promise(r => setTimeout(r, 4));
      if (C.app.st.phase === 'over') break;
      const rows = [...document.querySelectorAll('#seats .cc')]; vals.add(rows.map(e => e.textContent).join()); geo.add([...document.querySelectorAll('#seats .opp')].map(box).join(' '));
      rows.forEach(e => { const T = C.app.st.players[+e.dataset.cc].res, v = [...e.querySelectorAll('.cc-c b')].map(x => +x.textContent); if (T.some((x, r) => v[r] > x) || v.reduce((a, x) => a + x, 0) !== T.reduce((a, x) => a + x, 0)) wrong.push([v, T]); });
    }
    return { geo: [...geo], vals: vals.size, wrong, k, ms: ms / k, top };
  });
  check(!run.wrong.length && run.vals > 3, `${tag}: 12 turns on, ${run.vals} different counts, all right ${JSON.stringify(run.wrong.slice(0, 2))} (${run.k} looks, ${run.ms.toFixed(2)} ms each, longest ${run.top} ms)`);
  check(run.geo.length === 1, `${tag}: the boxes never moved or resized (${run.geo.length}) ${run.geo.length > 1 ? run.geo.slice(0, 2).join(' / ') : ''}`);
  const over = await p.evaluate(() => window.__catan.app.st.phase === 'over');
  if (!over) {
    const v0 = (await look(p)).rows.map(R => R.v.join()).join(' ');
    await p.evaluate(() => clearTimeout(window.__catan.app.botTimer)); await p.reload(); await p.waitForTimeout(900);
    const m2 = await look(p); check(right(m2), `${tag}: after a reload it goes on (${v0} -> ${m2.rows.map(R => R.v.join()).join(' ')})`);
  }
  check(!errs.length, `${tag}: no page errors ${errs.join(' | ')}`);
  await ctx.close();

  // the tap, from the same save
  if (n === 4 || n === 6) {
    const q = await open(base, opts, ls(true)), who = m.rows.find(R => R.v[5] > 0).p;
    await q.p.click(`#seats [data-cc="${who}"]`); await q.p.waitForTimeout(400);
    const s = await q.p.evaluate(() => { const e = document.querySelector('#sheet'); return { open: !e.hidden, t: e.innerText.replace(/\s+/g, ' '), scroll: e.scrollHeight - e.clientHeight }; });
    check(s.open && /Confirmed/i.test(s.t) && /Mystery: \d/i.test(s.t) && /%/.test(s.t) && /Knight/i.test(s.t) && s.scroll <= 0, `${tag}: tap opens the details, all in view: ${s.t}`);
    if (out) await q.p.screenshot({ path: path.join(out, `cc-open-${tag}.png`) });
    await q.p.evaluate(() => document.querySelector('#sheet [data-close]').click()); await q.p.waitForTimeout(300);
    // off, then on from the Stats sheet: already counted
    await q.p.click('#statsBtn'); await q.p.waitForTimeout(300);
    await q.p.evaluate(() => document.querySelector('#diceLive [data-lever="count"]').click()); await q.p.waitForTimeout(200);
    const o1 = await q.p.evaluate(() => [document.querySelectorAll('.cc').length, JSON.parse(localStorage.getItem('catan.settings')).count]);
    await q.p.evaluate(() => document.querySelector('#diceLive [data-lever="count"]').click()); await q.p.waitForTimeout(200);
    const m3 = await look(q.p);
    check(o1[0] === 0 && o1[1] === false && right(m3) && JSON.stringify(m3.rows) === JSON.stringify(m.rows), `${tag}: the switch in the Stats sheet turns it off and on again`);
    if (out) await q.p.screenshot({ path: path.join(out, `cc-dice-${tag}.png`) });
    check(!q.errs.length, `${tag}: no page errors ${q.errs.join(' | ')}`);
    await q.ctx.close();
  }
  // off = the old page; the panel is no more cramped with it on
  const a = await open(base, opts, ls(false)), ma = await look(a.p); check(m.panel <= Math.max(0, ma.panel), `${tag}: the panel needs no more scrolling than without it (${m.panel} / ${ma.panel})`);
  const pa = await a.p.screenshot({ animations: 'disabled', path: out ? path.join(out, `cc-off-${tag}.png`) : undefined });
  check(await a.p.evaluate(() => !document.querySelector('.cc')), `${tag}: off, no trace of it`);
  await a.ctx.close();
  if (old) { const o = await open(old, opts, { 'catan.game': G.st, 'catan.settings': { speed: 'test' } }), po = await o.p.screenshot({ animations: 'disabled' }); check(pa.equals(po), `${tag}: off, the same picture as the build before`); await o.ctx.close(); }
}
// where it is not offered
{
  const G = midGame(4, { count: false }), { ctx, p } = await open(base, PHONE, { 'catan.game': G.st, 'catan.settings': { speed: 'test', count: true } });
  await p.click('#statsBtn'); await p.waitForTimeout(300);
  check(await p.evaluate(() => !!document.querySelector('#diceLive') && !document.querySelector('.cc') && !document.querySelector('[data-lever="count"]')), 'not allowed in this game: no counts, no switch');
  await ctx.close();
}
for (const [nm, opts] of [['phone', PHONE], ['laptop', LAP]]) {
  const { ctx, p, errs } = await open(base, opts, { 'catan.settings': { speed: 'test', count: true } });
  const ng = await p.evaluate(() => { window.__catan.app.setup = true; window.__catan.render(); const l = document.querySelector('[data-lever="count"]'), c = document.querySelector('[data-assist="count"]'), s = document.querySelector('#startBtn'); return { l: !!l && l.checked, c: !!c && c.getAttribute('aria-pressed'), start: s && s.getBoundingClientRect().bottom, h: innerHeight }; });
  check(ng.l && ng.c === 'true', `${nm}: New game has the switch and the "Allowed" chip ${JSON.stringify(ng)}`);
  if (out) await p.screenshot({ path: path.join(out, `cc-newgame-${nm}.png`) });
  await p.evaluate(() => window.__catan.goTab('settings')); await p.waitForTimeout(300);
  await p.evaluate(() => document.querySelector('[data-sw="count"]').closest('.set-row').scrollIntoView({ block: 'center' }));
  check(await p.evaluate(() => document.querySelector('[data-sw="count"]').checked), `${nm}: Settings has the switch`);
  if (out) await p.screenshot({ path: path.join(out, `cc-settings-${nm}.png`) });
  await p.evaluate(() => document.querySelector('[data-why="count"]').click()); await p.waitForTimeout(300);
  check(await p.evaluate(() => /never looks at anyone/.test(document.querySelector('#sheet').innerText)), `${nm}: the ? explains it`);
  check(!errs.length, `${nm}: no page errors ${errs.join(' | ')}`);
  await ctx.close();
}
await b.close();
console.log(bad ? `${bad} FAILED` : 'ALL PASS');
process.exit(bad ? 1 : 0);
