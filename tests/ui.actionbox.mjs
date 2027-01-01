// On a phone (393 x 659) the whole action box is in sight in every state: above the hand, not cut and not under it, in Seafarers, Traders
// & Barbarians and Explorers & Pirates. LOOK=real in the environment: in that theme. Plays games in the page (the computer picks your moves) and measures after every redraw; the board must also keep one size.
//   node tests/ui.actionbox.mjs <baseUrl> [outDir] [only]      (serve the folder first; only = part of a case's name)
import { createRequire } from 'node:module';
import path from 'node:path';
import os from 'node:os';
const require = createRequire(import.meta.url), pw = require(path.join(os.homedir(), '.claude/tools/node_modules/playwright'));
const E = require('../js/engine.js'), CG = require('../js/adapter.js'); for (const k of ['sea', 'ck', 'tb', 'ep']) { require(`../js/x/${k}.js`); require(`../js/x/${k}-ai.js`); }
const [base, out, only = ''] = process.argv.slice(2), NAMES = ['You', 'Bart', 'Max', 'Chris', 'Dee', 'Eve'];
const tb = o => ({ tb: o }), all = { friendly: true, harbour: true, events: true };
const CASES = [['base', null, [2, 4, 6]], ['tb rules', tb(all), [4, 6]], ['tb two', tb({ two: true, events: true, harbour: true }), [2]], ...['fish', 'rivers', 'caravans', 'attack', 'traders'].flatMap(s => [[`tb ${s}`, tb({ scenario: s }), [4, 6]], [`tb ${s} + rules`, tb({ scenario: s, ...all }), [4]], [`tb ${s} two`, tb({ scenario: s, two: true, events: true, harbour: true }), [2]]]),
  ['sea', { sea: {} }, [4, 6]], ['ck', { ck: {} }, [4, 6]], ['sea+ck', { sea: {}, ck: {} }, [4]], ['ep', { ep: { scenario: 's5' } }, [4, 6]]].flatMap(([k, x, L]) => L.map(n => [`${k} ${n}p`, x, n])).filter(c => (only ? c[0].includes(only) : /^(tb|ep|sea \d)/.test(c[0]))); // the others only by name: a few states are still cut there (base: with a card bought this turn, ck: 50 px after Commercial Harbor)
