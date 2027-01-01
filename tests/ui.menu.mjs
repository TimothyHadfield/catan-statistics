// Main menu, Benchmark review, game review (replay), "vs each level" (Tim 2026-12-16), headless WebKit at 393 px
// and 1280 px. Storage is filled with a real finished 10-game series saved in today's exact format
// (tests/bench-fixture.cjs) plus game-log records; the pages must read it without writing a byte.
//   node tests/ui.menu.mjs <baseUrl> [outDir]      (serve the folder first)
import { createRequire } from 'node:module';
import path from 'node:path';
import os from 'node:os';
const require = createRequire(import.meta.url);
const pw = require(path.join(os.homedir(), '.claude/tools/node_modules/playwright'));
const F = require('./bench-fixture.cjs'), B = require('../js/bench.js'), R = require('../js/review.js'), DATA = require('../js/bench-data.js'), D = require('../js/bench-deals.js');
const [base, out] = process.argv.slice(2);
let bad = 0;
const check = (ok, msg) => { console.log((ok ? 'PASS ' : 'FAIL ') + msg); if (!ok) bad++; };
const shot = (p, name) => (out ? p.screenshot({ path: path.join(out, name) }) : null);
const visible = (p, sel) => p.evaluate(s => { const e = document.querySelector(s); if (!e) return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.top >= 0 && r.bottom <= innerHeight + 0.5; }, sel);
const overflow = p => p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
const rect = (p, sel) => p.evaluate(s => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(Math.round).join(','); }, sel);

// ---- the fixture: series 1 finished (deals 1-10) with its 10 replays, and a game log
const fx = F.series({});
const ls = Object.assign({}, fx.store.m);
const S = B.load(fx.store, 'hard'), rv = R.seriesReview(S.series[0], DATA, 'hard');
const day = 1765843200;
const log = S.series[0].games.map((g, k) => ({ i: 'b' + g.deal, s: day + k * 4000, e: day + k * 4000 + 3000, u: 2900, r: g.won ? 'w' : 'l', c: 1, m: 'benchmark', l: 'hard', n: 4, f: D.deal(g.deal).pos, sc: g.vp, x: { bench: g.deal, build: 'hard@5' } }))
  .concat([{ i: 'e1', e: day + 50000, r: 'w', m: 'computer', l: 'easy', n: 3, sc: 10 }, { i: 'e2', e: day + 50100, r: 'l', m: 'computer', l: 'medium', n: 4, sc: 6 },
    { i: 'e3', e: day + 50200, r: 'l', m: 'computer', n: 4, o: ['hard', 'easy', 'medium'], sc: 7 }, { i: 'e4', e: day + 50300, r: 'w', c: 1, m: 'computer', l: 'expert', n: 4, sc: 10 }]);
// Expert per version (Tim 2026-12-16): a finished Expert v3.2 series, an older version's series left at 3/10
// (that Expert is no longer on the site: "incomplete"), and their game-log records with the build tags
const XV = require('../js/expert.js').VERSION, NV = require('../js/own/own-expert.js').VERSION, /* our network's Expert */XID = 'expert-' + XV, OLD = 'expert-v3.1';
const xg = (d, won) => ({ deal: d, build: `expert@${XV}/b32/s0/neutral`, won, place: won ? 1 : 3, vp: won ? 10 : 6, t: 1, x: { got: 45, town: 3, luck: 1 } });
ls['catan.bench.' + XID] = JSON.stringify({ v: 1, level: XID, series: [{ n: 1, games: Array.from({ length: 10 }, (_, k) => xg(k + 1, k === 4)) }] });
ls['catan.bench.' + OLD] = JSON.stringify({ v: 1, level: OLD, series: [{ n: 1, games: [1, 2, 3].map(d => Object.assign(xg(d, d === 2), { build: 'expert@v3.1/b8/s0/neutral' })) }] });
log.push(...Array.from({ length: 10 }, (_, k) => ({ i: 'x' + k, e: day + 60000 + k, r: k === 4 ? 'w' : 'l', c: 1, m: 'benchmark', l: 'expert', n: 4, sc: 7, x: { bench: k + 1, build: `expert@${XV}/b32/s0/neutral` } })),
  ...[1, 2, 3].map(k => ({ i: 'o' + k, e: day + 55000 + k, r: k === 2 ? 'w' : 'l', c: 1, m: 'benchmark', l: 'expert', n: 4, sc: 7, x: { bench: k, build: 'expert@v3.1/b8/s0/neutral' } })));
