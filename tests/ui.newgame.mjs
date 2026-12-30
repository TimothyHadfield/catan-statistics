// A new game beside unfinished ones (Tim 2026-12-29: "right now you can't start a new game or anything with a
// benchmark or current game halfway through ... I want my progress to be saved, but also start a new game unrelated
// to it"). Headless WebKit, phone and laptop: a benchmark halfway, a normal game halfway, a third game; everything
// comes back after a reload with its own moves, nothing is counted as a loss, nothing scrolls.
//   node tests/ui.newgame.mjs <baseUrl> [outDir] [phone|laptop]      (serve the folder first)
import { createRequire } from 'node:module';
import path from 'node:path';
import os from 'node:os';
const require = createRequire(import.meta.url);
const pw = require(path.join(os.homedir(), '.claude/tools/node_modules/playwright'));
const [base, out, only] = process.argv.slice(2);
let bad = 0;
const check = (ok, msg) => { console.log((ok ? 'PASS ' : 'FAIL ') + msg); if (!ok) bad++; };
const b = await pw.webkit.launch({ headless: true });
for (const [n, opts] of [['phone', { ...pw.devices['iPhone 15'], viewport: { width: 393, height: 659 } }], ['laptop', { viewport: { width: 1280, height: 800 } }]].filter(x => !only || x[0] === only)) {
  const ctx = await b.newContext(opts);
  await ctx.addInitScript(() => { try { if (!sessionStorage.getItem('s')) { localStorage.clear(); localStorage.setItem('catan.settings', JSON.stringify({ speed: 'test' })); localStorage.setItem('gamelog:catan', JSON.stringify({ v: 1, g: [], old: { g: 0, w: 0, l: 0, d: 0 } })); sessionStorage.setItem('s', '1'); } } catch (e) {} });
  const p = await ctx.newPage(); p.setDefaultTimeout(45000); const errs = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  const shot = name => (out ? p.screenshot({ path: path.join(out, `newgame-${name}-${n}.png`) }) : null);
  const wait = ms => p.waitForTimeout(ms);
  const get = k => p.evaluate(q => localStorage.getItem(q), k);
  const menu = async () => { await p.waitForFunction(() => !(history.state && history.state.sheet)); await wait(100); await p.evaluate(() => __catan.goTab('menu')); await wait(200); };
  const txt = s => p.evaluate(q => [...document.querySelectorAll(q)].map(e => e.innerText.replace(/\s+/g, ' ').trim()).join(' | '), s);
  const fits = () => p.evaluate(() => { const v = document.querySelector('#pageView'); return v.scrollHeight <= v.clientHeight + 1 && document.documentElement.scrollWidth <= innerWidth + 1; });
  const st = () => p.evaluate(() => { const a = __catan.app; return a.st && { gid: a.st.gid, turns: a.st.turns, logN: a.st.logN, bench: !!a.bench }; });
  // play your own seat until a given turn, then stop on your move
  const play = t => p.evaluate(t => new Promise((res, rej) => { const t0 = Date.now(), iv = setInterval(() => { const C = __catan, c = C.current(); if (Date.now() - t0 > 45000) { clearInterval(iv); rej(new Error('stuck')); } if (!c || !c.toAct.includes(c.seat)) return; if ((c.g.turns >= t && c.toAct.length === 1 && c.g.phase === 'roll') || c.g.phase === 'over') { clearInterval(iv); res(c.g.turns); return; } try { C.act(CatanAI.choose(C.app.st, c.seat, Math.random)); } catch (e) {} }, 8); }), t);
  const lost = () => p.evaluate(() => (JSON.parse(localStorage.getItem('gamelog:catan') || '{"g":[]}').g || []).map(g => g.m + ':' + g.r).join());

  // 1. a benchmark halfway, then a new game from the menu
  await p.goto(base + '#bench'); await wait(900);
  await p.click('#benchBtn'); await wait(300); await play(6);
  const bench = await get('catan.bench.hard.game'), ser = await get('catan.bench.hard');
  await menu();
  check(/^Continue Benchmark 1\/10/.test(await txt('.mn-go')) && /New game/.test(await txt('.mn-side')), `${n}: benchmark halfway: ${await txt('.mn-go')} + ${await txt('.mn-side')}`);
  await shot('1-bench');
  await p.click('[data-menu="new"]'); await wait(200);
  check(!!(await p.$('#startBtn')), `${n}: New game opens the setup`);
  await p.click('#backBtn'); await wait(250);
  check(/^Continue Benchmark/.test(await txt('.mn-go')), `${n}: backing out keeps Continue on the benchmark`);
  await p.click('[data-menu="new"]'); await wait(200); await p.click('#startBtn'); await wait(300); await play(5);
  const g1 = await st();
  check(!g1.bench && await get('catan.bench.hard.game') === bench && await get('catan.bench.hard') === ser, `${n}: the new game is its own game; the benchmark is untouched ${g1.bench} ${await get('catan.bench.hard.game') === bench} ${await get('catan.bench.hard') === ser}`);
  await menu();
  check(/^Continue vs computer/.test(await txt('.mn-go')) && /Continue Benchmark 1\/10/.test(await txt('.mn-more')) && await fits(), `${n}: both offered: ${await txt('.mn-go')} + ${await txt('.mn-more')}`);
  await shot('2-both');

  // 2. a normal game halfway too: start another from its Quit sheet, then reload
  await p.click('.mn-go'); await wait(200); await p.click('#quitBtn'); await wait(300); await shot('3-quit');
  await p.click('#quitLater'); await wait(400);
  check(!!(await p.$('#startBtn')) && !!(await get('catan.game')), `${n}: "Save it" opens the setup, the game still saved`);
  await p.reload(); await wait(900);
  check((await st()).gid === g1.gid, `${n}: a reload in the setup brings the game back`);
  await menu(); await p.click('[data-menu="new"]'); await wait(200); await p.click('#startBtn'); await wait(300); await play(3);
  const g2 = await st(); check(g2.gid !== g1.gid, `${n}: a third game is going`);
  await p.goto(base + '#menu'); await p.reload(); await wait(900);
  check(/2 more unfinished games/.test(await txt('.mn-more')) && await fits(), `${n}: after a reload: ${await txt('.mn-go')} + ${await txt('.mn-more')}`);
  await shot('4-three');
  await p.click('.mn-more'); await wait(300); await shot('5-sheet');
  check(/Benchmark 1\/10 · turn/.test(await txt('#sheet .btn.block')) && /vs computer · turn/.test(await txt('#sheet .btn.block')), `${n}: the list: ${await txt('#sheet .btn.block')}`);

  // 3. each one goes on where it was
  await p.click('#sheet [data-go="kept"]'); await wait(400);
  let s = await st(); check(s.gid === g1.gid && s.logN >= g1.logN && s.turns >= g1.turns, `${n}: the kept game goes on at turn ${s.turns + 1}`);
  await menu(); await p.click('.mn-more'); await wait(300); await p.click('#sheet [data-go="bench"]'); await wait(400);
  s = await st(); check(s.bench && s.turns >= 6, `${n}: the benchmark goes on at turn ${s.turns + 1}`);
  await menu(); await p.click('.mn-more'); await wait(300); await p.click('#sheet [data-go="kept"]'); await wait(400);
  s = await st(); check(s.gid === g2.gid, `${n}: the third game goes on`);
  check(!(await lost()), `${n}: nothing counted as left or lost: "${await lost()}"`);
  const open = await p.evaluate(() => { const o = Object.keys(localStorage).map(k => [k, localStorage.getItem(k)]).find(([k]) => /open/i.test(k) && /catan/.test(k)); return o ? Object.keys(JSON.parse(o[1])).filter(k => !k.endsWith('~')).sort().join() : ''; });
  check(open === 'bench,g,g2', `${n}: game log holds all three open: ${open}`);

  // 4. quit one: only that one goes; the others stay
  await p.click('#quitBtn'); await wait(300); await p.click('#quitYes'); await wait(500); await menu();
  const left = await p.evaluate(() => [...document.querySelectorAll('.mn-go, .mn-more')].map(e => e.dataset.go).sort().join());
  check(left === 'bench,kept', `${n}: after quitting one, the other two are still there: ${left}`);
  await p.click('[data-go="kept"]'); await wait(400);
  check((await st()).gid === g1.gid, `${n}: the first game is still playable`);

  // 5. challenge game: set aside is not a loss, quitting is
  await menu(); await p.click('[data-menu="new"]'); await wait(200);
  await p.evaluate(() => Profile.setChallenge(true)); await p.click('#startBtn'); await wait(300); await play(2);
  const before = await lost(); await menu(); await p.click('[data-menu="new"]'); await wait(200); await p.evaluate(() => Profile.setChallenge(false)); await p.click('#startBtn'); await wait(300);
  check(await lost() === before && !(await p.evaluate(() => Profile.isChallenge(__catan.app.st.sl || 'g'))), `${n}: a challenge game set aside is not a loss; the new one is a plain game`);
  await menu(); await p.click('.mn-more'); await wait(300); await p.click('#sheet [data-go="kept"]'); await wait(400);
  check(await p.evaluate(() => Profile.isChallenge(__catan.app.st.sl || 'g')), `${n}: picked up again it is still a challenge game`);
  await p.click('#quitBtn'); await wait(300); check(/counts as a loss/.test(await txt('#quitYes')), `${n}: the sheet says quitting is a loss`);
  await p.click('#quitYes'); await wait(400);
  const now = (await lost()).split(',').filter(Boolean).length, was = before.split(',').filter(Boolean).length;
  check(now === was + 1, `${n}: quitting it is written down once (${was} -> ${now})`);

  // 6. no room left on the device: the game going on is never overwritten
  await menu(); await p.click('.mn-more'); await wait(300); await p.click('#sheet [data-go="kept"]'); await wait(400); const g4 = await st();
  await menu(); await p.click('[data-menu="new"]'); await wait(200);
  await p.evaluate(() => { const o = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (k.startsWith('catan.kept.')) throw new Error('QuotaExceededError'); return o.call(this, k, v); }; });
  await p.click('#startBtn'); await wait(300);
  check(!g4.bench && JSON.parse(await get('catan.game')).gid === g4.gid && /No room/.test(await txt('#toast')), `${n}: storage full: no new game over the old one, and it says so`);

  // 7. a room can be made beside a game
  await p.evaluate(() => __catan.goTab('online')); await wait(200);
  check(!!(await p.$('#startBtn')) && !!(await p.$('#joinBtn')), `${n}: Online offers a room with a game unfinished`);
  check(!errs.length, `${n}: no page errors ${errs.slice(0, 3).join(' | ')}`);
  await ctx.close();
}
await b.close();
console.log(bad ? bad + ' FAILED' : 'all passed');
process.exit(bad ? 1 : 0);
