// What just happened ("You got 2 sheep, 2 ore, 2 cloth, 2 coin") is always readable in full beside Undo and the dice, and the
// panel keeps its height whatever the message is. Headless WebKit, phone and two laptop sizes, base game and Cities & Knights.
//   node tests/ui.lastline.mjs <baseUrl> [outDir]      (serve the folder first)
import { createRequire } from 'node:module';
import path from 'node:path';
import os from 'node:os';
const require = createRequire(import.meta.url), pw = require(path.join(os.homedir(), '.claude/tools/node_modules/playwright'));
const E = require('../js/engine.js'), CG = require('../js/adapter.js'); require('../js/x/ck.js'); require('../js/x/ck-ai.js');
const [base, out] = process.argv.slice(2);
const mulberry = a => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
function midGame(rules) { // the computers play to your turn after the roll; then seat 0 is a person
  let st = E.newGame(['You', 'Bart', 'Max', 'Chris'].map(name => ({ name, kind: 'cpu', level: 'medium' })), rules, 4246); const r = mulberry(9);
  for (let i = 0; i < 5000 && !(st.phase === 'main' && st.turn === 0 && st.turns >= 16); i++) { const p = E.actors(st)[0]; st = E.apply(st, p, CG.game.bot({ state: st }, p, r)); }
  if (st.phase !== 'main') throw new Error('no mid-game'); st.players[0].kind = 'human'; return st;
}
const BASE = { roll7: { k: 'roll', p: 1, d: [5, 4], gain: [[2, 0, 0, 2, 0], [0, 0, 0, 0, 0], [0, 0, 0, 0, 0], [0, 0, 0, 0, 0]] }, short: { k: 'road', p: 0, e: 3 }, roll: { k: 'roll', p: 0, d: [5, 4], gain: [[2, 1, 0, 2, 0], [0, 0, 0, 0, 0], [0, 0, 0, 0, 0], [0, 0, 0, 0, 0]] },
  robber: { k: 'robber', p: 3, h: 3, from: 0, r: 3 }, nodeal: { k: 'nodeal', p: 3 }, bank: { k: 'bank', p: 0, c: 4, give: 1, get: 2 }, asked: { k: 'ask', p: 3, get: [1, 0, 1, 1, 0] } };
const none = [0, 0, 0, 0, 0, 0, 0, 0], CK = { short: { k: 'ck.wall', p: 0 }, cards: { k: 'gain', p: 0, t: 9, gain: [[0, 0, 2, 0, 2, 2, 2, 0], none, none, none] }, six: { k: 'gain', p: 0, t: 9, gain: [[2, 0, 2, 0, 2, 2, 2, 2], none, none, none] },
  ship: { k: 'ck.event', p: 1, f: 'ship', red: 1, ship: 3 }, metro: { k: 'ck.metro', p: 3, track: 1, from: 0, v: 1 }, fall: { k: 'ck.fall', p: 3, v: 1 }, hero: { k: 'ck.attack', barb: 4, def: 5, by: [2, 1, 1, 1], win: true, hero: 0, tied: [] },
  tied: { k: 'ck.attack', barb: 4, def: 6, by: [2, 2, 0, 2], win: true, hero: -1, tied: [0, 1, 3] }, robber: { k: 'robber', p: 3, h: 3, from: 0, r: 3 } };
let bad = 0; const check = (ok, msg, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + msg + (ok || x === undefined ? '' : ' ' + JSON.stringify(x))); if (!ok) bad++; };
const b = await pw.webkit.launch({ headless: true });
for (const [game, rules, events] of [['base', { board: 'random' }, BASE], ['ck', { vp: 13, x: { ck: {} } }, CK]]) {
  const save = JSON.stringify(midGame(rules));
  for (const [tag, opts] of [['phone', { ...pw.devices['iPhone 15'], viewport: { width: 393, height: 659 } }], ['1280x800', { viewport: { width: 1280, height: 800 } }], ['1366x620', { viewport: { width: 1366, height: 620 } }]]) {
    const ctx = await b.newContext(opts), errs = [];
    await ctx.addInitScript(s => { localStorage.setItem('catan.game', s); localStorage.setItem('catan.settings', JSON.stringify({ speed: 'test' })); }, save);
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
    await p.goto(base + '?x=all#play'); await p.waitForTimeout(1500);
    for (const turn of ['yours', 'theirs']) {
      const heights = new Set(), texts = [];
      for (const [name, e] of Object.entries(events)) {
        const see = shot => p.evaluate(([e, turn, shot]) => { // drawn and measured in one go: no computer moves in between
          const A = window.__catan.app, keep = A.st, st = JSON.parse(JSON.stringify(keep)); st.log.push(Object.assign({ n: 99999 }, e)); if (turn === 'theirs') { st.turn = 1; st.phase = 'main'; }
          A.st = st; window.__catan.render();
          const el = document.querySelector('#panel .last'), r = document.createRange(); r.selectNodeContents(el);
          const t = r.getBoundingClientRect(), q = el.getBoundingClientRect(), u = document.querySelector('#undoBtn'), U = u && u.getBoundingClientRect(), P = el.closest('.phase').getBoundingClientRect(), D = document.querySelector('#dice').getBoundingClientRect(), B = document.querySelector('#panel .builds');
          const res = { text: el.textContent.replace('›', ''), size: parseFloat(getComputedStyle(el).fontSize), h: Math.round(P.height * 10) / 10, over: document.querySelector('#panel').scrollHeight - document.querySelector('#panel').clientHeight,
            cut: [q.left - t.left, t.right - q.right, q.top - t.top, t.bottom - q.bottom, P.top - t.top, t.bottom - (B ? B.getBoundingClientRect().top : P.bottom)].map(n => Math.round(n)), hits: [U, D].some(z => z && t.left < z.right - 1 && t.right > z.left + 1 && t.top < z.bottom - 1 && t.bottom > z.top + 1) };
          if (!shot) { A.st = keep; window.__catan.render(); } return res;
        }, [e, turn, shot]);
        const m = await see(false); heights.add(m.h); texts.push(`${m.size}px ${m.text}`);
        check(m.text.length > 5 && m.cut.every(n => n <= 1) && !m.hits && m.size >= 10, `${game} ${tag} ${turn} ${name}: "${m.text}" whole, ${m.size}px`, m);
        if (out && turn === 'yours' && (name === 'cards' || name === 'roll')) { await see(true); await p.screenshot({ path: path.join(out, `lastline-${game}-${tag}.png`) }); await p.reload(); await p.waitForTimeout(1500); }
        if (out && turn === 'theirs' && (name === 'tied' || name === 'roll7')) { await see(true); await p.screenshot({ path: path.join(out, `lastline-${game}-${tag}-theirs.png`) }); await p.reload(); await p.waitForTimeout(1500); }
      }
      check(heights.size === 1, `${game} ${tag} ${turn}: the panel keeps one height`, [...heights]);
    }
    check(!errs.length, `${game} ${tag}: no page errors ${errs.join(' | ')}`); await ctx.close();
  }
}
await b.close(); console.log(bad ? `${bad} FAILED` : 'ALL PASS'); process.exit(bad ? 1 : 0);