ls['gamelog:catan'] = JSON.stringify({ v: 1, g: log, old: { g: 0, w: 0, l: 0, d: 0 } });
ls['catan.settings'] = JSON.stringify({ speed: 'test' });
const vs = R.vsLevels(log, 'all');
console.log(`fixture: ${Object.keys(ls).length} keys, ${Math.round(JSON.stringify(ls).length / 1024)} KB; series ${rv.wins} wins vs Hard ${rv.hard.wins.toFixed(2)} / even ${rv.even.wins}; "${rv.verdict}"`);

const b = await pw.webkit.launch({ headless: true });
for (const [n, opts] of [['phone', { ...pw.devices['iPhone 15'], viewport: { width: 393, height: 659 } }], ['laptop', { viewport: { width: 1280, height: 800 } }]]) {
  const ctx = await b.newContext(opts);
  await ctx.addInitScript(m => { try { if (!sessionStorage.getItem('seeded')) { localStorage.clear(); for (const k in m) localStorage.setItem(k, m[k]); sessionStorage.setItem('seeded', '1'); } } catch (e) {} }, ls);
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  const benchKeys = () => p.evaluate(() => JSON.stringify(Object.keys(localStorage).filter(k => /^catan\.bench|^gamelog:catan$/.test(k) && k !== 'catan.bench.pick').sort().map(k => [k, localStorage.getItem(k)])));
  await p.goto(base); await p.waitForTimeout(1000);
  const keys0 = await benchKeys();
  // 0. the first screen: a card per game with its rules, then that game's menu in its own look
  const cards = await p.$$eval('[data-xgame]', bs => bs.map(x => x.dataset.xgame).join());
  check(cards.startsWith(',sea,ck,tb,ep') && await p.evaluate(() => { const v = document.querySelector('#pageView'); return v.scrollHeight <= v.clientHeight + 1 && document.querySelector('#backBtn').disabled; }) && !(await overflow(p)), `${n}: first screen: a card per game, no scrolling, back is off: ${cards}`);
  await p.click('[data-why="ed:sea"]'); await p.waitForTimeout(400); check((await p.innerText('#sheet')).length > 400, `${n}: ? on a card opens that game's rules`); await p.click('#sheet [data-close]'); await p.waitForTimeout(400);
  const looks = [];
  for (const k of ['sea', 'ck', 'tb', 'ep', '']) { await p.click(`[data-xgame="${k}"]`); if (k === 'sea') await p.click('.mp'); await p.waitForTimeout(700); looks.push(await p.evaluate(() => document.body.dataset.x + getComputedStyle(document.body).backgroundColor + getComputedStyle(document.body).backgroundImage.length + location.hash)); for (let i = k === 'sea' ? 2 : k ? 1 : 0; i--;) { await p.click('#backBtn'); await p.waitForTimeout(200); } }
  check(new Set(looks).size === 5 && looks.every(l => l.endsWith('#menu')), `${n}: each game has its own menu and look: ${looks.join(' ')}`);
  // 1. menu
  const tiles = await p.$$eval('[data-menu]', bs => bs.map(x => x.dataset.menu).join());
  check(tiles === 'start,start,setup,online,tracker,rules,stats', `${n}: menu sections ${tiles}`);
  check(await p.evaluate(() => { const v = document.querySelector('#pageView'); return v.scrollHeight <= v.clientHeight + 1 && document.documentElement.scrollHeight <= innerHeight + 1; }), `${n}: menu fits without scrolling`);
  check(await visible(p, '.mn-go') && await visible(p, '[data-menu="stats"]') && await visible(p, '.mn-board') && await visible(p, '#gearBtn'), `${n}: board, Play, tiles and the Settings gear on screen`);
  check(/^Play\s*vs 3 Medium$/.test((await p.innerText('.mn-go')).trim()), `${n}: Play names the last setup`);
  await p.click('#gearBtn'); await p.waitForTimeout(150);
  check(await p.evaluate(() => location.hash === '#settings' && getComputedStyle(document.querySelector('#gearBtn')).display === 'none'), `${n}: the gear opens Settings`);
  await p.click('#backBtn'); await p.waitForTimeout(150);
  check(!(await p.$('#tabsBottom')) && await p.evaluate(() => !document.querySelector('#backBtn').disabled), `${n}: no tab bar; back leads to the first screen`);
  await shot(p, `menu-${n}.png`);
  // 2. Benchmark section -> series list
  await p.click('[data-menu="stats"]'); await p.waitForTimeout(150); await p.click('[data-menu="bench"]'); await p.waitForTimeout(200);
  const row = await p.evaluate(() => (document.querySelector('[data-series]') || {}).innerText || '');
  check(/Series 1/.test(row) && new RegExp(`${rv.wins} wins?`).test(row), `${n}: bench section lists series 1: ${row.replace(/\s+/g, ' ')}`);
  check(await visible(p, '#benchBtn') && (await p.textContent('#benchBtn')) === 'Start new', `${n}: Start new is on screen`);
  await shot(p, `bench-section-${n}.png`);
  // 3. series review
  await p.click('[data-series="hard:1"]'); await p.waitForTimeout(200);
  const sr = await p.evaluate(() => ({ v: document.querySelector('.bd-v').textContent, t: document.querySelector('.sr-tbl').innerText, rows: document.querySelectorAll('.sr-list tbody tr').length, hash: location.hash }));
  const f1 = x => (Math.round(x * 10) / 10).toString();
  check(sr.v === rv.verdict, `${n}: verdict "${sr.v}"`);
  check(sr.rows === 10 && sr.hash === '#series-hard:1', `${n}: 10 games listed (${sr.hash})`);
  check(sr.t.includes(f1(rv.hard.wins)) && sr.t.includes('2.5') && new RegExp(`Wins\\s+${rv.wins}\\s`).test(sr.t), `${n}: wins vs Hard ${f1(rv.hard.wins)} and even 2.5: ${sr.t.replace(/\s+/g, ' ')}`);
  check(await visible(p, '.sr-list tbody tr:last-child'), `${n}: all 10 games on screen without scrolling`);
  check(!(await overflow(p)), `${n}: no sideways overflow`);
  await shot(p, `series-${n}.png`);
  // 4. game review: the end of the replay first
  await p.click('.sr-list tbody tr[data-review="hard:3"]'); await p.waitForTimeout(600);
  const end = await p.evaluate(() => {
    const a = __catan.app, rv = a.rv, last = rv.steps[rv.steps.length - 1].st, rec = JSON.parse(localStorage.getItem('catan.bench.hard.r3'));
    const strip = s => { const o = JSON.parse(JSON.stringify(s)); delete o.lk; delete o.gid; return JSON.stringify(o); };
    return { hash: location.hash, steps: rv.steps.length, i: rv.i, same: strip(last) === strip(CatanBench.replay(CatanEngine, rec)), rows: document.querySelectorAll('#rvBody .endrow').length,
      stats: !!document.querySelector('#rvBody .rv-st'), hidden: [...document.querySelectorAll('#rvBody .eh')].map(e => e.innerText).join('|') };
  });
  check(end.hash === '#review-hard:3' && end.i === end.steps - 1 && end.steps > 20, `${n}: review opens at the end (${end.i}/${end.steps - 1})`);
  check(end.same, `${n}: board rebuilt from the replay = the saved game`);
  check(end.rows === 4 && end.stats && /hidden/.test(end.hidden), `${n}: end standings (with hands) + stats vs Hard`);
  check(await visible(p, '#rvSlider') && await visible(p, '#board'), `${n}: board and replay slider on screen`);
  const ctl0 = await rect(p, '#rvSlider');
  await shot(p, `review-end-${n}.png`);
  // middle: what you could see then
  const mid = Math.floor(end.steps / 2);
  await p.evaluate(i => __catan.rvGo(i), mid); await p.waitForTimeout(150);
  const m = await p.evaluate(() => {
    const items = [...document.querySelectorAll('#rvBody .hands li')];
    return { lbl: document.querySelector('#rvLbl').innerText, lines: document.querySelectorAll('#rvBody .rv-lines li').length, end: document.querySelectorAll('#rvBody .endrow').length,
      mine: items[0] ? items[0].querySelectorAll('.hc .ri').length : 0, others: items.slice(1).map(li => li.querySelectorAll('.hc .ri').length + '/' + li.querySelectorAll('.ic-card').length).join(), hidden: !!document.querySelector('.hv') };
  });
  check(/Turn \d+/.test(m.lbl) && m.lines > 0 && m.end === 0 && !m.hidden, `${n}: middle step "${m.lbl.replace(/\s+/g, ' ')}", ${m.lines} log lines, no end reveal`);
  check(m.mine === 5 && m.others === '0/1,0/1,0/1', `${n}: your cards by kind, computers' as a count only (${m.mine}; ${m.others})`);
  check(await rect(p, '#rvSlider') === ctl0, `${n}: the controls don't move when stepping`);
  await shot(p, `review-mid-${n}.png`);
  await p.click('#rvPrev'); await p.waitForTimeout(100);
  check(await p.evaluate(i => __catan.app.rv.i === i - 1, mid), `${n}: ◀ steps back one turn`);
  await p.evaluate(() => __catan.rvGo(0)); await p.waitForTimeout(150);
  check(await p.evaluate(() => document.querySelectorAll('#live .bld').length === 0 && document.querySelector('#rvPrev').disabled), `${n}: start = empty board, ◀ off`);
  await shot(p, `review-start-${n}.png`);
  check(!(await overflow(p)), `${n}: no sideways overflow`);
  // 5. back: series -> bench -> menu
  const hashes = [];
  for (let k = 0; k < 4; k++) { await p.click('#backBtn'); await p.waitForTimeout(200); hashes.push(await p.evaluate(() => location.hash)); }
  check(hashes.join() === '#series-hard:1,#bench,#stats,#menu', `${n}: back goes where you were: ${hashes.join(' ')}`);
  // 5b. pick a level: Expert (this site's version) with its own series, the older version's kept apart
  await p.click('[data-menu="stats"]'); await p.waitForTimeout(150); await p.click('[data-menu="bench"]'); await p.waitForTimeout(200);
  const seg = await p.$$eval('#benchSeg button', bs => bs.map(x => x.textContent + (x.getAttribute('aria-pressed') === 'true' ? '*' : '')).join());
  check(seg.replace(/ \((checking speed|computer too slow or busy)\)$/, n === 'laptop' ? '' : '$&') === `Easy,Medium,Hard*,Expert ${XV},Expert ${NV},Master${n === 'laptop' ? '' : ' (computer only)'}`,`${n}: level picker ${seg}`);
  check(await visible(p, '#benchSeg') && await visible(p, '#benchBtn'), `${n}: picker and Start on screen without scrolling`);
  await p.click(`[data-blv="${XID}"]`); await p.waitForTimeout(200);
  const xb = await p.evaluate(() => ({ box: document.querySelector('.bench-row').innerText.replace(/\s+/g, ' '), rows: [...document.querySelectorAll('.ser-row')].map(r => r.innerText.replace(/\s+/g, ' ').trim()), sub: document.querySelector('.pg-bench .phase .small.muted').innerText }));
  check(xb.box.includes(`Benchmark Expert ${XV}`) && xb.rows.length === 2 && /^Series 1 done/.test(xb.rows[0]) && /^v3\.1 · Series 1 incomplete/.test(xb.rows[1]), `${n}: Expert section: ${xb.box} | ${xb.rows.join(' | ')}`);
  check(await p.evaluate(() => { const v = document.querySelector('#pageView'); return v.scrollHeight <= v.clientHeight + 1 && document.documentElement.scrollHeight <= innerHeight + 1; }), `${n}: Expert section fits without scrolling`);
  check(!(await overflow(p)), `${n}: no sideways overflow`);
  await shot(p, `bench-picker-expert-${n}.png`);
  await p.click(`[data-series="${XID}:1"]`); await p.waitForTimeout(200);
  const xs = await p.evaluate(() => ({ h: document.querySelector('.pg-series .head').innerText.replace(/\s+/g, ' '), th: document.querySelector('.sr-tbl thead').innerText.replace(/\s+/g, ' '), hash: location.hash, rows: document.querySelectorAll('.sr-list tbody tr').length }));
  check(xs.h.startsWith(`Benchmark Expert ${XV} · series 1`) && xs.th.includes(`Expert ${XV}`) && xs.hash === `#series-${XID}:1` && xs.rows === 10, `${n}: Expert series review: ${xs.h} | ${xs.th} | ${xs.hash}`);
  check(await visible(p, '.sr-list tbody tr:last-child'), `${n}: Expert series: all 10 games on screen`);
  await shot(p, `series-expert-${n}.png`);
  await p.click(`.sr-list tbody tr[data-review="${XID}:2"]`); await p.waitForTimeout(500);
  const xr = await p.evaluate(() => document.querySelector('#rvBox .head').innerText.replace(/\s+/g, ' '));
  check(xr.startsWith(`Expert ${XV} · game 2 of 10 · deal 2`), `${n}: Expert game review header: ${xr}`);
  check(!(await overflow(p)), `${n}: no sideways overflow`);
  await shot(p, `review-expert-${n}.png`);
  await p.click('#backBtn'); await p.waitForTimeout(150); await p.click('#backBtn'); await p.waitForTimeout(150);
  await p.click(`[data-series="${OLD}:1"]`); await p.waitForTimeout(200);
  const ob = await p.evaluate(() => document.querySelector('.pg-series .head').innerText.replace(/\s+/g, ' '));
  check(/Benchmark Expert v3\.1 · series 1 incomplete · 3\/10/.test(ob), `${n}: older Expert series keeps its own label: ${ob}`);
  await p.click('#backBtn'); await p.waitForTimeout(150);
  await p.click('[data-blv="hard"]'); await p.waitForTimeout(150);
  await p.click('#backBtn'); await p.waitForTimeout(200); await p.click('#backBtn'); await p.waitForTimeout(200);
  // 6. vs each level
  await p.click('[data-menu="stats"]'); await p.waitForTimeout(200);
  const t = await p.evaluate(() => [...document.querySelectorAll('.vs-tbl tbody tr')].map(r => r.innerText.replace(/\s+/g, ' ').trim()));
  const hard = vs.rows.find(r => r.id === 'hard');
  check(t.length === vs.rows.length + 1 && t.some(r => r.startsWith(`Hard ${hard.games} ${hard.wins} `) && r.includes(f1(hard.even))), `${n}: vs each level: ${t.join(' | ')}`);
  check(t.some(r => r.startsWith('Mixed 1 0')), `${n}: mixed table counted under Mixed`);
  await p.click('[data-vsf="challenge"]'); await p.waitForTimeout(100);
  const tc = await p.evaluate(() => [...document.querySelectorAll('.vs-tbl tbody tr')].map(r => r.innerText.replace(/\s+/g, ' ').trim()));
  check(tc.length === 5 && tc[0].startsWith('Hard 10') && tc[1].startsWith('Expert v3.1 3 1') && tc[2].startsWith(`Expert ${XV} 10 1`) && tc[3].startsWith('Expert 1'), `${n}: challenge only, Expert by version: ${tc.join(' | ')}`);
  await p.click('[data-vsf="all"]'); await p.waitForTimeout(100);
  check(await visible(p, '.vs-tbl tr.tot'), `${n}: table fits on screen`);
  await shot(p, `vs-levels-${n}.png`);
  // 7. "Benchmark complete" on game 10's end screen (the saved game 10 put back on the table, nothing written)
  await p.evaluate(() => { const a = __catan.app, rec = JSON.parse(localStorage.getItem('catan.bench.hard.r10')); a.st = CatanBench.replay(CatanEngine, rec); a.bench = { level: 'hard', deal: 10, build: 'hard@5', done: true }; a.logN = a.st.logN; __catan.goTab('play'); });
  await p.waitForTimeout(400);
  const done = await p.evaluate(() => (document.querySelector('.bench-done') || {}).innerText || '');
  check(/Benchmark complete/.test(done) && done.includes(rv.verdict) && /See full review/.test(done), `${n}: ${done.replace(/\s+/g, ' ').slice(0, 140)}`);
  check(await visible(p, '.bench-done .bd-h') && await visible(p, '#benchReview'), `${n}: complete + See full review on screen without scrolling`);
  await shot(p, `bench-complete-${n}.png`);
  await p.click('#benchReview'); await p.waitForTimeout(200);
  check(await p.evaluate(() => location.hash) === '#series-hard:1', `${n}: See full review opens series 1`);
  // 8. Play deals the board the menu shows; then the menu says Continue, with that game's board
  const nums = () => p.$$eval('.mn-board .tokn', x => x.map(e => e.textContent).join());
  await p.evaluate(() => { const a = __catan.app; a.bench = null; a.st = null; __catan.goTab('menu'); }); await p.waitForTimeout(200);
  const shown = await nums();
  await p.click('.mn-go'); await p.waitForTimeout(300);
  check(shown.length > 20 && await p.evaluate(() => __catan.app.st.hexNum.filter(Boolean).join()) === shown, `${n}: Play starts at once on the board shown`);
  await p.evaluate(() => __catan.goTab('menu')); await p.waitForTimeout(200);
  const go = (await p.innerText('.mn-go')).replace(/\s+/g, ' ');
  check(/^ ?Continue vs computer/.test(go) && await nums() === shown && /^New game$/.test((await p.innerText('.mn-side')).trim()), `${n}: Continue with that game: ${go}`);
  check(await p.evaluate(() => { const v = document.querySelector('#pageView'); return v.scrollHeight <= v.clientHeight + 1; }), `${n}: menu with Resume still fits`);
  await shot(p, `menu-resume-${n}.png`);
  await p.click('.mn-go'); await p.waitForTimeout(300);
  check(await p.evaluate(() => location.hash === '#play' && !!document.querySelector('#mine .hand')), `${n}: Resume opens the table`);
  // 9. a finished game doesn't block Play; Change opens the setup; 6 players show the big board; mixed seats are named
  await p.evaluate(() => { const a = __catan.app; clearTimeout(a.botTimer); a.st.phase = 'over'; a.st.winner = 0; __catan.goTab('menu'); }); await p.waitForTimeout(200);
  await p.click('.mn-side'); await p.waitForTimeout(200);
  check(await visible(p, '#startBtn'), `${n}: Change opens the setup, not the old end screen`);
  await p.click('#nPl [data-n="6"]'); await p.waitForTimeout(150); await p.click('#backBtn'); await p.waitForTimeout(200);
  check(await p.evaluate(() => document.querySelector('.mn-board.big') !== null && /vs 5 Medium/.test(document.querySelector('.mn-go').innerText)), `${n}: 6 players: big board, vs 5 Medium`);
  check(await p.evaluate(() => { const v = document.querySelector('#pageView'); return v.scrollHeight <= v.clientHeight + 1; }) && !(await overflow(p)), `${n}: big board fits`);
  await shot(p, `menu-six-${n}.png`);
  check(await benchKeys() === keys0, `${n}: benchmark saves and the game log are byte-identical after all of it`);
  check(!errs.length, `${n}: no console errors ${errs.slice(0, 3).join(' | ')}`);
  await ctx.close();
}
await b.close();
console.log(bad ? bad + ' FAILED' : 'all passed');
process.exit(bad ? 1 : 0);