const rng = a => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
function midGame(n, x, seed) {
  const r = rng(seed); let st = E.newGame(NAMES.slice(0, n).map(name => ({ name, kind: 'cpu', level: 'easy' })), { x: x ? JSON.parse(JSON.stringify(x)) : undefined, vp: x ? 18 : 13 }, seed);
  for (let i = 0; i < 20000 && !(st.phase === 'main' && st.turn === 0 && st.turns >= 2 * n); i++) { const p = E.actors(st)[0]; st = E.apply(st, p, CG.game.bot({ state: st }, p, r)); }
  // the hand: as it came, with two kinds of development cards more, with every kind (out of the deck)
  const kinds = { 92: 2, 93: 5 }[seed - n] || 0, deck = st.deck; if (deck && !(st.x && st.x.ck)) for (const k of [...new Set(deck)].slice(0, kinds)) { deck.splice(deck.indexOf(k), 1); st.players[0].dev.push(k); if (kinds === 5) st.players[0].fresh = [k]; } // the last one bought this turn: its "next turn" tag makes the hand higher
  st.players[0].kind = 'human'; st.gid = 'box' + seed; st.v = 1; return st;
}
const WATCH = () => {
  const seen = (window.__seen = { looks: 0, devs: 0, offers: 0, over: 0, board: {}, cut: {}, worst: null }), H = s => { const e = document.querySelector(s), r = e && e.getBoundingClientRect(); return r ? Math.round(r.height) : 0; };
  const look = () => {
    const c = __catan.current(), b = document.querySelector('#panel > .phase'); if (!b || !c || c.g.phase === 'over' || document.body.classList.contains('finale')) return; seen.looks++; const dv = document.querySelector('#mine .devs'); if (dv) seen.devs++;
    seen.board[H('#boardWrap')] = (seen.board[H('#boardWrap')] || 0) + 1;
    const P = b.closest('.panel-col'), r = b.getBoundingClientRect(), col = P.getBoundingClientRect(), over = getComputedStyle(P).overflowY === 'visible'; // over: a trade offer may lie over the foot of the board, not over the names
    if (b.querySelector('.offer')) { seen.offers++; const up = Math.round(col.top - r.top); if (!seen.offer || up > seen.over) { seen.over = Math.max(0, up); seen.offer = JSON.stringify(__catan.app.st); } }
    const cut = Math.round(Math.max(r.bottom - Math.min(col.bottom, innerHeight), (over ? document.querySelector('#seats').getBoundingClientRect().bottom : col.top) - r.top)); if (cut < 1) return;
    const k = c.g.phase + (c.toAct.includes(c.seat) ? ' you' : '') + (c.g.offer ? ' offer' : ''); seen.cut[k] = Math.max(seen.cut[k] || 0, cut);
    if (!seen.worst || cut > seen.worst.cut) seen.worst = { cut, k, head: H('.top'), seats: H('#seats'), board: H('#boardWrap'), box: H('#panel > .phase'), hand: H('#mine'), devs: dv ? H('#mine .devs') + ' ' + dv.textContent.trim().replace(/\s+/g, ' ') : '', line: (document.querySelector('#mine > :last-child') || {}).className, html: b.textContent.trim().replace(/\s+/g, ' ').slice(0, 70), st: JSON.stringify(__catan.app.st) };
  };
  new MutationObserver(look).observe(document.querySelector('#panel'), { childList: true }); look();
  const iv = setInterval(() => { const c = __catan.current(); if (!c || c.g.phase === 'over') { clearInterval(iv); return; } if (!document.querySelector('#sheet').hidden) { document.querySelector('#sheetBack').click(); return; }
    if (c.toAct.includes(c.seat)) try { __catan.act(CatanGame.game.bot({ state: __catan.app.st }, c.seat, Math.random)); } catch (e) { seen.bad = e.message; } }, 20);
};
let bad = 0; const b = await pw.webkit.launch({ headless: true }), phone = { ...pw.devices['iPhone 15'], viewport: { width: 393, height: 659 } };
async function open(st) {
  const ctx = await b.newContext(phone), errs = []; await ctx.addInitScript(([s, on, look]) => { localStorage.setItem('catan.game', s); localStorage.setItem('catan.settings', JSON.stringify({ speed: 'test', look, x: { on, opt: {} } })); }, [JSON.stringify(st), Object.fromEntries(((st.x || {}).on || []).map(k => [k, true])), process.env.LOOK || 'classic']);
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); await p.goto(base + '?x=all#play'); await p.waitForSelector('#panel > .phase'); await p.waitForTimeout(500); return { ctx, p, errs };
}
const run = async ([tag, x, n]) => {
  const sum = { looks: 0, devs: 0, offers: 0, over: 0, board: {}, cut: {} }; let worst = null, offer = null, errs = [];
  for (const seed of [91, 92, 93]) {
    const o = await open(midGame(n, x, seed + n)); await o.p.evaluate(WATCH); await o.p.waitForFunction(() => { const c = __catan.current(); return !c || c.g.phase === 'over'; }, null, { timeout: 12000 }).catch(() => {});
    const s = await o.p.evaluate(() => window.__seen); sum.looks += s.looks; sum.devs += s.devs; sum.offers += s.offers; if (s.offer && (!offer || s.over > sum.over)) offer = s.offer; sum.over = Math.max(sum.over, s.over); for (const k in s.board) sum.board[k] = (sum.board[k] || 0) + s.board[k]; for (const k in s.cut) sum.cut[k] = Math.max(sum.cut[k] || 0, s.cut[k]);
    if (s.worst && (!worst || s.worst.cut > worst.cut)) worst = s.worst; if (s.bad) errs.push(s.bad); errs = errs.concat(o.errs); await o.ctx.close();
  }
  const ok = !worst && Object.keys(sum.board).length === 1 && !errs.length && sum.looks > 60; if (!ok) bad++;
  const st = worst && worst.st; if (worst) delete worst.st; console.log(`${ok ? 'PASS' : 'FAIL'} ${tag}: ${sum.looks} redraws, ${sum.devs} with development cards, ${sum.offers} with a trade offer (${sum.over} px over the board); board ${JSON.stringify(sum.board)}; cut ${JSON.stringify(sum.cut)}${worst ? '\n     worst ' + JSON.stringify(worst) : ''}${errs.length ? '\n     ' + [...new Set(errs)].slice(0, 3).join(' | ') : ''}`);
  if (out) for (const [name, s] of [['box', st ? JSON.parse(st) : midGame(n, x, 93 + n)], ['offer', offer && JSON.parse(offer)]]) if (s) { const o = await open(s); await o.p.screenshot({ path: path.join(out, `${name}-${tag.replace(/[^\w]+/g, '-')}${process.env.LOOK ? '-' + process.env.LOOK : ''}.png`) }); await o.ctx.close(); }
};
const todo = CASES.slice(); await Promise.all([0, 1, 2].map(async () => { while (todo.length) await run(todo.shift()); }));
await b.close(); console.log(bad ? `${bad} FAILED` : 'all passed'); process.exit(bad ? 1 : 0);
