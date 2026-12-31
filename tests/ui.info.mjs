// Tap anything on the board (js/board-info.js + app.js whatIs) on the real page, headless WebKit at 393x659 and 1280x800.
//   node tests/ui.info.mjs <baseUrl> [outDir] [phone|laptop|both] [wide]     (serve the project folder first)
import { createRequire } from 'node:module';
import path from 'node:path';
import os from 'node:os';
const require = createRequire(import.meta.url), pw = require(path.join(os.homedir(), '.claude/tools/node_modules/playwright'));
const E = require('../js/engine.js'), CG = require('../js/adapter.js'); for (const k of ['ck', 'tb', 'ep', 'sea']) { require(`../js/x/${k}.js`); require(`../js/x/${k}-ai.js`); }
const [base, out, only, wide] = process.argv.slice(2);
const rng = a => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const NAMES = ['Alexandra', 'Me', 'Bartholomew', 'Chris', 'Dee', 'Edward'];
function find(x, n, want) { // a state in seat 1's own turn (a person on the page)
  for (let seed = 1; seed < 80; seed++) {
    const r = rng(seed); let st = E.newGame(NAMES.slice(0, n).map(name => ({ name, kind: 'cpu', level: 'medium' })), x ? { vp: x.ck ? 13 : 10, x } : {}, seed);
    for (let i = 0; i < 1600 && st.phase !== 'over'; i++) {
      if (st.phase === 'main' && st.turn === 1 && want(st)) { st = JSON.parse(JSON.stringify(st)); st.players[1].kind = 'human'; st.gid = 'i' + seed; st.v = 1; return st; }
      const p = E.actors(st)[0]; st = E.apply(st, p, CG.game.bot({ state: st }, p, r));
    }
  }
  throw new Error('no such game found');
}
const BASE = [['.robber', /^Robber /], ['.port .ptok', /harbour /], ['.tok:not(.red) .tokc', / tile, \d+ Rolled \d times in 36\./], ['.bld', /(town|city) \d points?\./], ['.road', / road /]];
const SCENES = [
  ['base', null, 3, st => st.vLevel.includes(2) && E.canPay(st.players[1].res, E.COST.road) && E.legalRoads(st, 1).length > 1, BASE],
  ['merchant', { ck: {} }, 4, st => st.x.ck.merch.p >= 0 && st.x.ck.merch.p !== 1 && st.x.ck.kn.some(k => k.p !== 1) && st.x.ck.metro.some(Boolean) && E.robberOn(st), [['.ck-stall > g', /^\w+'s merchant They trade \w+ 2:1 with the bank\. Worth 1 point to them\./], ['.ck-metro', /metropolis 4 points\./], ['KNIGHT', /^\w+'s knight Strength \d, (awake|asleep)/], ['.robber', /^Robber /]]],
  ['sixes', { ck: {} }, 6, st => st.x.ck.merch.p === 1 && st.x.ck.walls.length > 0, [['.ck-stall > g', /^Your merchant You trade/], ['.port .ptok', /harbour /]]],
  ['traders', { tb: { scenario: 'traders' } }, 4, st => st.turns > 30, [['.tokc', / tile, \d+/], ['.road', / road/]]],
  ['ships', { sea: { scenario: 'shores' } }, 4, st => st.x.sea.ship.some(p => p >= 0), [['.sea-ship', / ship Works like a road/], ['.sea-pirate', /^Pirate /], ['.port .ptok', /harbour /]]],
  ['explorers', { ep: { scenario: 's5' } }, 4, st => st.turns > 40, [['.tokc', / tile, \d+|Gold field/], ['.bld', /(town|port town) /]]],
  ['two', null, 2, st => st.vLevel.includes(2), [['.robber', /^Robber /]]],
];
let bad = 0; const check = (ok, msg, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + msg + (ok || x === undefined ? '' : ' ' + JSON.stringify(x))); if (!ok) bad++; };
const G = SCENES.map(([name, x, n, want, taps]) => ({ name, st: find(x, n, want), taps })); console.log('games ready');
const b = await pw.webkit.launch({ headless: true });
try {
  for (const [tag, opts] of [['phone', { ...pw.devices['iPhone 15'], viewport: { width: 393, height: 659 } }], ['laptop', { viewport: { width: 1280, height: 800 } }]].filter(q => !only || only === 'both' || only === q[0])) for (const s of G) {
    const ctx = await b.newContext(opts), errs = [];
    await ctx.route(/js\/net\.js/, r => r.fulfill({ contentType: 'text/javascript', body: '' }));
    await ctx.addInitScript(g => { localStorage.setItem('catan.game', g); localStorage.setItem('catan.settings', JSON.stringify({ speed: 'fast' })); }, JSON.stringify(s.st));
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/404|Failed to load/.test(m.text())) errs.push(m.text()); }); p.setDefaultTimeout(8000);
    await p.goto(base + '#play'); await p.waitForFunction(() => window.__catan && __catan.current()); if (wide) await p.addStyleTag({ content: '*{font-family:Verdana !important}' }); await p.waitForTimeout(500);
    const tap = async (x, y) => { await p.evaluate(() => { document.querySelector('#toast').hidden = true; }); await p.mouse.click(x, y); await p.waitForTimeout(60); return p.evaluate(() => { const t = document.querySelector('#toast'), r = t.getBoundingClientRect(); return { on: !t.hidden, text: t.innerText.replace(/\s+/g, ' ').trim(), l: r.left, r: innerWidth - r.right, top: r.top, h: r.height, logN: __catan.app.st.logN, cut: t.scrollWidth - t.clientWidth }; }); };
    const n0 = await p.evaluate(() => __catan.app.st.logN);
    for (const [sel0, want] of s.taps) {
      const sel = sel0 === 'KNIGHT' ? `[data-xdo="ckKnight:${s.st.x.ck.kn.find(k => k.p !== 1).v}"]` : sel0; // somebody else's; your own opens what it can do
      const at = await p.evaluate(q => { const e = [...document.querySelectorAll('#board ' + q.split(' > ')[0])].map(z => (q.includes(' > ') ? z.querySelector(':scope > ' + q.split(' > ')[1]) : z)).pop(), r = e && e.getBoundingClientRect(); return r && [r.left + r.width / 2, r.top + r.height / 2]; }, sel);
      if (!at) { check(false, `${tag} ${s.name}: ${sel} is on the board`); continue; }
      const a = await tap(...at); check(a.on && want.test(a.text) && a.l >= 8 && a.r >= 8 && a.top < 140 && a.h < (wide ? 120 : 96) && a.cut <= 0 && a.logN === n0, `${tag} ${s.name}: a tap on ${sel} says what it is`, a);
      if (out && (sel === s.taps[0][0])) await p.screenshot({ path: path.join(out, `tap-${s.name}-${tag}${wide ? '-wide' : ''}.png`) });
    }
    if (s.name === 'base') { // while placing: a legal spot still plays, anything else only explains
      await p.evaluate(() => { __catan.app.mode = 'road'; __catan.render(); });
      const tk = await p.evaluate(() => { const r = document.querySelector('#board .tokc').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }), a = await tap(...tk); check(/tile/.test(a.text) && a.logN === n0, `${tag}: placing a road, a tile only explains`, a);
      const e = await p.evaluate(() => { const l = document.querySelector('#live .hit-edge'), r = l.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }), z = await tap(...e); check(z.logN > n0, `${tag}: and a legal edge builds the road`, z);
    }
    check(!errs.length, `${tag} ${s.name}: no page errors ${errs.join(' | ')}`); await ctx.close();
  }
} finally { await b.close(); }
console.log(bad ? `${bad} FAILED` : 'ALL PASS'); process.exit(bad ? 1 : 0);
