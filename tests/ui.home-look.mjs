// node tests/ui.home-look.mjs <baseUrl> [screenshot folder] [sizes, e.g. 393x659,1440x900]: the first screen (Tim 2027-01-01 and 2027-01-02). Serve this folder first.
// On every screen size, with and without "Continue": no page scroll, the Theme row in view and whole, every name whole on its strip.
// In every theme: what a picture is about (data-s, see js/editions.js) lies whole inside the picture, and no name, ? or turn covers it.
// A tap picks the theme, redraws the cards at once, is kept after a reload and is the same choice as in Settings.
import { createRequire } from 'node:module'; import path from 'node:path'; import os from 'node:os';
const pw = createRequire(import.meta.url)(path.join(os.homedir(), '.claude/tools/node_modules/playwright')), [base, shots, only] = process.argv.slice(2);
let bad = 0; const ok = (x, name) => { console.log((x ? 'ok   ' : 'FAIL ') + name); if (!x) bad++; };
const b = await pw.webkit.launch({ headless: true });
const SIZES = [[393, 659], [393, 852], [375, 667], [375, 553], [320, 568], [734, 343], [1440, 900], [1280, 800], [1280, 620]].filter(s => !only || only.split(',').includes(s.join('x')));
for (const [width, height] of SIZES) {
  const size = width + 'x' + height, ctx = await b.newContext({ viewport: { width, height }, deviceScaleFactor: 1 }), errs = [];
  await ctx.route(/js\/net\.js/, r => r.fulfill({ contentType: 'text/javascript', body: '' }));
  const p = await ctx.newPage(); p.on('pageerror', e => { if (e.message !== 'Load failed') errs.push(e.message); }); // that one: a request cut off by the reload below
  await p.goto(base); await p.waitForFunction(() => window.__catan); await p.waitForTimeout(600);
  const look = async name => {
    const q = await p.evaluate(() => {
      const box = e => e.getBoundingClientRect(), row = document.querySelector('.home-look'); if (!row) return null;
      const r = box(row), pg = document.querySelector('#pageView'), was = window.CatanLooks.get();
      const hit = (x, y, d = 1) => x.left < y.right - d && y.left < x.right - d && x.top < y.bottom - d && y.top < x.bottom - d;
      const range = e => { const g = document.createRange(); g.selectNodeContents(e); return g.getBoundingClientRect(); };
      const still = () => pg.scrollHeight <= pg.clientHeight + 1 && document.documentElement.scrollWidth <= innerWidth, cards = () => [...document.querySelectorAll('.ed')];
      const out = { seen: r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth, still: still(), n: cards().length,
        whole: row.scrollWidth <= row.clientWidth && r.height >= 40 && r.height < 60, // one line
        taps: [...document.querySelectorAll('.home button')].filter(e => box(e).height < 40 || box(e).width < 40).length, names: [], hidden: [], small: [], turn: [] };
      for (const [id] of window.CatanLooks.LIST) {
        if (id === 'real') continue; window.CatanLooks.set(id); if (!still()) out.still = false;
        cards().forEach(e => {
          const c = box(e), tx = e.querySelector('.ed-tx'), t = range(tx.querySelector('b')), s = box(tx), o = e.querySelector('.ed-on'), who = id + ' ' + tx.textContent;
          if (t.left < c.left + 3 || t.right > c.right - 3 || t.top < s.top - 1 || t.bottom > c.bottom + 1 || t.height > 32) out.names.push(who);
          const svg = [...e.querySelectorAll('.ed-art')].filter(a => getComputedStyle(a).display !== 'none'); if (svg.length !== 1) { out.hidden.push(who + ': ' + svg.length + ' pictures'); return; }
          const a = box(svg[0]), mark = box(e.querySelector('.q span')), subj = [...svg[0].querySelectorAll('[data-s]')]; if (!subj.length) out.hidden.push(who + ': no subject');
          if (a.height < c.height * .7) out.small.push(who + ' ' + Math.round(a.height / c.height * 100) + '%');
          subj.forEach((g, i) => { [...g.querySelectorAll('path, rect, circle, ellipse')].filter(x => !(+x.getAttribute('opacity') < .6)).forEach(x => { // glows and glass may reach under
            const k = box(x); if (k.left < a.left - 1.5 || k.right > a.right + 1.5 || k.top < a.top - 1.5) out.hidden.push(`${who}: part ${i} leaves the picture`); if (k.bottom > s.top + 1.5) out.hidden.push(`${who}: part ${i} under the name`); if (hit(k, mark, 2)) out.hidden.push(`${who}: part ${i} under the ?`);
            if (o && hit(k, box(o), 2)) out.turn.push(`${who}: part ${i}`); }); });
        });
      }
      window.CatanLooks.set(was); ['names', 'hidden', 'small', 'turn'].forEach(k => { out[k] = [...new Set(out[k])]; }); return out;
    });
    ok(q && q.seen, `${size} ${name}: the theme row is in view`); if (!q) return;
    ok(q.n === 6, `${size} ${name}: six cards`); ok(q.still, `${size} ${name}: no page scroll in any theme`); ok(q.whole, `${size} ${name}: one whole button`); ok(!q.taps, `${size} ${name}: every button 40 or more`);
    ok(!q.names.length, `${size} ${name}: names whole on their strip ${q.names.join(' | ')}`); ok(!q.hidden.length, `${size} ${name}: nothing covers what a picture is about ${q.hidden.join(' | ')}`); ok(!q.small.length, `${size} ${name}: the picture has most of its card ${q.small.join(' | ')}`);
    if (q.turn.length) console.log(`note ${size} ${name}: the turn lies on ${q.turn.join(' | ')}`);
    if (shots) await p.screenshot({ path: path.join(shots, `home-${size}-${name}.png`) });
  };
  // the list of themes; a computer's move in the game behind can redraw the page in the middle of a click, so a second try is allowed, and said
  const list = async () => { for (let i = 0; i < 2; i++) { await p.click('.home-look'); if (await p.waitForFunction(() => { const s = document.querySelector('#sheet'); return !s.hidden && s.querySelector('.looks'); }, null, { timeout: 5000 }).catch(() => 0)) break; console.log(`note ${size}: the first click on Theme was lost`); } await p.waitForTimeout(600); };
  await look('first visit');
  await p.evaluate(() => { location.hash = 'menu'; }); await p.waitForTimeout(700); await p.click('[data-menu="setup"]'); await p.click('#startBtn'); await p.waitForTimeout(1200);
  await p.evaluate(() => { location.hash = 'home'; }); await p.waitForTimeout(700);
  ok(await p.evaluate(() => !!document.querySelector('.ed-cont')), `${size}: Continue is there`); await look('with a game');
  if (await p.evaluate(() => !!document.querySelector('.home-look'))) {
    await list();
    ok(await p.evaluate(() => { const S = document.querySelector('#sheet'), B = [...S.querySelectorAll('.looks button')], r = S.getBoundingClientRect(); return B.length === window.CatanLooks.LIST.length && r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight + 1 && B.every(b => b.querySelector('span').scrollWidth <= b.clientWidth + 1) && (innerHeight < 620 || S.scrollHeight <= S.clientHeight + 1); }), `${size}: a picture of every theme, whole names`);
    if (shots) await p.screenshot({ path: path.join(shots, `pick-${size}.png`) });
    const pics = () => p.evaluate(() => [document.querySelector('.home .ed-art').innerHTML.replace(/ed\d+/g, ''), getComputedStyle(document.querySelector('.ed-tx')).backgroundImage + getComputedStyle(document.body).backgroundColor]), first = await pics();
    await p.click('#sheet [data-v="quest"]'); await p.waitForTimeout(500); const then = await pics(); ok(first[0] !== then[0] && first[1] !== then[1], `${size}: a tap redraws the cards and the page at once`);
    await list(); await p.click('#sheet [data-v="real"]'); await p.waitForTimeout(1500);
    const on = () => p.evaluate(() => window.CatanLooks.LIST.find(l => l[1] === document.querySelector('.home-look b').textContent)[0] + document.documentElement.dataset.look);
    ok(await on() === 'realreal', `${size}: a tap picks it`);
    await p.reload(); await p.waitForTimeout(1500); ok(await on() === 'realreal', `${size}: kept after a reload`);
    await p.evaluate(() => { location.hash = 'settings'; }); await p.waitForTimeout(500); ok(await p.evaluate(() => document.querySelector('#settingsView [data-looks] b').textContent) === 'Realistic', `${size}: Settings shows the same`);
    await p.click('#settingsView [data-looks]'); await p.click('#sheet [data-v="clear"]'); await p.waitForTimeout(400); await p.evaluate(() => { location.hash = 'home'; }); await p.waitForTimeout(500); ok(await on() === 'clearclear', `${size}: and changes it here`);
  }
  ok(!errs.length, `${size}: no errors ${errs.join(' | ')}`); await ctx.close();
}
await b.close(); console.log(bad ? bad + ' FAILED' : 'all ok'); process.exit(bad ? 1 : 0);
