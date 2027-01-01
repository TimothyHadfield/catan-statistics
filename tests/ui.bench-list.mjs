// Master in the Benchmark's level list: always there, greyed out with the reason while it can't be played, and never Hard in its place (docs/master-plan.md, C2).
// Tim about the seat list: "when I select the opponenet I only see up to expert, not master." The look-ahead's worker is a stand-in here, so the test
// decides when the speed check ends and how; the 30 s until the next check are 1.5 s.
//   node tests/ui.bench-list.mjs <baseUrl> [outDir]      (serve the folder first)
import { createRequire } from 'node:module';
import path from 'node:path';
import os from 'node:os';
const require = createRequire(import.meta.url);
const pw = require(path.join(os.homedir(), '.claude/tools/node_modules/playwright'));
const [base, out] = process.argv.slice(2);
let bad = 0;
const check = (ok, msg) => { console.log((ok ? 'PASS ' : 'FAIL ') + msg); if (!ok) bad++; };
const BN = require('../js/bench.js'), EN = require('../js/engine.js'), AI = require('../js/ai.js'), F = require('./bench-fixture.cjs'), { MASTER } = require('../js/own/look-client.js');
const MA = BN.masterId(MASTER.tag), PICK = 'catan.bench.pick', json = JSON.stringify, SLOW = 'Master (computer too slow or busy)', BUSY = 'Master (checking speed)', PHONE = 'Master (computer only)';
// a Master game set aside after 30 moves, as the page writes it
const set = F.memStore(), rng = F.rngOf(7), copy = x => JSON.parse(json(x)), actions = []; BN.startSeries(set, MA); let st = BN.newGame(EN, 1, MA); st.gid = 'aside1';
while (actions.length < 30) { const p = EN.actors(st)[0], s = copy(st); s.players[p].level = 'hard'; const a = AI.choose(s, p, rng); st = EN.apply(copy(st), p, a); actions.push([p, a]); }
set.set(BN.gameKey(MA), { deal: 1, level: MA, build: BN.masterTag(MASTER.tag), st, actions });
const NOW = { [PICK]: json(MA) }, ASIDE = { ...set.m, ...NOW };

async function open(n, seed, hash, rate) { // rate: what the check finds; null = it doesn't end yet
  const phone = n === 'phone', b = await pw[phone ? 'webkit' : 'chromium'].launch({ headless: true });
  const ctx = await b.newContext(phone ? { ...pw.devices['iPhone 15'], viewport: { width: 393, height: 659 } } : { viewport: { width: 1280, height: 800 } });
  await ctx.addInitScript(([m, rate]) => {
    try { if (!sessionStorage.getItem('seeded')) { localStorage.clear(); for (const k in m) localStorage.setItem(k, m[k]); localStorage.setItem('catan.settings', JSON.stringify({ speed: 'fast', wait: 'never' })); sessionStorage.setItem('seeded', '1'); } } catch (e) {}
    const W0 = window.Worker, T0 = window.setTimeout.bind(window); window.setTimeout = (f, t, ...a) => T0(f, t === 30000 ? 1500 : t, ...a);
    window.__rate = rate; window.__checks = 0; window.__ask = []; window.__end = r => { window.__rate = r; window.__ask.splice(0).forEach(f => f()); };
    window.Worker = function (url, o) {
      if (!/look-lead/.test(url)) return new W0(url, o); window.__checks++;
      const w = { terminate() { w.gone = true; }, postMessage(q) { const say = d => T0(() => { if (!w.gone) w.onmessage({ data: { id: q.id, ...d } }); }, 20); if (!q.open) { say({ error: 'stand-in' }); return; } const f = () => say({ ok: true, rate: window.__rate, form: 'today' }); if (window.__rate == null) window.__ask.push(f); else f(); } };
      return w;
    };
  }, [seed, rate]);
  ctx.setDefaultTimeout(5000); const p = await ctx.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto(base + hash); await p.waitForTimeout(1500);
  p.end = async what => { check(!errs.length, `${what}: no errors ${errs.slice(0, 3).join(' | ')}`); await b.close(); };
  p.shot = name => (out ? p.screenshot({ path: path.join(out, `bench-list-${n}-${name}.png`) }) : null);
  return p;
}
const at = p => p.evaluate(MA => {
  const m = document.querySelector(`[data-blv="${MA}"]`), go = document.querySelector('#benchBtn'), on = document.querySelector('[data-blv][aria-pressed="true"]'), seg = document.querySelector('#benchSeg').getBoundingClientRect(), see = e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.top >= 0 && r.bottom <= innerHeight && r.right <= innerWidth; };
  return { master: m ? m.textContent + (m.disabled ? ' off' : ' on') : 'missing', picked: on ? on.textContent : 'none', go: go.textContent + (go.disabled ? ' off' : ' on'), head: document.querySelector('.bench-row b').innerText.replace(/\s*\?$/, '').trim(), saved: localStorage.getItem('catan.bench.pick'), fits: see(go) && [...document.querySelectorAll('[data-blv]')].every(b => see(b) && b.getBoundingClientRect().right <= seg.right + 0.5) && document.documentElement.scrollWidth <= innerWidth + 1 };
}, MA);
const want = async (p, w, what) => { const a = await at(p); check(Object.keys(w).every(k => a[k] === w[k]) && a.fits, `${what}: ${json(a)}`); return a; };
const until = async (p, f, arg, ms = 8000) => { try { await p.waitForFunction(f, arg, { timeout: ms }); return true; } catch (e) { return false; } };
const level = p => p.evaluate(() => (__catan.app.bench ? __catan.app.bench.level : null) + (__catan.app.st ? ' ' + __catan.app.st.players.map(P => P.ahead || 0).join('') : ''));
const say = (p, w) => until(p, ([MA, w]) => (document.querySelector(`[data-blv="${MA}"]`) || {}).textContent === w, [MA, w]);
let p = null; const part = async (name, f) => { try { await f(); } catch (e) { check(false, `${name}: stopped: ${String(e.message).split('\n')[0]}`); if (p) await p.context().browser().close(); } };
const more = p => p.evaluate(() => [...document.querySelectorAll('.menu [data-go="bench"]')].map(b => b.innerText.replace(/\s+/g, ' ') + (b.disabled ? ' off' : ' on')).join(' | ')), line = `Continue Benchmark Master 1/10 · turn ${st.turns + 1}`;
const main = p => p.evaluate(() => document.querySelector('.mn-go').innerText.replace(/\s+/g, ' ') + (document.querySelector('.mn-go').disabled ? ' off' : ' on')), goTop = p => p.evaluate(() => Math.round(document.querySelector('#benchBtn').getBoundingClientRect().top));

