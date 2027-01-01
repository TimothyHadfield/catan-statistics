// The Stats sheet (Tim 2026-12-31: "make it easier to see and use"): every group at 393x852 and 1440x900, long names,
// 2 to 6 players, the base game and the expansions, and a game saved before charts existed.
//   - each group has a graph and a table; every row can be tapped and draws something; its explanation shows
//   - nothing moves on a tap: groups, graph and Close stay where they are; nothing sticks out sideways or is cut off
//   - group buttons and rows are big enough to tap; the graph stays in view while a row far down is tapped
//   node tests/ui.stats.mjs <baseUrl> [outDir] [only]      (serve the folder first; only = part of a game's name)
import { createRequire } from 'node:module';
import path from 'node:path';
import os from 'node:os';
const require = createRequire(import.meta.url);
const pw = require(path.join(os.homedir(), '.claude/tools/node_modules/playwright'));
const { E, CG } = require('./x-base-kit.cjs');
for (const k of ['sea', 'ck', 'ep', 'tb']) { require(`../js/x/${k}.js`); require(`../js/x/${k}-ai.js`); }
const [base, out, only] = process.argv.slice(2);
const NAMES = ['Tim', 'Christopher W.', 'Maximiliana', 'Bartholomew J', 'Grandma Louise', 'Alexandria'];
function game(n, x, turns) {
  let st = E.newGame(NAMES.slice(0, n).map(name => ({ name, kind: 'cpu', level: 'easy' })), x ? { x, vp: 13 } : {}, 60 + n), q = 9;
  const r = () => { q = (q * 16807) % 2147483647; return q / 2147483647; };
  for (let i = 0; i < 20000 && st.phase !== 'over' && !(st.turns >= turns && st.turn === 0 && st.phase === 'main'); i++) { const p = E.actors(st)[0]; st = E.apply(st, p, CG.game.bot({ state: st }, p, r)); }
  if (st.phase === 'over') throw new Error('the test game ended too early');
  st.players[0].kind = 'human'; st.gid = 'test'; st.v = 1; return st;
}
const old = game(4, null, 40); delete old.hist; delete old.histVp; delete old.rec; old.stats.forEach(s => { delete s.spent; });
const GAMES = [['base-6p', game(6, null, 60)], ['base-2p', game(2, null, 30)], ['ck-4p', game(4, { ck: {} }, 60)], ['sea-4p', game(4, { sea: {} }, 40)], ...[3, 4, 6].map(k => [`mix-${k}p`, game(k, { sea: {}, ck: {} }, 50)]), ['ep-4p', game(4, { ep: {} }, 20)], ['tb-2p', game(2, { tb: { two: true } }, 20)], ['old-save-4p', old]].filter(g => !only || g[0].includes(only));
let bad = 0, n = 0;
const check = (ok, msg) => { n++; if (!ok) { bad++; console.log('FAIL ' + msg); } };
const b = await pw.webkit.launch({ headless: true });
try {
  for (const [name, st] of GAMES) for (const [size, opts] of [['phone', { ...pw.devices['iPhone 15'], viewport: { width: 393, height: 852 } }], ['laptop', { viewport: { width: 1440, height: 900 } }]]) {
    const tag = `${name} ${size}`, ctx = await b.newContext(opts), on = Object.fromEntries(Object.keys((st.x || {})).filter(k => k !== 'on').map(k => [k, true]));
    await ctx.addInitScript(([s, x]) => { localStorage.setItem('catan.game', s); localStorage.setItem('catan.settings', JSON.stringify({ speed: 'test', x: { on: x, opt: {} } })); }, [JSON.stringify(st), on]);
    const p = await ctx.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    await p.goto(base + '?x=all#play'); await p.waitForFunction(() => window.__catan && window.__catan.app.st && document.querySelector('#statsBtn')); await p.waitForTimeout(400);
    await p.click('#statsBtn'); await p.waitForTimeout(300);
    const look = () => p.evaluate(() => {
      const $ = s => document.querySelector('#sheet ' + s), R = e => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(Math.round).join(); };
      const plot = $('.st-plot'), T = $('.st-tab:not([hidden])'), side = $('.st-side'), sh = document.querySelector('#sheet'), cr = $('.st-chart').getBoundingClientRect();
      const cut = [...document.querySelectorAll('#sheet .st-bar span, #sheet .st-groups button, #sheet .st-legend span')].concat(...[...T.rows].slice(1).map(r => r.cells[0])).filter(e => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline').map(e => e.textContent.trim());
      const tip = $('.st-tipline'), kids = [...$('.st-chart').children].map(e => e.getBoundingClientRect()), inner = [...plot.querySelectorAll('svg.st-svg, .st-bars, .chart, .lbls')].map(e => e.getBoundingClientRect().bottom);
      return { fixed: [R(sh), R($('.st-groups')), R($('.st-chart')), R($('[data-close]'))].join(' | '), drawn: !!plot.querySelector('polyline, .st-bar, .chart'), says: plot.textContent, tip: tip.textContent, tipCut: tip.scrollHeight > tip.clientHeight + 1, cut,
        wide: [sh, side, document.documentElement, $('.st-chart')].map(e => e.scrollWidth - e.clientWidth), low: Math.max(...kids.map(k => k.bottom), ...inner) - cr.bottom, btn: Math.min(...[...document.querySelectorAll('#sheet .st-groups button')].map(e => e.getBoundingClientRect().height)),
        rows: [...T.querySelectorAll('tr[data-k]')].map(e => e.dataset.k), rowH: Math.min(...[...T.querySelectorAll('tr[data-k]')].map(e => e.getBoundingClientRect().height)), cols: T.rows[0].cells.length - 1, cur: [...T.querySelectorAll('[aria-current]')].map(e => e.dataset.k).join(), groups: [...document.querySelectorAll('#sheet .st-groups button')].map(e => e.dataset.grp) };
    });
    const told = new Set(), first = await look(), hist =!!(st.hist && st.hist.length);
    check(first.groups.length === 7, `${tag}: seven groups`);
    for (const g of first.groups) {
      await p.click(`#sheet .st-groups [data-grp="${g}"]`); const s0 = await look();
      if (out) await p.screenshot({ path: path.join(out, `${name}-${size}-${g}.png`) });
      check(s0.btn >= 40 && s0.rowH >= 33, `${tag} ${g}: tap sizes ${s0.btn}, ${s0.rowH}`); check(s0.rows.length && s0.cols === st.players.filter(P => P.kind !== 'none').length, `${tag} ${g}: ${s0.rows.length} rows, ${s0.cols} players`);
      for (const k of s0.rows) {
        await p.click(`#sheet .st-tab:not([hidden]) tr[data-k="${k}"]`); const s = await look(), at = `${tag} ${g}/${k}`;
        check(s.fixed === first.fixed, `${at}: nothing moves\n  ${first.fixed}\n  ${s.fixed}`); check(s.cur === k, `${at}: is the one drawn (${s.cur})`);
        check(s.drawn || (!hist && /Graphs start once|No graph/.test(s.says)), `${at}: draws something (${s.says.slice(0, 60)})`); check(s.tip.length > 8 && !s.tipCut, `${at}: explained in full: ${s.tip}`);
        if (/^(dots|dot\d|gave|took|gain|acc|hurt|luck)$/.test(k)) { told.add(k); check(!!st.rec && await p.evaluate(() => document.querySelectorAll('#sheet .st-plot polyline').length > 1), `${at}: a line per player`); }
        check(s.wide.every(w => w <= 0) && s.low <= 1, `${at}: nothing sticks out (${s.wide}; ${s.low})`); check(!s.cut.length, `${at}: cut off: ${s.cut}`);
      }
    }
    check(st.rec ? ['dots', 'dot0', 'gave', 'took', 'gain', 'acc', 'luck'].every(k => told.has(k)) : !told.size, `${tag}: the recorded rows: ${[...told]}`); // a game from before has none
    if (hist) { // a tap on the graph tells the turn; the small chart follows a tapped row
      await p.click('#sheet [data-grp="income"]'); await p.click('#sheet .st-tab:not([hidden]) tr[data-k="got"]');
      const h = p.locator('#sheet .st-hit'), box = await h.boundingBox(); await h.click({ position: { x: box.width * .6, y: 40 } });
      check(/Turn \d+/.test(await p.textContent('#sheet .st-tip')), `${tag}: a tap on the graph tells the turn`); if (out) await p.screenshot({ path: path.join(out, `${name}-${size}-tip.png`) });
      check(await p.evaluate(() => document.querySelector('#liveChart .lc-k').textContent) === 'Collected', `${tag}: the small chart follows`);
      // the game goes on under the open sheet: the numbers follow
      const same = await p.evaluate(() => { const C = window.__catan, st = JSON.parse(JSON.stringify(C.app.st)); st.stats[0].stole += 7; C.app.st = st; C.changed(); return +document.querySelector('#sheet .st-tab:not([hidden]) tr[data-k="stole"]').cells[1].textContent === st.stats[0].stole; });
      check(same, `${tag}: an open sheet stays current`);
    }
    check(!errs.length, `${tag}: page errors ${errs.join(' | ')}`); await ctx.close(); console.log('done ' + tag);
  }
} finally { await b.close(); }
console.log(bad ? `${bad} of ${n} FAILED` : `ALL ${n} PASS`);
process.exit(bad ? 1 : 0);
