// Notices and Auto improve in an online room, headless WebKit. No network: js/net.js is swapped for a room on this page
// (createLocal, the kit's own), as in x-base-ui.mjs. A Cities & Knights room; this phone is seat 1, the others are computers.
//   node tests/ui.online-notice.mjs <baseUrl> [outDir]     (serve the project folder first)
// A notice holds up nobody: the table plays on while it is open, my own needed answer goes through, and my turns come and go.
import { createRequire } from 'node:module';
import path from 'node:path';
import os from 'node:os';
const require = createRequire(import.meta.url), pw = require(path.join(os.homedir(), '.claude/tools/node_modules/playwright'));
const [base, out] = process.argv.slice(2);
let bad = 0; const check = (ok, msg, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + msg + (ok || x === undefined ? '' : ' ' + JSON.stringify(x))); if (!ok) bad++; };
const NET = `import { createLocal } from './online.js';
const L = {}, on = (e, f) => { (L[e] = L[e] || []).push(f); }; let R = null; const seat = 1;
// a random player loses its only city early and then has nothing to improve: before each roll it has one, and 2 coins
const gift = st => { const v = st.vOwner.findIndex((p, i) => p === seat && st.vLevel[i] === 1), i = window.CatanEngine.kinds(st).indexOf('coin'); if (v >= 0 && !st.vOwner.some((p, q) => p === seat && st.vLevel[q] >= 2)) st.vLevel[v] = 2; if (i >= 0 && !st.players[seat].res[i]) { st.players[seat].res[i] += 2; st.bank[i] -= 2; } };
const emit = s => (L.change || []).forEach(f => f(Object.assign({}, s, { code: 'DEMO', status: s.status })));
window.CatanNet = { on, resume: async () => false, leave: async () => {}, start: async () => ({ ok: true }), act: async a => { await new Promise(r => setTimeout(r, 120)); if (a.t === 'roll') gift(R.state); return R.act(a, seat); },
  createRoom: async () => ({ ok: false }), joinRoom: async (code, name) => {
    const seats = [{ kind: 'computer', name: 'Ann' }, { kind: 'human', name }, { kind: 'computer', name: 'Chris' }], options = { rules: { vp: 13, x: { ck: {} } }, levels: ['hard', 'medium', 'medium'] };
    emit({ mode: 'online', status: 'lobby', seats, options, toAct: [], pub: null, mine: null, mySeat: 1, isHost: false });
    const t = setInterval(() => { if (window.CatanEngine.X.uis.ck) { clearInterval(t); R = createLocal({ game: window.CatanGame.game, seats, options, botDelayMs: 60 }); R.on('change', () => emit(R.view(seat))); R.start(); } }, 50); return { ok: true }; } };
window.dispatchEvent(new Event('catannet'));`;
const b = await pw.webkit.launch({ headless: true });
try {
  const ctx = await b.newContext({ ...pw.devices['iPhone 15'], viewport: { width: 393, height: 659 } }), errs = [];
  await ctx.route(/js\/net\.js/, r => r.fulfill({ contentType: 'text/javascript', body: NET }));
  await ctx.addInitScript(() => localStorage.setItem('catan.settings', JSON.stringify({ speed: 'normal', netName: 'Me', xp: { 'ck.auto': { Me: [0, 1, 2] } } })));
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); p.setDefaultTimeout(9000);
  await p.goto(base + '#online'); await p.waitForFunction(() => window.CatanNet && window.__catan); await p.evaluate(() => CatanNet.joinRoom('DEMO', 'Me')); await p.waitForFunction(() => { const c = __catan.current(); return c && c.online; }, null, { timeout: 20000 });
  await p.evaluate(() => { // my seat: random legal moves through the page's own act(), End turn by its button; never touches the notice
    const D = window.__d = { shown: 0, on: 0, answered: 0, turns: 0, auto: 0, asked: 0, endStuck: 0, texts: [] }; let was = null, ended = null;
    setInterval(() => {
      const c = __catan.current(); if (!c || !c.online || c.g.phase === 'over') return; const g = c.g, q = document.querySelector('#notice'), t = document.querySelector('#toast');
      if (q && (!was || was.text !== q.innerText)) { was = { text: q.innerText, n: g.logN, on: false }; D.shown++; if (D.texts.length < 6) D.texts.push(q.innerText.replace(/\s+/g, ' ').slice(0, 90)); }
      if (q && was && !was.on && g.logN > was.n) { was.on = true; D.on++; } if (!q) was = null;
      if (!t.hidden && /^Auto improve/.test(t.innerText) && D.last !== t.innerText) { D.last = t.innerText; D[/Tap the city/.test(D.last) ? 'asked' : 'auto']++; }
      if (ended && ended.turns === g.turns && g.phase === 'main' && Date.now() - ended.at > 6000) { D.endStuck++; ended = null; }
      if (!c.toAct.includes(c.seat) || __catan.app.net.sending || (__catan.app.ending && Date.now() - ended.at < 5000)) return;
      if (q) D.answered++;
      const L = CatanEngine.legal(g, c.seat).filter(m => !['ask', 'offer', 'ck.improve', 'bank'].includes(m.t)); if (!L.length) return;
      const build = L.filter(m => m.t === 'settle' || m.t === 'city'), other = L.filter(m => m.t !== 'end'), end = L.find(m => m.t === 'end');
      if (!build.length && end && document.querySelector('#endBtn') && (Math.random() < 0.5 || !other.length)) { if (!ended || ended.turns !== g.turns) { D.turns++; ended = { turns: g.turns, at: Date.now() }; } document.querySelector('#endBtn').click(); return; }
      const P = build.length ? build : other.length ? other : L; __catan.act(P[Math.floor(Math.random() * P.length)]);
    }, 90);
  });
  let shot = 0; const t0 = Date.now(); let d;
  // 100 s, and up to 300 s on a slow machine (GitHub's reached 13 turns and 2 notices in 100 s) until there was enough to judge
  while (Date.now() - t0 < 100000 || (Date.now() - t0 < 300000 && d && (d.shown < 3 || d.turns < 9 || !d.auto))) { await p.waitForTimeout(300); if (out && !shot && await p.$('#notice')) { shot = 1; await p.screenshot({ path: path.join(out, 'online-notice.png') }); } d = await p.evaluate(() => Object.assign({ phase: __catan.current().g.phase, table: __catan.current().g.turns, kept: __catan.app.st && 1 }, __d)); if (d.phase === 'over' || (d.shown > 7 && d.auto > 1 && d.turns > 25)) break; }
  console.log(JSON.stringify(d));
  check(d.shown > 2, 'notices come up on my screen', d); check(d.on > 0, 'the table plays on while one is open', d); check(d.answered > 0, 'and I can still answer and play', d);
  check(d.turns > 8 && !d.endStuck, 'my turns come and go, none gets stuck', d); check(d.auto > 0, 'Auto improve pays before End turn, online too', d); check(!errs.length, `no page errors ${errs.join(' | ')}`);
} finally { await b.close(); }
console.log(bad ? `${bad} FAILED` : 'ALL PASS'); process.exit(bad ? 1 : 0);