await part('1 opened early', async () => {
// 1. a laptop, the list opened before the check ends, nothing picked before: Hard is picked, Master says what it waits for, and it comes in place
p = await open('laptop', {}, '#bench', null);
await want(p, { master: BUSY + ' off', picked: 'Hard', go: 'Start on', saved: null }, 'laptop, check running'); await p.shot('checking');
await p.evaluate(() => { document.querySelector('[data-blv="hard"]').focus(); document.querySelectorAll('[data-blv]').forEach(b => { b.__same = true; }); }); const top0 = await goTop(p); await p.evaluate(() => window.__end(5));
check(await say(p, 'Master'), 'laptop: the check ended, no tap needed');
check(await p.evaluate(() => [...document.querySelectorAll('[data-blv]')].every(b => b.__same) && document.activeElement.dataset.blv === 'hard'), 'laptop: updated in place, the list keeps the focus'); check(await goTop(p) === top0, `laptop: Start doesn't move when it comes (${top0}, ${await goTop(p)})`); await want(p, { master: 'Master on', picked: 'Hard', go: 'Start on' }, 'laptop, check passed'); await p.shot('ready');
await p.end('laptop, list opened early');
}); await part('2 picked last time', async () => {
// 2. Master picked last time: it stays picked, Start waits, then starts a Master game
p = await open('laptop', NOW, '#bench', null);
await want(p, { master: BUSY + ' off', picked: BUSY, go: 'Start off', head: 'Benchmark Master', saved: json(MA) }, 'laptop, Master picked last time, check running'); await p.shot('picked-checking');
await p.evaluate(() => document.querySelector('#benchBtn').click()); await p.waitForTimeout(300); check(await level(p) === 'null', `laptop: Start holds (${await level(p)})`);
if (await p.$('#benchBtn')) { await p.evaluate(() => window.__end(5)); await say(p, 'Master'); await want(p, { master: 'Master on', picked: 'Master', go: 'Start on' }, 'laptop, Master picked last time, check passed'); await p.click('#benchBtn'); await p.waitForTimeout(400); }
check(await level(p) === `${MA} 0111`, `laptop: Start starts a Master game (${await level(p)})`);
await p.end('laptop, Master picked last time');
}); await part('3 check failing', async () => {
// 3. the check fails: the reason, the pick is kept, another level can be picked and is the one that starts; asked again by itself
p = await open('laptop', NOW, '#bench', null); const top9 = await goTop(p); await p.evaluate(() => window.__end(0.2)); await say(p, SLOW);
await want(p, { master: SLOW + ' off', picked: SLOW, go: 'Start off', saved: json(MA) }, 'laptop, too slow'); await p.shot('slow');
const top1 = await goTop(p); await p.evaluate(() => { window.__rate = 5; }); const c0 = await p.evaluate(() => window.__checks); check(await say(p, 'Master') && await p.evaluate(() => window.__checks) > c0 && (await at(p)).go === 'Start on', 'laptop: asked again after the wait without a redraw, and it passed');
check(top9 === top1 && await goTop(p) === top1, `laptop: Start doesn't move from checking to too slow to ready (${top9}, ${top1},${await goTop(p)})`); await p.shot('slow-then-ready'); await p.end('laptop, check failing');
}); await part('3b another level', async () => {
p = await open('laptop', NOW, '#bench', 0.2); await say(p, SLOW); await p.click('[data-blv="easy"]'); await p.waitForTimeout(200);
await want(p, { master: SLOW + ' off', picked: 'Easy', go: 'Start on', saved: json('easy') }, 'laptop, too slow, Easy picked'); await p.evaluate(MA => localStorage.setItem('catan.bench.pick', JSON.stringify(MA)), MA); await p.click('#benchBtn'); await p.waitForTimeout(400); check(await level(p) === 'easy 0000', `laptop: the level shown is the one that starts, also when the saved pick changed meanwhile (${await level(p)})`);
await p.end('laptop, another level');
}); await part('4 set aside', async () => {
// 4. a Master game set aside: Resume waits too, in the Benchmark and on the menu; then it goes on
p = await open('laptop', ASIDE, '#menu', null);
check(await more(p) === `${line} (checking speed) off`, `laptop, menu: ${await more(p)}`); check(/^Play .* on$/.test(await main(p)), `laptop, menu: a new game is still one tap away: ${await main(p)}`); await p.shot('menu-checking');
await p.evaluate(() => __catan.goTab('bench')); await p.waitForTimeout(300); await want(p, { master: BUSY + ' off', picked: BUSY, go: 'Resume off' }, 'laptop, game set aside, check running'); await p.shot('resume-checking');
await p.evaluate(() => window.__end(5)); await say(p, 'Master'); await want(p, { picked: 'Master', go: 'Resume on' }, 'laptop, game set aside, check passed');
if (await p.evaluate(() => !document.querySelector('#benchBtn').disabled)) { await p.click('#benchBtn'); await p.waitForTimeout(500); } const on = await p.evaluate(() => [__catan.app.rec.length, __catan.app.bench && __catan.app.bench.level]); check(on[0] >= 30 && on[1] === MA, `laptop: Resume goes on with it: ${on}`);
await p.end('laptop, game set aside');
}); await part('4b menu', async () => {
p = await open('laptop', ASIDE, '#menu', null); await p.evaluate(() => window.__end(5)); check(await until(p, () => /Benchmark Master/.test((document.querySelector('.mn-go') || {}).innerText)), `laptop, menu: after the check it is the big Continue: ${await main(p)}`); await p.end('laptop, menu');
}); await part('5 game log', async () => {
// 5. a started Master game stays open in the game log while it can't go on (it was settled as given up)
p = await open('laptop', { ...NOW, 'catan.ahead': '1' }, '#bench', 5); await p.click('#benchBtn'); await p.waitForTimeout(400);
if (await p.$('#quitBtn')) { await p.click('#quitBtn'); await p.waitForTimeout(300); await p.click('#benchLater'); await p.waitForTimeout(400); }
const logged = () => p.evaluate(MA => !!window.Profile.openGame('bench-' + MA), MA), l0 = await logged(); await p.evaluate(() => { localStorage.removeItem('catan.ahead'); window.name = 'x'; }); await p.reload(); await p.waitForTimeout(800); check(l0 && await logged(), `laptop: the game log keeps it open (${l0}, ${await logged()})`); await p.end('laptop, game log');
}); await part('6 phone', async () => {
// 6. a phone: always there, "computer only", nothing is timed; picked last time (Master games saved here) it stays shown, Resume says no
p = await open('phone', {}, '#bench', 5); await want(p, { master: PHONE + ' off', picked: 'Hard', go: 'Start on' }, 'phone'); await p.shot('list'); await p.end('phone');
}); await part('6b phone, picked last time', async () => {
p = await open('phone', ASIDE, '#bench', 5); await want(p, { master: PHONE + ' off', picked: PHONE, go: 'Resume off', saved: json(MA) }, 'phone, Master picked last time'); await p.shot('picked');
await p.evaluate(() => __catan.goTab('menu')); await p.waitForTimeout(400); check(await more(p) === `${line} (computer only) off` && /^Play .* on$/.test(await main(p)), `phone, menu: ${await main(p)} / ${await more(p)}`); check(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'phone, menu: no sideways overflow'); await p.shot('menu');
check(await p.evaluate(() => !window.__checks), 'phone: nothing of the look-ahead started'); await p.evaluate(() => __catan.goTab('bench')); await p.waitForTimeout(200); await p.click('[data-blv="hard"]'); await p.waitForTimeout(200); await want(p, { picked: 'Hard', go: 'Start on' }, 'phone, Hard picked instead'); await p.end('phone, Master picked last time');
});

console.log(bad ? bad + ' FAILED' : 'ALL PASS');
process.exit(bad ? 1 : 0);
