// node tests/ui.home-look.mjs <baseUrl> [screenshot folder]: the Theme row on the main page (Tim 2027-01-01). Serve this folder first.
// On every screen size, with and without "Continue": in view, whole, no page scroll, every card's name still clear of its "?".
// A tap picks the theme, is kept after a reload and is the same choice as in Settings.
import { createRequire } from 'node:module'; import path from 'node:path'; import os from 'node:os';
const pw = createRequire(import.meta.url)(path.join(os.homedir(), '.claude/tools/node_modules/playwright')), [base, shots] = process.argv.slice(2);
let bad = 0; const ok = (x, name) => { console.log((x ? 'ok   ' : 'FAIL ') + name); if (!x) bad++; };
const b = await pw.webkit.launch({ headless: true });
await Promise.all([[393, 659], [375, 553], [320, 568], [734, 343], [1440, 900], [1280, 620]].map(async ([width, height]) => {
  const size = width + 'x' + height, ctx = await b.newContext({ viewport: { width, height }, deviceScaleFactor: 2 }), errs = [];
  await ctx.route(/js\/net\.js/, r => r.fulfill({ contentType: 'text/javascript', body: '' }));
  const p = await ctx.newPage(); p.on('pageerror', e => { if (e.message !== 'Load failed') errs.push(e.message); }); // that one: a request cut off by the reload below
  await p.goto(base); await p.waitForFunction(() => window.__catan); await p.waitForTimeout(600);
  const look = async name => {
    const q = await p.evaluate(() => {
      const box = e => e.getBoundingClientRect(), row = document.querySelector('.home-look'); if (!row) return null;
      const r = box(row), pg = document.querySelector('#pageView'), _ = 0;
      const hit = (x, y) => x.left < y.right - 1 && y.left < x.right - 1 && x.top < y.bottom - 1 && y.top < x.bottom - 1;
      const range = e => { const g = document.createRange(); g.selectNodeContents(e); return g.getBoundingClientRect(); };
      return { seen: r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth, still: pg.scrollHeight <= pg.clientHeight + 1 && document.documentElement.scrollWidth <= innerWidth,
whole: row.scrollWidth <= row.clientWidth && r.height >= 40 && r.height < 60, // one line
        cards: [...document.querySelectorAll('.ed')].filter(e => { const t = range(e.querySelector('.ed-tx b')), c = box(e), o = e.querySelector('.ed-on'); return t.top < c.top - 1 || range(e.querySelector('.ed-tx')).bottom > c.bottom + 1 || hit(t, box(e.querySelector('.q span'))) || (o && hit(t, box(o))); }).map(e => e.textContent) };
    });
    ok(q && q.seen, `${size} ${name}: the theme row is in view`); if (!q) return;
    ok(q.still, `${size} ${name}: no page scroll`); ok(q.whole, `${size} ${name}: one whole button`); ok(!q.cards.length, `${size} ${name}: names fit ${q.cards.join(' | ')}`);
    if (shots) await p.screenshot({ path: path.join(shots, `home-${size}-${name}.png`) });
  };
  await look('first visit');
  await p.evaluate(() => { location.hash = 'menu'; }); await p.waitForTimeout(700); await p.click('[data-menu="setup"]'); await p.click('#startBtn'); await p.waitForTimeout(1200);
  await p.evaluate(() => { location.hash = 'home'; }); await p.waitForTimeout(700);
  ok(await p.evaluate(() => !!document.querySelector('.ed-cont')), `${size}: Continue is there`); await look('with a game');
  if (await p.evaluate(() => !!document.querySelector('.home-look'))) {
    await p.click('.home-look'); await p.waitForTimeout(600);
    ok(await p.evaluate(() => { const S = document.querySelector('#sheet'), B = [...S.querySelectorAll('.looks button')], r = S.getBoundingClientRect(); return B.length === window.CatanLooks.LIST.length && r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight + 1 && B.every(b => b.querySelector('span').scrollWidth <= b.clientWidth + 1) && (innerHeight < 620 || S.scrollHeight <= S.clientHeight + 1); }), `${size}: a picture of every theme, whole names`);
    if (shots) await p.screenshot({ path: path.join(shots, `pick-${size}.png`) });
    await p.click('#sheet [data-v="real"]'); await p.waitForTimeout(1500);
    const on = () => p.evaluate(() => window.CatanLooks.LIST.find(l => l[1] === document.querySelector('.home-look b').textContent)[0] + document.documentElement.dataset.look);
    ok(await on() === 'realreal', `${size}: a tap picks it`);
    await p.reload(); await p.waitForTimeout(1500); ok(await on() === 'realreal', `${size}: kept after a reload`);
    await p.evaluate(() => { location.hash = 'settings'; }); await p.waitForTimeout(500); ok(await p.evaluate(() => document.querySelector('#settingsView [data-looks] b').textContent) === 'Realistic', `${size}: Settings shows the same`);
    await p.click('#settingsView [data-looks]'); await p.click('#sheet [data-v="clear"]'); await p.waitForTimeout(400); await p.evaluate(() => { location.hash = 'home'; }); await p.waitForTimeout(500); ok(await on() === 'clearclear', `${size}: and changes it here`);
  }
  ok(!errs.length, `${size}: no errors ${errs.join(' | ')}`); await ctx.close();
}));
await b.close(); console.log(bad ? bad + ' FAILED' : 'all ok'); process.exit(bad ? 1 : 0);
