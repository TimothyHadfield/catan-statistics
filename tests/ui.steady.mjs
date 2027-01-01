// Nothing on the table moves while you play (Tim 2027-01-01: "when the message box in the top right shows a trade or something the
// table below it gets shifted down and kind of slides off and is weird"). Plays games in the page (the computer picks your moves) and
// measures, after every redraw, where the boxes stand; each box may stand in one place only. Every kind of message is counted too.
//   node tests/ui.steady.mjs <baseUrl> [outDir] [only]      (serve the folder first; only = part of a case's name)
import { createRequire } from 'node:module';
import path from 'node:path';
import os from 'node:os';
const require = createRequire(import.meta.url), pw = require(path.join(os.homedir(), '.claude/tools/node_modules/playwright'));
const E = require('../js/engine.js'), CG = require('../js/adapter.js'); for (const f of ['sea', 'ck', 'sea-ai', 'ck-ai']) require(`../js/x/${f}.js`);
const [base, out, only = ''] = process.argv.slice(2), NAMES = ['You', 'Bart', 'Max', 'Chris', 'Dee', 'Eve'];
const rng = a => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
function midGame(n, x) {
  const r = rng(90 + n); let st = E.newGame(NAMES.slice(0, n).map(name => ({ name, kind: 'cpu', level: 'medium' })), x ? { x: { sea: { scenario: 'shores' }, ck: {} } } : { board: 'random' }, 90 + n);
  for (let i = 0; i < 20000; i++) { if (st.phase === 'main' && st.turn === 0 && st.turns >= 3 * n) break; const p = E.actors(st)[0]; st = E.apply(st, p, CG.game.bot({ state: st }, p, r)); }
  st.players[0].kind = 'human'; st.gid = 'steady' + n + (x ? 'x' : ''); st.v = 1; return st;
}
const CASES = []; for (const [w, h] of [[1280, 720], [1366, 650], [1440, 900]]) for (const n of [4, 6]) CASES.push([`${w}x${h} ${n}p`, { viewport: { width: w, height: h } }, n, false]);
CASES.push(['1280x720 pair 4p', { viewport: { width: 1280, height: 720 } }, 4, true], ['phone 4p', { ...pw.devices['iPhone 15'], viewport: { width: 393, height: 659 } }, 4, false], ['phone 6p', { ...pw.devices['iPhone 15'], viewport: { width: 393, height: 659 } }, 6, false]);
// in the page: remembers each box's places, with the message that stood there
const WATCH = () => {
  const B = { table: '#dotsBox', dice: '.side-chart', board: '#boardWrap', hand: '#mine', cards: '#mine .hand', seat1: '#seats .opp:nth-of-type(1)', graph: '#liveChart' }, seen = (window.__seen = { looks: 0, at: {}, kinds: {}, bad: {} });
  const look = () => {
    const c = __catan.current(); if (!c || c.g.phase === 'over' || document.body.classList.contains('finale')) return; const first = document.querySelector('#panel > .phase'); if (!first) return; seen.looks++;
    const o = c.g.offer, kind = c.g.phase + (c.toAct.includes(c.seat) ? ' you' : '') + (o ? ' offer' : '') + (__catan.app.mode ? ' ' + __catan.app.mode : ''); seen.kinds[kind] = Math.max(seen.kinds[kind] || 0, Math.round(first.getBoundingClientRect().height));
    const dv = innerWidth < 900 && document.querySelector('#mine .devs'), row = dv ? (dv.querySelector('small') ? ' (new development card)' : ' (development cards)') : ''; // the phone has a row for them only while you hold one
    for (const [k0, s] of Object.entries(B)) { const k = k0 === 'hand' || k0 === 'cards' ? k0 + row : k0; const e = document.querySelector(s); if (!e || !e.getClientRects().length) continue; const r = e.getBoundingClientRect(), t = k === 'dice' ? Math.round(r.top) + '' : [r.left, r.top, r.height].map(Math.round).join(); ((seen.at[k] = seen.at[k] || {})[t] = seen.at[k][t] || []).includes(kind) || seen.at[k][t].push(kind); }
    const p = document.querySelector('#panel'); if (innerWidth >= 900 && p.scrollHeight > p.clientHeight + 1) seen.bad['column scrolls by ' + (p.scrollHeight - p.clientHeight) + ': ' + kind] = 1;
    first.querySelectorAll('button').forEach(b => { const r = b.getBoundingClientRect(), e = r.width && document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); if (r.width && innerWidth >= 900 && e && !b.contains(e) && !e.closest('#sheet, #sheetBack, .ntc, [class*=notice], [class*=tbl]')) seen.bad[`a button is covered by ${e.id || e.className}: ${kind}`] = 1; });
  };
  new MutationObserver(look).observe(document.querySelector('#panel'), { childList: true }); look();
  let t = 0; const iv = setInterval(() => { const c = __catan.current(); if (!c || c.g.phase === 'over') { clearInterval(iv); return; } const sb = document.querySelector('#sheetBack'); if (!document.querySelector('#sheet').hidden) { sb.click(); return; }
    if (c.toAct.includes(c.seat)) { t++; try { __catan.act(CatanGame.game.bot({ state: __catan.app.st }, c.seat, Math.random)); } catch (e) { seen.bad['move: ' + e.message] = 1; } } }, 25);
};
let bad = 0; const b = await pw.webkit.launch({ headless: true });
const run = async ([tag, opts, n, x]) => {
  const ctx = await b.newContext(opts), errs = [], lines = [], check = (ok, msg) => { lines.push((ok ? 'PASS ' : 'FAIL ') + tag + ': ' + msg); if (!ok) bad++; };
  await ctx.addInitScript(s => { if (sessionStorage.s) return; sessionStorage.s = 1; localStorage.setItem('catan.game', s); localStorage.setItem('catan.settings', JSON.stringify({ speed: 'test' })); }, JSON.stringify(midGame(n, x)));
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); await p.goto(base + '#play'); await p.waitForSelector('#panel > .phase'); await p.waitForTimeout(600);
  await p.evaluate(WATCH); if (out) p.waitForFunction(() => { const c = __catan.current(); return c && c.g.offer && c.g.phase === 'trade'; }, null, { timeout: 15000 }).then(() => p.screenshot({ path: path.join(out, `steady-${tag.replace(/ /g, '-')}.png`) })).catch(() => {});
  await p.waitForFunction(() => { const c = __catan.current(); return !c || c.g.phase === 'over'; }, null, { timeout: 16000 }).catch(() => {});
  const s = await p.evaluate(() => window.__seen); check(s.looks > (x ? 12 : 40), `${s.looks} redraws; tallest message box: ${Object.entries(s.kinds).sort((a, c) => c[1] - a[1]).slice(0, 9).map(k => k.join(' ')).join(', ')}`);
  for (const [k, at] of Object.entries(s.at)) { const L = Object.entries(at); check(L.length === 1, `${k} stands still${L.length > 1 ? ' (' + L.length + ' places): ' + L.slice(0, 6).map(([t, w]) => `[${t}] ${w.slice(0, 4).join('; ')}`).join(' | ') : ''}`); }
  check(!Object.keys(s.bad).length, 'nothing else wrong ' + Object.keys(s.bad).slice(0, 6).join(' | ')); check(!errs.length, 'no page errors ' + errs.join(' | ')); await ctx.close(); console.log(lines.join('\n'));
};
const todo = CASES.filter(c => c[0].includes(only)); await Promise.all([0, 1, 2].map(async () => { while (todo.length) await run(todo.shift()); }));
await b.close(); console.log(bad ? `${bad} FAILED` : 'ALL PASS'); process.exit(bad ? 1 : 0);
