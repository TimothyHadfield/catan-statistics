// Auto improve in the Improve window and why a card trades at its rate, on the real page, headless WebKit at 393x659 and 1280x800.
//   node tests/ui.auto.mjs <baseUrl> [outDir] [phone|laptop|both] [wide]     (serve the project folder first)
import { createRequire } from 'node:module';
import path from 'node:path';
import os from 'node:os';
const require = createRequire(import.meta.url), pw = require(path.join(os.homedir(), '.claude/tools/node_modules/playwright'));
const E = require('../js/engine.js'), CG = require('../js/adapter.js'), K = require('../js/x/ck.js'); require('../js/x/ck-ai.js'); for (const k of ['ep']) { require(`../js/x/${k}.js`); require(`../js/x/${k}-ai.js`); }
const [base, out, only, wide] = process.argv.slice(2);
const rng = a => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const NAMES = ['Alexandra', 'Me', 'Bartholomew', 'Chris', 'Dee', 'Edward'];
function find(x, n, want) { // a state in seat 1's own turn (a person on the page)
  for (let seed = 1; seed < 120; seed++) {
    const r = rng(seed); let st = E.newGame(NAMES.slice(0, n).map(name => ({ name, kind: 'cpu', level: 'medium' })), x ? { vp: x.ck ? 13 : 10, x } : {}, seed);
    for (let i = 0; i < 1600 && st.phase !== 'over'; i++) {
      if (st.phase === 'main' && st.turn === 1 && want(st)) { st = JSON.parse(JSON.stringify(st)); st.players[1].kind = 'human'; st.gid = 'a' + seed; st.v = 1; return st; }
      const p = E.actors(st)[0]; st = E.apply(st, p, CG.game.bot({ state: st }, p, r));
    }
  }
  throw new Error('no such game found');
}
const imps = st => E.legal(st, 1).filter(m => m.t === 'ck.improve');
const buy = find({ ck: {} }, 4, st => { const L = imps(st); return L.length && L.every(m => L.filter(q => q.k === m.k).length === 1) && st.x.ck.metro.some(m => m && m.p !== 1); });
const pick = find({ ck: {} }, 4, st => { const L = imps(st); return L.some(m => L.filter(q => q.k === m.k).length > 1); });
const RN = ['Wood', 'Brick', 'Sheep', 'Wheat', 'Ore'];
const has2 = (st, n) => E.RES.filter(r => E.portsOf(st, 1).has(r)).length >= n;
const TRADES = [['harbour', find(null, 3, st => has2(st, 1) && E.portsOf(st, 1).has('any'))], ['none', find(null, 4, st => !E.portsOf(st, 1).size)], ['ck', find({ ck: {} }, 6, st => [0, 1, 2, 3, 4].some(r => E.rate(st, 1, r) === 2 && !E.portsOf(st, 1).has(E.RES[r])))], ['two', find(null, 2, st => has2(st, 2))], ['ep', find({ ep: { scenario: 's5' } }, 4, st => st.turns > 20)]];
console.log('games ready');
let bad = 0; const check = (ok, msg, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + msg + (ok || x === undefined ? '' : ' ' + JSON.stringify(x))); if (!ok) bad++; };
const b = await pw.webkit.launch({ headless: true });
try {
  for (const [tag, opts] of [['phone', { ...pw.devices['iPhone 15'], viewport: { width: 393, height: 659 } }], ['laptop', { viewport: { width: 1280, height: 800 } }]].filter(q => !only || only === 'both' || only === q[0])) {
    const open = async st => {
      const ctx = await b.newContext(opts), errs = []; await ctx.route(/js\/net\.js/, r => r.fulfill({ contentType: 'text/javascript', body: '' }));
      await ctx.addInitScript(g => { if (!localStorage.getItem('catan.game')) { localStorage.setItem('catan.game', g); localStorage.setItem('catan.settings', JSON.stringify({ speed: 'normal' })); } }, JSON.stringify(st));
      const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/404|Failed to load/.test(m.text())) errs.push(m.text()); }); p.setDefaultTimeout(8000);
      await p.goto(base + '#play'); await p.waitForFunction(() => window.__catan && __catan.current()); if (wide) await p.addStyleTag({ content: '*{font-family:Verdana !important}' }); await p.waitForTimeout(500);
      return { p, done: async what => { check(!errs.length, `${tag} ${what}: no page errors ${errs.join(' | ')}`); await ctx.close(); } };
    };
    const shot = (p, name) => out && p.screenshot({ path: path.join(out, `${name}-${tag}${wide ? '-wide' : ''}.png`) });
    { // the buttons, and End turn
      const { p, done } = await open(buy), k = imps(buy)[0].k, l = buy.x.ck.lvl[1][k];
      await p.click('[data-xdo="ckImprove"]'); await p.waitForSelector('.ck-imp'); await p.waitForTimeout(350);
      const look = () => p.evaluate(() => ({ auto: [...document.querySelectorAll('.ck-auto')].map(b => b.getAttribute('aria-pressed')), cut: [...document.querySelectorAll('.ck-l, .ck-l .mo, .ck-l .nm, .ck-auto, .ck-key')].filter(e => { const q = e.getBoundingClientRect(), z = e.closest('.ck-lvls, #sheet').getBoundingClientRect(); return e.scrollWidth > e.clientWidth + 1 || q.right > z.right + 1 || (e.classList.contains('ck-l') && e.scrollHeight > e.clientHeight + 1); }).map(e => e.textContent), box: (q => [q.top, innerHeight - q.bottom, document.querySelector('#sheet').scrollHeight - document.querySelector('#sheet').clientHeight])(document.querySelector('.ck-imp').getBoundingClientRect()) }));
      const a = await look(); check(a.auto.length > 0 && a.auto.every(v => v === 'false'), `${tag}: an Auto button for each kind, all off`, a); check(!a.cut.length, `${tag}: nothing is cut off in the Improve window`, a.cut); console.log(tag, 'improve window', JSON.stringify(a.box));
      if (a.auto.length) {
        const at0 = await p.evaluate(q => document.querySelector(`[data-xdo="ckAuto:${q}"]`).getBoundingClientRect().top, k); await p.click(`[data-xdo="ckAuto:${k}"]`); await p.waitForTimeout(120); await shot(p, 'auto');
        const w = await p.evaluate(q => { const S = b => { const c = getComputedStyle(b); return [c.textDecorationLine, c.backgroundColor, c.borderTopColor, c.color].join(); }, box = document.createElement('div'); box.innerHTML = '<label class="tog"><input type="checkbox" checked><span>a</span></label><label class="tog"><input type="checkbox"><span>a</span></label>'; document.body.append(box); const [a, b] = [...box.querySelectorAll('span')].map(S); box.remove(); return { lit: [S(document.querySelector(`[data-xdo="ckAuto:${q}"]`)), a], off: [S(document.querySelector('.ck-auto[aria-pressed="false"]')), b] }; }, k);
        check(w.lit[0] === w.lit[1] && w.off[0] === w.off[1] && /line-through/.test(w.off[0]), `${tag}: Auto is lit or crossed off, as every on/off button`, w);
        const z = await p.evaluate(q => ({ on: [...document.querySelectorAll('.ck-auto')].filter(b => b.getAttribute('aria-pressed') === 'true').map(b => b.dataset.xdo), top: document.querySelector(`[data-xdo="ckAuto:${q}"]`).getBoundingClientRect().top, lvl: __catan.app.st.x.ck.lvl[1] }), k);
        check(z.on.join() === 'ckAuto:' + k && Math.abs(z.top - at0) < 1 && z.lvl[k] === l, `${tag}: one lights, nothing moves, nothing is bought yet`, z);
        await p.click('#sheet [data-close]'); await p.waitForTimeout(400); await p.click('#endBtn'); await p.waitForTimeout(500);
        const e = await p.evaluate(() => ({ lvl: __catan.app.st.x.ck.lvl[1], turn: __catan.app.st.turn, phase: __catan.app.st.phase, text: document.querySelector('#toast').hidden ? '' : document.querySelector('#toast').innerText }));
        check(e.lvl[k] > l && (e.turn !== 1 || e.phase !== 'main') && /^Auto improve\s+You built/.test(e.text), `${tag}: End turn paid, ended the turn and says so`, e);
        await p.waitForTimeout(1200); check(/Auto improve/.test(await p.evaluate(() => document.querySelector('#toast').innerText)), `${tag}: the message is still there after 1.7 s`); await shot(p, 'auto-end');
        await p.reload(); await p.waitForFunction(() => window.__catan && __catan.current()); check((await p.evaluate(() => JSON.parse(localStorage.getItem('catan.settings')).xp['ck.auto'].Me || [])).join() === String(k), `${tag}: it stays lit after a reload`); check(!/"xp"|auto/.test(await p.evaluate(() => localStorage.getItem('catan.game'))), `${tag}: and is not in the saved game`);
      }
      await done('auto');
    }
    { // a metropolis with more than one city to stand on: you pick, the next End turn just ends
      const { p, done } = await open(pick), L = imps(pick), k = L.find(m => L.filter(q => q.k === m.k).length > 1).k;
      await p.evaluate(q => { const s = JSON.parse(localStorage.getItem('catan.settings') || '{}'); s.xp = { 'ck.auto': { Me: [q] } }; localStorage.setItem('catan.settings', JSON.stringify(s)); }, k); await p.reload(); await p.waitForFunction(() => window.__catan && __catan.current()); await p.waitForTimeout(400);
      await p.click('#endBtn'); await p.waitForTimeout(400); await shot(p, 'auto-pick'); const see = () => p.evaluate(() => ({ turn: __catan.app.st.turn, turns: __catan.app.st.turns, phase: __catan.app.st.phase, mode: __catan.app.mode, text: document.querySelector('#toast').innerText })), a = await see();
      check(a.turn === 1 && a.phase === 'main' && a.mode === 'ck.improve' && /Tap the city/.test(a.text), `${tag}: it asks which city`, a);
      await p.click('#endBtn'); await p.waitForTimeout(300); const z = await see(); check(z.turns !== a.turns || z.phase !== 'main', `${tag}: End turn again ends it`, z); await done('pick');
    }
    for (const [name, st] of TRADES) { // why this rate
      const { p, done } = await open(st); await p.evaluate(() => { document.querySelector('#tradeBtn') ? document.querySelector('#tradeBtn').click() : 0; }); await p.waitForTimeout(400); await shot(p, 'rate-' + name);
      const t = await p.evaluate(() => { const e = document.querySelector('.bk-why'), q = e && e.getBoundingClientRect(); return e && { L: [...e.children].map(s => s.textContent), h: q.height, cut: e.scrollWidth - e.clientWidth }; });
      const rates = [0, 1, 2, 3, 4].map(r => E.rate(st, 1, r)), P = E.portsOf(st, 1), all = t ? t.L.join('; ') : '';
      const ok = t && t.cut <= 0 && t.h < 60 && rates.every((q, r) => q > 3 ? !new RegExp(RN[r], 'i').test(all) : q === 2 ? new RegExp(`(^|; )[^;]*${RN[r]}[^;]* 2:1 \\(${P.has(E.RES[r]) ? RN[r].toLowerCase() + ' harbour' : 'your merchant|Merchant Fleet card'}`, 'i').test(all) : new RegExp(`(${RN[r]}|Everything|The rest)[^;]* 3:1 \\((3:1 harbour|for everybody)`, 'i').test(all)) && (rates.some(q => q < 4) || /no harbour/.test(all));
      check(!!ok, `${tag} ${name}: the trade window says why`, { rates, t }); console.log('   ' + all); await done('rate ' + name);
    }
  }
} finally { await b.close(); }
console.log(bad ? `${bad} FAILED` : 'ALL PASS'); process.exit(bad ? 1 : 0);
